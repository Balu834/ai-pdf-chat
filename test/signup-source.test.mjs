/**
 * Where a new account came from: the one word the browser works out on a
 * visitor's first page load, what the server keeps of it, and when the hourly
 * news tells it to the owner's command centre.
 *
 * Run:  node --test test/signup-source.test.mjs
 *
 * No internet, no database and no key are needed, and every value is invented.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { OWN_HOSTS, WORDS, afterSignIn, carryWord, checkedSource, firstTouchWord, wordToSave } from "../lib/signup-source.mjs";
import { newsOf, waitsForWord } from "../lib/centre-news.mjs";

const NOW = Date.parse("2026-12-30T12:00:00.000Z");
const MINUTE = 60 * 1000;
const ago = (ms) => new Date(NOW - ms).toISOString();

/**
 * The agreed cases, the same for every product of the owner:
 * [the address from the question mark on, document.referrer, the word that must come out].
 */
const CASES = [
  ["?utm_source=instagram", "", "instagram"],
  ["?utm_source=IG", "", "instagram"],
  ["?utm_source=%20Instagram%20", "", "instagram"],
  ["?utm_source=fb&utm_medium=paid", "", "facebook"],
  ["?utm_source=meta", "", "facebook"],
  ["?utm_source=facebook", "", "facebook"],
  ["?utm_source=yt", "", "youtube"],
  ["?utm_source=youtube", "", "youtube"],
  ["?utm_source=wa", "", "whatsapp"],
  ["?utm_source=whatsapp", "", "whatsapp"],
  ["?utm_source=newsletter", "", "email"],
  ["?utm_source=mail", "", "email"],
  ["?utm_source=email", "", "email"],
  ["?utm_source=outly&utm_medium=email", "", "email"],
  ["?utm_source=linkedin", "", "linkedin"],
  ["?utm_source=google", "", "google"],
  ["?utm_source=partner-ravi", "", "other"],
  ["?utm_source=Instagram%20Story", "", "other"],
  ["?utm_source=direct", "", "other"],
  ["?utm_source=instagram&utm_source=google", "", "instagram"],
  ["?utm_source=instagram", "https://www.google.com/", "instagram"],
  ["?utm_source=", "https://www.google.com/", "google"],
  ["?utm_source=%20", "", "direct"],
  ["?from=whatsapp", "", "whatsapp"],
  ["?from=instagram&utm_source=google", "", "google"],
  ["?from=somewhere", "https://www.youtube.com/", "other"],
  ["?ref=ABC123", "", "direct"],
  ["", "https://www.google.co.in/search?q=x", "google"],
  ["", "https://google.com/", "google"],
  ["", "https://www.google.com.au/", "google"],
  ["", "https://news.google.com/", "google"],
  ["", "https://mail.google.com/mail/u/0/", "email"],
  ["", "https://accounts.google.com/o/oauth2/auth", "direct"],
  ["", "https://l.instagram.com/?u=x", "instagram"],
  ["", "https://www.instagram.com/", "instagram"],
  ["", "https://m.facebook.com/", "facebook"],
  ["", "https://l.facebook.com/l.php", "facebook"],
  ["", "https://lm.facebook.com/", "facebook"],
  ["", "https://fb.me/x", "facebook"],
  ["", "https://www.youtube.com/watch?v=1", "youtube"],
  ["", "https://youtu.be/abc", "youtube"],
  ["", "https://www.linkedin.com/feed/", "linkedin"],
  ["", "https://lnkd.in/x", "linkedin"],
  ["", "https://web.whatsapp.com/", "whatsapp"],
  ["", "https://api.whatsapp.com/send", "whatsapp"],
  ["", "https://wa.me/", "whatsapp"],
  ["", "https://outlook.live.com/mail/", "email"],
  ["", "https://mail.yahoo.com/", "email"],
  ["", "android-app://com.google.android.gm/", "email"],
  ["", "android-app://com.whatsapp/", "whatsapp"],
  ["", "android-app://com.whatsapp.w4b/", "whatsapp"],
  ["", "android-app://com.instagram.android/", "instagram"],
  ["", "android-app://com.facebook.katana/", "facebook"],
  ["", "android-app://com.google.android.youtube/", "youtube"],
  ["", "android-app://com.linkedin.android/", "linkedin"],
  ["", "android-app://com.google.android.googlequicksearchbox/", "google"],
  ["", "android-app://org.telegram.messenger/", "other"],
  ["", "https://some-blog.example/post", "other"],
  ["", "https://www.bing.com/search?q=x", "other"],
  ["", "https://notgoogle.com/", "other"],
  ["", "https://google.com.evil.example/", "other"],
  ["", "https://fakeinstagram.com/", "other"],
  ["", "https://instagram.com.evil.example/", "other"],
  ["", "https://abcd.supabase.co/auth/v1/verify", "direct"],
  ["", "https://checkout.razorpay.com/", "direct"],
  ["", "https://intellixy.originutech.in/pricing", "direct"],
  ["", "https://intellixy.vercel.app/pricing", "direct"],
  ["", "https://WWW.intellixy.originutech.in/", "direct"],
  ["", "https://WWW.intellixy.vercel.app/", "direct"],
  ["", "", "direct"],
  ["", "not a web address", "direct"],
];

/** What the server keeps of a value the browser sent: [the value, what is kept]. */
const SERVER_CHECK = [
  ["instagram", "instagram"],
  ["direct", "direct"],
  ["Instagram", null],
  [" instagram", null],
  ["https://example.test/?utm_source=instagram", null],
  ["", null],
  [null, null],
  [5, null],
  [["instagram"], null],
  [{"word":"instagram"}, null],
  ["tiktok", null],
];

test("the list is the nine agreed words, in the agreed order", () => {
  assert.deepEqual(WORDS, ["google", "instagram", "facebook", "youtube", "linkedin", "whatsapp", "email", "direct", "other"]);
});

test("the check in the database holds the same nine words, in the same order", () => {
  const sql = fs.readFileSync(new URL("../supabase/migrations/018_signup_source.sql", import.meta.url), "utf8");
  const lists = [...sql.matchAll(/signup_source in\s*\(([^)]*)\)/g)];
  assert.equal(lists.length, 1);
  assert.deepEqual(lists[0][1].split(",").map((word) => word.trim().replace(/^'(.*)'$/, "$1")), WORDS);
});

test("the first-touch word: the tag in the address first, then the referrer, and without both: direct", () => {
  for (const [search, referrer, word] of CASES) {
    assert.equal(firstTouchWord(search, referrer), word, `${search || "(no tag)"} from ${referrer || "(no referrer)"}`);
  }
});

test("whatever the address and the referrer hold, the answer is one of the nine words", () => {
  const strange = [
    ["?utm_source=constructor", ""], ["?utm_source=__proto__", ""], ["?utm_source=toString", ""], ["?from=hasOwnProperty", ""],
    ["?utm_source=" + "x".repeat(5000), ""], ["?utm_source=%E0%A4%A", ""], ["?%", "%"], ["", "https://"], ["", "android-app://"],
    ["", "android-app://constructor/"], ["", "https://[::1]/"], ["", "https://xn--e1afmkfd.example/"],
  ];
  for (const [search, referrer] of [...CASES, ...strange]) assert.ok(WORDS.includes(firstTouchWord(search, referrer)), `${search} from ${referrer}`);
  for (const [search] of strange.slice(0, 5)) assert.equal(firstTouchWord(search, ""), "other", search);
  assert.equal(firstTouchWord("", "android-app://constructor/"), "other");
});

test("an address that is not a web address is no referrer", () => {
  for (const referrer of ["about:blank", "ftp://files.example.test/", "chrome-extension://abcdefgh/page.html", "mailto:asha@example.test", "www.google.com"]) {
    assert.equal(firstTouchWord("", referrer), "direct", referrer);
  }
});

test("an empty utm_source says nothing, and from stands in only when there is no utm_source at all: the referrer is next", () => {
  assert.equal(firstTouchWord("?utm_source=&from=whatsapp", "https://www.google.com/"), "google");
  assert.equal(firstTouchWord("?utm_source=%20&from=%20", "https://www.google.com/"), "google");
});

test("an Android app is read the same in a browser whose URL() finds no host in an android-app: address", () => {
  const RealURL = globalThis.URL;
  // Chromium before version 130 puts the app name into the path and leaves the host empty.
  globalThis.URL = class extends RealURL {
    get hostname() { return this.protocol === "android-app:" ? "" : super.hostname; }
  };
  try {
    assert.equal(firstTouchWord("", "android-app://com.google.android.gm/"), "email");
    assert.equal(firstTouchWord("", "android-app://com.whatsapp/"), "whatsapp");
    assert.equal(firstTouchWord("", "android-app://com.instagram.android/"), "instagram");
    assert.equal(firstTouchWord("", "android-app://com.google.android.googlequicksearchbox"), "google");
    assert.equal(firstTouchWord("", "android-app://COM.LINKEDIN.ANDROID/"), "linkedin");
    assert.equal(firstTouchWord("", "android-app://some.unknown.app/"), "other");
  } finally {
    globalThis.URL = RealURL;
  }
});

test("the host the page itself is on counts as an own host, whatever it is called", () => {
  assert.equal(firstTouchWord("", "http://localhost:3000/login"), "other");
  assert.equal(firstTouchWord("", "http://localhost:3000/login", [...OWN_HOSTS, "localhost"]), "direct");
  assert.equal(firstTouchWord("", "https://intellixy.vercel.app/", ["WWW.Preview.Example.Test"]), "other");
  assert.equal(firstTouchWord("", "https://preview.example.test/", ["WWW.Preview.Example.Test"]), "direct");
});

test("nothing is worked out on the pages a visitor only sees signed in or on the way back from sign-in", () => {
  for (const [pathname, search] of [
    ["/dashboard", ""], ["/dashboard", "?welcome=1"], ["/auth/callback", "?code=invented"], ["/admin", ""], ["/admin/dashboard", ""],
    ["/success", ""], ["/reset-password", "?code=invented"], ["/login", "?error=Email%20link%20is%20invalid"],
  ]) assert.equal(afterSignIn(pathname, search), true, pathname + search);

  for (const [pathname, search] of [
    ["/", ""], ["/", "?utm_source=instagram"], ["/login", ""], ["/login", "?ref=ABC123"], ["/login", "?utm_source=error"],
    ["/pdf-summarizer", ""], ["/share/abc", ""], ["/invite/abc", ""], ["/dashboards", ""], ["/authors", ""],
  ]) assert.equal(afterSignIn(pathname, search), false, pathname + search);
});

test("a hand-over to another browser carries the stored word as utm_source, and that browser finds the same word", () => {
  const login = "https://intellixy.originutech.in/login";
  for (const word of WORDS.filter((w) => w !== "direct")) {
    const carried = new URL(carryWord(login, word));
    assert.equal(carried.search, `?utm_source=${word}`);
    assert.equal(firstTouchWord(carried.search, ""), word);
  }
  assert.equal(carryWord(`${login}?ref=ABC123`, "instagram"), `${login}?ref=ABC123&utm_source=instagram`);
  assert.equal(carryWord(`${login}?utm_source=`, "instagram"), `${login}?utm_source=instagram`);

  // Unchanged: the address names a source already, there is no word, the stored value is no word of the list,
  // or the word is "direct", which as a tag would read "other".
  for (const [href, stored] of [
    [`${login}?utm_source=facebook`, "instagram"], [login, null], [login, ""], [login, "tiktok"],
    [login, "https://example.test/?utm_source=instagram"], [login, "direct"],
  ]) assert.equal(carryWord(href, stored), href, `${href} with ${stored}`);
});

test("the server keeps a value only if it is exactly one of the nine words", () => {
  for (const [value, kept] of SERVER_CHECK) assert.equal(checkedSource(value), kept, JSON.stringify(value));
  for (const word of WORDS) assert.equal(checkedSource(word), word);
  for (const value of [undefined, true, 0, "GOOGLE", "google ", "google\n", "constructor", [], {}]) assert.equal(checkedSource(value), null, JSON.stringify(value));
});

test("the server saves a word only for an account younger than one hour: an old account never gets today's word", () => {
  assert.equal(wordToSave("instagram", ago(5 * 1000), NOW), "instagram");
  assert.equal(wordToSave("direct", ago(59 * MINUTE), NOW), "direct");
  assert.equal(wordToSave("instagram", ago(60 * MINUTE), NOW), null);
  assert.equal(wordToSave("instagram", "2026-10-12T09:00:00+00:00", NOW), null);
  // An age that cannot be known is not young.
  for (const createdAt of [undefined, null, "", "not a time"]) assert.equal(wordToSave("instagram", createdAt, NOW), null, String(createdAt));
  // A young account, but no word of the list.
  for (const [value] of SERVER_CHECK.filter(([, kept]) => kept === null)) assert.equal(wordToSave(value, ago(5 * 1000), NOW), null, JSON.stringify(value));
});

test("the sign-up piece carries first_touch only when the account has a word of the list, and is otherwise as before", () => {
  const profile = { id: "u-asha", email: "asha@example.test", created_at: "2026-12-01T10:00:00+00:00" };
  const before = { id: "signed_up:u-asha", kind: "signed_up", account: "u-asha", at: "2026-12-01T10:00:00.000Z", email: "asha@example.test" };

  for (const word of WORDS) assert.deepEqual(newsOf({ profile: { ...profile, signup_source: word } }, {}, NOW), [{ ...before, first_touch: word }]);
  for (const none of [undefined, null, "", "tiktok", "Instagram", 5]) {
    const news = newsOf({ profile: { ...profile, signup_source: none } }, {}, NOW);
    assert.deepEqual(news, [before]);
    assert.equal(JSON.stringify(news), JSON.stringify([before]));
  }
});

test("the news of an account waits while it is younger than 10 minutes and has no word yet", () => {
  const born = (ms, signup_source) => ({ id: "u-asha", created_at: ago(ms), signup_source });

  assert.equal(waitsForWord(born(0), NOW), true);
  assert.equal(waitsForWord(born(10 * MINUTE - 1000, null), NOW), true);
  assert.equal(waitsForWord(born(10 * MINUTE - 1000, "tiktok"), NOW), true);
  // From 10 minutes on it is told, with or without the word.
  assert.equal(waitsForWord(born(10 * MINUTE), NOW), false);
  assert.equal(waitsForWord(born(3 * 60 * MINUTE), NOW), false);
  // With its word it is told at once.
  for (const word of WORDS) assert.equal(waitsForWord(born(1000, word), NOW), false, word);
  // An account whose time the database does not hold is told, as before.
  assert.equal(waitsForWord({ id: "u-asha", created_at: null }, NOW), false);
});
