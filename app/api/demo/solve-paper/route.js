// DEMO BRANCH ONLY — never merge. Lets Balu try "Solve this paper" on the
// Maths Standard sample paper without signing in to the preview.
import { NextResponse } from "next/server";
import { getAdminClient } from "@/lib/admin-client";
import { rateLimit } from "@/lib/rate-limit";
import { handleSolve } from "@/lib/solve-paper-server";

export const maxDuration = 120;
const DEMO_DOC = "e50db4c6-6223-4716-9401-91af2884ea8e";
const limiter = rateLimit({ windowMs: 3_600_000, max: 40 });
const cache = new Map();

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const ip = (req.headers.get("x-forwarded-for") || "x").split(",")[0].trim();
    const key = JSON.stringify([body.section || "", body.after || 0, body.lang || "en"]);
    if (cache.has(key)) return NextResponse.json(cache.get(key));
    if (body.section && !limiter.check(`demo:${ip}`).ok) return NextResponse.json({ error: "Too many tries this hour." }, { status: 429 });
    const admin = getAdminClient();
    const { data: doc } = await admin.from("documents").select("id, file_name, file_url").eq("id", DEMO_DOC).maybeSingle();
    if (!doc) return NextResponse.json({ error: "Sample paper not found" }, { status: 404 });
    const res = await handleSolve({ doc, admin, body: { ...body, documentId: DEMO_DOC } });
    if (res.ok) { const data = await res.clone().json(); cache.set(key, data); }
    return res;
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
