import { getAdminClient } from "@/lib/admin-client";
import { isTeamWorkspace } from "@/lib/user-plan";

const DOC_COLS = "id, file_name, file_url, created_at, user_id, shared_with_workspace_id";

/** Is this user in the Team workspace the document is shared with? */
async function sharedWithUser(doc, userId) {
  if (!doc.shared_with_workspace_id) return false;
  const db = getAdminClient();
  const { data: member } = await db
    .from("workspace_members")
    .select("id")
    .eq("workspace_id", doc.shared_with_workspace_id)
    .eq("user_id", userId)
    .maybeSingle();
  if (!member) return false;

  const { data: workspace } = await db
    .from("workspaces")
    .select("id, owner_id")
    .eq("id", doc.shared_with_workspace_id)
    .maybeSingle();
  return !!workspace && (await isTeamWorkspace(workspace));
}

/**
 * The document, if this user may READ it: their own, or one shared with a
 * Team workspace they are in. Look it up by `id` or by `fileUrl`.
 *
 * Returns the row plus `shared` (true when it belongs to someone else), or
 * null. Never throws: on a database error nobody gets access.
 *
 * Reading only. Deleting a document, making a public link to it and choosing
 * who it is shared with stay with the person who uploaded it.
 */
export async function findReadableDocument(userId, { id, fileUrl } = {}) {
  if (!userId || (!id && !fileUrl)) return null;
  try {
    let query = getAdminClient().from("documents").select(DOC_COLS);
    query = id ? query.eq("id", id) : query.eq("file_url", fileUrl);
    const { data: rows, error } = await query.limit(5);
    if (error) throw error;

    const own = (rows || []).find((d) => d.user_id === userId);
    if (own) return { ...own, shared: false };

    for (const doc of rows || []) {
      if (await sharedWithUser(doc, userId)) return { ...doc, shared: true };
    }
    return null;
  } catch (err) {
    console.error("[document-access] lookup failed:", err.message);
    return null;
  }
}

/**
 * Where to download a readable document's PDF from. A shared file sits in its
 * owner's storage folder, which the reader's own session cannot open, so it is
 * fetched with the server key, and always from the address saved on the
 * document row, never from an address the caller sent.
 */
export function pdfSource(doc, supabase, requestedUrl) {
  return doc?.shared
    ? { storage: getAdminClient().storage, url: doc.file_url }
    : { storage: supabase.storage, url: requestedUrl };
}

/** The same check for a list of ids. Documents the user may not read are left out. */
export async function findReadableDocuments(userId, ids) {
  const docs = await Promise.all(
    [...new Set(ids || [])].map((id) => findReadableDocument(userId, { id }))
  );
  return docs.filter(Boolean);
}

/**
 * Other people's documents shared with the Team workspaces this user is in,
 * newest first. Each has `shared_with_me: true` and `workspace_name`.
 * Never throws: on an error the list is empty.
 */
export async function listDocumentsSharedWith(userId) {
  try {
    const db = getAdminClient();
    const { data: memberships, error } = await db
      .from("workspace_members")
      .select("workspace_id")
      .eq("user_id", userId);
    if (error) throw error;
    if (!memberships || memberships.length === 0) return [];

    const { data: workspaces, error: wsError } = await db
      .from("workspaces")
      .select("id, name, owner_id")
      .in("id", memberships.map((m) => m.workspace_id));
    if (wsError) throw wsError;

    const teams = [];
    for (const ws of workspaces || []) {
      if (await isTeamWorkspace(ws)) teams.push(ws);
    }
    if (teams.length === 0) return [];

    const { data: docs, error: docError } = await db
      .from("documents")
      .select(DOC_COLS)
      .in("shared_with_workspace_id", teams.map((w) => w.id))
      .neq("user_id", userId)
      .order("created_at", { ascending: false });
    if (docError) throw docError;

    const nameOf = Object.fromEntries(teams.map((w) => [w.id, w.name]));
    return (docs || []).map((d) => ({
      id: d.id,
      file_name: d.file_name,
      file_url: d.file_url,
      created_at: d.created_at,
      shared_with_me: true,
      workspace_name: nameOf[d.shared_with_workspace_id],
    }));
  } catch (err) {
    console.error("[document-access] shared list failed:", err.message);
    return [];
  }
}
