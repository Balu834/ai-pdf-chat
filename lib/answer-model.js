import { getOpenAI } from "@/lib/openai-client";
import { getAdminClient } from "@/lib/admin-client";

// The model that writes answers. FALLBACK_MODEL answers when ANSWER_MODEL refuses
// the request (the key in use does not have it, or it rejects a setting), and when
// a caller asks for it (the study tools in Telugu).
export const ANSWER_MODEL = "gpt-6-luna";
export const FALLBACK_MODEL = "gpt-5.6-luna";

// A document up to this size is given to the model whole. Search alone misses
// too much: "solve question 13" does not look like the text of question 13,
// so the passage holding it was often never retrieved.
const FULL_DOC_CHARS = 40000;
const FULL_DOC_CHUNKS = 80;
// A larger document: the passages closest to the question, up to this much text.
const TOP_K = 12;
const MAX_CONTEXT = 12000;

// The document's stored text in reading order, marked with page numbers.
// Returns null when the document is too large to send whole.
export async function loadWholeDocument(documentId) {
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

/**
 * What the model reads for one document: all of it when it is small enough,
 * otherwise the passages closest to `query`. Null when nothing is stored.
 *
 * The whole-document read uses the server key, so call this only with a
 * document the user is allowed to read (findReadableDocument).
 */
export async function loadDocumentContext(supabase, documentId, query) {
  const whole = await loadWholeDocument(documentId);
  if (whole) return whole.context;

  const embeddingRes = await getOpenAI().embeddings.create({
    model: "text-embedding-3-small",
    input: query,
  });
  const { data: chunks } = await supabase.rpc("match_document_chunks", {
    query_embedding: embeddingRes.data[0].embedding,
    match_document_id: documentId,
    match_count: TOP_K,
  });
  let context = "";
  for (const chunk of chunks || []) {
    const entry = `[Page ${chunk.page_number || 1}] ${chunk.content}\n\n`;
    if ((context + entry).length <= MAX_CONTEXT) context += entry;
  }
  return context.trim() || null;
}

/**
 * One chat completion from the answer model. An `effort` other than "none"
 * lets it think before it answers. Anything else (stream, response_format,
 * tools) is passed through as it is. Tools work only with effort "none".
 * `signal` stops the request.
 */
export async function createAnswer({ messages, maxTokens, effort = "none", temperature = 0.2, model: first = ANSWER_MODEL, signal, ...rest }) {
  const second = first === FALLBACK_MODEL ? ANSWER_MODEL : FALLBACK_MODEL;
  const ask = (model) =>
    getOpenAI().chat.completions.create({
      ...rest,
      messages,
      model,
      reasoning_effort: effort,
      ...(effort === "none" ? { temperature } : {}),
      // the limit also has to cover the model's thinking, which is never shown
      ...(maxTokens ? { max_completion_tokens: maxTokens + (effort === "none" ? 0 : 2500) } : {}),
    }, { signal });
  try {
    return await ask(first);
  } catch (err) {
    // Ask the backup model the same thing rather than fail.
    if (![400, 403, 404].includes(err?.status)) throw err;
    console.warn(`[answer-model] ${first} refused (${err.status}), answering with ${second}:`, err.message);
    return ask(second);
  }
}
