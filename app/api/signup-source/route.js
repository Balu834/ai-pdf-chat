import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server-client";
import { getAdminClient } from "@/lib/admin-client";
import { wordToSave } from "@/lib/signup-source.mjs";

/**
 * POST /api/signup-source   body: { source: "<word>" }
 *
 * Saves, once, the one word that says where a new account came from. The
 * dashboard calls it on its first load in a browser and waits for nothing.
 *
 * The browser is not trusted. The word is kept only if it is exactly one of
 * the nine of lib/signup-source.mjs, only for the caller's own account, only
 * while that account is younger than one hour, and only where the row has no
 * word yet. Anything else is dropped without a word.
 *
 * Whatever happens inside, a signed-in caller gets 200 and { saved: true|false }.
 * A word that could not be saved must never be in anybody's way.
 */
export async function POST(request) {
  let user = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    user = data?.user ?? null;
  } catch {}
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let saved = false;
  try {
    const body = await request.json();
    const word = wordToSave(body?.source, user.created_at);
    if (word) {
      const { data, error } = await getAdminClient()
        .from("profiles")
        .update({ signup_source: word })
        .eq("id", user.id)
        .is("signup_source", null)
        .select("id");
      if (error) console.error("[signup-source] not saved:", error.code || "no code");
      saved = !error && data?.length === 1;
    }
  } catch {}
  return NextResponse.json({ saved });
}
