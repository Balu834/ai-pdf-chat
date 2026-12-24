import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/lib/supabase-server-client";
import { getAdminClient } from "@/lib/admin-client";

// Messages a signed-out visitor can read. The rest stay on the server.
const PREVIEW_LIMIT = 8;

// Public anon client: finds the share only if it is public (RLS)
const anon = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

export async function GET(request, { params }) {
  try {
    const { id } = await params;

    // Fetch share metadata
    const { data: share, error: shareError } = await anon
      .from("shared_chats")
      .select("id, title, is_public, document_id, chat_session_id, user_id, created_at, view_count")
      .eq("id", id)
      .eq("is_public", true)
      .maybeSingle();

    if (shareError || !share) {
      return NextResponse.json({ error: "Share link not found or has been revoked" }, { status: 404 });
    }

    // Increment view_count best-effort
    getAdminClient().from("shared_chats").update({ view_count: (share.view_count || 0) + 1 }).eq("id", id).then(() => {});

    // Messages are private to their owner in the database, so they cannot be read
    // as a signed-out visitor. The share was checked as public just above, so the
    // server reads that one chat itself: only the sharer's own messages, and
    // session-scoped if chat_session_id is set.
    let msgQuery = getAdminClient().from("messages").select("role, message, created_at")
      .eq("user_id", share.user_id).order("created_at", { ascending: true }).limit(200);

    if (share.chat_session_id) {
      msgQuery = msgQuery.eq("chat_session_id", share.chat_session_id);
    } else {
      msgQuery = msgQuery.eq("document_id", share.document_id);
    }

    const { data: messages, error: msgError } = await msgQuery;
    if (msgError) console.error("[api/share/[id]] messages", msgError.message);
    const all = messages || [];

    // A signed-in visitor reads the whole chat. Anyone else gets the first few
    // messages and a count of the rest.
    let signedIn = false;
    try {
      const supabase = await createServerClient();
      const { data: { user } } = await supabase.auth.getUser();
      signedIn = !!user;
    } catch { /* treated as signed out */ }
    const visible = signedIn ? all : all.slice(0, PREVIEW_LIMIT);

    return NextResponse.json({
      share: { id: share.id, title: share.title, createdAt: share.created_at, viewCount: (share.view_count || 0) + 1 },
      messages: visible,
      totalMessages: all.length,
      hiddenCount: all.length - visible.length,
    });
  } catch (err) {
    console.error("[api/share/[id]]", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
