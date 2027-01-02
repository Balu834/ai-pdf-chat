import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server-client";
import { uploadLimiter } from "@/lib/rate-limit";
import { readLink, LinkError } from "@/lib/fetch-link";

export const maxDuration = 65; // a slow site has 12 seconds for each of at most five hops

// Reads a public web page and returns a title and text. The browser turns that
// into a PDF and sends it through the normal upload, so plan limits and
// everything after the upload work the same as for a file.
export async function POST(req) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = uploadLimiter.check(`link:${user.id}`);
  if (!rl.ok) return NextResponse.json({ error: "Too many links at once. Try again in a minute." }, { status: 429 });

  const { url } = await req.json().catch(() => ({}));
  if (typeof url !== "string" || !url.trim() || url.length > 2000) {
    return NextResponse.json({ error: "Enter the full web address, for example https://example.com/page" }, { status: 400 });
  }

  try {
    return NextResponse.json(await readLink(url.trim()));
  } catch (err) {
    if (err instanceof LinkError) return NextResponse.json({ error: err.message }, { status: 400 });
    // The address itself is the person's own data: log only what went wrong.
    console.error("[fetch-link]", err?.code || err?.message);
    return NextResponse.json({ error: "Could not open this page. Check the link and try again." }, { status: 502 });
  }
}
