"use client";

// Study tools on the dashboard overview:
//  1. Study streak and this week's questions, from the student's own chat history
//  2. Daily quiz: 5 questions from one of their documents, one new set per day
//  3. Weekly doubts report: their questions from the last 7 days grouped into topics
//  4. Answer language: English, Telugu or Hindi for chat and tutor answers

import { useEffect, useState, useCallback } from "react";
import "./study-board.css";

interface Doc { id: string; file_name: string; file_url: string; created_at: string }
interface Day { date: string; label: string; count: number }
interface Progress { last84?: number[]; streak: number; best: number; studiedToday: boolean; last7: Day[]; questionsThisWeek: number; docsThisWeek: number }
interface QuizQ { question: string; options: string[]; answer_index: number; explanation: string; page: number | null }
interface DailyQuiz { day: string; documentId: string; docName: string; questions: QuizQ[]; picks: (number | null)[] }
interface Topic { name: string; count: number; examples: string[]; tip: string }
interface Report { total: number; summary: string; topics: Topic[]; generatedAt: string; empty?: boolean }

type Lang = "en" | "te" | "hi";
const LANGS: { code: Lang; label: string; note: string }[] = [
  { code: "en", label: "English", note: "Answers in English" },
  { code: "te", label: "తెలుగు",  note: "Answers in Telugu" },
  { code: "hi", label: "हिंदी",    note: "Answers in Hindi" },
];

const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const shortName = (n: string) => n.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ");

function Heatmap({ days }: { days: number[] }) {
  const cells = days.length === 84 ? days : Array(84).fill(0);
  const max = Math.max(1, ...cells);
  const level = (c: number) => (c === 0 ? 0 : c <= max * 0.25 ? 1 : c <= max * 0.5 ? 2 : c <= max * 0.75 ? 3 : 4);
  const total = cells.reduce((a, b) => a + b, 0);
  return (
    <svg viewBox="0 0 252 128" className="sb-heat" role="img" aria-label={`${total} questions in the last 12 weeks`}>
      {cells.map((c, i) => {
        const col = Math.floor(i / 7), row = i % 7;
        return <rect key={i} x={col * 21} y={row * 18} width="17" height="14" rx="3.5" className={`sb-heat-l${level(c)}`}><title>{c} question{c === 1 ? "" : "s"}</title></rect>;
      })}
    </svg>
  );
}

function Ring({ pct, label, sub }: { pct: number; label: string; sub: string }) {
  const r = 30, c = 2 * Math.PI * r;
  const color = pct >= 80 ? "var(--green)" : pct >= 50 ? "var(--orange)" : "var(--red)";
  return (
    <div className="sb-ring">
      <svg viewBox="0 0 80 80" width="80" height="80" aria-hidden="true">
        <circle cx="40" cy="40" r={r} fill="none" stroke="var(--bg-hover)" strokeWidth="8" />
        <circle cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round"
          strokeDasharray={`${(pct / 100) * c} ${c}`} transform="rotate(-90 40 40)" />
        <text x="40" y="45" textAnchor="middle" className="sb-ring-pct">{pct}%</text>
      </svg>
      <div className="sb-ring-label" title={label}>{label}</div>
      <div className="sb-small">{sub}</div>
    </div>
  );
}

export default function StudyBoard({ docs, onOpenDoc }: { docs: Doc[]; onOpenDoc: (doc: Doc) => void }) {
  /* ── Progress ─────────────────────────────────────────────── */
  const [progress, setProgress] = useState<Progress | null>(null);
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
    fetch(`/api/study/progress?tz=${encodeURIComponent(tz)}`, { credentials: "include" })
      .then(r => (r.ok ? r.json() : null)).then(d => { if (d && Array.isArray(d.last7)) setProgress(d); }).catch(() => {});
  }, []);

  /* ── Language ─────────────────────────────────────────────── */
  const [lang, setLang] = useState<Lang>("en");
  useEffect(() => {
    try { const s = localStorage.getItem("ix_answer_lang"); if (s === "te" || s === "hi" || s === "en") setLang(s); } catch {}
  }, []);
  const pickLang = (l: Lang) => { setLang(l); try { localStorage.setItem("ix_answer_lang", l); } catch {} };

  /* ── Daily quiz ───────────────────────────────────────────── */
  const [quizDocId, setQuizDocId] = useState<string>("");
  const [quiz, setQuiz] = useState<DailyQuiz | null>(null);
  const [quizBusy, setQuizBusy] = useState(false);
  const [quizErr, setQuizErr] = useState<string | null>(null);
  const [qIdx, setQIdx] = useState(0);
  const [history, setHistory] = useState<Record<string, { name: string; scores: { day: string; score: number; total: number }[] }>>({});
  useEffect(() => {
    try { const raw = localStorage.getItem("ix_quiz_history"); if (raw) setHistory(JSON.parse(raw)); } catch {}
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("ix_daily_quiz");
      if (raw) {
        const saved = JSON.parse(raw) as DailyQuiz;
        if (saved.day === todayKey() && Array.isArray(saved.questions)) {
          setQuiz(saved);
          const firstOpen = saved.picks.findIndex(p => p === null);
          setQIdx(firstOpen === -1 ? saved.questions.length : firstOpen);
        }
      }
    } catch {}
  }, []);
  useEffect(() => { if (!quizDocId && docs[0]) setQuizDocId(docs[0].id); }, [docs, quizDocId]);

  const saveQuiz = (q: DailyQuiz) => { setQuiz(q); try { localStorage.setItem("ix_daily_quiz", JSON.stringify(q)); } catch {} };

  const startQuiz = useCallback(async () => {
    if (!quizDocId || quizBusy) return;
    setQuizBusy(true); setQuizErr(null);
    try {
      const res = await fetch("/api/study/daily-quiz", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ documentId: quizDocId, lang }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Quiz could not be made right now.");
      saveQuiz({ day: todayKey(), documentId: data.documentId, docName: data.docName, questions: data.questions, picks: data.questions.map(() => null) });
      setQIdx(0);
    } catch (e) {
      setQuizErr(e instanceof Error ? e.message : "Quiz could not be made right now.");
    } finally { setQuizBusy(false); }
  }, [quizDocId, quizBusy, lang]);

  const answer = (i: number) => {
    if (!quiz || quiz.picks[qIdx] !== null) return;
    const picks = [...quiz.picks]; picks[qIdx] = i;
    saveQuiz({ ...quiz, picks });
    if (picks.every(p => p !== null)) {
      const right = picks.filter((p, k) => p === quiz.questions[k].answer_index).length;
      const next = { ...history };
      const list = (next[quiz.documentId]?.scores ?? []).filter(x => x.day !== quiz.day);
      list.push({ day: quiz.day, score: right, total: quiz.questions.length });
      next[quiz.documentId] = { name: quiz.docName, scores: list.slice(-30) };
      setHistory(next);
      try { localStorage.setItem("ix_quiz_history", JSON.stringify(next)); } catch {}
    }
  };
  const score = quiz ? quiz.picks.filter((p, i) => p === quiz.questions[i].answer_index).length : 0;
  const quizDone = !!quiz && qIdx >= quiz.questions.length;

  /* ── Weekly report ────────────────────────────────────────── */
  const [report, setReport] = useState<Report | null>(null);
  const [repBusy, setRepBusy] = useState(false);
  const [repErr, setRepErr] = useState<string | null>(null);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("ix_weekly_report");
      if (raw) {
        const saved = JSON.parse(raw) as Report;
        if (saved.generatedAt && Date.now() - new Date(saved.generatedAt).getTime() < 24 * 3600_000) setReport(saved);
      }
    } catch {}
  }, []);
  const buildReport = useCallback(async () => {
    if (repBusy) return;
    setRepBusy(true); setRepErr(null);
    try {
      const res = await fetch("/api/study/weekly-report", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ lang }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't build the report right now.");
      const r: Report = data.empty ? { ...data, topics: [], summary: "", generatedAt: new Date().toISOString() } : data;
      setReport(r);
      if (!data.empty) { try { localStorage.setItem("ix_weekly_report", JSON.stringify(r)); } catch {} }
    } catch (e) {
      setRepErr(e instanceof Error ? e.message : "Couldn't build the report right now.");
    } finally { setRepBusy(false); }
  }, [repBusy, lang]);

  const maxDay = Math.max(1, ...(progress?.last7.map(d => d.count) ?? [1]));
  const quizDoc = docs.find(d => d.id === (quiz?.documentId || quizDocId));

  return (
    <section className="sb-wrap" aria-label="Study tools">
      <div className="ix-doc-section-head">
        <div className="ix-section-title">Your study this week</div>
      </div>

      <div className="sb-grid">
        {/* ── Streak + week ─────────────────────────── */}
        <div className="sb-card sb-streak">
          <div className="sb-streak-top">
            <div className="sb-flame" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor" d="M12 2c1 3.5-1.6 5.3-1.6 8 0 1.3.9 2.3 2 2.3 1.4 0 2.1-1.2 2-2.9 2.4 1.7 3.6 4.1 3.6 6.4A6 6 0 0 1 12 22a6 6 0 0 1-6-6.2c0-3.5 2.4-5.8 3.9-7.6C11.3 6.6 12.3 4.6 12 2z"/></svg>
            </div>
            <div>
              <div className="sb-big">{progress ? progress.streak : "–"}<span> day{progress?.streak === 1 ? "" : "s"}</span></div>
              <div className="sb-sub">
                {!progress ? "Loading your streak…"
                  : progress.streak === 0 ? "Ask one question today to start a streak."
                  : progress.studiedToday ? "You studied today. Keep it going tomorrow."
                  : "Ask a question today to keep your streak."}
              </div>
            </div>
          </div>
          <div className="sb-bars" role="img" aria-label="Questions asked each day this week">
            {(progress?.last7 ?? Array.from({ length: 7 }, (_, i) => ({ date: String(i), label: "", count: 0 }))).map((d, i) => (
              <div key={d.date} className="sb-bar-col">
                <div className="sb-bar-track">
                  <div className={`sb-bar${i === 6 ? " today" : ""}`} style={{ height: `${d.count ? Math.max(10, (d.count / maxDay) * 100) : 4}%` }} title={`${d.count} question${d.count === 1 ? "" : "s"}`} />
                </div>
                <div className="sb-bar-label">{d.label}</div>
              </div>
            ))}
          </div>
          <div className="sb-foot">
            <span><strong>{progress?.questionsThisWeek ?? 0}</strong> questions</span>
            <span><strong>{progress?.docsThisWeek ?? 0}</strong> documents</span>
            <span>Best <strong>{progress?.best ?? 0}</strong> days</span>
          </div>
        </div>

        {/* ── Daily quiz ────────────────────────────── */}
        <div className="sb-card sb-quiz">
          <div className="sb-card-head">
            <div className="sb-card-title">Today&apos;s 5-question quiz</div>
            {quiz && <div className="sb-pill">{Math.min(qIdx + 1, quiz.questions.length)} / {quiz.questions.length}</div>}
          </div>

          {docs.length === 0 && <p className="sb-muted">Upload a PDF and a quiz from your notes appears here every day.</p>}

          {docs.length > 0 && !quiz && (
            <>
              <p className="sb-muted">Five quick questions from your own notes. A fresh set each day.</p>
              <label className="sb-label" htmlFor="sb-quiz-doc">From</label>
              <select id="sb-quiz-doc" className="sb-select" value={quizDocId} onChange={e => setQuizDocId(e.target.value)}>
                {docs.slice(0, 20).map(d => <option key={d.id} value={d.id}>{shortName(d.file_name)}</option>)}
              </select>
              <button className="ix-btn-primary sb-btn" onClick={startQuiz} disabled={quizBusy}>
                {quizBusy ? "Making your quiz…" : "Start today's quiz"}
              </button>
              {quizErr && <p className="sb-err">{quizErr}</p>}
            </>
          )}

          {quiz && !quizDone && quiz.questions[qIdx] && (() => {
            const q = quiz.questions[qIdx];
            const picked = quiz.picks[qIdx];
            return (
              <div className="sb-q">
                <div className="sb-q-text">{q.question}</div>
                <div className="sb-opts">
                  {q.options.map((o, i) => {
                    const state = picked === null ? "" : i === q.answer_index ? " right" : i === picked ? " wrong" : " dim";
                    return (
                      <button key={i} className={`sb-opt${state}`} onClick={() => answer(i)} disabled={picked !== null}>
                        <span className="sb-opt-key">{String.fromCharCode(65 + i)}</span>{o.replace(/^[A-D][).]\s*/, "")}
                      </button>
                    );
                  })}
                </div>
                {picked !== null && (
                  <div className="sb-why">
                    <strong>{picked === q.answer_index ? "Correct." : "Not quite."}</strong> {q.explanation}
                    {q.page ? <span className="sb-page"> Page {q.page}</span> : null}
                    <button className="sb-next" onClick={() => setQIdx(qIdx + 1)}>
                      {qIdx + 1 < quiz.questions.length ? "Next question →" : "See your score →"}
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {quiz && quizDone && (
            <div className="sb-done">
              <div className="sb-score">{score}<span>/{quiz.questions.length}</span></div>
              <p className="sb-muted">
                {score === quiz.questions.length ? "All correct. Nice work." : score >= 3 ? "Good. Revise the ones you missed." : "Worth another look at this chapter."}
                {" "}From {shortName(quiz.docName)}. A new quiz comes tomorrow.
              </p>
              {quizDoc && <button className="ix-btn-secondary sb-btn" onClick={() => onOpenDoc(quizDoc)}>Open this document</button>}
            </div>
          )}
        </div>

        {/* ── Weekly doubts report ──────────────────── */}
        <div className="sb-card sb-report">
          <div className="sb-card-head">
            <div className="sb-card-title">Weekly doubts report</div>
            {report && !report.empty && <button className="sb-link" onClick={buildReport} disabled={repBusy}>{repBusy ? "Updating…" : "Refresh"}</button>}
          </div>

          {!report && (
            <>
              <p className="sb-muted">See which topics you asked about most in the last 7 days, and what to revise next.</p>
              <button className="ix-btn-primary sb-btn" onClick={buildReport} disabled={repBusy}>
                {repBusy ? "Reading your questions…" : "Build my report"}
              </button>
            </>
          )}
          {report?.empty && (
            <p className="sb-muted">You asked {report.total} question{report.total === 1 ? "" : "s"} this week. Ask at least 3 and your report appears here.</p>
          )}
          {report && !report.empty && (
            <>
              {report.summary && <p className="sb-summary">{report.summary}</p>}
              <ul className="sb-topics">
                {report.topics.map(t => (
                  <li key={t.name}>
                    <div className="sb-topic-row">
                      <span className="sb-topic-name">{t.name}</span>
                      <span className="sb-topic-count">{t.count} question{t.count === 1 ? "" : "s"}</span>
                    </div>
                    <div className="sb-topic-bar"><div style={{ width: `${Math.min(100, (t.count / Math.max(1, report.topics[0].count)) * 100)}%` }} /></div>
                    {t.tip && <div className="sb-topic-tip">{t.tip}</div>}
                  </li>
                ))}
              </ul>
              <div className="sb-small">From {report.total} questions you asked in the last 7 days.</div>
            </>
          )}
          {repErr && <p className="sb-err">{repErr}</p>}
        </div>

        {/* ── 12-week heatmap + mastery rings ───────── */}
        <div className="sb-card sb-full sb-graphs">
          <div className="sb-heat-wrap">
            <div className="sb-card-title">Last 12 weeks</div>
            <Heatmap days={progress?.last84 ?? []} />
            <div className="sb-heat-legend">
              <span>Less</span>{[0, 1, 2, 3, 4].map(l => <i key={l} className={`sb-heat-l${l}`} />)}<span>More</span>
            </div>
          </div>
          <div className="sb-mastery">
            <div className="sb-card-title">Quiz scores by chapter</div>
            {Object.keys(history).length === 0
              ? <p className="sb-muted">Finish today&apos;s quiz and your score for that chapter shows up here as a ring.</p>
              : (
                <div className="sb-rings">
                  {Object.entries(history).slice(-4).map(([id, h]) => {
                    const done = h.scores.reduce((a, x) => a + x.total, 0);
                    const right = h.scores.reduce((a, x) => a + x.score, 0);
                    const pct = done ? Math.round((right / done) * 100) : 0;
                    return <Ring key={id} pct={pct} label={shortName(h.name)} sub={`${h.scores.length} quiz${h.scores.length === 1 ? "" : "zes"}`} />;
                  })}
                </div>
              )}
          </div>
        </div>

        {/* ── Answer language ───────────────────────── */}
        <div className="sb-card sb-lang">
          <div className="sb-card-title">Answer language</div>
          <p className="sb-muted">Ask in any language. Answers, the tutor and your quiz come in the one you pick.</p>
          <div className="sb-lang-row" role="radiogroup" aria-label="Answer language">
            {LANGS.map(l => (
              <button key={l.code} role="radio" aria-checked={lang === l.code} className={`sb-lang-btn${lang === l.code ? " on" : ""}`} onClick={() => pickLang(l.code)}>
                {l.label}
              </button>
            ))}
          </div>
          <div className="sb-small">{LANGS.find(l => l.code === lang)?.note}. Formulas and key terms stay in English.</div>
        </div>
      </div>
    </section>
  );
}
