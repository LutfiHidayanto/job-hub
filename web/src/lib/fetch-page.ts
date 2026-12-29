/** Fetches a page from an address the user typed, keeping the server off local networks. */

import { lookup } from "node:dns";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIPv6, type LookupFunction } from "node:net";
import { Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

const MAX_BYTES = 2_000_000;
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 10_000;

// Loopback, private, link-local, shared, test and multicast ranges.
const privateV4 = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const) {
  privateV4.addSubnet(net, bits);
}
// For IPv6 only global unicast is allowed, minus the ranges that wrap an IPv4 address (6to4,
// Teredo) and the documentation range.
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
const wrapped = new BlockList();
for (const [net, bits] of [
  ["2001::", 32],
  ["2001:db8::", 32],
  ["2002::", 16],
] as const) {
  wrapped.addSubnet(net, bits, "ipv6");
}

export function isPublicAddress(address: string): boolean {
  if (!isIPv6(address)) return !privateV4.check(address);
  return globalV6.check(address, "ipv6") && !wrapped.check(address, "ipv6");
}

/** Checks the addresses the socket is about to use, so DNS can't change in between. */
export const publicLookup: LookupFunction = (host, options, callback) => {
  lookup(host, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, []);
    if (!addresses.every((a) => isPublicAddress(a.address))) {
      return callback(new Error("That address is not allowed"), []);
    }
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
};

/** The URL if its text is safe to request, otherwise null. publicLookup checks the rest. */
export function publicUrl(value: string): URL | null {
  const url = URL.parse(value);
  if (!url || (url.protocol !== "http:" && url.protocol !== "https:")) return null;
  if (url.port || url.username || url.password) return null;
  const host = url.hostname.replace(/\.$/, "");
  // Job boards use names, so every IP address is refused. (Sockets don't look those up.)
  if (host.startsWith("[") || /^[\d.]+$/.test(host) || !host.includes(".")) return null;
  if (/\.(localhost|local|internal)$/.test(host)) return null;
  return url;
}

const DECODERS: Record<string, () => NodeJS.ReadWriteStream> = {
  gzip: createGunzip,
  deflate: createInflate,
  br: createBrotliDecompress,
};

/** One request, without following redirects. */
function send(url: URL, signal: AbortSignal): Promise<Response> {
  const request = url.protocol === "https:" ? httpsRequest : httpRequest;
  const headers = { accept: "text/html", "accept-encoding": "identity", "user-agent": "jobhub/0.1" };
  return new Promise((resolve, reject) => {
    request(url, { headers, signal, lookup: publicLookup, agent: false }, (message) => {
      try {
        resolve(toResponse(message));
      } catch (error) {
        reject(error);
      }
    })
      .on("error", reject)
      .end();
  });
}

export function toResponse(message: IncomingMessage): Response {
  const headers = new Headers();
  for (const name of ["content-type", "location"] as const) {
    const value = message.headers[name];
    if (value) headers.set(name, value);
  }
  const status = message.statusCode ?? 502;
  // Response can't hold these, and its error would be lost inside the callback.
  // LinkedIn answers bots with 999.
  if (status < 200 || status > 599 || status === 205) {
    message.destroy();
    throw new Error(`The site answered ${status}`);
  }
  // Only a successful page is read.
  if (status < 200 || status >= 300 || status === 204) {
    message.destroy();
    return new Response(null, { status, headers });
  }
  // Some sites compress even when asked not to.
  const decoder = DECODERS[message.headers["content-encoding"] ?? ""]?.();
  let body: Readable = message;
  if (decoder) {
    message.on("error", (error) => (decoder as unknown as Readable).destroy(error));
    body = message.pipe(decoder) as unknown as Readable;
  }
  return new Response(Readable.toWeb(body) as ReadableStream, { status, headers });
}

export async function fetchPage(address: string, request = send): Promise<string> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let next = address;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const url = publicUrl(next);
    if (!url) throw new Error("That address is not allowed");
    const response = await request(url, signal);
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      next = new URL(location, url).href;
      continue;
    }
    if (!response.ok) throw new Error(`The site answered ${response.status}`);
    const type = response.headers.get("content-type") ?? "";
    if (!type.includes("html")) throw new Error("Not a web page");
    return decodeBody(await readBytes(response), type);
  }
  throw new Error("Too many redirects");
}

async function readBytes(response: Response): Promise<Buffer> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error("The page is too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** Uses the character set named by the header or a meta tag, else UTF-8. */
function decodeBody(bytes: Buffer, type: string): string {
  const head = bytes.subarray(0, 4096).toString("latin1");
  const charset = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}
