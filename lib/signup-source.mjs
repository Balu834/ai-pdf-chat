/**
 * Where a new account came from: one word of a fixed list. The browser works
 * it out once, on a visitor's first page load, and keeps only the word; the
 * server saves it once with the new account.
 *
 * Only the word is ever stored or sent: never an address, a referrer, a
 * campaign name or a click id.
 *
 * "direct" means: we looked and found no origin. No word at all means: we did
 * not look, or could not know.
 *
 * This file imports nothing, so the browser, the server and
 * `node --test test/signup-source.test.mjs` all load it.
 */

/**
 * The closed list. The same nine words stand, in this order, in the check of
 * supabase/migrations/018_signup_source.sql; the test proves that the two are equal.
 */
export const WORDS = ["google", "instagram", "facebook", "youtube", "linkedin", "whatsapp", "email", "direct", "other"];

/** The product's own hosts. A visitor who comes from one of them brings no origin. */
export const OWN_HOSTS = ["intellixy.originutech.in", "intellixy.vercel.app"];

/** Where the browser keeps the word until sign-up, and its mark that the server has been told. */
export const STORAGE_KEY = "ix_src";
export const SENT_KEY = "ix_src_sent";

/** The server never trusts the browser: a value is kept only if it is exactly one of the nine words. */
export const checkedSource = (value) => (WORDS.includes(value) ? value : null);

/** What a tag in the address (utm_source, or else from) may say. Any other tag, also "direct", is "other". */
const TAGS = new Map(Object.entries({
  google: "google",
  instagram: "instagram", ig: "instagram",
  facebook: "facebook", fb: "facebook", meta: "facebook",
  youtube: "youtube", yt: "youtube",
  linkedin: "linkedin",
  whatsapp: "whatsapp", wa: "whatsapp",
  email: "email", mail: "email", newsletter: "email", outly: "email",
}));

/** The Android apps that name themselves in the referrer (android-app://<app>/). Any other app is "other". */
const APPS = new Map(Object.entries({
  "com.google.android.gm": "email",
  "com.whatsapp": "whatsapp", "com.whatsapp.w4b": "whatsapp",
  "com.instagram.android": "instagram",
  "com.facebook.katana": "facebook", "com.facebook.lite": "facebook", "com.facebook.orca": "facebook",
  "com.google.android.youtube": "youtube",
  "com.linkedin.android": "linkedin",
  "com.google.android.googlequicksearchbox": "google",
}));

/** Mail in the browser. Looked at before Google, because Gmail lives on a Google host. */
const MAIL_HOSTS = ["mail.google.com", "mail.yahoo.com", "outlook.live.com", "outlook.office.com", "outlook.office365.com"];

/** google.com, a country's Google (google.de, google.co.in, google.com.au) and every host below one of them. */
const GOOGLE_HOST = /(^|\.)google\.(com|[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/;

/** Each word's site, which counts with every host below it, and its short hosts, which count only as written. */
const SITES = [
  ["instagram", "instagram.com", []],
  ["facebook", "facebook.com", ["fb.com", "fb.me"]],
  ["youtube", "youtube.com", ["youtu.be"]],
  ["linkedin", "linkedin.com", ["lnkd.in"]],
  ["whatsapp", "whatsapp.com", ["wa.me"]],
];

const bare = (host) => host.toLowerCase().replace(/^www\./, "");

/** The first value of utm_source, or of from when the address has no utm_source at all, trimmed and in lower case. "" when the address carries no tag. */
function tagOf(search) {
  const params = new URLSearchParams(search);
  return (params.get("utm_source") ?? params.get("from") ?? "").trim().toLowerCase();
}

/** The word a referrer stands for, or null when it says nothing: empty, not a web address, our own host, a sign-in or a payment page. */
function referrerWord(referrer, ownHosts) {
  // An Android app's name is read as text: not every browser finds a host in an android-app: address.
  if (/^android-app:/i.test(referrer)) {
    const app = /^android-app:\/\/([^/?#]+)/i.exec(referrer)?.[1] ?? "";
    return APPS.get(app.toLowerCase()) ?? "other";
  }
  let url;
  try { url = new URL(referrer); } catch { return null; }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;

  const host = bare(url.hostname);
  if (ownHosts.some((own) => bare(own) === host)) return null;
  if (host === "accounts.google.com" || host.endsWith(".supabase.co") || host.endsWith(".razorpay.com")) return null;
  if (MAIL_HOSTS.includes(host)) return "email";
  if (GOOGLE_HOST.test(host)) return "google";
  for (const [word, site, short] of SITES) {
    if (host === site || host.endsWith(`.${site}`) || short.includes(host)) return word;
  }
  return "other";
}

/**
 * The first-touch word of one page load.
 * `search` is the address from the question mark on, `referrer` is
 * document.referrer, `ownHosts` are the product's own hosts.
 * The tag in the address counts first, then the referrer, and without both: "direct".
 */
export function firstTouchWord(search, referrer, ownHosts = OWN_HOSTS) {
  const tag = tagOf(search);
  if (tag) return TAGS.get(tag) ?? "other";
  return referrerWord(referrer, ownHosts) ?? "direct";
}

/**
 * Pages a visitor only sees signed in or on the way back from the sign-in
 * service. The referrer there is that service and says nothing, so no word is
 * worked out on them.
 */
const AFTER_SIGN_IN = ["/dashboard", "/auth", "/admin", "/success", "/reset-password"];

export function afterSignIn(pathname, search) {
  return AFTER_SIGN_IN.some((path) => pathname === path || pathname.startsWith(`${path}/`))
    // A sign-in that failed on the way back lands on /login?error=...
    || (pathname === "/login" && new URLSearchParams(search).has("error"));
}

/**
 * The address for a hand-over to another browser, which starts with empty
 * storage: the stored word goes along as utm_source, so that the other browser
 * finds the same word. Unchanged when the address names a source already, and
 * for "direct", which as a tag would read "other".
 */
export function carryWord(href, stored) {
  const word = checkedSource(stored);
  const url = new URL(href);
  if (!word || word === "direct" || url.searchParams.get("utm_source")) return href;
  url.searchParams.set("utm_source", word);
  return url.href;
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * The word the server saves for the signed-in caller, or null. Only a word of
 * the list, and only while the account is younger than one hour: an old
 * account must never get today's word.
 */
export function wordToSave(value, accountCreatedAt, now = Date.now()) {
  return now - Date.parse(accountCreatedAt) < HOUR_MS ? checkedSource(value) : null;
}
