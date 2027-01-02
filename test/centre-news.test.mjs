/**
 * What the hourly job tells the owner's command centre: each account's news,
 * signed, nothing at all unless it is configured, and nothing breaks when the
 * command centre or the database is away.
 *
 * Run:  node --test test/centre-news.test.mjs
 *
 * No internet, no database and no key are needed: the stand-ins below play
 * the database and the command centre, and every value is invented.
 */
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";

import { hourlyNews, newsOf, signatureOf, tellCentre } from "../lib/centre-news.mjs";

const CONFIG = { CENTRE_URL: "https://centre.example.test", CENTRE_NEWS_KEY: "a-made-up-key" };
const PRICES = { pro: { amount: 29900 }, team: { amount: 99900 } };
const NOW = Date.parse("2026-12-30T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;
/** The days the daily check gives a late renewal. The job must give the same, so they are read from the product's own file. */
const MARGIN_DAYS = Number(/RENEWAL_MARGIN_DAYS = (\d+);/.exec(fs.readFileSync(new URL("../lib/razorpay-plans.js", import.meta.url), "utf8"))[1]);

/** Six invented accounts, with the times written the way the database gives them. */
const sample = () => ({
  profiles: [
    { id: "u-asha", email: "asha@example.test", full_name: "Asha Sample", created_at: "2026-12-01T10:00:00+00:00" },
    { id: "u-bala", email: "", full_name: "Bala Sample", created_at: "2026-12-02T10:00:00+00:00" },
    { id: "u-chitra", email: "chitra@example.test", full_name: "Chitra Sample", created_at: "2026-12-03T10:00:00+00:00" },
    { id: "u-dev", email: "dev@example.test", full_name: "Dev Sample", created_at: "2026-12-04T10:00:00+00:00" },
    { id: "u-esha", email: "esha@example.test", full_name: "Esha Sample", created_at: "2026-12-05T10:00:00+00:00" },
    { id: "u-farid", email: "farid@example.test", full_name: "Farid Sample", created_at: "2026-12-06T10:00:00+00:00" },
  ],
  // u-bala has no row here at all.
  user_plans: [
    { user_id: "u-asha", phone: "+919876543210", razorpay_subscription_id: "sub_A", subscription_status: "active", pro_expires_at: "2027-01-03T08:00:00+00:00", updated_at: "2026-12-03T08:00:05+00:00" },
    // Cancelled in the middle of a paid month, which still runs: not left yet.
    { user_id: "u-chitra", phone: null, razorpay_subscription_id: "sub_C", subscription_status: "cancelled", pro_expires_at: "2027-01-10T09:00:00+00:00", updated_at: "2026-12-20T07:30:00+00:00" },
    // Never paid: "expired" alone is not leaving.
    { user_id: "u-dev", phone: null, razorpay_subscription_id: "sub_D", subscription_status: "expired", pro_expires_at: null, updated_at: "2026-12-12T02:00:00+00:00" },
    // Paid once, without a subscription.
    { user_id: "u-esha", phone: null, razorpay_subscription_id: null, subscription_status: "expired", pro_expires_at: "2026-12-08T11:00:00+00:00", updated_at: "2026-12-12T02:00:00+00:00" },
    // The paid period ran out; the daily check wrote "expired" four days later.
    { user_id: "u-farid", phone: null, razorpay_subscription_id: "sub_F", subscription_status: "expired", pro_expires_at: "2026-12-10T00:00:00+00:00", updated_at: "2026-12-14T02:00:00+00:00" },
  ],
  payments: [
    { user_id: "u-asha", payment_id: "pay_A1", subscription_id: "sub_A", amount: 29900, status: "captured", created_at: "2026-12-03T08:00:00+00:00" },
    { user_id: "u-chitra", payment_id: "pay_C1", subscription_id: "sub_C", amount: 99900, status: "captured", created_at: "2026-12-10T09:00:00+00:00" },
    { user_id: "u-dev", payment_id: "pay_D0", subscription_id: "sub_D", amount: 29900, status: "failed", created_at: "2026-12-04T12:00:00+00:00" },
    { user_id: "u-esha", payment_id: "pay_E1", subscription_id: null, amount: 14950, status: "captured", created_at: "2026-12-08T11:00:00+00:00" },
    { user_id: "u-farid", payment_id: "pay_F1", subscription_id: "sub_F", amount: 29900, status: "captured", created_at: "2026-11-10T00:00:00+00:00" },
    // A user without a row in profiles is no account here.
    { user_id: "u-ghost", payment_id: "pay_G1", subscription_id: "sub_G", amount: 29900, status: "captured", created_at: "2026-12-09T00:00:00+00:00" },
  ],
  messages: [
    { user_id: "u-asha", role: "assistant", message: "An answer about the private notes", created_at: "2026-12-02T08:59:00+00:00" },
    { user_id: "u-asha", role: "user", message: "A question about the private notes", created_at: "2026-12-05T09:00:00+00:00" },
    { user_id: "u-asha", role: "user", message: "A question about the private notes", created_at: "2026-12-02T09:00:00.123456+00:00" },
    { user_id: "u-dev", role: "user", message: "A question about the private notes", created_at: "2026-12-06T15:00:00+00:00" },
    { user_id: "u-ghost", role: "user", message: "A question about the private notes", created_at: "2026-12-01T00:00:00+00:00" },
  ],
});

const EXPECTED = [
  { id: "signed_up:u-asha", kind: "signed_up", account: "u-asha", at: "2026-12-01T10:00:00.000Z", email: "asha@example.test", phone: "+919876543210" },
  { id: "works:u-asha", kind: "works", account: "u-asha", at: "2026-12-02T09:00:00.123Z" },
  { id: "paid:pay_A1", kind: "paid", account: "u-asha", at: "2026-12-03T08:00:00.000Z", payment: "pay_A1", amount_paise: 29900, subscription: "sub_A", every: "month", plan: "pro" },
  { id: "signed_up:u-bala", kind: "signed_up", account: "u-bala", at: "2026-12-02T10:00:00.000Z" },
  { id: "signed_up:u-chitra", kind: "signed_up", account: "u-chitra", at: "2026-12-03T10:00:00.000Z", email: "chitra@example.test" },
  { id: "paid:pay_C1", kind: "paid", account: "u-chitra", at: "2026-12-10T09:00:00.000Z", payment: "pay_C1", amount_paise: 99900, subscription: "sub_C", every: "month", plan: "team" },
  { id: "signed_up:u-dev", kind: "signed_up", account: "u-dev", at: "2026-12-04T10:00:00.000Z", email: "dev@example.test" },
  { id: "works:u-dev", kind: "works", account: "u-dev", at: "2026-12-06T15:00:00.000Z" },
  { id: "signed_up:u-esha", kind: "signed_up", account: "u-esha", at: "2026-12-05T10:00:00.000Z", email: "esha@example.test" },
  { id: "paid:pay_E1", kind: "paid", account: "u-esha", at: "2026-12-08T11:00:00.000Z", payment: "pay_E1", amount_paise: 14950 },
  { id: "signed_up:u-farid", kind: "signed_up", account: "u-farid", at: "2026-12-06T10:00:00.000Z", email: "farid@example.test" },
  { id: "paid:pay_F1", kind: "paid", account: "u-farid", at: "2026-11-10T00:00:00.000Z", payment: "pay_F1", amount_paise: 29900, subscription: "sub_F", every: "month", plan: "pro" },
  { id: "left:sub_F", kind: "left", account: "u-farid", at: "2026-12-10T00:00:00.000Z", why: "expired" },
];

/**
 * Plays the Supabase client: the few calls the job makes, over rows held in
 * memory. Like the real one it gives only the columns asked for, and at most
 * `maxRows` rows a request. It counts how many requests are open at once.
 */
function fakeDb(tables, { maxRows = 1000, failing } = {}) {
  const asked = [];
  const open = { now: 0, most: 0 };
  return {
    asked,
    open,
    from(table) {
      const query = { table, filters: {}, from: 0, to: Infinity };
      asked.push(query);
      const answer = () => {
        if (table === failing) return { data: null, error: { code: "57014", message: "failed near asha@example.test" } };
        const way = query.ascending ? 1 : -1;
        const rows = tables[table].filter((row) => Object.entries(query.filters).every(([column, value]) => row[column] === value));
        // Like the real one: without an order, a later page need not go on where the one before stopped.
        if (!query.order && query.from) rows.reverse();
        const data = rows
          .sort((a, b) => (a[query.order] < b[query.order] ? -way : a[query.order] > b[query.order] ? way : 0))
          .slice(query.from, Math.min(query.to + 1, query.from + maxRows))
          .map((row) => Object.fromEntries(query.columns.split(", ").map((column) => [column, row[column]])));
        return { data, error: null };
      };
      const builder = {
        select: (columns) => { query.columns = columns; return builder; },
        eq: (column, value) => { query.filters[column] = value; return builder; },
        order: (column, { ascending = true } = {}) => { query.order = column; query.ascending = ascending; return builder; },
        range: (from, to) => { query.from = from; query.to = to; return builder; },
        limit: (count) => { query.limit = count; query.to = query.from + count - 1; return builder; },
        then: (resolve, reject) => {
          open.most = Math.max(open.most, ++open.now);
          return Promise.resolve().then(answer).finally(() => { open.now -= 1; }).then(resolve, reject);
        },
      };
      return builder;
    },
  };
}

const taken = async () => Response.json({ new: 3, known: 11, refused: [] });

/** Runs the hourly job and gives its answer, every line it logged, every request it made and every read of the database. */
async function run(t, config, { db = fakeDb(sample()), openDb = () => db, centre = taken, now = NOW } = {}) {
  const lines = [];
  const requests = [];
  const out = t.mock.method(console, "log", (...parts) => lines.push(parts.join(" ")));
  const err = t.mock.method(console, "error", (...parts) => lines.push(parts.join(" ")));
  try {
    const answer = await hourlyNews({
      config, openDb, prices: PRICES, now,
      fetchImpl: async (url, init) => { requests.push({ url, ...init }); return centre(url, init); },
    });
    return { answer, lines, requests, reads: db.asked, news: requests.flatMap((r) => JSON.parse(r.body).news) };
  } finally {
    out.mock.restore();
    err.mock.restore();
  }
}

test("nothing is told and nothing is read unless both settings are there", async (t) => {
  for (const config of [undefined, {}, { CENTRE_URL: CONFIG.CENTRE_URL }, { CENTRE_NEWS_KEY: "x" }]) {
    const { answer, requests, reads, lines } = await run(t, config);
    assert.deepEqual(answer, { ok: true, off: true });
    assert.deepEqual([requests.length, reads.length, lines.length], [0, 0, 1]);
  }
});

test("each account's news is told as the contract writes it, without names and without messages", async (t) => {
  const { answer, requests, news, lines } = await run(t, CONFIG);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, "https://centre.example.test/api/events");
  assert.equal(requests[0].method, "POST");
  assert.equal(requests[0].headers["Content-Type"], "application/json");
  assert.equal(JSON.parse(requests[0].body).source, "intellixy");
  assert.deepEqual(news, EXPECTED);
  assert.ok(!/Sample|private notes/.test(requests[0].body));

  assert.deepEqual(answer, { ok: true, pieces: 13, new: 3, refused: 0 });
  assert.deepEqual(lines, ['[cron/centre-news] told: {"pieces":13,"new":3,"refused":0}']);
});

test("the same facts get the same ids an hour later", async (t) => {
  const later = await run(t, CONFIG, { now: NOW + 60 * 60 * 1000 });
  assert.deepEqual(later.news, EXPECTED);
});

test("the request is signed as the contract says, over the very text that is sent", async (t) => {
  assert.equal(
    signatureOf("news-invented", 1798600000, '{"source":"intellixy","news":[]}'),
    "t=1798600000,v1=45cc8c6ff61e977f8d69a81a86548055180523917ac5d79cfb2301af1ace1c08",
  );

  const { requests } = await run(t, CONFIG);
  const [, at, sign] = /^t=(\d{10}),v1=([0-9a-f]{64})$/.exec(requests[0].headers["x-centre-signature"]);
  assert.equal(Number(at), Math.floor(NOW / 1000));
  assert.equal(sign, crypto.createHmac("sha256", CONFIG.CENTRE_NEWS_KEY).update(`${at}.${requests[0].body}`).digest("hex"));
});

test("of the messages only the time of one row an account is read, and no name is read at all", async (t) => {
  const { reads } = await run(t, CONFIG);
  const messages = reads.filter((q) => q.table === "messages");
  assert.deepEqual(messages.map((q) => q.filters.user_id).sort(), ["u-asha", "u-bala", "u-chitra", "u-dev", "u-esha", "u-farid"]);
  for (const q of messages) assert.deepEqual([q.columns, q.filters.role, q.order, q.ascending, q.limit], ["created_at", "user", "created_at", true, 1]);
  assert.ok(reads.every((q) => !/name|message|\*/.test(q.columns)));
});

test("the first questions are asked for 20 accounts at a time, not for all at once", async (t) => {
  const tables = sample();
  tables.profiles = Array.from({ length: 45 }, (_, i) => ({ id: `u-${i}`, email: "", created_at: "2026-12-01T10:00:00+00:00" }));
  const db = fakeDb(tables);
  const { answer } = await run(t, CONFIG, { db });
  assert.equal(answer.pieces, 45);
  assert.equal(db.open.most, 20);
});

test("the small tables are read to their end, however few rows the database gives at a time", async (t) => {
  const { news, reads } = await run(t, CONFIG, { db: fakeDb(sample(), { maxRows: 2 }) });
  assert.deepEqual(news, EXPECTED);
  assert.deepEqual(reads.filter((q) => q.table === "profiles").map((q) => q.from), [0, 2, 4, 6]);
});

test("a command centre or a database that is away or answers strangely breaks nothing, and the one log line holds only words written in the job", async (t) => {
  const NOT_UNDERSTOOD = "the command centre's answer was not understood";
  const stops = new ReadableStream({ start: (stream) => stream.error(new DOMException("The operation was aborted due to timeout", "TimeoutError")) });
  const away = [
    [{ centre: async () => { throw new TypeError("fetch failed https://centre.example.test a-made-up-key"); } }, "the command centre did not answer"],
    [{ centre: async () => new Response("closed", { status: 401 }) }, "the command centre answered 401"],
    [{ centre: async () => new Response("asha@example.test +919876543210", { status: 500 }) }, "the command centre answered 500"],
    // An error status counts, even when the text below it reads like a good answer.
    [{ centre: async () => Response.json({ new: 0, known: 0, refused: [] }, { status: 500 }) }, "the command centre answered 500"],
    // 200, but not the command centre's answer: a sign-in page, somebody's plain text, another JSON, a text that stops halfway.
    [{ centre: async () => new Response("<!DOCTYPE html><p>Sign in as asha@example.test</p>") }, NOT_UNDERSTOOD],
    [{ centre: async () => new Response("asha@example.test +919876543210 is not allowed") }, NOT_UNDERSTOOD],
    [{ centre: async () => Response.json({ new: 1 }) }, NOT_UNDERSTOOD],
    [{ centre: async () => Response.json({ refused: [] }) }, NOT_UNDERSTOOD],
    [{ centre: async () => Response.json(null) }, NOT_UNDERSTOOD],
    [{ centre: async () => new Response(stops) }, NOT_UNDERSTOOD],
    [{ db: fakeDb(sample(), { failing: "payments" }) }, "reading payments failed (57014)"],
    [{ db: fakeDb(sample(), { failing: "messages" }) }, "reading messages failed (57014)"],
    // An error from elsewhere: its kind is logged, never its text.
    [{ openDb: () => { throw new Error("the server key is not set"); } }, "unexpected Error"],
    [{ openDb: () => ({ from() { throw new TypeError("connect ECONNREFUSED https://db.example.test/rest/v1/profiles?apikey=a-made-up-key"); } }) }, "unexpected TypeError"],
  ];
  for (const [how, why] of away) {
    const { answer, lines } = await run(t, CONFIG, how);
    assert.deepEqual(answer, { ok: false });
    assert.deepEqual(lines, [`[cron/centre-news] not told: ${why}`]);
  }
});

test("a command centre that is slow is given up after 10 seconds", async (t) => {
  const waits = [];
  t.mock.method(AbortSignal, "timeout", (ms) => { waits.push(ms); return AbortSignal.abort(); });
  // As the real fetch does: it rejects once its signal has fired, and would hang without one.
  const slow = (url, init) => new Promise((resolve, reject) => { if (init.signal.aborted) reject(init.signal.reason); });
  const { answer, lines } = await run(t, CONFIG, { centre: slow });
  assert.deepEqual(waits, [10_000]);
  assert.deepEqual(answer, { ok: false });
  assert.deepEqual(lines, ["[cron/centre-news] not told: the command centre did not answer"]);
});

test("more than 200 pieces go in several requests of at most 200, in order, and what is refused is counted", async () => {
  const news = Array.from({ length: 450 }, (_, i) => ({ id: `signed_up:u${i}`, kind: "signed_up", account: `u${i}`, at: "2026-12-01T10:00:00.000Z" }));
  const sent = [];
  const told = await tellCentre(CONFIG, news, {
    now: NOW,
    fetchImpl: async (url, init) => {
      const got = JSON.parse(init.body).news;
      sent.push(got);
      return sent.length === 2
        ? Response.json({ new: got.length - 1, known: 0, refused: [{ id: got[0].id, why: "invented" }] }, { status: 207 })
        : Response.json({ new: got.length, known: 0, refused: [] });
    },
  });
  assert.deepEqual(sent.map((got) => got.length), [200, 200, 50]);
  assert.deepEqual(sent.flat(), news);
  assert.deepEqual(told, { new: 449, refused: 1 });
});

test("a value with a forbidden character never reaches the command centre as it is", async (t) => {
  const SAFE = /^[\w .:/+-]+$/;
  const LIMITS = { id: 120, account: 80, why: 80, payment: 80, subscription: 80, plan: 40 };
  const tables = sample();
  for (const table of Object.values(tables)) {
    for (const row of table) for (const column of ["id", "user_id"]) if (row[column] === "u-asha") row[column] = "u-ásha#1";
  }
  tables.profiles[0].email = "asha+news@example.test";
  tables.payments[0].payment_id = 'pay_<1>"\n;';
  tables.payments[0].subscription_id = "sub_A,(é)";
  tables.profiles[1].id = "u".repeat(200);
  tables.user_plans[4].razorpay_subscription_id = "sub F\t$";

  const { news, answer } = await run(t, CONFIG, { db: fakeDb(tables) });
  assert.equal(answer.pieces, 13);
  for (const piece of news) {
    for (const [name, max] of Object.entries(LIMITS)) {
      if (name in piece) assert.ok(SAFE.test(piece[name]) && piece[name].trim() && piece[name].length <= max, `${name}: ${piece[name]}`);
    }
  }
  const paid = news.find((n) => n.kind === "paid" && n.plan === "pro" && n.at === "2026-12-03T08:00:00.000Z");
  assert.deepEqual(
    [paid.id, paid.account, paid.payment, paid.subscription],
    ["paid:pay__1____", "u-_sha_1", "pay__1____", "sub_A____"],
  );
  assert.equal(news.find((n) => n.kind === "left" && n.account === "u-farid").id, "left:sub F__");
  assert.equal(news.find((n) => n.account === "u-_sha_1" && n.kind === "signed_up").email, "asha+news@example.test");
});

test("who ends a paid subscription has left once the period paid for is over; who is still in it, never paid, or has no subscription, has not", () => {
  const profile = { id: "u-a", email: "", created_at: "2026-11-01T10:00:00+00:00" };
  const paid = [{ payment_id: "pay_1", subscription_id: "sub_1", amount: 29900, created_at: "2026-11-03T08:00:00+00:00" }];
  const kinds = (plan, payments = paid) => newsOf({
    profile, payments,
    plan: { razorpay_subscription_id: "sub_1", pro_expires_at: "2026-12-03T08:00:00+00:00", updated_at: "2026-12-07T02:00:00+00:00", ...plan },
  }, PRICES, NOW).map((n) => n.kind);

  for (const status of ["cancelled", "expired", "completed"]) assert.deepEqual(kinds({ subscription_status: status }), ["signed_up", "paid", "left"], status);
  for (const status of ["active", "halted", "inactive", "trial"]) assert.deepEqual(kinds({ subscription_status: status }), ["signed_up", "paid"], status);
  assert.deepEqual(kinds({ subscription_status: "expired" }, []), ["signed_up"]);
  assert.deepEqual(kinds({ subscription_status: "expired", razorpay_subscription_id: null }), ["signed_up", "paid"]);
});

test("an ended word on the row is not leaving while the period paid for runs: an account that went from Pro to Team", () => {
  // The webhook wrote the end of the earlier Pro subscription onto the row that now holds the Team one.
  const ids = (plan) => newsOf({
    profile: { id: "u-a", created_at: "2026-11-01T10:00:00+00:00" },
    payments: [
      { payment_id: "pay_pro", subscription_id: "sub_pro", amount: 29900, created_at: "2026-11-20T08:00:00+00:00" },
      { payment_id: "pay_team", subscription_id: "sub_team", amount: 99900, created_at: "2026-12-28T08:00:00+00:00" },
    ],
    plan: { razorpay_subscription_id: "sub_team", updated_at: "2026-12-29T09:00:00+00:00", ...plan },
  }, PRICES, NOW).map((n) => n.id);

  for (const status of ["cancelled", "completed", "expired"]) {
    assert.deepEqual(ids({ subscription_status: status, pro_expires_at: "2027-01-28T08:00:00+00:00" }), ["signed_up:u-a", "paid:pay_pro", "paid:pay_team"], status);
  }
  // A late renewal is given the days the daily check gives it, and not a second less.
  const over = (since) => ids({ subscription_status: "cancelled", pro_expires_at: new Date(NOW - since).toISOString() }).includes("left:sub_team");
  assert.equal(over(MARGIN_DAYS * DAY - 1000), false);
  assert.equal(over(MARGIN_DAYS * DAY + 1000), true);
});

test("the time of leaving is the end of the period paid for; without one, the last write of the row, or else the time of the run", () => {
  const leftAt = (plan) => newsOf({
    profile: { id: "u-a", created_at: "2026-11-01T10:00:00+00:00" },
    payments: [{ payment_id: "pay_1", subscription_id: "sub_1", amount: 29900, created_at: "2026-11-10T00:00:00+00:00" }],
    plan: { razorpay_subscription_id: "sub_1", subscription_status: "cancelled", ...plan },
  }, PRICES, NOW).at(-1).at;

  // Cancelled in the middle of the month: the same time whether the row was last written at the click or by the daily check.
  assert.equal(leftAt({ updated_at: "2026-11-20T07:30:00+00:00", pro_expires_at: "2026-12-10T00:00:00+00:00" }), "2026-12-10T00:00:00.000Z");
  assert.equal(leftAt({ updated_at: "2026-12-14T02:00:00+00:00", pro_expires_at: "2026-12-10T00:00:00+00:00" }), "2026-12-10T00:00:00.000Z");
  assert.equal(leftAt({ updated_at: "2026-12-14T02:00:00+00:00", pro_expires_at: null }), "2026-12-14T02:00:00.000Z");
  assert.equal(leftAt({ updated_at: null, pro_expires_at: null }), "2026-12-30T12:00:00.000Z");
});

test("a sign-up time the database does not hold is told as the time of the run, not as 1970", () => {
  assert.equal(newsOf({ profile: { id: "u-a", created_at: null } }, PRICES, NOW)[0].at, "2026-12-30T12:00:00.000Z");
});

test("where an account came from goes along with signed_up as first_touch, and only when it is a word of the list", async (t) => {
  const tables = sample();
  tables.profiles[0].signup_source = "instagram";
  tables.profiles[1].signup_source = null;
  // The check in the database would not let this in; if it ever stood there, it would not be told.
  tables.profiles[2].signup_source = "tiktok";

  const { news, reads } = await run(t, CONFIG, { db: fakeDb(tables) });
  assert.deepEqual(news, EXPECTED.map((piece) => (piece.id === "signed_up:u-asha" ? { ...piece, first_touch: "instagram" } : piece)));
  assert.equal(reads.find((q) => q.table === "profiles").columns, "id, email, created_at, signup_source");
});

test("an account younger than 10 minutes without a word is left out with all its news, and the next run tells it", async (t) => {
  const MINUTE = 60 * 1000;
  const young = () => {
    const tables = sample();
    tables.profiles.push({ id: "u-hema", email: "hema@example.test", full_name: "Hema Sample", created_at: new Date(NOW - 9 * MINUTE).toISOString() });
    tables.payments.push({ user_id: "u-hema", payment_id: "pay_H1", subscription_id: null, amount: 29900, status: "captured", created_at: new Date(NOW - 2 * MINUTE).toISOString() });
    tables.messages.push({ user_id: "u-hema", role: "user", message: "A question about the private notes", created_at: new Date(NOW - 5 * MINUTE).toISOString() });
    return tables;
  };
  const ofHema = (news) => news.filter((piece) => piece.account === "u-hema").map((piece) => piece.id);

  // Nine minutes old, no word yet: nothing of it is told, and its messages are not even read.
  const early = await run(t, CONFIG, { db: fakeDb(young()) });
  assert.deepEqual(early.news, EXPECTED);
  assert.ok(!early.reads.some((q) => q.filters.user_id === "u-hema"));

  // Ten minutes old: told, whether the word has come or not.
  const due = await run(t, CONFIG, { db: fakeDb(young()), now: NOW + MINUTE });
  assert.deepEqual(ofHema(due.news), ["signed_up:u-hema", "works:u-hema", "paid:pay_H1"]);
  assert.ok(!("first_touch" in due.news.find((piece) => piece.id === "signed_up:u-hema")));

  // The word is there: told at once, with the word on the very first telling.
  const tables = young();
  tables.profiles.at(-1).signup_source = "google";
  const atOnce = await run(t, CONFIG, { db: fakeDb(tables) });
  assert.deepEqual(ofHema(atOnce.news), ["signed_up:u-hema", "works:u-hema", "paid:pay_H1"]);
  assert.equal(atOnce.news.find((piece) => piece.id === "signed_up:u-hema").first_touch, "google");
  assert.deepEqual(atOnce.news.filter((piece) => piece.account !== "u-hema"), EXPECTED);
});
