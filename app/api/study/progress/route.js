import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server-client";
import { getAdminClient } from "@/lib/admin-client";

export const dynamic = "force-dynamic";

// Study streak and the last 7 days of activity, from the questions the student
// asked (messages with role "user"). Days are counted in the student's time zone.
export async function GET(req) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const url = new URL(req.url);
    let tz = url.searchParams.get("tz") || "Asia/Kolkata";
    try { new Intl.DateTimeFormat("en-CA", { timeZone: tz }); } catch { tz = "Asia/Kolkata"; }
    const dayKey = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

    const since = new Date(Date.now() - 120 * 86_400_000).toISOString();
    const { data: rows, error } = await getAdminClient()
      .from("messages")
      .select("created_at, document_id")
      .eq("user_id", user.id)
      .eq("role", "user")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(5000);
    if (error) throw error;

    const perDay = new Map();
    const docsThisWeek = new Set();
    const weekAgo = Date.now() - 7 * 86_400_000;
    for (const r of rows || []) {
      const t = new Date(r.created_at);
      const k = dayKey(t);
      perDay.set(k, (perDay.get(k) || 0) + 1);
      if (t.getTime() >= weekAgo && r.document_id) docsThisWeek.add(r.document_id);
    }

    // Walk back day by day from today. A streak still counts if today has no
    // questions yet but yesterday did, so it doesn't look broken each morning.
    const today = new Date();
    const keyFor = (offset) => dayKey(new Date(today.getTime() - offset * 86_400_000));
    let streak = 0;
    let start = perDay.has(keyFor(0)) ? 0 : 1;
    for (let i = start; i < 120 && perDay.has(keyFor(i)); i++) streak++;

    let best = 0, run = 0;
    for (let i = 119; i >= 0; i--) {
      if (perDay.has(keyFor(i))) { run++; best = Math.max(best, run); } else run = 0;
    }

    const last7 = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86_400_000);
      last7.push({
        date: keyFor(i),
        label: new Intl.DateTimeFormat("en-IN", { timeZone: tz, weekday: "short" }).format(d),
        count: perDay.get(keyFor(i)) || 0,
      });
    }

    // 12 weeks for the activity heatmap, oldest first, ending today.
    const last84 = [];
    for (let i = 83; i >= 0; i--) last84.push(perDay.get(keyFor(i)) || 0);

    return NextResponse.json({
      last84,
      streak,
      best: Math.max(best, streak),
      studiedToday: perDay.has(keyFor(0)),
      last7,
      questionsThisWeek: last7.reduce((s, d) => s + d.count, 0),
      docsThisWeek: docsThisWeek.size,
    });
  } catch (err) {
    console.error("[study/progress]", err.message);
    return NextResponse.json({ error: "Could not load progress" }, { status: 500 });
  }
}
