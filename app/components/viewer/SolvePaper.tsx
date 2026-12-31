"use client";

// "Solve this paper": step-by-step solutions to a question paper, one section
// at a time, with a Continue button for long sections. Opened from the viewer
// toolbar. The list of questions and each solved batch are saved in the browser,
// so reopening the paper shows the answers again without another AI call.

import { useCallback, useEffect, useRef, useState } from "react";
import "./solve-paper.css";

type Lang = "en" | "te" | "hi";

interface Solved {
  no: string;
  marks: number | null;
  q: string;
  steps: string[];
  answer: string;
  figure: boolean;
  note: string;
}

/** One line of the question list. The server makes it and gets it back with every request. */
interface Listed {
  no: number;
  section: string;
}

interface SectionState {
  title: string;
  questions: Solved[];
  nextAfter: number | null; // null = section finished
  fromText?: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  documentId: string;
  docName: string;
  lang: Lang;
  /** API to call. The demo page passes its own sample endpoint. */
  endpoint?: string;
}

const LANG_LABEL: Record<Lang, string> = { en: "English", te: "తెలుగు", hi: "हिंदी" };
const sectionName = (s: string) => (s === "ALL" ? "All questions" : `Section ${s}`);

function storeKey(docId: string) { return `ix_solve_${docId}`; }

function loadStore(docId: string): Record<string, SectionState> {
  try { return JSON.parse(localStorage.getItem(storeKey(docId)) || "{}"); } catch { return {}; }
}
function saveStore(docId: string, data: Record<string, SectionState>) {
  try { localStorage.setItem(storeKey(docId), JSON.stringify(data)); } catch { /* storage full: still shown on screen */ }
}

function loadList(docId: string): Listed[] | null {
  try { return JSON.parse(localStorage.getItem(`${storeKey(docId)}_list`) || "null"); } catch { return null; }
}
function saveList(docId: string, list: Listed[]) {
  try { localStorage.setItem(`${storeKey(docId)}_list`, JSON.stringify(list)); } catch { /* storage full */ }
}

export default function SolvePaper({ open, onClose, documentId, docName, lang, endpoint = "/api/study/solve-paper" }: Props) {
  const [list, setList] = useState<Listed[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [active, setActive] = useState<string | null>(null);
  const [solved, setSolved] = useState<Record<string, SectionState>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  const sections = list && [...new Set(list.map(q => q.section))];
  const k = (s: string) => `${lang}:${s}`;

  // Load saved answers and the question list when the sheet opens.
  useEffect(() => {
    if (!open || !documentId) return;
    setSolved(loadStore(documentId));
    if (list) return;
    const show = (questions: Listed[]) => {
      setList(questions);
      setActive(a => a ?? questions[0].section);
    };
    const saved = loadList(documentId);
    if (saved?.length) { show(saved); return; }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(endpoint, {
          method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
          body: JSON.stringify({ documentId }),
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error || "Couldn't open this paper.");
        saveList(documentId, data.questions);
        show(data.questions);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => { cancelled = true; };
  }, [open, documentId, endpoint, list, attempt]);

  const solve = useCallback(async (section: string) => {
    if (busy.current) return;
    const prev = solved[k(section)];
    if (prev && prev.nextAfter === null) return;
    busy.current = true;
    setLoading(true); setError(null);
    try {
      const res = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ documentId, section, after: prev?.nextAfter ?? 0, lang, questions: list }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't solve this part right now.");
      setSolved(cur => {
        const before = cur[k(section)];
        const next: SectionState = {
          title: before?.title || sectionName(section),
          questions: [...(before?.questions || []), ...data.questions],
          nextAfter: data.nextAfter,
          fromText: before?.fromText || data.fromText,
        };
        const all = { ...cur, [k(section)]: next };
        saveStore(documentId, all);
        return all;
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      busy.current = false;
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solved, endpoint, documentId, lang, list]);

  // Start solving a section as soon as it is opened, if nothing is saved for it.
  useEffect(() => {
    if (!open || !active || loading || error) return;
    if (!solved[k(active)]) solve(active);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, active, lang, solved]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const pick = (s: string) => {
    setError(null);
    setActive(s);
    bodyRef.current?.scrollTo({ top: 0 });
  };

  if (!open) return null;

  const cur = active ? solved[k(active)] : undefined;
  const idx = sections && active ? sections.indexOf(active) : -1;
  const nextSection = sections && idx >= 0 && idx < sections.length - 1 ? sections[idx + 1] : null;

  return (
    <div className="sp-overlay" role="dialog" aria-modal="true" aria-label="Solve this paper" onClick={onClose}>
      <div className="sp-sheet" onClick={e => e.stopPropagation()}>
        <div className="sp-head">
          <div className="sp-head-text">
            <div className="sp-title">Solve this paper</div>
            <div className="sp-sub">{docName} · answers in {LANG_LABEL[lang]}</div>
          </div>
          <button className="sp-close" onClick={onClose} aria-label="Close">
            <svg width="14" height="14" viewBox="0 0 12 12" fill="none"><line x1="2" y1="2" x2="10" y2="10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/><line x1="10" y1="2" x2="2" y2="10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
          </button>
        </div>

        {sections && (
          <div className="sp-tabs">
            {sections.map(s => {
              const st = solved[k(s)];
              return (
                <button key={s} className={`sp-tab${s === active ? " active" : ""}`} onClick={() => pick(s)}>
                  {sectionName(s)}
                  {st && st.nextAfter === null && <span className="sp-tick" aria-label="solved">✓</span>}
                </button>
              );
            })}
          </div>
        )}

        <div className="sp-body" ref={bodyRef}>
          {!sections && !error && (
            <div className="sp-wait"><div className="vw-url-spinner" /><span>Reading the paper…</span></div>
          )}

          {cur?.title && <div className="sp-section-title">{cur.title}</div>}

          {cur?.questions.map((q, i) => (
            <div className="sp-q" key={`${q.no}-${i}`}>
              <div className="sp-q-head">
                <span className="sp-q-no">Q{q.no}</span>
                {q.marks != null && <span className="sp-marks">{q.marks} {q.marks === 1 ? "mark" : "marks"}</span>}
                {q.figure && <span className="sp-fig">Uses a figure</span>}
              </div>
              {q.q && <div className="sp-q-text">{q.q}</div>}
              {q.steps.length > 0 && (
                <ol className="sp-steps">
                  {q.steps.map((s, j) => <li key={j}>{s}</li>)}
                </ol>
              )}
              <div className="sp-answer"><span>Answer</span>{q.answer}</div>
              {q.note && <div className="sp-note">{q.note}</div>}
            </div>
          ))}

          {loading && active && (
            <div className="sp-wait">
              <div className="vw-url-spinner" />
              <span>Solving {sectionName(active)}{cur ? " (next questions)" : ""}… this can take up to a minute.</span>
            </div>
          )}

          {error && (
            <div className="sp-error">
              {error}
              <button className="sp-btn sp-btn-quiet" onClick={() => { setError(null); if (active) solve(active); else setAttempt(n => n + 1); }}>Try again</button>
            </div>
          )}

          {!loading && !error && cur && active && (
            <div className="sp-actions">
              {cur.nextAfter !== null ? (
                <button className="sp-btn" onClick={() => solve(active)}>
                  Continue {sectionName(active)} from Q{cur.nextAfter + 1}
                </button>
              ) : nextSection ? (
                <button className="sp-btn" onClick={() => pick(nextSection)}>Solve {sectionName(nextSection)} →</button>
              ) : (
                <div className="sp-done">That's the whole paper. Well done for working through it!</div>
              )}
            </div>
          )}

          {cur?.fromText && (
            <div className="sp-warn">This PDF couldn't be read directly, so some fractions or powers may have been misread. Check those answers with the paper.</div>
          )}
          {cur && (
            <div className="sp-foot">These answers are made by AI and can have mistakes. Check them with your textbook or teacher, and match diagrams with the paper.</div>
          )}
        </div>
      </div>
    </div>
  );
}
