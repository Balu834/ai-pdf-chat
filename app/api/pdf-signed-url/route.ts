import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server-client";
import { findReadableDocument, pdfSource } from "@/lib/document-access";

export async function GET(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const fileUrl = searchParams.get("fileUrl");
    if (!fileUrl) return NextResponse.json({ error: "Missing fileUrl" }, { status: 400 });

    // The caller's own document, or one shared with their Team workspace
    const doc = await findReadableDocument(user.id, { fileUrl });
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    // Extract bucket + object path from the Supabase storage URL.
    // Public URL format:  https://<project>.supabase.co/storage/v1/object/public/<bucket>/<path>
    // Signed URL format:  https://<project>.supabase.co/storage/v1/object/sign/<bucket>/<path>
    let signedUrl = fileUrl; // safe fallback (works if bucket is public)
    const source = pdfSource(doc, supabase, fileUrl);
    try {
      const parsed = new URL(source.url);
      const m = parsed.pathname.match(
        /\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+)/
      );
      if (m) {
        const bucket = m[1];
        // Strip any existing query string from the path
        const filePath = decodeURIComponent(m[2].split("?")[0]);
        const { data: signed, error: signError } = await source.storage
          .from(bucket)
          .createSignedUrl(filePath, 3600); // 1-hour URL
        if (!signError && signed?.signedUrl) {
          signedUrl = signed.signedUrl;
        }
      }
    } catch {
      // URL parse failed — fall back to original
    }

    return NextResponse.json({
      signedUrl,
      fileName: doc.file_name,
      docId: doc.id,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
