/**
 * Tells the owner's own command centre what happened to each account: it
 * signed up, it got its first answer, it paid, it left.
 *
 * Off unless CENTRE_URL and CENTRE_NEWS_KEY are both set. Everything is told
 * again every hour. The command centre knows each piece by its id and counts
 * it once, so an hour in which it was away loses nothing.
 *
 * The account's email and phone number go along with "signed_up" only, so that
 * the command centre can find the lead this account came from. It scrambles
 * them on arrival and does not keep them. No names, no documents and no
 * messages are sent. When the account has one, the one word that says where it
 * came from (lib/signup-source.mjs) goes along with "signed_up" as first_touch.
 *
 * This file imports nothing from the app but the word list of
 * lib/signup-source.mjs, which imports nothing itself, so the timer route
 * loads it and so does `node --test test/centre-news.test.mjs`.
 */
import crypto from "crypto";
import { WORDS } from "./signup-source.mjs";

const AT_ONCE = 200;
const TIMEOUT_MS = 10_000;
const PAGE = 1000;
const ASKED_AT_ONCE = 20;

/** The words the payment code writes into user_plans.subscription_status when a subscription is over. */
const ENDED = ["cancelled", "expired", "completed"];

/**
 * How long after a paid period the daily check waits before it ends the plan,
 * because Razorpay retries a late renewal: RENEWAL_MARGIN_DAYS of lib/razorpay-plans.js.
 */
const RENEWAL_MARGIN_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * How long a new account's news waits for the word that says where the
 * account came from. The word is saved a moment after the account's row is
 * made (app/api/signup-source/route.js), and the command centre keeps it only
 * from the first piece it ever gets about an account.
 */
const WORD_WAIT_MS = 10 * 60 * 1000;

/** An error whose words were written in this file. Only such words reach the log. */
class NotTold extends Error {}

/** The texts the command centre checks letter by letter, and how long each may be. */
const TEXTS = { id: 120, account: 80, why: 80, payment: 80, subscription: 80, plan: 40 };

export const centreConfigured = (config) => Boolean(config?.CENTRE_URL && config?.CENTRE_NEWS_KEY);

/**
 * What the command centre should know about one account.
 * `payments` are the account's captured rows of the payments table, `prices`
 * is PLANS of lib/razorpay-plans.js: the payments table has no plan column,
 * but verify-subscription writes the plan's own price as the amount.
 */
export function newsOf({ profile, plan, firstQuestionAt, payments = [] }, prices = {}, now = Date.now()) {
  const account = String(profile.id);
  const iso = (time) => new Date(time ?? now).toISOString();
  const contact = { ...(profile.email ? { email: profile.email } : {}), ...(plan?.phone ? { phone: plan.phone } : {}) };
  // Where the account came from goes along only when it is a word of the list.
  const cameFrom = WORDS.includes(profile.signup_source) ? { first_touch: profile.signup_source } : {};
  const news = [{ id: `signed_up:${account}`, kind: "signed_up", account, at: iso(profile.created_at), ...contact, ...cameFrom }];
  if (firstQuestionAt) news.push({ id: `works:${account}`, kind: "works", account, at: iso(firstQuestionAt) });

  for (const paid of payments) {
    const tier = Object.keys(prices).find((name) => prices[name].amount === paid.amount);
    news.push({
      id: `paid:${paid.payment_id}`, kind: "paid", account, at: iso(paid.created_at),
      payment: paid.payment_id, amount_paise: paid.amount,
      // Only money that comes again each month names its subscription.
      ...(paid.subscription_id ? { subscription: paid.subscription_id, every: "month" } : {}),
      ...(tier ? { plan: tier } : {}),
    });
  }
  // The status word alone does not say that this subscription is over. The
  // webhook also writes it onto this row when an earlier subscription of the
  // account ends (Pro, after the change to Team), and "cancelled" is written
  // at the customer's click, while the paid month still runs. So the period
  // paid for has to be over as well, by the days a late renewal is given.
  const over = !plan?.pro_expires_at || Date.parse(plan.pro_expires_at) + RENEWAL_MARGIN_MS < now;
  if (payments.length && plan?.razorpay_subscription_id && ENDED.includes(plan.subscription_status) && over) {
    news.push({
      id: `left:${plan.razorpay_subscription_id}`, kind: "left", account,
      at: iso(plan.pro_expires_at ?? plan.updated_at), why: plan.subscription_status,
    });
  }
  return news;
}

/**
 * True while nothing at all is told about an account: it is younger than 10
 * minutes and has no word yet. The next run tells it, with or without the word.
 */
export const waitsForWord = (profile, now = Date.now()) =>
  !WORDS.includes(profile.signup_source) && now - Date.parse(profile.created_at) < WORD_WAIT_MS;

/** Every row of one small table. The database hands out a limited number of rows at a time. */
async function rowsOf(db, table, columns, order, only = (query) => query) {
  const rows = [];
  for (;;) {
    const { data, error } = await only(db.from(table).select(columns)).order(order).range(rows.length, rows.length + PAGE - 1);
    if (error) throw new NotTold(`reading ${table} failed (${error.code || "no code"})`);
    if (!data.length) return rows;
    rows.push(...data);
  }
}

/** When each account first got an answer to a question. One row an account is read, never the whole table. */
async function firstQuestions(db, accounts) {
  const first = new Map();
  for (let i = 0; i < accounts.length; i += ASKED_AT_ONCE) {
    await Promise.all(accounts.slice(i, i + ASKED_AT_ONCE).map(async (account) => {
      const { data, error } = await db.from("messages").select("created_at")
        .eq("user_id", account).eq("role", "user").order("created_at", { ascending: true }).limit(1);
      if (error) throw new NotTold(`reading messages failed (${error.code || "no code"})`);
      if (data.length) first.set(account, data[0].created_at);
    }));
  }
  return first;
}

/** Reads the news of every account. `db` is the Supabase client with the server key. */
export async function readNews(db, prices, now = Date.now()) {
  const [accounts, plans, payments] = await Promise.all([
    rowsOf(db, "profiles", "id, email, created_at, signup_source", "id"),
    rowsOf(db, "user_plans", "user_id, phone, razorpay_subscription_id, subscription_status, pro_expires_at, updated_at", "user_id"),
    rowsOf(db, "payments", "user_id, payment_id, subscription_id, amount, created_at", "payment_id", (query) => query.eq("status", "captured")),
  ]);
  const profiles = accounts.filter((profile) => !waitsForWord(profile, now));
  const planOf = new Map(plans.map((plan) => [plan.user_id, plan]));
  const paidBy = new Map();
  for (const paid of payments) paidBy.set(paid.user_id, [...(paidBy.get(paid.user_id) ?? []), paid]);
  const asked = await firstQuestions(db, profiles.map((profile) => profile.id));

  return profiles.flatMap((profile) => newsOf({
    profile, plan: planOf.get(profile.id), firstQuestionAt: asked.get(profile.id), payments: paidBy.get(profile.id),
  }, prices, now));
}

/** The command centre refuses a piece when one of its texts holds any other character: such a character goes out as "_". */
function safe(piece) {
  const out = { ...piece };
  for (const [name, max] of Object.entries(TEXTS)) {
    if (out[name] !== undefined) out[name] = String(out[name]).replace(/[^\w .:/+-]/g, "_").slice(0, max);
  }
  return out;
}

/** The header that proves the body comes from here. */
export const signatureOf = (key, t, body) => `t=${t},v1=${crypto.createHmac("sha256", key).update(`${t}.${body}`).digest("hex")}`;

/** Sends the news. Throws when the command centre does not take it; the message never holds the address or the key. */
export async function tellCentre(config, news, { fetchImpl = globalThis.fetch, now } = {}) {
  const told = { new: 0, refused: 0 };
  for (let i = 0; i < news.length; i += AT_ONCE) {
    const body = JSON.stringify({ source: "intellixy", news: news.slice(i, i + AT_ONCE).map(safe) });
    const t = Math.floor((now ?? Date.now()) / 1000);
    let res;
    try {
      res = await fetchImpl(`${config.CENTRE_URL}/api/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-centre-signature": signatureOf(config.CENTRE_NEWS_KEY, t, body) },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new NotTold("the command centre did not answer");
    }
    if (!res.ok) throw new NotTold(`the command centre answered ${res.status}`);
    const answer = await res.json().catch(() => null);
    if (!Number.isInteger(answer?.new) || !Array.isArray(answer?.refused)) throw new NotTold("the command centre's answer was not understood");
    told.new += answer.new;
    told.refused += answer.refused.length;
  }
  return told;
}

/**
 * The hourly run. It never throws: a database or a command centre that is
 * away ends in one log line. The answer and the log line hold counts only.
 * Of an error from elsewhere only the kind is logged, never its text: that
 * text can hold an address, a key or a piece of somebody's answer.
 */
export async function hourlyNews({ config, openDb, prices, fetchImpl, now }) {
  if (!centreConfigured(config)) {
    console.log("[cron/centre-news] off: CENTRE_URL and CENTRE_NEWS_KEY are not both set");
    return { ok: true, off: true };
  }
  try {
    const news = await readNews(openDb(), prices, now);
    const told = { pieces: news.length, ...(await tellCentre(config, news, { fetchImpl, now })) };
    console.log("[cron/centre-news] told:", JSON.stringify(told));
    return { ok: true, ...told };
  } catch (err) {
    console.error("[cron/centre-news] not told:", err instanceof NotTold ? err.message : `unexpected ${err?.name}`);
    return { ok: false };
  }
}
