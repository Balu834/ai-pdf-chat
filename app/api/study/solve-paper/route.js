import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server-client";
import { getAdminClient } from "@/lib/admin-client";
import { findReadableDocument } from "@/lib/document-access";
import { solveLimiter } from "@/lib/rate-limit";
import { handleSolve } from "@/lib/solve-paper-server";

// A long section can take a minute; waiting costs almost no CPU.
export const maxDuration = 120;

// POST { documentId }  ->  { questions }, the list of questions in the paper
// POST { documentId, section, after, lang, questions }  ->  solutions
//   section:   "A", "B" ... or "ALL".
//   after:     last question number already solved in that section (0 to start).
//   questions: the list from the first call.
// The browser keeps the list and the solutions, so reopening costs nothing.

export async function POST(req) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    if (!body.documentId) return NextResponse.json({ error: "documentId required" }, { status: 400 });

    const rl = solveLimiter.check(`solve:${user.id}`);
    if (!rl.ok) return NextResponse.json({ error: "You've solved a lot this hour. Try again a little later." }, { status: 429 });

    const admin = getAdminClient();
    const doc = await findReadableDocument(user.id, { id: body.documentId });
    if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });

    return await handleSolve({ doc, admin, body });
  } catch (err) {
    console.error("[study/solve-paper]", err.message);
    return NextResponse.json({ error: "Solving isn't available right now." }, { status: 500 });
  }
}
