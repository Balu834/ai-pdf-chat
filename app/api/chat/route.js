import { NextResponse } from "next/server";
import pdf from "pdf-parse";
import { createClient } from "@/lib/supabase-server-client";
import { getOpenAI } from "@/lib/openai-client";
import { checkQuestionLimit, recordQuestion, FREE_PLAN } from "@/lib/limits";
import { chatLimiter } from "@/lib/rate-limit";
import { languageInstruction, normaliseLang } from "@/lib/study-ai";
import { logUsage } from "@/lib/credits";
import { withErrorHandler } from "@/lib/with-error-handler";
import { findReadableDocument, pdfSource } from "@/lib/document-access";
import { getAdminClient } from "@/lib/admin-client";

const TOP_K = 12;
const MAX_CONTEXT = 12000;
// A document up to this size is given to the model whole. Search alone misses
// too much: "solve question 13" does not look like the text of question 13,
// so the passage holding it was often never retrieved.
const FULL_DOC_CHARS = 40000;
const FULL_DOC_CHUNKS = 80;
// The model that writes answers. It can think before it answers; that is switched
// on only for "solve this" requests, where the small model made arithmetic slips.
const ANSWER_MODEL = "gpt-6-luna";
const SOLVE_EFFORT = "low";
const FALLBACK_MODEL = "gpt-4o-mini";
const MAX_FALLBACK_CHARS = 12000;
const HISTORY_LIMIT = 10;

// Only trigger raw JSON extraction when the user explicitly asks for machine-readable output.
// Document types like "invoice" / "resume" / "contract" should be answered in human-readable
// structured format, NOT returned as a JSON blob.
const EXTRACTION_TRIGGERS = [
  "return json", "give me json", "output json", "as json",
  "in json format", "json output", "machine readable",
];

function isExtractionRequest(message) {
  const lower = message.toLowerCase();
  return EXTRACTION_TRIGGERS.some((t) => lower.includes(t));
}

async function extractStructured(context, message) {
  const completion = await getOpenAI().chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "You are a document data extractor. Extract structured data from the provided document context.\n" +
          "Return ONLY valid JSON. Use null for fields not found in the document.\n" +
          "Detect document type (invoice, resume, report, contract, other) and extract relevant fields:\n" +
          "- Invoice/Bill: customer_name, invoice_number, date, due_date, total_amount, tax, subtotal, billing_address, items (array of {description, quantity, unit_price, amount}), bank, payment_terms\n" +
          "- Resume/CV: name, email, phone, location, summary, skills (array), experience (array of {company, role, duration, description}), education (array)\n" +
          "- Report/Contract: title, date, parties (array), key_points (array), summary\n" +
          "Always include: { document_type, extracted_fields: { ... } }",
      },
      {
        role: "user",
        content: `DOCUMENT CONTEXT:\n${context}\n\nUSER REQUEST: ${message}`,
      },
    ],
  });

  const raw = completion.choices[0].message.content;
  const parsed = JSON.parse(raw);
  return NextResponse.json({ type: "extraction", data: parsed }, { status: 200 });
}

const SSE_HEADERS = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  "X-Accel-Buffering": "no",   // prevents Nginx/Vercel buffering
  "X-Content-Type-Options": "nosniff",
};

function sseChunk(text) {
  // SSE format: "data: <payload>\n\n"
  // Escape newlines inside the payload so each event is on one logical line
  return `data: ${text.replace(/\n/g, "\\n")}\n\n`;
}

function streamText(text) {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(sseChunk(text)));
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      },
    }),
    { headers: SSE_HEADERS }
  );
}

// Classify what kind of response structure fits the question
const SOLVE_RE = /\b(solve|prove|calculate|evaluate|derive|simplify|show that|step by step)\b|(?:question|\bq\.?|ప్రశ్న|प्रश्न)\s*(?:no\.?\s*)?\d+/i;

function classifyIntent(message) {
  const q = message.toLowerCase();
  if (SOLVE_RE.test(message)) return "solve";
  if (q.includes("summar") || q.includes("overview") || q.includes("what is this") || q.includes("about this") || q.includes("describe") || q.includes("eli5") || q.includes("explain")) return "summary";
  if (q.includes("risk") || q.includes("warning") || q.includes("issue") || q.includes("concern") || q.includes("problem") || q.includes("danger")) return "risks";
  if (q.includes("key point") || q.includes("highlight") || q.includes("main point") || q.includes("important") || q.includes("takeaway")) return "keypoints";
  if (q.includes("extract") || q.includes("parse")) return "extraction";
  if (q.includes("suggest") || q.includes("what should") || /\b(what|which) (can|could|should) i ask\b/.test(q)) return "questions";
  return "answer";
}

const STRUCTURED_SYSTEM = (context, intent, memory = null) => {
  let memorySection = "";
  if (memory?.preferences || memory?.topics?.length > 0) {
    memorySection = "\n\n─── USER CONTEXT ───";
    if (memory.preferences) memorySection += `\nUser preference: ${memory.preferences}`;
    if (memory.topics?.length > 0) memorySection += `\nUser's past topics: ${memory.topics.join(", ")}`;
  }

  const base = `You are Intellixy, an expert AI document assistant. You answer questions about documents with precision and clarity.
${memorySection}

DOCUMENT CONTEXT:
${context}

─── RESPONSE FORMAT RULES ───
Always structure your response using these emoji section headers. Include only the sections relevant to the question.

📄 **Summary:**
• 2-4 concise bullet points covering the main answer

💡 **Key Details:**
• Specific values, names, dates, amounts — formatted as "Label: **Value**"
• Highlight monetary amounts like **₹2,400** and dates like **15 Jan 2025** in bold

⚠️ **Notes / Risks:**
• Only include if there are warnings, conditions, caveats, or risks in the document
• Skip this section if there are none

❓ **You might also ask:**
• 2-3 short follow-up questions the user could ask next

─── RULES ───
1. Use ONLY information from the document context. Never guess or hallucinate.
2. Bold important values: amounts, dates, names, totals.
3. Keep bullets short (one line each). Never write paragraphs.
4. If something is not in the document, say "Not mentioned in this document." Read the whole context first; say this only when it is truly absent.
5. For simple direct questions (yes/no, single values), answer briefly first, then add one Key Details section.
6. Adapt response length/style to user's preference if known.
7. Write maths as plain text a student can read: x^2, √3, 9/40, π, θ. No LaTeX and no backslashes.
8. The context is marked with [Page N]. End your reply with one last line, in English, in exactly this form: PAGES: 2, 5 (the pages you took the answer from, at most 4). Write PAGES: none if the answer is not in the document.`;

  const intentOverrides = {
    summary: `\n\nThe user wants a SUMMARY. Focus on the 📄 Summary section with 4-5 bullets covering all major topics. Add 💡 Key Details for any important numbers/dates found.`,
    risks: `\n\nThe user is asking about RISKS or WARNINGS. Lead with ⚠️ Notes / Risks as your primary section, then add 📄 Summary if needed.`,
    keypoints: `\n\nThe user wants KEY POINTS. Use 📄 Summary with 5-7 bullets. Add 💡 Key Details for any values.`,
    questions: `\n\nThe user wants suggested questions. Respond with 5 smart, specific ❓ questions about this document. Format each as a clickable question.`,
    answer: `\n\nFor direct questions: answer directly and concisely. Use Key Details to surface the specific value asked about.`,
    solve: `\n\nThe user is asking about a specific question or problem in the document. Find it by its number or its wording (question papers number them like "13." at the start of a line; a fraction may be split over lines, so "5" above "2" after "tan θ =" means 5/2). If they ask you to solve it, put the working under 💡 Key Details as short numbered steps, check the arithmetic, and finish with "Final answer:" on its own line. For a multiple-choice question also name the correct option. Rule 3 does not limit the working.`,
    extraction: `\n\nThe user wants specific data extracted from the document. Use 💡 Key Details as your primary section — list every relevant value as "Label: **Value**" bullets (amounts, dates, names, IDs, addresses, etc.). Add a 📄 Summary with 2-3 bullets for context. NEVER return raw JSON.`,
  };

  return base + (intentOverrides[intent] || intentOverrides.answer);
};

// The model ends its reply with a "PAGES: 2, 5" line (prompt rule 8). The last
// PAGES_HOLD characters of the stream are held back so that line is never shown.
const PAGES_HOLD = 80;
// At the start of a line (bold markers allowed), or after a space on the answer's last line.
const PAGES_LINE = /(?:(?:^|\n)[ \t]*\*{0,2}|[ \t]+)PAGES[ \t]*:[ \t]*\*{0,2}[ \t]*([0-9,\s]*|none\.?)[ \t]*\*{0,2}\s*$/i;

// Returns { length, pages } for the trailing PAGES line, or null when there is none.
function takePagesLine(text, validPages) {
  const m = text.match(PAGES_LINE);
  if (!m) return null;
  const pages = [...new Set(m[1].split(/[,\s]+/).map(Number))]
    .filter((n) => Number.isInteger(n) && validPages.includes(n))
    .sort((a, b) => a - b)
    .slice(0, 4);
  return { length: m[0].length, pages };
}

// The document's stored text in reading order, marked with page numbers.
// Returns null when the document is too large to send whole.
async function loadWholeDocument(documentId) {
  const { data: chunks, error } = await getAdminClient()
    .from("document_chunks")
    .select("content, page_number")
    .eq("document_id", documentId)
    .order("id", { ascending: true })
    .limit(FULL_DOC_CHUNKS + 1);
  if (error || !chunks?.length || chunks.length > FULL_DOC_CHUNKS) return null;

  // Every chunk carries its page tag: one tag at the top of a page is too far
  // from the text below it for the model to cite the right page.
  let context = "";
  const pages = [];
  for (const chunk of chunks) {
    const p = chunk.page_number || 1;
    if (!pages.includes(p)) pages.push(p);
    context += `[Page ${p}] ${chunk.content}\n\n`;
  }
  if (context.length > FULL_DOC_CHARS) return null;
  return { context: context.trim(), pages };
}

async function openAnswerStream(messages, effort, maxTokens) {
  const base = { stream: true, stream_options: { include_usage: true }, messages };
  try {
    return await getOpenAI().chat.completions.create({
      ...base,
      model: ANSWER_MODEL,
      reasoning_effort: effort,
      ...(effort === "none" ? { temperature: 0.2 } : {}),
      // the limit also has to cover the model's thinking, which is never shown
      max_completion_tokens: maxTokens + (effort === "none" ? 0 : 2500),
    });
  } catch (err) {
    // The key in use may not have this model. Answer with the old one rather than fail.
    if (![400, 403, 404].includes(err?.status)) throw err;
    console.warn(`[CHAT] ${ANSWER_MODEL} refused (${err.status}), answering with ${FALLBACK_MODEL}:`, err.message);
    return getOpenAI().chat.completions.create({ ...base, model: FALLBACK_MODEL, temperature: 0.2, max_tokens: maxTokens });
  }
}

async function streamOpenAI(context, message, {
  supabase, userId, documentId, sessionId, previousMessages = [], memory = null, sourcePages = [], validPages = [], lang = "en",
} = {}) {
  const lower = message.toLowerCase();
  const intent = classifyIntent(message);

  const systemContent = STRUCTURED_SYSTEM(context, intent, memory) + languageInstruction(normaliseLang(lang));

  const needsConversion = lower.includes("in number") || lower.includes("convert") || lower.includes("amount");
  const userContent = message + (needsConversion ? "\n\nNote: Convert any written amounts to numeric form." : "");

  const stream = await openAnswerStream(
    [
      { role: "system", content: systemContent },
      ...previousMessages,
      { role: "user", content: userContent },
    ],
    intent === "solve" ? SOLVE_EFFORT : "none",
    intent === "solve" || normaliseLang(lang) !== "en" ? 1800 : 1024,
  );

  const encoder = new TextEncoder();
  const readable = new ReadableStream({
    async start(controller) {
      let fullResponse = "";
      let held = "";   // the last PAGES_HOLD characters, not sent yet
      let promptTokens = 0;
      let completionTokens = 0;
      try {
        for await (const chunk of stream) {
          const token = chunk.choices[0]?.delta?.content;
          if (token) {
            fullResponse += token;
            held += token;
            let cut = held.length - PAGES_HOLD;
            // never split an emoji (a surrogate pair) across two events
            if (cut > 0 && /[\uD800-\uDBFF]/.test(held[cut - 1])) cut -= 1;
            if (cut > 0) {
              controller.enqueue(encoder.encode(sseChunk(held.slice(0, cut))));
              held = held.slice(cut);
            }
          }
          // Final chunk carries usage when stream_options.include_usage = true
          if (chunk.usage) {
            promptTokens     = chunk.usage.prompt_tokens     ?? 0;
            completionTokens = chunk.usage.completion_tokens ?? 0;
          }
        }
        const cited = takePagesLine(fullResponse, validPages);
        if (cited) {
          held = held.slice(0, Math.max(0, held.length - cited.length)).trimEnd();
          fullResponse = fullResponse.slice(0, fullResponse.length - cited.length).trimEnd();
        }
        if (held) controller.enqueue(encoder.encode(sseChunk(held)));
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        const pages = cited ? cited.pages : sourcePages;
        if (pages.length > 0) {
          controller.enqueue(
            encoder.encode(`data: [SOURCES]${JSON.stringify(pages)}\n\n`)
          );
        }
      } catch (err) {
        console.error("[CHAT] Stream error:", err);
        controller.enqueue(encoder.encode("data: [ERROR]\n\n"));
      } finally {
        controller.close();
        if (supabase && userId && documentId && fullResponse) {
          try {
            const rows = [
              { document_id: documentId, user_id: userId, role: "user",      message,       chat_session_id: sessionId || null },
              { document_id: documentId, user_id: userId, role: "assistant", message: fullResponse, chat_session_id: sessionId || null },
            ];
            await supabase.from("messages").insert(rows);

            // Touch session updated_at so the sidebar orders correctly
            if (sessionId) {
              await supabase
                .from("chat_sessions")
                .update({ updated_at: new Date().toISOString() })
                .eq("id", sessionId)
                .eq("user_id", userId);
            }
          } catch (e) {
            console.warn("[CHAT] Message persist failed (non-fatal):", e.message);
          }
        }
        // Log token usage for cost tracking (non-blocking, best-effort)
        if (userId && (promptTokens || completionTokens)) {
          logUsage(userId, {
            documentId,
            sessionId,
            promptTokens,
            completionTokens,
            creditsUsed: 0,
          }).catch(() => {});
        }
      }
    },
  });

  return new Response(readable, { headers: SSE_HEADERS });
}

export async function POST(req) {
  try {
    const supabase = await createClient();

    // ── Auth ──────────────────────────────────────────────────────
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // ── Rate limit ────────────────────────────────────────────────
    // Pro plans have no question cap (checkQuestionLimit returns Infinity), so
    // without this the only bound on OpenAI spend per subscriber is how fast
    // they can call us. Burst protection, not a quota — the plan limit below
    // still does the real gating for free users.
    const rl = chatLimiter.check(user.id);
    if (!rl.ok) {
      return NextResponse.json(
        { error: "Too many messages. Please wait a moment before asking again." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter) } }
      );
    }

    // ── Question limit ────────────────────────────────────────────
    const { exceeded, count } = await checkQuestionLimit(supabase, user.id);
    if (exceeded) {
      return NextResponse.json(
        {
          error: `Question limit reached (${FREE_PLAN.maxQuestions} lifetime). Upgrade to Pro to continue.`,
          limitExceeded: true,
          usage: { questions: count, maxQuestions: FREE_PLAN.maxQuestions },
        },
        { status: 403 }
      );
    }

    const { message, fileUrl, sessionId, lang } = await req.json();

    if (!fileUrl)         return NextResponse.json({ error: "fileUrl is required" }, { status: 400 });
    if (!message?.trim()) return NextResponse.json({ error: "message is required" }, { status: 400 });

    // ── Fetch user memory (best-effort) ───────────────────────────
    let memory = null;
    try {
      const { data: memRow } = await supabase
        .from("user_memory")
        .select("preferences, topics, summary")
        .eq("user_id", user.id)
        .maybeSingle();
      if (memRow?.preferences || memRow?.topics?.length > 0) memory = memRow;
    } catch {}

    // ── Record usage ──────────────────────────────────────────────
    await recordQuestion(supabase, user.id);

    // ── RAG path: vector search ───────────────────────────────────
    let ragContext = null;
    let ragDocId = null;
    let ragSourcePages = [];
    let ragValidPages = [];
    // The caller's own document, or one shared with their Team workspace
    const doc = await findReadableDocument(user.id, { fileUrl });
    try {
      console.log("[CHAT] Document lookup:", doc?.id ?? "NOT FOUND");

      const whole = doc?.id ? await loadWholeDocument(doc.id) : null;
      if (whole) {
        ragDocId = doc.id;
        ragContext = whole.context;
        ragValidPages = whole.pages;
        console.log("[CHAT] Whole document sent, chars:", whole.context.length);
      } else if (doc?.id) {
        ragDocId = doc.id;
        const embeddingRes = await getOpenAI().embeddings.create({
          model: "text-embedding-3-small",
          input: message,
        });
        const queryEmbedding = embeddingRes.data[0].embedding;

        const { data: chunks, error: searchError } = await supabase.rpc(
          "match_document_chunks",
          { query_embedding: queryEmbedding, match_document_id: doc.id, match_count: TOP_K }
        );

        console.log("[CHAT] RAG search error:", searchError?.message ?? "none");
        console.log("[CHAT] RAG chunks found:", chunks?.length ?? 0);

        if (!searchError && chunks?.length > 0) {
          let ctx = "";
          const pages = [];
          chunks.forEach((chunk, i) => {
            const entry = `[Page ${chunk.page_number || 1}] ${chunk.content}\n\n`;
            if ((ctx + entry).length <= MAX_CONTEXT) {
              ctx += entry;
              if (chunk.page_number && !pages.includes(chunk.page_number)) {
                pages.push(chunk.page_number);
              }
            }
          });
          if (ctx.trim()) {
            ragContext = ctx;
            ragSourcePages = pages.sort((a, b) => a - b);
            ragValidPages = ragSourcePages;
          }
        }
      }
    } catch (ragErr) {
      console.warn("[CHAT] RAG error:", ragErr.message);
    }

    // ── Fetch conversation history (session-scoped when available) ─
    let previousMessages = [];
    try {
      let histQuery = supabase
        .from("messages")
        .select("role, message")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(HISTORY_LIMIT);

      // Prefer session-scoped history for accurate multi-turn context
      if (sessionId) {
        histQuery = histQuery.eq("chat_session_id", sessionId);
      } else if (ragDocId) {
        histQuery = histQuery.eq("document_id", ragDocId);
      }

      const { data: history } = await histQuery;
      if (history?.length > 0) {
        previousMessages = history.reverse().map((m) => ({ role: m.role, content: m.message }));
        console.log("[CHAT] History loaded:", previousMessages.length, "messages");
      }
    } catch (histErr) {
      console.warn("[CHAT] History fetch failed (non-fatal):", histErr.message);
    }

    if (ragContext) {
      if (isExtractionRequest(message)) return extractStructured(ragContext, message);
      return streamOpenAI(ragContext, message, {
        supabase, userId: user.id, documentId: ragDocId, sessionId, previousMessages, memory,
        sourcePages: ragSourcePages, validPages: ragValidPages, lang,
      });
    }


    // ── Fallback: download PDF ─────────────────────────────────────
    let pdfBuffer = null;

    // Try 1: Supabase storage client (handles private buckets)
    try {
      const source = pdfSource(doc, supabase, fileUrl);
      const urlObj = new URL(source.url);
      // Match both /object/public/pdfs/ and /object/sign/pdfs/ patterns
      const pathMatch = urlObj.pathname.match(/\/object\/(?:public|sign)\/pdfs\/(.+)$/);
      if (pathMatch) {
        const storagePath = decodeURIComponent(pathMatch[1]).split("?")[0];
        const { data: blob, error: dlError } = await source.storage
          .from("pdfs")
          .download(storagePath);
        if (!dlError && blob) {
          pdfBuffer = Buffer.from(await blob.arrayBuffer());
          console.log("[CHAT] Downloaded via storage client, bytes:", pdfBuffer.length);
        } else {
          console.warn("[CHAT] Storage download failed:", dlError?.message);
        }
      }
    } catch (dlErr) {
      console.warn("[CHAT] Storage download threw:", dlErr.message);
    }

    // Try 2: Direct public URL fetch
    if (!pdfBuffer) {
      try {
        const fileRes = await fetch(fileUrl);
        if (fileRes.ok) {
          pdfBuffer = Buffer.from(await fileRes.arrayBuffer());
          console.log("[CHAT] Downloaded via public URL, bytes:", pdfBuffer.length);
        } else {
          console.error("[CHAT] Public URL fetch failed:", fileRes.status);
        }
      } catch (fetchErr) {
        console.warn("[CHAT] Public URL fetch threw:", fetchErr.message);
      }
    }

    if (!pdfBuffer) {
      return NextResponse.json(
        { error: "Could not download the PDF. Please re-upload the file and try again." },
        { status: 400 }
      );
    }

    let pdfData;
    try {
      pdfData = await pdf(pdfBuffer);
    } catch (parseErr) {
      console.error("[CHAT] pdf-parse error:", parseErr.message);
      return NextResponse.json({ error: "Failed to parse PDF. The file may be corrupted or password-protected." }, { status: 400 });
    }

    const pdfText = pdfData.text.replace(/\s+/g, " ").trim().slice(0, MAX_FALLBACK_CHARS);
    console.log("[CHAT] Extracted text length:", pdfText.length);

    if (!pdfText) {
      return streamText(
        "This PDF contains no extractable text. It may be a scanned image. " +
        "Please upload a text-based PDF."
      );
    }

    if (isExtractionRequest(message)) return extractStructured(pdfText, message);
    return streamOpenAI(pdfText, message, {
      supabase, userId: user.id, documentId: ragDocId, sessionId, previousMessages, memory, lang,
    });

  } catch (err) {
    // Detect OpenAI-specific errors for targeted alerts
    const isRateLimit = err?.status === 429;
    const isAuthErr   = err?.status === 401;
    const { logger, reqCtx } = await import("@/lib/logger");
    const { getAdminClient } = await import("@/lib/admin-client");
    let adminClient; try { adminClient = getAdminClient(); } catch { /* */ }
    logger[isRateLimit ? "warning" : "error"]({
      ...reqCtx(req),
      route:    "api/chat",
      message:  isRateLimit ? "OpenAI rate limit hit" : isAuthErr ? "Invalid OpenAI API key" : (err.message ?? "Chat error"),
      stack:    err.stack,
      provider: "openai",
      metadata: { status: err.status },
      adminClient,
    }).catch(() => {});
    if (isAuthErr)   return NextResponse.json({ error: "Invalid OpenAI API key" }, { status: 500 });
    if (isRateLimit) return NextResponse.json({ error: "OpenAI rate limit reached. Try again shortly." }, { status: 500 });
    return NextResponse.json({ error: "Chat failed. Please try again." }, { status: 500 });
  }
}
