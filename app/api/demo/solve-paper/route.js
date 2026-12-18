// DEMO BRANCH ONLY — never merge. Lets Balu try "Solve this paper" without
// signing in: his Maths Standard SQP (from his library), or one of two test
// papers shipped with this preview (?paper=heredity | physics).
import { NextResponse } from "next/server";
import { getAdminClient } from "@/lib/admin-client";
import { rateLimit } from "@/lib/rate-limit";
import { handleSolve } from "@/lib/solve-paper-server";
import { detectSections, solveBatch } from "@/lib/solve-paper";
import { normaliseLang } from "@/lib/study-ai";

export const maxDuration = 120;
const DEMO_DOC = "e50db4c6-6223-4716-9401-91af2884ea8e";
const FILES = { heredity: "heredity-competency.pdf", physics: "physics-unit-test.pdf" };
const limiter = rateLimit({ windowMs: 3_600_000, max: 60 });
const cache = new Map();

async function solveShipped(req, paper, body) {
  const res = await fetch(`${req.nextUrl.origin}/demo-papers/${FILES[paper]}`);
  if (!res.ok) return NextResponse.json({ error: "Test paper missing" }, { status: 404 });
  const pdfBuffer = Buffer.from(await res.arrayBuffer());
  // The real app reads this text at upload time; here it ships next to the PDF.
  const text = await (await fetch(`${req.nextUrl.origin}/demo-papers/${FILES[paper].replace(/\.pdf$/, ".txt")}`)).text();
  const sections = detectSections(text);
  if (!body.section) return NextResponse.json({ sections, docName: FILES[paper] });
  const section = String(body.section).toUpperCase();
  if (!sections.includes(section)) return NextResponse.json({ error: "That section isn't in this paper." }, { status: 400 });
  const after = Number.isInteger(body.after) && body.after >= 0 ? body.after : 0;
  const lang = normaliseLang(body.lang);
  const result = await solveBatch({ pdfBuffer, text, fileName: FILES[paper], section, after, lang, budgetMs: 112_000 });
  if (!result) return NextResponse.json({ error: "Couldn't solve this part right now. Try again in a minute." }, { status: 502 });
  return NextResponse.json({ sections, section, after, lang, ...result });
}

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const paper = req.nextUrl.searchParams.get("paper") || "maths";
    const ip = (req.headers.get("x-forwarded-for") || "x").split(",")[0].trim();
    const key = JSON.stringify([paper, body.section || "", body.after || 0, body.lang || "en"]);
    if (cache.has(key)) return NextResponse.json(cache.get(key));
    if (body.section && !limiter.check(`demo:${ip}`).ok) return NextResponse.json({ error: "Too many tries this hour." }, { status: 429 });
    let res;
    if (FILES[paper]) {
      res = await solveShipped(req, paper, body);
    } else {
      const admin = getAdminClient();
      const { data: doc } = await admin.from("documents").select("id, file_name, file_url").eq("id", DEMO_DOC).maybeSingle();
      if (!doc) return NextResponse.json({ error: "Sample paper not found" }, { status: 404 });
      res = await handleSolve({ doc, admin, body: { ...body, documentId: DEMO_DOC } });
    }
    if (res.ok) { const data = await res.clone().json(); cache.set(key, data); }
    return res;
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
