import { NextResponse } from "next/server";
import { getAdminClient } from "@/lib/admin-client";
import { PLANS } from "@/lib/razorpay-plans";
import { hourlyNews } from "@/lib/centre-news.mjs";

/**
 * GET /api/cron/centre-news
 *
 * Runs every hour at minute 7 (see vercel.json).
 * Tells the owner's command centre what happened to each account
 * (lib/centre-news.mjs):
 *
 *   signed_up  every row of profiles, with its email, the phone of user_plans and, when the
 *              account has one, the word that says where it came from (first_touch).
 *              An account younger than 10 minutes without that word waits, with all
 *              its news, for the next run.
 *   works      the account's first question that got an answer (messages, role "user")
 *   paid       every captured row of payments
 *   left       an account that paid, whose subscription is cancelled, expired or completed,
 *              and whose paid period ended more than three days ago
 *
 * Everything is told again at every run and the command centre counts each
 * piece once, so nothing is stored here and an hour that failed loses nothing.
 * A command centre that is away changes nothing in the product: one log line.
 * The answer and the log line hold counts only.
 *
 * Security: Vercel sends `Authorization: Bearer <CRON_SECRET>` automatically.
 * Env: CRON_SECRET
 *      CENTRE_URL       the command centre's address, without a slash at the end
 *      CENTRE_NEWS_KEY  the key the news is signed with; the command centre holds the same one
 * Off unless CENTRE_URL and CENTRE_NEWS_KEY are both set.
 */
export async function GET(request) {
  const authHeader = request.headers.get("authorization");
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const told = await hourlyNews({
    config:  { CENTRE_URL: process.env.CENTRE_URL, CENTRE_NEWS_KEY: process.env.CENTRE_NEWS_KEY },
    openDb:  getAdminClient,
    prices:  PLANS,
  });
  return NextResponse.json(told);
}
