import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server-client";
import { getAdminClient } from "@/lib/admin-client";
import { requireWorkspaceMember, addWorkspaceMember, logAudit } from "@/lib/workspace";
import { isTeamWorkspace } from "@/lib/user-plan";

/* GET → list all workspaces the authenticated user belongs to */
export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Read on the server for this signed-in user only. Read as the user, the
    // database's own rules hide a workspace from the people invited to it.
    const db = getAdminClient();
    const { data: memberships, error } = await db
      .from("workspace_members")
      .select("workspace_id, role, joined_at")
      .eq("user_id", user.id)
      .order("joined_at", { ascending: false });

    if (error) {
      console.error("[workspaces GET]", error.message);
      return NextResponse.json({ error: "Failed to load workspaces" }, { status: 500 });
    }
    if (!memberships || memberships.length === 0) return NextResponse.json([]);

    const { data: rows, error: wsError } = await db
      .from("workspaces")
      .select("id, name, owner_id, created_at")
      .in("id", memberships.map((m) => m.workspace_id));

    if (wsError) {
      console.error("[workspaces GET]", wsError.message);
      return NextResponse.json({ error: "Failed to load workspaces" }, { status: 500 });
    }

    const byId = Object.fromEntries((rows || []).map((w) => [w.id, w]));
    const workspaces = await Promise.all(
      memberships
        .filter((m) => byId[m.workspace_id])
        .map(async (m) => ({
          ...byId[m.workspace_id],
          role: m.role,
          joinedAt: m.joined_at,
          // The owner's Team plan covers this workspace, so its members have Pro
          teamActive: await isTeamWorkspace(byId[m.workspace_id]),
        }))
    );

    return NextResponse.json(workspaces);
  } catch (err) {
    console.error("[workspaces GET]", err.message);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/* POST  { name }  → create workspace; creator becomes owner */
export async function POST(req) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { name } = await req.json();
    if (!name?.trim()) return NextResponse.json({ error: "name required" }, { status: 400 });

    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

    const { data: workspace, error: wsErr } = await supabase
      .from("workspaces")
      .insert({ name: name.trim(), owner_id: user.id, slug: `${slug}-${Date.now().toString(36)}` })
      .select()
      .single();

    if (wsErr) {
      console.error("[workspaces POST]", wsErr.message);
      return NextResponse.json({ error: "Failed to create workspace" }, { status: 500 });
    }

    // Add the creator as owner. This goes through the server client: the
    // database only lets a workspace's existing admins add members, and a new
    // workspace has none yet, so the same insert made as the user is refused.
    try {
      await addWorkspaceMember(workspace.id, user.id, "owner");
    } catch (memberErr) {
      console.error("[workspaces POST] owner row", memberErr.message);
      await getAdminClient().from("workspaces").delete().eq("id", workspace.id);
      return NextResponse.json({ error: "Failed to create workspace" }, { status: 500 });
    }

    logAudit(workspace.id, user.id, "workspace_created");
    return NextResponse.json(
      { ...workspace, role: "owner", teamActive: await isTeamWorkspace(workspace) },
      { status: 201 }
    );
  } catch (err) {
    console.error("[workspaces POST]", err.message);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
