import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server-client";
import { getAdminClient } from "@/lib/admin-client";
import { getWorkspaceMember, logAudit } from "@/lib/workspace";
import { isTeamWorkspace } from "@/lib/user-plan";

/** The signed-in user and their member row in this workspace, or an error response. */
async function memberOf(params) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };

  const { id } = await params;
  const member = await getWorkspaceMember(id, user.id);
  if (!member) return { error: NextResponse.json({ error: "Not a workspace member" }, { status: 403 }) };
  return { user, member, workspaceId: id };
}

/* GET → the documents shared with this workspace (members only) */
export async function GET(_req, { params }) {
  try {
    const ctx = await memberOf(params);
    if (ctx.error) return ctx.error;

    const { data, error } = await getAdminClient()
      .from("documents")
      .select("id, file_name, file_url, created_at, user_id")
      .eq("shared_with_workspace_id", ctx.workspaceId)
      .order("created_at", { ascending: false });
    if (error) throw error;

    return NextResponse.json(
      (data || []).map((d) => ({ ...d, mine: d.user_id === ctx.user.id }))
    );
  } catch (err) {
    console.error("[workspace documents GET]", err.message);
    return NextResponse.json({ error: "Failed to load shared documents" }, { status: 500 });
  }
}

/* POST { documentId } → share one of your own documents with this workspace */
export async function POST(req, { params }) {
  try {
    const ctx = await memberOf(params);
    if (ctx.error) return ctx.error;

    const { documentId } = await req.json().catch(() => ({}));
    if (!documentId) return NextResponse.json({ error: "documentId required" }, { status: 400 });

    const db = getAdminClient();
    const { data: workspace } = await db
      .from("workspaces")
      .select("id, owner_id")
      .eq("id", ctx.workspaceId)
      .maybeSingle();
    if (!workspace || !(await isTeamWorkspace(workspace))) {
      return NextResponse.json({ error: "Shared documents need the Team plan." }, { status: 403 });
    }

    // Only your own document: nobody can share a file that someone else uploaded.
    const { data: doc } = await db
      .from("documents")
      .select("id, file_name, file_url, created_at, user_id")
      .eq("id", documentId)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 });

    const { error } = await db
      .from("documents")
      .update({ shared_with_workspace_id: ctx.workspaceId })
      .eq("id", doc.id)
      .eq("user_id", ctx.user.id);
    if (error) throw error;

    logAudit(ctx.workspaceId, ctx.user.id, "document_shared", doc.id, { name: doc.file_name });
    return NextResponse.json({ ...doc, mine: true }, { status: 201 });
  } catch (err) {
    console.error("[workspace documents POST]", err.message);
    return NextResponse.json({ error: "Failed to share the document" }, { status: 500 });
  }
}

/* DELETE ?documentId= → stop sharing (the person who shared it, or an owner/admin) */
export async function DELETE(req, { params }) {
  try {
    const ctx = await memberOf(params);
    if (ctx.error) return ctx.error;

    const documentId = new URL(req.url).searchParams.get("documentId");
    if (!documentId) return NextResponse.json({ error: "documentId required" }, { status: 400 });

    const db = getAdminClient();
    const { data: doc } = await db
      .from("documents")
      .select("id, file_name, user_id")
      .eq("id", documentId)
      .eq("shared_with_workspace_id", ctx.workspaceId)
      .maybeSingle();
    if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 });

    const canManage = ctx.member.role === "owner" || ctx.member.role === "admin";
    if (doc.user_id !== ctx.user.id && !canManage) {
      return NextResponse.json({ error: "Only the person who shared it or an admin can stop sharing." }, { status: 403 });
    }

    const { error } = await db
      .from("documents")
      .update({ shared_with_workspace_id: null })
      .eq("id", doc.id)
      .eq("shared_with_workspace_id", ctx.workspaceId);
    if (error) throw error;

    logAudit(ctx.workspaceId, ctx.user.id, "document_unshared", doc.id, { name: doc.file_name });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[workspace documents DELETE]", err.message);
    return NextResponse.json({ error: "Failed to stop sharing" }, { status: 500 });
  }
}
