import { getAdminClient } from "@/lib/admin-client";
import { TEAM_SEATS } from "@/lib/team-seats";

const DEFAULT_PLAN = {
  plan: "free",
  pro_expires_at: null,
  grace_until: null,
  subscription_status: "inactive",
  is_trial: false,
  trial_start: null,
  trial_end: null,
  razorpay_subscription_id: null,
};

const USER_PLAN_SELECT =
  "plan, pro_expires_at, grace_until, subscription_status, is_trial, trial_start, trial_end, razorpay_subscription_id";

export async function getUserPlan(userId) {
  try {
    const { data, error } = await getAdminClient()
      .from("user_plans")
      .select(USER_PLAN_SELECT)
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      console.error("[user-plan] getUserPlan DB error for", userId, ":", error.message);
      return DEFAULT_PLAN;
    }

    if (data) return data;

    // No row — trigger should have created one at signup, but didn't (legacy user,
    // trigger not yet deployed, or test environment). Provision now so subsequent
    // calls don't keep returning DEFAULT_PLAN incorrectly.
    console.warn("[user-plan] No user_plans row for", userId, "— auto-provisioning free plan");

    const { data: newRow, error: upsertErr } = await getAdminClient()
      .from("user_plans")
      .upsert(
        { user_id: userId, plan: "free", subscription_status: "inactive", updated_at: new Date().toISOString() },
        { onConflict: "user_id" }
      )
      .select(USER_PLAN_SELECT)
      .single();

    if (upsertErr) {
      console.error("[user-plan] auto-provision failed for", userId, ":", upsertErr.message);
      return DEFAULT_PLAN;
    }

    return newRow || DEFAULT_PLAN;
  } catch (err) {
    console.error("[user-plan] getUserPlan threw for", userId, ":", err.message);
    return DEFAULT_PLAN;
  }
}

/**
 * Returns true if the user currently has an active Pro subscription.
 *
 * Three independent signals — any one grants Pro:
 *  1. subscription_status === "active"  — DB says subscription is live.
 *     Set by verify-payment; cleared to "expired" by cron / "cancelled" by webhook.
 *     Protects against missed webhook renewals where pro_expires_at lags behind.
 *  2. pro_expires_at > now              — paid period explicitly running.
 *  3. grace_until > now                 — payment failed, 3-day grace window.
 *
 * plan must be "pro" for any of the above to matter.
 */
export async function isProActive(userId) {
  try {
    const data = await getUserPlan(userId);
    if (planRowActive(data)) return true;
    // Not paying themselves: a member of a workspace on the Team plan is covered by its owner.
    return !!(await getTeamCover(userId));
  } catch {
    return false;
  }
}

/** The three signals above, for one user_plans row. */
export function planRowActive(data) {
  if (!data) return false;
  if (data.plan !== "pro" && data.plan !== "team" && data.plan !== "premium") return false;

  const now = new Date();
  if (data.subscription_status === "active" || data.subscription_status === "trial") return true;
  if (data.pro_expires_at && new Date(data.pro_expires_at) > now) return true;
  if (data.grace_until    && new Date(data.grace_until)    > now) return true;
  return false;
}

/**
 * True when this workspace is the one its owner's Team plan covers.
 *
 * A Team plan covers one workspace: the owner's oldest. Making more workspaces
 * does not add seats.
 */
export async function isTeamWorkspace(workspace) {
  try {
    const db = getAdminClient();
    const { data: ownerPlan } = await db
      .from("user_plans")
      .select("plan, pro_expires_at, grace_until, subscription_status")
      .eq("user_id", workspace.owner_id)
      .maybeSingle();
    if (ownerPlan?.plan !== "team" || !planRowActive(ownerPlan)) return false;

    const { data: oldest } = await db
      .from("workspaces")
      .select("id")
      .eq("owner_id", workspace.owner_id)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(1)
      .maybeSingle();
    return oldest?.id === workspace.id;
  } catch (err) {
    console.error("[user-plan] isTeamWorkspace threw:", err.message);
    return false;
  }
}

/**
 * The Team plan that covers this user as a member, or null.
 *
 * Covered: the owner (through their own plan) and the first TEAM_SEATS - 1
 * other people who joined the owner's Team workspace. Membership rows are only
 * written by the server or by that workspace's own admins, and the count is
 * capped here as well, so one plan never covers more than TEAM_SEATS people.
 *
 * Returns { workspaceId, workspaceName } or null. Never throws: on a database
 * error the user is treated as not covered.
 */
export async function getTeamCover(userId) {
  try {
    const db = getAdminClient();
    const { data: memberships, error } = await db
      .from("workspace_members")
      .select("workspace_id")
      .eq("user_id", userId);
    if (error) throw error;
    if (!memberships || memberships.length === 0) return null;

    const { data: workspaces, error: wsError } = await db
      .from("workspaces")
      .select("id, name, owner_id")
      .in("id", memberships.map((m) => m.workspace_id));
    if (wsError) throw wsError;

    for (const ws of workspaces || []) {
      if (ws.owner_id === userId) continue; // the owner's own plan decides for the owner
      if (!(await isTeamWorkspace(ws))) continue;

      const { data: seats, error: seatError } = await db
        .from("workspace_members")
        .select("user_id")
        .eq("workspace_id", ws.id)
        .neq("user_id", ws.owner_id)
        .order("joined_at", { ascending: true })
        .order("id", { ascending: true })
        .limit(TEAM_SEATS - 1);
      if (seatError) throw seatError;
      if ((seats || []).some((m) => m.user_id === userId)) {
        return { workspaceId: ws.id, workspaceName: ws.name };
      }
    }
    return null;
  } catch (err) {
    console.error("[user-plan] getTeamCover failed for", userId, ":", err.message);
    return null;
  }
}

export async function isPremiumActive(userId) {
  try {
    const data = await getUserPlan(userId);
    if (data.plan !== "premium") return false;
    const now = new Date();
    if (data.subscription_status === "active") return true;
    if (data.pro_expires_at && new Date(data.pro_expires_at) > now) return true;
    return false;
  } catch {
    return false;
  }
}

export async function upsertUserPlan(userId, fields) {
  try {
    const { error } = await getAdminClient().from("user_plans").upsert(
      { user_id: userId, updated_at: new Date().toISOString(), ...fields },
      { onConflict: "user_id" }
    );
    if (error) console.warn("[user-plan] upsertUserPlan error:", error.message);
  } catch (err) {
    console.warn("[user-plan] upsertUserPlan threw:", err.message);
  }
}

export async function getUserIdByRazorpaySubscription(subscriptionId) {
  try {
    const { data, error } = await getAdminClient()
      .from("user_plans")
      .select("user_id")
      .eq("razorpay_subscription_id", subscriptionId)
      .maybeSingle();

    if (error) {
      console.warn("[user-plan] getUserIdByRazorpaySubscription error:", error.message);
      return null;
    }
    return data?.user_id || null;
  } catch (err) {
    console.warn("[user-plan] getUserIdByRazorpaySubscription threw:", err.message);
    return null;
  }
}
