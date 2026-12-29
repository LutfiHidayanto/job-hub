import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "session";
export const SESSION_SECONDS = 30 * 24 * 60 * 60;

const warned = new Set<string>();

// A missing or weak env var locks the app rather than falling back to a default.
function setting(name: "APP_PASSWORD" | "SESSION_SECRET" | "EXTENSION_TOKEN" | "EMAIL_TOKEN", minLength: number): string | undefined {
  const value = process.env[name];
  if (value && value.length >= minLength) return value;
  // Once per problem, so a scanner hitting a route can't fill the logs.
  const problem = `${name}:${value?.length ?? 0}`;
  if (!warned.has(problem)) {
    warned.add(problem);
    console.error(`${name} must be at least ${minLength} characters: what needs it is disabled`);
  }
}

// Attempts are limited too (login-limit.ts), but a long password matters most.
const appPassword = () => setting("APP_PASSWORD", 16);
const sessionSecret = () => setting("SESSION_SECRET", 32);

function sameString(a: string, b: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

// The password is part of the signature, so changing it signs out every session.
function sign(expires: string, password: string, secret: string): string {
  return createHmac("sha256", secret).update(`${expires}.${password}`).digest("base64url");
}

export function checkPassword(password: string): boolean {
  const expected = appPassword();
  if (!expected || !sessionSecret()) return false;
  return sameString(password, expected);
}

/** The browser extension's `Authorization` header: `Bearer <EXTENSION_TOKEN>`. Unset or short token refuses all. */
export function checkExtensionToken(header: string | null): boolean {
  return checkBearer("EXTENSION_TOKEN", header);
}

/** The Gmail script's header, with its own token so either one can be replaced alone. */
export function checkEmailToken(header: string | null): boolean {
  return checkBearer("EMAIL_TOKEN", header);
}

function checkBearer(name: "EXTENSION_TOKEN" | "EMAIL_TOKEN", header: string | null): boolean {
  const expected = setting(name, 32);
  if (!expected || !header?.startsWith("Bearer ")) return false;
  return sameString(header.slice("Bearer ".length), expected);
}

export function createSession(now = Date.now()): string {
  const expected = appPassword();
  const secret = sessionSecret();
  if (!expected || !secret) throw new Error("Sign-in is not configured");
  const expires = String(now + SESSION_SECONDS * 1000);
  return `${expires}.${sign(expires, expected, secret)}`;
}

export function verifySession(token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const expected = appPassword();
  const secret = sessionSecret();
  if (!expected || !secret) return false;
  const [expires, signature, ...rest] = token.split(".");
  if (!signature || rest.length > 0) return false;
  return sameString(signature, sign(expires, expected, secret)) && Number(expires) > now;
}
