/**
 * Job Hub: posts job-like emails to POST /api/email once an hour. Reads Gmail only; changes nothing.
 * Settings (Project Settings > Script Properties): SITE_URL, EMAIL_TOKEN. Setup: see README.md.
 */

// Only mail matching this leaves Gmail. Three days back covers missed runs: repeats are ignored.
const QUERY =
  "newer_than:3d -from:me -in:chats -category:promotions " +
  "{subject:application subject:lamaran subject:interview subject:wawancara subject:assessment " +
  "subject:psikotes subject:recruitment subject:rekrutmen subject:seleksi subject:hiring " +
  '"your application" "lamaran kamu" "lamaran anda" "for applying" wawancara melamar}';
const BATCH = 50;
const MAX_MESSAGES = 200;
const MAX_TEXT = 5000;

/** Run once by hand: asks for the permissions, starts the hourly trigger and checks the mail. */
function setup() {
  ScriptApp.getProjectTriggers().forEach((trigger) => ScriptApp.deleteTrigger(trigger));
  ScriptApp.newTrigger("checkMail").timeBased().everyHours(1).create();
  checkMail();
}

function checkMail() {
  const settings = PropertiesService.getScriptProperties();
  const site = String(settings.getProperty("SITE_URL") || "").replace(/\/+$/, "");
  const token = settings.getProperty("EMAIL_TOKEN");
  // The token must never travel unencrypted.
  if (!/^https:\/\//.test(site)) throw new Error("Set SITE_URL to the https address of Job Hub");
  if (!token) throw new Error("Set EMAIL_TOKEN in Script Properties");

  const ids = findMessages();
  for (let from = 0; from < ids.length; from += BATCH) {
    const response = UrlFetchApp.fetch(site + "/api/email", {
      method: "post",
      contentType: "application/json",
      headers: { authorization: "Bearer " + token },
      payload: JSON.stringify({ emails: ids.slice(from, from + BATCH).map(readMessage) }),
      // A redirect (to the login page) is a failure, not something to follow.
      followRedirects: false,
      muteHttpExceptions: true,
    });
    const status = response.getResponseCode();
    if (status !== 200) throw new Error("Job Hub answered " + status);
    console.log(response.getContentText());
  }
}

function findMessages() {
  const ids = [];
  let pageToken;
  do {
    const page = Gmail.Users.Messages.list("me", { q: QUERY, maxResults: 100, pageToken: pageToken });
    (page.messages || []).forEach((message) => ids.push(message.id));
    pageToken = page.nextPageToken;
  } while (pageToken && ids.length < MAX_MESSAGES);
  return ids.slice(0, MAX_MESSAGES);
}

function readMessage(id) {
  const message = Gmail.Users.Messages.get("me", id, { format: "full" });
  const header = (name) => {
    const found = (message.payload.headers || []).find((h) => h.name.toLowerCase() === name);
    return found ? found.value : "";
  };
  const text = bodyOf(message.payload, "text/plain") || stripHtml(bodyOf(message.payload, "text/html"));
  return {
    messageId: message.id,
    from: header("from"),
    subject: header("subject"),
    date: new Date(Number(message.internalDate)).toISOString(),
    text: text.slice(0, MAX_TEXT),
  };
}

/** The text of the first part of this type, however deeply it is nested. */
function bodyOf(part, type) {
  const data = part.body && part.body.data;
  if (part.mimeType === type && data) {
    // The advanced service hands back bytes; the REST form is base64.
    const bytes = typeof data === "string" ? Utilities.base64DecodeWebSafe(data) : data;
    return Utilities.newBlob(bytes).getDataAsString();
  }
  for (const child of part.parts || []) {
    const found = bodyOf(child, type);
    if (found) return found;
  }
  return "";
}

function stripHtml(html) {
  return html
    .replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|tr|h\d)>|<br\s*\/?>/gi, "\n\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#39;|&rsquo;|&apos;/gi, "'")
    .replace(/&amp;/gi, "&")
    .replace(/[ \t]+/g, " ");
}
