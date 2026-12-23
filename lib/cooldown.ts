/**
 * lib/cooldown.ts
 *
 * Prevents sending the same notification type to the same user
 * more than once within a cooldown window.
 *
 * Uses the notification_log table as the source of truth —
 * no in-memory state, works across serverless invocations.
 */

import { getAdminClient } from "@/lib/admin-client";

export type Channel   = "email" | "whatsapp" | "push";
export type EventType =
  | "welcome"
  | "onboarding_reminder"
  | "activation_nudge"
  | "inactive_reminder"
  | "limit_reached"
  | "payment_success"
  | "followup_48h"
  | "expiry_warning";

/** Default cooldown windows per event type (in hours). */
const COOLDOWN_HOURS: Record<EventType, number> = {
  welcome:              0,    // send once only — enforced by "sent ever" check
  onboarding_reminder:  24,
  activation_nudge:     24,
  inactive_reminder:    24,
  limit_reached:        12,
  payment_success:      0,    // always send
  followup_48h:         72,
  expiry_warning:       48,
};

/**
 * Lifetime cap per user, per channel, for the nudging reminders, so nobody
 * is reminded for ever. Every row in notification_log counts, including rows
 * written before sends were logged honestly, so long-standing users are not
 * mailed when email is first switched on.
 */
const MAX_SENDS: Partial<Record<EventType, number>> = {
  onboarding_reminder: 3,
  activation_nudge:    3,
  inactive_reminder:   3,
  limit_reached:       3,
};

/**
 * Returns true if the message is within cooldown (should NOT be sent).
 * Returns false if it's safe to send.
 */
export async function isOnCooldown(
  userId:    string,
  channel:   Channel,
  eventType: EventType
): Promise<boolean> {
  const hours = COOLDOWN_HOURS[eventType];

  // 0 = send every time (payment_success) except "welcome" which uses sent-ever logic
  if (eventType === "welcome") {
    const { count } = await getAdminClient()
      .from("notification_log")
      .select("id", { count: "exact", head: true })
      .eq("user_id",    userId)
      .eq("channel",    channel)
      .eq("event_type", eventType);
    return (count ?? 0) > 0;   // true = already sent once, skip
  }

  const maxSends = MAX_SENDS[eventType];
  if (maxSends !== undefined) {
    const { count } = await getAdminClient()
      .from("notification_log")
      .select("id", { count: "exact", head: true })
      .eq("user_id",    userId)
      .eq("channel",    channel)
      .eq("event_type", eventType);
    if ((count ?? 0) >= maxSends) return true;   // cap reached, never send again
  }

  if (hours === 0) return false;

  const since = new Date(Date.now() - hours * 3600 * 1000).toISOString();
  const { count } = await getAdminClient()
    .from("notification_log")
    .select("id", { count: "exact", head: true })
    .eq("user_id",    userId)
    .eq("channel",    channel)
    .eq("event_type", eventType)
    .gte("sent_at",   since);

  return (count ?? 0) > 0;
}

/** Record a sent notification so future cooldown checks work. */
export async function recordSent(
  userId:    string,
  channel:   Channel,
  eventType: EventType,
  meta?:     Record<string, unknown>
): Promise<void> {
  const { error } = await getAdminClient().from("notification_log").insert({
    user_id:    userId,
    channel,
    event_type: eventType,
    meta:       meta ?? null,
  });
  if (error) console.warn("[cooldown] recordSent failed:", error.message);
}

/**
 * Convenience: check cooldown, call sender, then record.
 * A sender that returns false did not send (no API key, provider error,
 * nobody subscribed): nothing is recorded, so the log only holds real sends.
 * Returns true if the message was sent.
 */
export async function sendIfNotOnCooldown(
  userId:    string,
  channel:   Channel,
  eventType: EventType,
  sender:    () => Promise<boolean | void>,
  meta?:     Record<string, unknown>
): Promise<boolean> {
  if (await isOnCooldown(userId, channel, eventType)) return false;
  if ((await sender()) === false) return false;
  await recordSent(userId, channel, eventType, meta);
  return true;
}
