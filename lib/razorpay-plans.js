/**
 * lib/razorpay-plans.js
 *
 * Single source of truth for all Razorpay plan definitions.
 * Imported by create-subscription, verify-subscription, and the webhook
 * so they all agree on which plan_id maps to which tier and amount.
 */

export const PLANS = {
  pro: {
    envKey:      "RAZORPAY_PLAN_ID",
    name:        "Intellixy Pro",
    amount:      29900,   // ₹299 in paise
    currency:    "INR",
    description: "Unlimited PDFs + questions",
  },
  team: {
    envKey:      "RAZORPAY_TEAM_PLAN_ID",
    name:        "Intellixy Team",
    amount:      99900,   // ₹999 in paise
    currency:    "INR",
    description: "Team workspace + unlimited everything",
  },
};

/**
 * Given a Razorpay plan_id string, return the tier ("pro" | "team") it maps to.
 * Checks env vars at call time so values are always current.
 * Falls back to "pro" — existing Pro subscribers are never misclassified.
 */
export function resolveTierFromPlanId(planId) {
  if (!planId) return "pro";
  const teamPlanId = process.env.RAZORPAY_TEAM_PLAN_ID;
  if (teamPlanId && planId === teamPlanId) return "team";
  return "pro";
}

/**
 * Which tier a Razorpay subscription is for.
 * The plan_id check only works while RAZORPAY_TEAM_PLAN_ID is set. Without it,
 * read notes.tier: create-subscription writes it on the server together with
 * the plan it picks, so the two always agree.
 */
export function resolveTier(subscription) {
  if (resolveTierFromPlanId(subscription?.plan_id) === "team") return "team";
  return subscription?.notes?.tier === "team" ? "team" : "pro";
}

/**
 * Days the daily job waits after a paid period ends before it ends a plan that
 * is still marked active. Razorpay retries a failed renewal over a few days;
 * without this a customer whose renewal is merely late would be cut off.
 */
export const RENEWAL_MARGIN_DAYS = 3;

/**
 * When the period paid for by the subscription's latest charge ends.
 * Read from Razorpay's own period end (current_end), so the browser check and
 * the webhook store the same date, in any order and however often they run.
 */
export function paidUntil(subscription, now = Date.now()) {
  const periodEnd = subscription?.current_end ? subscription.current_end * 1000 : 0;
  const end = periodEnd > now ? periodEnd : now + 30 * 24 * 60 * 60 * 1000;
  return new Date(end).toISOString();
}
