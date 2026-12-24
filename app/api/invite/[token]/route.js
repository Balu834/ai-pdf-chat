import { NextResponse } from "next/server";
import { getAdminClient } from "@/lib/admin-client";
import { createClient } from "@/lib/supabase-server-client";
import { addWorkspaceMember, getWorkspaceMember, isWorkspaceFull, logAudit } from "@/lib/workspace";
import { TEAM_SEATS } from "@/lib/team-seats";

/* GET → fetch invite metadata (public — no auth needed) */
export async function GET(req, { params }) {
  try {
    const { token } = await params;

    const { data: invite, error } = await getAdminClient()
      .from("workspace_invites")
      .select("id, role, email, workspace_id, expires_at, accepted_at")
      .eq("token", token)
      .maybeSingle();

    if (error || !invite) {
      return NextResponse.json({ error: "Invite not found" }, { status: 404 });
    }
    if (invite.accepted_at) {
      return NextResponse.json({ error: "Invite already accepted" }, { status: 410 });
    }
    if (new Date(invite.expires_at) < new Date()) {
      return NextResponse.json({ error: "Invite expired" }, { status: 410 });
    }

    const { data: workspace } = await getAdminClient()
      .from("workspaces")
      .select("name")
      .eq("id", invite.workspace_id)
      .maybeSingle();

    // Fetch inviter email
    const { data: inviterRow } = await getAdminClient()
      .from("workspace_invites")
      .select("invited_by")
      .eq("token", token)
      .maybeSingle();

    let inviterEmail = null;
    if (inviterRow?.invited_by) {
      const { data: { user: inviter } } = await getAdminClient().auth.admin.getUserById(inviterRow.invited_by);
      inviterEmail = inviter?.email || null;
    }

    return NextResponse.json({
      workspaceName: workspace?.name || "Unknown workspace",
      role: invite.role,
      inviterEmail,
      expiresAt: invite.expires_at,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

/* POST → accept invite (must be authenticated) */
export async function POST(req, { params }) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Must be logged in to accept invite" }, { status: 401 });

    const { token } = await params;

    const { data: invite, error } = await getAdminClient()
      .from("workspace_invites")
      .select("id, workspace_id, role, email, expires_at, accepted_at")
      .eq("token", token)
      .maybeSingle();

    if (error || !invite) return NextResponse.json({ error: "Invite not found" }, { status: 404 });
    if (invite.accepted_at) return NextResponse.json({ error: "Invite already accepted" }, { status: 410 });
    if (new Date(invite.expires_at) < new Date()) return NextResponse.json({ error: "Invite expired" }, { status: 410 });

    // If invite is email-specific, enforce match
    if (invite.email && invite.email.toLowerCase() !== user.email?.toLowerCase()) {
      return NextResponse.json({ error: "This invite was sent to a different email address" }, { status: 403 });
    }

    // Check if already a member
    const existing = await getWorkspaceMember(invite.workspace_id, user.id);
    if (existing) {
      return NextResponse.json({ workspaceId: invite.workspace_id, alreadyMember: true });
    }

    if (await isWorkspaceFull(invite.workspace_id)) {
      return NextResponse.json(
        { error: `This workspace is full. It holds up to ${TEAM_SEATS} people. Ask the owner to free a place.` },
        { status: 409 }
      );
    }

    // Add member
    await addWorkspaceMember(invite.workspace_id, user.id, invite.role);

    // Mark invite accepted
    await getAdminClient()
      .from("workspace_invites")
      .update({ accepted_at: new Date().toISOString() })
      .eq("id", invite.id);

    logAudit(invite.workspace_id, user.id, "invite_accepted", user.id, { role: invite.role });
    return NextResponse.json({ workspaceId: invite.workspace_id, role: invite.role });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
