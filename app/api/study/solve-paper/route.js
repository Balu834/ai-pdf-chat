import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server-client";
import { getAdminClient } from "@/lib/admin-client";
import { solveLimiter } from "@/lib/rate-limit";
import { handleSolve } from "@/lib/solve-paper-server";

// Gemini can take over a minute on a busy day; waiting costs almost no CPU.
export const maxDuration = 120;

// POST { documentId, section, after, lang }
//   section: "A".."F" or "ALL"; omit on the first call to get the section list only.
//   after:   last question number already solved in that section (0 to start).
// One AI call per batch. The browser caches each batch, so reopening costs nothing.

export async function POST(req) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    if (!body.documentId) return NextResponse.json({ error: "documentId required" }, { status: 400 });

    if (body.section) {
      const rl = solveLimiter.check(`solve:${user.id}`);
      if (!rl.ok) return NextResponse.json({ error: "You've solved a lot this hour. Try again a little later." }, { status: 429 });
    }

    const admin = getAdminClient();
    const { data: doc } = await admin.from("documents").select("id, file_name, file_url")
      .eq("id", body.documentId).eq("user_id", user.id).maybeSingle();
    if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });

    return await handleSolve({ doc, admin, body });
  } catch (err) {
    console.error("[study/solve-paper]", err.message);
    return NextResponse.json({ error: "Solving isn't available right now." }, { status: 500 });
  }
}
