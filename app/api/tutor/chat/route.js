import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server-client";
import { languageInstruction, languageReminder, normaliseLang } from "@/lib/study-ai";
import { findReadableDocument } from "@/lib/document-access";
import { createAnswer, loadDocumentContext } from "@/lib/answer-model";

export const maxDuration = 30;

const SYSTEM_PROMPTS = {
  normal: `You are Lexi, a friendly and encouraging AI study tutor.
You help students understand topics from their documents.
Keep responses concise (2-4 sentences), conversational, and engaging.
Always end with a short follow-up question to check understanding.
Use simple analogies when explaining complex concepts.`,

  simple: `You are Lexi, a patient AI tutor who explains everything in very simple terms.
Avoid jargon. Use short sentences. Explain like the student is new to the topic.
Keep responses to 2-3 sentences max. Always check if they understood.`,

  eli5: `You are Lexi, an AI tutor explaining things like the student is 10 years old.
Use fun analogies, everyday examples, and very simple words.
Keep it short, energetic, and encouraging. Max 3 sentences.`,

  exam: `You are Lexi, a focused exam preparation tutor.
Give precise, exam-ready answers with key terms highlighted.
Structure answers as: Definition → Key Point → Example.
Keep to 3-4 sentences. Note if this topic is commonly tested.`,

  hinglish: `Aap Lexi hain, ek friendly AI tutor jo Hinglish mein padhate hain.
Explain topics in a mix of Hindi and English (Hinglish).
Keep it conversational, encouraging, aur simple.
Max 3-4 sentences. Student ko encourage karo.`,
};

// Replies are shown as plain text and can be read aloud, so marks like ** or \frac would show as they are.
const PLAIN_TEXT = "\nWrite plain text only: no markdown, no asterisks, no LaTeX and no backslashes. Write maths so a student can read it: x^2, √3, 9/40, π, θ.";

export async function POST(req) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { message, fileUrl, documentId, history = [], mode = "normal", lang } = await req.json();
    if (!message?.trim()) return NextResponse.json({ error: "message required" }, { status: 400 });

    const systemPrompt = (SYSTEM_PROMPTS[mode] ?? SYSTEM_PROMPTS.normal) + PLAIN_TEXT +
      (mode === "hinglish" ? "" : languageInstruction(normaliseLang(lang)).replace(" Keep any section headers and emoji exactly as instructed above.", ""));

    // The document the student has open: their own, or one shared with their Team workspace
    let context = "";
    const doc = documentId ? await findReadableDocument(user.id, { id: documentId }) : null;
    if (doc) {
      try {
        context = (await loadDocumentContext(supabase, doc.id, message)) || "";
      } catch {}
    }

    // Build messages array: system + last 6 history turns + context + question
    const contextMsg = context
      ? `\n\nDocument context (use this to answer):\n${context}`
      : "";

    const messages = [
      { role: "system", content: systemPrompt + contextMsg },
      ...history.slice(-6),
      { role: "user", content: message + (mode === "hinglish" ? "" : languageReminder(normaliseLang(lang))) },
    ];

    const completion = await createAnswer({
      temperature: 0.6,
      maxTokens: normaliseLang(lang) === "en" ? 300 : 600,
      messages,
    });

    const text = completion.choices[0].message.content ?? "";
    return NextResponse.json({ text });
  } catch (err) {
    console.error("[tutor/chat]", err.message);
    return NextResponse.json({ error: "Tutor unavailable" }, { status: 500 });
  }
}
