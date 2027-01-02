"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  FileText, MessageCircle, BarChart2,
  Search, Bell, Sparkles, Sun, Moon,
  ChevronRight, MoreHorizontal, ExternalLink, Trash2, Download,
  ArrowUpRight, Zap, Shield, Clock, TrendingUp, BookOpen,
  FileSearch, CheckCircle2, Upload, Users, Check,
  CreditCard, Bookmark, Settings, Menu, Link2,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { isAuthRetryableFetchError, type User } from "@supabase/supabase-js";
import { asUtc, readAgain } from "@/lib/dashboard-data";
import { reportError } from "@/lib/reportError";
import { prepareUpload, prepareLink, UPLOAD_ACCEPT } from "@/lib/to-pdf";
import OAuthSignupTracker from "@/app/components/OAuthSignupTracker";
import ErrorBoundary from "@/app/components/ErrorBoundary";
import Sidebar, { type DashTab } from "@/app/components/dashboard/Sidebar";
import WorkspaceTab from "@/app/components/dashboard/WorkspaceTab";
import { TEAM_SEATS } from "@/lib/team-seats";
import { CountUp, FillBar, DocCover, Reveal } from "@/app/components/dashboard/StatAnim";
import { NoteWall } from "@/app/components/landing/hm/NoteWall";
import StudyBoard from "@/app/components/dashboard/StudyBoard";
import ChapterTools from "@/app/components/dashboard/ChapterTools";
import { Events } from "@/lib/analytics";
import { STORAGE_KEY, SENT_KEY } from "@/lib/signup-source.mjs";

/* ── Types ─────────────────────────────────────────────────────────────── */
interface Doc {
  id: string;
  file_name: string;
  file_url: string;
  created_at: string;
}
/** A PDF a teammate shared with this user's Team workspace. */
interface SharedDoc extends Doc {
  workspace_name?: string;
}
interface Usage {
  pdfs: number;
  questions: number;
  maxPdfs: number;
  maxQuestions: number;
  loading: boolean;
  credits?: number;
}

/* ── Static data ────────────────────────────────────────────────────────── */
const CMD_ITEMS: { section: string; icon: string; label: string; kbd?: string; meta?: string; action: string }[] = [
  { section: "Actions",  icon: "↑", label: "Upload a new PDF",            kbd: "⌘U", action: "upload"   },
  { section: "Actions",  icon: "+", label: "Start a new conversation",    kbd: "⌘N", action: "new-conv" },
  { section: "Actions",  icon: "★", label: "Go Pro — unlimited everything",kbd: "⌘P", action: "pro"    },
  { section: "Navigate", icon: "₹", label: "Billing & subscription",      kbd: "⌘B", action: "billing"  },
  { section: "Navigate", icon: "⚙", label: "Settings",                    kbd: "⌘,", action: "settings" },
];


const TEMPLATES = [
  { n: "01", title: "Analyse a contract",        body: "Key clauses, renewal terms, and risk flags extracted in seconds." },
  { n: "02", title: "Read a research paper",     body: "Hypothesis, methodology, key findings, and limitations." },
  { n: "03", title: "Summarise an earnings call",body: "Key numbers, management tone, forward guidance extracted fast." },
];

/* ── Helpers ────────────────────────────────────────────────────────────── */
function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const h = Math.floor(diff / 3600000);
  if (h < 1) return "Just now";
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d === 1) return "Yesterday";
  return `${d}d ago`;
}

const staggerContainer = { hidden: {}, show: { transition: { staggerChildren: 0.07 } } };
const fadeUp = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] } } };

/** Shown in place of the documents when they could not be loaded, so that nobody takes them for lost. */
function DocsFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="ix-doc-card" role="alert" style={{ padding: "28px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
      <div>
        <div className="ix-doc-name" style={{ marginBottom: 4 }}>Your documents could not be loaded</div>
        <div className="ix-doc-summary">They are safe. This can happen on a slow connection.</div>
      </div>
      <button className="ix-btn-primary" onClick={onRetry}>Try again</button>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   TAB CONTENT — rendered for every tab except "overview"
   ════════════════════════════════════════════════════════════════════════════ */
function TabContent({
  tab, user, docs, docsLoaded, docsFailed, onRetryDocs, sharedDocs, plan, planTier, teamCover, subscriptionCancelled, usage, uploading, deleting,
  menuOpenId, setMenuOpenId, handleOpenDoc, handleDownloadDoc, handleDeleteDoc, onUpload,
  inviteCopied, handleCopyInvite, onTabChange, onUpgrade,
}: {
  tab: import("@/app/components/dashboard/Sidebar").DashTab;
  user: User | null;
  docs: { id: string; file_name: string; file_url: string; created_at: string }[];
  docsLoaded: boolean;
  docsFailed: boolean;
  onRetryDocs: () => void;
  sharedDocs: SharedDoc[];
  plan: "free" | "pro";
  planTier: "free" | "pro" | "team";
  teamCover: string | null;
  subscriptionCancelled: boolean;
  usage: { pdfs: number; questions: number; maxPdfs: number; maxQuestions: number; loading: boolean };
  uploading: boolean;
  deleting: string | null;
  menuOpenId: string | null;
  setMenuOpenId: (id: string | null) => void;
  handleOpenDoc: (url: string) => void;
  handleDownloadDoc: (url: string) => void;
  handleDeleteDoc: (id: string, url: string) => void;
  onUpload: () => void;
  inviteCopied: boolean;
  handleCopyInvite: () => void;
  onTabChange: (tab: import("@/app/components/dashboard/Sidebar").DashTab) => void;
  onUpgrade: (tier?: "pro" | "team") => void;
}) {
  function timeAgoLocal(iso: string) {
    const diff = Date.now() - new Date(iso).getTime();
    const h = Math.floor(diff / 3600000);
    if (h < 1) return "Just now";
    if (h < 24) return `${h}h ago`;
    const d = Math.floor(h / 24);
    if (d === 1) return "Yesterday";
    return `${d}d ago`;
  }

  const allDocs = docs;

  /* ── Documents tab ─────────────────────────────────────────── */
  if (tab === "documents") {
    return (
      <motion.div variants={staggerContainer} initial="hidden" animate="show" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="ix-doc-section-head">
          <div className="ix-section-title"><FileText size={16} /> All Documents{docsLoaded && ` (${allDocs.length})`}</div>
          <button className="ix-btn-primary" onClick={onUpload} disabled={uploading} style={{ padding: "7px 14px", fontSize: 12 }}>
            <Upload size={13} /> {uploading ? "Uploading…" : "Upload file"}
          </button>
        </div>
        {docsFailed ? <DocsFailed onRetry={onRetryDocs} /> : !docsLoaded ? (
          <p className="ix-doc-summary">Loading your library…</p>
        ) : allDocs.length === 0 ? (
          <div style={{ textAlign: "center", padding: "52px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
            <div style={{ width: 72, height: 72, borderRadius: 20, background: "var(--brand-bg)", border: "1.5px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <FileText size={32} style={{ color: "var(--accent)" }} />
            </div>
            <div>
              <p style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 700, color: "var(--text)" }}>Upload your first PDF</p>
              <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.6, maxWidth: 280 }}>Ask questions, get instant answers, and extract insights from any document.</p>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%", maxWidth: 280 }}>
              {[{ icon: "💬", text: "Ask questions in plain English" }, { icon: "📌", text: "Get cited, page-accurate answers" }, { icon: "⚡", text: "Summarize in seconds" }].map((f, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", borderRadius: 10, background: "var(--bg-hover)", fontSize: 12.5, color: "var(--text-secondary)" }}>
                  <span>{f.icon}</span><span>{f.text}</span>
                </div>
              ))}
            </div>
            <button className="ix-btn-primary" onClick={onUpload} disabled={uploading} style={{ padding: "10px 24px", fontSize: 13.5 }}>
              <Upload size={14} /> {uploading ? "Uploading…" : "Upload your first file"}
            </button>
          </div>
        ) : (
          <motion.div className="ix-doc-grid" variants={staggerContainer}>
            {allDocs.map((doc, i) => {
              const isNew = i === 0;
              const cleanName = doc.file_name.replace(/\.pdf$/i, "");
              return (
                <motion.div key={doc.id} variants={fadeUp}>
                  <div className="ix-doc-card">
                    <div className="ix-doc-thumb" style={{ height: 80 }}>
                      <div className="ix-doc-thumb-icon"><FileText size={20} /></div>
                      <span className={`ix-doc-badge ${isNew ? "new" : "read"}`}>{isNew ? "New" : "Read"}</span>
                    </div>
                    <div className="ix-doc-body">
                      <div className="ix-doc-name" title={cleanName}>{cleanName}</div>
                      <div className="ix-doc-meta">
                        <span>{timeAgoLocal(doc.created_at)}</span>
                      </div>
                    </div>
                    <div className="ix-doc-footer">
                      <div className="ix-doc-actions">
                        <button className="ix-doc-open-btn" onClick={() => doc.file_url && handleOpenDoc(doc.file_url)} disabled={!doc.file_url || deleting === doc.id}>
                          <ExternalLink size={11} /> {deleting === doc.id ? "…" : "Open"}
                        </button>
                        {doc.file_url && (
                          <div className="ix-doc-more-btn" onClick={e => { e.stopPropagation(); setMenuOpenId(menuOpenId === doc.id ? null : doc.id); }}>
                            <MoreHorizontal size={14} />
                            {menuOpenId === doc.id && (
                              <div className="ix-doc-menu" onClick={e => e.stopPropagation()}>
                                <button className="ix-doc-menu-item" onClick={() => { setMenuOpenId(null); handleOpenDoc(doc.file_url); }}><ExternalLink size={13} /> Open</button>
                                <button className="ix-doc-menu-item" onClick={() => { setMenuOpenId(null); handleDownloadDoc(doc.file_url); }}><Download size={13} /> Download</button>
                                <button className={`ix-doc-menu-item danger${plan !== "pro" ? " locked" : ""}`} onClick={() => handleDeleteDoc(doc.id, doc.file_url)}><Trash2 size={13} /> Delete</button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}
        {sharedDocs.length > 0 && (
          <>
            <div className="ix-doc-section-head">
              <div className="ix-section-title"><Users size={16} /> Shared with your team ({sharedDocs.length})</div>
            </div>
            <div className="ix-doc-grid">
              {sharedDocs.map(doc => {
                const cleanName = doc.file_name.replace(/\.pdf$/i, "");
                return (
                  <div key={doc.id} className="ix-doc-card">
                    <div className="ix-doc-thumb" style={{ height: 80 }}>
                      <div className="ix-doc-thumb-icon"><FileText size={20} /></div>
                      <span className="ix-doc-badge read">Shared</span>
                    </div>
                    <div className="ix-doc-body">
                      <div className="ix-doc-name" title={cleanName}>{cleanName}</div>
                      <div className="ix-doc-meta">
                        <span>{doc.workspace_name}</span>
                      </div>
                    </div>
                    <div className="ix-doc-footer">
                      <div className="ix-doc-actions">
                        <button className="ix-doc-open-btn" onClick={() => handleOpenDoc(doc.file_url)}>
                          <ExternalLink size={11} /> Open
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </motion.div>
    );
  }

  /* ── Analytics tab ─────────────────────────────────────────── */
  if (tab === "analytics") {
    return (
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="ix-doc-section-head">
          <div className="ix-section-title"><BarChart2 size={16} /> Analytics</div>
        </div>
        <div className="ix-stats-row">
          {[
            { label: "Documents", val: docsLoaded ? String(docs.length).padStart(2,"0") : "–", sub: "Total uploaded" },
            { label: "Questions", val: String(usage.questions).padStart(2,"0"), sub: "Asked so far" },
            { label: "Remaining", val: Math.max(0, (usage.maxQuestions||50) - usage.questions) === Infinity ? "∞" : String(Math.max(0,(usage.maxQuestions||50)-usage.questions)).padStart(2,"0"), sub: "Questions left" },
            { label: "Plan",      val: planTier === "team" ? "Team" : planTier === "pro" ? "Pro" : "Free", sub: usage.maxPdfs === Infinity ? "Unlimited" : `${usage.maxPdfs} PDF limit` },
          ].map(s => (
            <div key={s.label} className="ix-stat-card">
              <div className="ix-stat-val">{s.val}</div>
              <div className="ix-stat-label">{s.label}</div>
              <div className="ix-stat-sub">{s.sub}</div>
            </div>
          ))}
        </div>
        <div className="ix-chart-card">
          <div style={{ padding: "16px 0 8px", color: "var(--text-secondary)", fontSize: 13 }}>
            Detailed analytics are available on the Pro plan.
          </div>
          {plan === "free" && (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button className="ix-btn-primary" style={{ width: "fit-content" }} onClick={() => onUpgrade("pro")}>
                <ArrowUpRight size={14} /> Go Pro — ₹299/month
              </button>
              <button className="ix-btn-primary" style={{ width: "fit-content", background: "var(--bg-card)", color: "var(--text-1)", border: "1px solid var(--border)" }} onClick={() => onUpgrade("team")}>
                <ArrowUpRight size={14} /> Go Team — ₹999/month
              </button>
            </div>
          )}
        </div>
      </motion.div>
    );
  }

  /* ── Billing tab ───────────────────────────────────────────── */
  if (tab === "billing") {
    // One answer for "which plan is this account on": an older paid account can have plan "pro" with no tier saved
    const tier = planTier !== "free" ? planTier : plan === "pro" ? "pro" : "free";
    return (
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="ix-doc-section-head">
          <div className="ix-section-title"><CreditCard size={16} /> Billing</div>
        </div>
        {/* Current plan, with what is used so far on the free plan */}
        <div className="ix-bill-now">
          <div className="ix-banner-left">
            <div className="ix-banner-icon"><Shield size={20} /></div>
            <div>
              <div className="ix-banner-title">Current plan: {tier === "team" ? "Team" : tier === "pro" ? "Pro" : "Free"}</div>
              <div className="ix-banner-sub">
                {teamCover
                  ? `Your workspace "${teamCover}" is on the Team plan, so you have unlimited PDFs and questions.`
                  : tier === "team"
                  ? `Unlimited PDFs and questions for you and the people in your workspace, up to ${TEAM_SEATS} people.`
                  : tier === "pro"
                    ? "You have unlimited documents and questions."
                    : "Free for life. Upgrade when you need more."}
              </div>
            </div>
          </div>
          {tier === "free" ? (
            <div className="ix-bill-meters">
              {[
                { label: "PDFs", used: usage.pdfs, max: usage.maxPdfs },
                { label: "Questions", used: usage.questions, max: usage.maxQuestions },
              ].map((m) => (
                <div key={m.label} className="ix-bill-meter">
                  <div className="ix-bill-meter-top"><span>{m.label}</span><strong>{m.used} of {m.max} used</strong></div>
                  <div className="ix-bill-track" role="progressbar" aria-label={`${m.label} used`} aria-valuemin={0} aria-valuemax={m.max} aria-valuenow={Math.min(m.used, m.max)}>
                    <motion.div className="ix-bill-fill" initial={{ width: 0 }} animate={{ width: `${m.max ? Math.min(100, (m.used / m.max) * 100) : 0}%` }} transition={{ duration: 0.7, delay: 0.15, ease: "easeOut" }} />
                  </div>
                </div>
              ))}
            </div>
          ) : teamCover ? (
            <button className="ix-banner-cta alt" onClick={() => onTabChange("members")} style={{ cursor: "pointer" }}>
              <Users size={14} /> See your workspace
            </button>
          ) : (
            <button className="ix-banner-cta alt" onClick={() => onTabChange("settings")} style={{ cursor: "pointer" }}>
              <Settings size={14} /> Manage or cancel in Settings
            </button>
          )}
        </div>

        {/* The three plans. Limits match lib/limits.js and lib/subscription.ts; prices match handleUpgrade. */}
        <div className="ix-bill-plans">
          {([
            { id: "free", name: "Free", price: "₹0", per: "forever", items: ["10 PDFs, up to 100 pages each", "50 questions", "5 flashcard sets and quizzes", "Page numbers on every answer"] },
            { id: "pro", name: "Pro", price: "₹299", per: "per month", strip: "For daily study", items: ["Unlimited PDFs, up to 500 pages each", "Unlimited questions", "Unlimited flashcards and quizzes", "Page numbers on every answer"] },
            { id: "team", name: "Team", price: "₹999", per: "per month", items: [`Everything in Pro for up to ${TEAM_SEATS} people`, "Team workspace: invite people with a link", "Share PDFs with your team", "Member and Admin roles, activity log"] },
          ] as const).map((p, i) => {
            const current = tier === p.id;
            const canBuy = p.id !== "free" && !current && !(tier === "team" && p.id === "pro");
            return (
              <motion.div key={p.id} className={`ix-bill-plan${p.id === "pro" ? " main" : ""}${current ? " current" : ""}`}
                initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.08 + i * 0.07 }}>
                {"strip" in p && <p className="ix-bill-strip">{p.strip}</p>}
                <div className="ix-bill-plan-body">
                  <p className="ix-bill-name">{p.name}{current && <span className="ix-bill-tag">{teamCover ? "Your team's plan" : "Your plan"}</span>}</p>
                  <p className="ix-bill-price">{p.price}<span>{p.per}</span></p>
                  <ul>
                    {p.items.map((it) => <li key={it}><Check size={15} aria-hidden /> {it}</li>)}
                  </ul>
                  {canBuy ? (
                    <button className={`ix-banner-cta${p.id === "pro" ? "" : " alt"}`} onClick={() => onUpgrade(p.id as "pro" | "team")} style={{ cursor: "pointer" }}>
                      {p.id === "pro" ? <ArrowUpRight size={14} /> : <Users size={14} />} Upgrade to {p.name}
                    </button>
                  ) : (
                    <p className="ix-bill-here">{current ? (teamCover ? "Paid by your workspace owner" : "You are on this plan") : "Included in your plan"}</p>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
        <p className="ix-bill-fine">Payments are handled by Razorpay. You can cancel a paid plan any time in Settings.</p>
      </motion.div>
    );
  }

  /* ── Members tab ───────────────────────────────────────────── */
  if (tab === "members") {
    return <WorkspaceTab userId={user?.id ?? ""} onUpgrade={() => onUpgrade("team")} docs={docs} onOpenDoc={handleOpenDoc} />;
  }

  /* ── Conversations tab ─────────────────────────────────────── */
  if (tab === "conversations") {
    return (
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="ix-doc-section-head">
          <div className="ix-section-title"><MessageCircle size={16} /> Conversations</div>
        </div>
        <div className="ix-card">
          <div style={{ padding: "32px", textAlign: "center", color: "var(--text-tertiary)", fontSize: 14 }}>
            <MessageCircle size={36} style={{ opacity: 0.3, marginBottom: 12 }} />
            <p style={{ marginBottom: 12 }}>Open a document to start a conversation with your PDF.</p>
            <button className="ix-btn-primary" onClick={() => onTabChange("documents")}>
              <FileText size={14} /> Go to Documents
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  /* ── Saved tab ─────────────────────────────────────────────── */
  if (tab === "saved") {
    return (
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="ix-doc-section-head">
          <div className="ix-section-title"><Bookmark size={16} /> Saved Items</div>
        </div>
        <div className="ix-card">
          <div style={{ padding: "48px 32px", textAlign: "center", color: "var(--text-tertiary)", fontSize: 14 }}>
            <Bookmark size={36} style={{ opacity: 0.25, marginBottom: 12 }} />
            <p style={{ fontWeight: 600, color: "var(--text)", marginBottom: 6 }}>No saved items yet</p>
            <p>Bookmark responses and citations from your conversations to find them here.</p>
          </div>
        </div>
      </motion.div>
    );
  }

  /* ── Planner tab ───────────────────────────────────────────── */
  if (tab === "planner") {
    return <PlannerTab />;
  }

  /* ── Settings tab ───────────────────────────────────────────── */
  if (tab === "settings") {
    return <SettingsPanel user={user} plan={plan} planTier={planTier} teamCover={teamCover} subscriptionCancelled={subscriptionCancelled} onUpgrade={onUpgrade} usage={usage} />;
  }

  return null;
}

/* ════════════════════════════════════════════════════════════════════════════
   PLANNER TAB
   ════════════════════════════════════════════════════════════════════════════ */
interface StudyPlan {
  id: string;
  title: string;
  exam_date: string;
  hours_per_day: number;
  subjects: { name: string; chapters?: number }[];
  schedule: { week: number; label: string; days: { day: string; subject: string; topic: string; hours: number; completed: boolean }[] }[];
  created_at: string;
}

function PlannerTab() {
  const [plans,       setPlans]       = useState<StudyPlan[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [showForm,    setShowForm]    = useState(false);
  const [generating,  setGenerating]  = useState(false);
  const [expandedId,  setExpandedId]  = useState<string | null>(null);
  const [genError,    setGenError]    = useState<string | null>(null);

  /* form state */
  const [title,       setTitle]       = useState("");
  const [examDate,    setExamDate]    = useState("");
  const [hoursPerDay, setHoursPerDay] = useState(2);
  const [subjects,    setSubjects]    = useState([{ name: "", chapters: "" }]);

  useEffect(() => {
    fetch("/api/planner", { credentials: "include" })
      .then(r => r.json())
      .then(d => { setPlans(d.plans ?? []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const addSubject    = () => setSubjects(prev => [...prev, { name: "", chapters: "" }]);
  const removeSubject = (i: number) => setSubjects(prev => prev.filter((_, idx) => idx !== i));
  const updateSubject = (i: number, field: "name" | "chapters", value: string) =>
    setSubjects(prev => prev.map((s, idx) => idx === i ? { ...s, [field]: value } : s));

  const handleGenerate = async () => {
    const valid = subjects.filter(s => s.name.trim());
    if (!valid.length || !examDate || !hoursPerDay) {
      setGenError("Please fill exam date and at least one subject."); return;
    }
    setGenError(null);
    setGenerating(true);
    try {
      const res = await fetch("/api/planner/generate", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || "My Study Plan",
          subjects: valid.map(s => ({ name: s.name.trim(), chapters: s.chapters ? parseInt(s.chapters) : undefined })),
          examDate, hoursPerDay,
        }),
        credentials: "include",
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      const r2 = await fetch("/api/planner", { credentials: "include" });
      const d2 = await r2.json();
      setPlans(d2.plans ?? []);
      setExpandedId(data.id);
      setShowForm(false);
      setTitle(""); setExamDate(""); setHoursPerDay(2); setSubjects([{ name: "", chapters: "" }]);
    } catch (e: unknown) {
      setGenError(e instanceof Error ? e.message : "Generation failed");
    } finally { setGenerating(false); }
  };

  const handleToggleDay = async (planId: string, weekIdx: number, dayIdx: number, completed: boolean) => {
    setPlans(prev => prev.map(p => {
      if (p.id !== planId) return p;
      const schedule = JSON.parse(JSON.stringify(p.schedule));
      if (schedule[weekIdx]?.days?.[dayIdx]) schedule[weekIdx].days[dayIdx].completed = completed;
      return { ...p, schedule };
    }));
    await fetch("/api/planner", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: planId, weekIdx, dayIdx, completed }),
      credentials: "include",
    }).catch(() => {});
  };

  const handleDeletePlan = async (id: string) => {
    if (!confirm("Delete this study plan?")) return;
    await fetch(`/api/planner?id=${id}`, { method: "DELETE", credentials: "include" });
    setPlans(prev => prev.filter(p => p.id !== id));
    if (expandedId === id) setExpandedId(null);
  };

  const doneCount = (plan: StudyPlan) => plan.schedule.flatMap(w => w.days).filter(d => d.completed).length;
  const totalDays = (plan: StudyPlan) => plan.schedule.flatMap(w => w.days).length;

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
      style={{ display: "flex", flexDirection: "column", gap: 20 }}>

      {/* Header row */}
      <div className="ix-doc-section-head">
        <div className="ix-section-title"><BookOpen size={16} /> Study Planner</div>
        <button className="ix-btn-primary" onClick={() => setShowForm(v => !v)} style={{ padding: "7px 14px", fontSize: 12 }}>
          {showForm ? "Cancel" : "+ New Plan"}
        </button>
      </div>

      {/* Create plan form */}
      {showForm && (
        <div className="ix-planner-form">
          <div className="ix-planner-form-head">
            <span className="ix-planner-form-title"><BookOpen size={15} /> Create Study Plan</span>
          </div>

          <div className="ix-planner-field">
            <label className="ix-planner-label">Plan Title (optional)</label>
            <input className="ix-planner-input" value={title} onChange={e => setTitle(e.target.value)}
              placeholder="e.g. JEE Mains 2025" />
          </div>

          <div className="ix-planner-row-2">
            <div className="ix-planner-field">
              <label className="ix-planner-label">Exam Date</label>
              <input className="ix-planner-input" type="date" value={examDate}
                onChange={e => setExamDate(e.target.value)} />
            </div>
            <div className="ix-planner-field">
              <label className="ix-planner-label">Study Hours / Day</label>
              <select className="ix-planner-input" value={hoursPerDay}
                onChange={e => setHoursPerDay(parseInt(e.target.value))}>
                {[1,2,3,4,5,6,7,8].map(h => (
                  <option key={h} value={h}>{h}h per day</option>
                ))}
              </select>
            </div>
          </div>

          <div className="ix-planner-field">
            <label className="ix-planner-label">Subjects</label>
            <div className="ix-planner-subjects">
              {subjects.map((s, i) => (
                <div key={i} className="ix-planner-subject-row">
                  <input className="ix-planner-input ix-planner-subject-name"
                    value={s.name} onChange={e => updateSubject(i, "name", e.target.value)}
                    placeholder={`Subject ${i + 1} (e.g. Physics)`} />
                  <input className="ix-planner-input ix-planner-subject-ch"
                    value={s.chapters} onChange={e => updateSubject(i, "chapters", e.target.value)}
                    placeholder="Chapters" type="number" min={1} />
                  {subjects.length > 1 && (
                    <button className="ix-planner-subject-rm" onClick={() => removeSubject(i)}>×</button>
                  )}
                </div>
              ))}
              <button className="ix-planner-add-subject" onClick={addSubject}>+ Add Subject</button>
            </div>
          </div>

          {genError && <p style={{ fontSize: 12, color: "#ef4444" }}>{genError}</p>}

          <button className="ix-planner-generate-btn" onClick={handleGenerate} disabled={generating}>
            {generating ? <><div className="ix-planner-gen-spinner" /> Generating…</> : <><Sparkles size={14} /> Generate Plan</>}
          </button>
        </div>
      )}

      {/* Plans list */}
      {loading ? (
        <div style={{ textAlign: "center", padding: "48px 0", color: "var(--text-tertiary)", fontSize: 14 }}>
          <div style={{ width: 24, height: 24, border: "3px solid var(--border)", borderTopColor: "var(--accent, #F5B942)", borderRadius: "50%", animation: "ix-spin .7s linear infinite", margin: "0 auto 12px" }} />
          Loading plans…
        </div>
      ) : plans.length === 0 ? (
        <div className="ix-card">
          <div className="ix-planner-empty">
            <div className="ix-planner-empty-icon">📅</div>
            <div className="ix-planner-empty-title">No study plans yet</div>
            <div className="ix-planner-empty-sub">Create your first AI-powered study plan. Add your subjects, exam date, and daily hours — Lexi will build a week-by-week schedule.</div>
            <button className="ix-btn-primary" onClick={() => setShowForm(true)} style={{ marginTop: 8 }}>
              <Sparkles size={13} /> Create Plan
            </button>
          </div>
        </div>
      ) : (
        plans.map(plan => {
          const done  = doneCount(plan);
          const total = totalDays(plan);
          const pct   = total ? Math.round((done / total) * 100) : 0;
          const isExpanded = expandedId === plan.id;
          return (
            <div key={plan.id} className="ix-planner-card">
              <div className="ix-planner-card-head" onClick={() => setExpandedId(isExpanded ? null : plan.id)}>
                <div className="ix-planner-card-info">
                  <div className="ix-planner-card-title">{plan.title}</div>
                  <div className="ix-planner-card-meta">
                    <span className="ix-planner-meta-pill">📅 {new Date(plan.exam_date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
                    <span className="ix-planner-meta-pill">⏱ {plan.hours_per_day}h/day</span>
                    <span className="ix-planner-meta-pill">✅ {done}/{total} days</span>
                  </div>
                  <div className="ix-planner-progress-bar" style={{ marginTop: 6 }}>
                    <div className="ix-planner-progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
                <div className="ix-planner-card-actions">
                  <button className="ix-planner-del-btn" onClick={e => { e.stopPropagation(); handleDeletePlan(plan.id); }}>🗑</button>
                  <button className="ix-planner-expand-btn">{isExpanded ? "▲" : "▼"}</button>
                </div>
              </div>

              {isExpanded && (
                <div className="ix-planner-schedule">
                  {plan.schedule.map((week, wIdx) => (
                    <div key={wIdx} className="ix-planner-week">
                      <div className="ix-planner-week-label">{week.label || `Week ${week.week}`}</div>
                      {week.days.map((day, dIdx) => (
                        <div key={dIdx} className={`ix-planner-day-row${day.completed ? " done" : ""}`}>
                          <input
                            type="checkbox" className="ix-planner-day-check"
                            checked={!!day.completed}
                            onChange={e => handleToggleDay(plan.id, wIdx, dIdx, e.target.checked)}
                          />
                          <div className="ix-planner-day-info">
                            <div className="ix-planner-day-header">
                              <span className="ix-planner-day-name">{day.day}</span>
                              <span className="ix-planner-day-subject">{day.subject}</span>
                              <span className="ix-planner-day-hours">{day.hours}h</span>
                            </div>
                            <div className="ix-planner-day-topic">{day.topic}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })
      )}
    </motion.div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   SETTINGS PANEL
   ════════════════════════════════════════════════════════════════════════════ */
function SettingsPanel({ user, plan, planTier, teamCover, subscriptionCancelled, onUpgrade, usage }: {
  user: User | null;
  plan: "free" | "pro";
  planTier: "free" | "pro" | "team";
  teamCover: string | null;
  subscriptionCancelled: boolean;
  onUpgrade: (tier?: "pro" | "team") => void;
  usage: { pdfs: number; questions: number; maxPdfs: number; maxQuestions: number; loading: boolean };
}) {
  const router = useRouter();

  const [displayName, setDisplayName] = useState(user?.user_metadata?.full_name ?? "");
  const [saving,      setSaving]      = useState(false);
  const [saveMsg,     setSaveMsg]     = useState<{ ok: boolean; text: string } | null>(null);
  const [pwdSent,     setPwdSent]     = useState(false);
  const [pwdSending,  setPwdSending]  = useState(false);

  interface MemoryData { preferences: string; topics: string[]; summary: string; }
  const [memory,      setMemory]      = useState<MemoryData | null>(null);
  const [memReset,    setMemReset]    = useState(false);
  const [cancelLoad,  setCancelLoad]  = useState(false);
  const [cancelMsg,   setCancelMsg]   = useState<{ ok: boolean; text: string } | null>(null);

  const handleCancelSub = async () => {
    if (!confirm("Cancel your subscription? You keep access until the current period ends.")) return;
    setCancelLoad(true); setCancelMsg(null);
    const res = await fetch("/api/razorpay/cancel-subscription", { method: "POST", credentials: "include" }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setCancelLoad(false);
    setCancelMsg(res?.ok ? { ok: true, text: data.message || "Subscription cancelled." } : { ok: false, text: data.error || "Failed to cancel." });
  };

  useEffect(() => {
    fetch("/api/memory", { credentials: "include" })
      .then(r => r.json()).then(d => setMemory(d)).catch(() => {});
  }, []);

  const email = user?.email ?? "";

  const handleSaveProfile = async () => {
    setSaving(true); setSaveMsg(null);
    const { error } = await supabase.auth.updateUser({ data: { full_name: displayName } });
    setSaving(false);
    setSaveMsg(error ? { ok: false, text: error.message } : { ok: true, text: "Profile updated." });
  };

  const handlePasswordReset = async () => {
    if (!email) return;
    setPwdSending(true);
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setPwdSending(false);
    setPwdSent(true);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/");
  };

  const row: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 6 };
  const label: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" };
  const input: React.CSSProperties = {
    padding: "9px 12px", borderRadius: 8, border: "1px solid var(--border)",
    background: "var(--bg)", color: "var(--text)", fontSize: 14, outline: "none",
    fontFamily: "inherit", transition: "border-color .15s",
  };
  const section: React.CSSProperties = {
    background: "var(--bg-secondary)", border: "1px solid var(--border)",
    borderRadius: 14, padding: "20px 24px", display: "flex", flexDirection: "column", gap: 16,
  };
  const sectionTitle: React.CSSProperties = {
    fontSize: 13, fontWeight: 700, color: "var(--text)", marginBottom: 4,
    display: "flex", alignItems: "center", gap: 7,
  };
  const divider: React.CSSProperties = { border: "none", borderTop: "1px solid var(--border)", margin: "4px 0" };

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
      style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 640 }}>

      {/* ── Profile ───────────────────────────────────────────── */}
      <div style={section}>
        <div style={sectionTitle}><Settings size={15} color="var(--accent)" /> Profile</div>
        <hr style={divider} />
        <div style={row}>
          <label style={label}>Display name</label>
          <input
            style={input}
            value={displayName}
            onChange={e => setDisplayName(e.target.value)}
            placeholder="Your name"
            onFocus={e => (e.target.style.borderColor = "var(--accent)")}
            onBlur={e => (e.target.style.borderColor = "var(--border)")}
          />
        </div>
        <div style={row}>
          <label style={label}>Email address</label>
          <input style={{ ...input, background: "var(--bg-hover)", color: "var(--text-tertiary)", cursor: "not-allowed" }} value={email} readOnly />
          <span style={{ fontSize: 11, color: "var(--text-tertiary)" }}>Email cannot be changed here.</span>
        </div>
        {saveMsg && (
          <p style={{ fontSize: 12, color: saveMsg.ok ? "var(--accent)" : "var(--red)", margin: 0 }}>{saveMsg.text}</p>
        )}
        <button className="ix-btn-primary" style={{ width: "fit-content", padding: "8px 18px", fontSize: 13 }}
          onClick={handleSaveProfile} disabled={saving}>
          {saving ? "Saving…" : "Save changes"}
        </button>
      </div>

      {/* ── Security ──────────────────────────────────────────── */}
      <div style={section}>
        <div style={sectionTitle}><Shield size={15} color="var(--accent)" /> Security</div>
        <hr style={divider} />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <div>
            <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text)", margin: 0 }}>Password</p>
            <p style={{ fontSize: 12, color: "var(--text-tertiary)", margin: "3px 0 0" }}>We'll send a reset link to {email}.</p>
          </div>
          {pwdSent ? (
            <p style={{ fontSize: 12, color: "var(--accent)", fontWeight: 600 }}>✓ Reset link sent — check your email.</p>
          ) : (
            <button className="ix-btn-secondary" style={{ fontSize: 13, padding: "8px 16px" }}
              onClick={handlePasswordReset} disabled={pwdSending}>
              {pwdSending ? "Sending…" : "Send reset link"}
            </button>
          )}
        </div>
      </div>

      {/* ── Plan ──────────────────────────────────────────────── */}
      <div style={section}>
        <div style={sectionTitle}><CreditCard size={15} color="var(--accent)" /> Plan &amp; Billing</div>
        <hr style={divider} />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <div>
            <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text)", margin: 0 }}>
              {planTier === "team" ? "Team plan" : planTier === "pro" ? "Pro plan" : "Free plan"}
              {subscriptionCancelled && <span style={{ marginLeft: 8, fontSize: 11, color: "var(--text-tertiary)", fontWeight: 400 }}>(cancels at period end)</span>}
            </p>
            <p style={{ fontSize: 12, color: "var(--text-tertiary)", margin: "3px 0 0" }}>
              {teamCover ? `Through your workspace "${teamCover}". Unlimited documents and questions.` : planTier === "team" ? `Unlimited documents and questions for up to ${TEAM_SEATS} people in your workspace.` : planTier === "pro" ? "Unlimited documents and questions." : "10 PDFs · 50 questions, free for life."}
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {plan === "free" ? (
              <>
                <button className="ix-btn-primary" style={{ fontSize: 13, padding: "8px 16px", cursor: "pointer" }} onClick={() => onUpgrade("pro")}>
                  <ArrowUpRight size={13} /> Upgrade to Pro
                </button>
                <button className="ix-btn-secondary" style={{ fontSize: 13, padding: "8px 16px", cursor: "pointer" }} onClick={() => onUpgrade("team")}>
                  <ArrowUpRight size={13} /> Go Team
                </button>
              </>
            ) : teamCover ? null : !subscriptionCancelled ? (
              <button
                style={{ padding: "8px 16px", borderRadius: 9, border: "1px solid rgba(239,68,68,0.3)", background: "none",
                  color: "var(--red)", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}
                onClick={handleCancelSub} disabled={cancelLoad}>
                {cancelLoad ? "Cancelling…" : "Cancel subscription"}
              </button>
            ) : null}
          </div>
        </div>
        {cancelMsg && (
          <p style={{ fontSize: 12, margin: "4px 0 0", color: cancelMsg.ok ? "var(--accent)" : "var(--red)" }}>{cancelMsg.text}</p>
        )}
      </div>

      {/* ── Usage ─────────────────────────────────────────────── */}
      <div style={section}>
        <div style={sectionTitle}><BarChart2 size={15} color="var(--accent)" /> Usage</div>
        <hr style={divider} />
        {usage.loading ? (
          <p style={{ fontSize: 13, color: "var(--text-tertiary)", margin: 0 }}>Loading…</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {[
              { label: "Documents", used: usage.pdfs, max: usage.maxPdfs },
              { label: "Questions", used: usage.questions, max: usage.maxQuestions },
            ].map(({ label, used, max }) => {
              const pct = plan === "pro" ? 100 : Math.min(100, Math.round((used / Math.max(max, 1)) * 100));
              return (
                <div key={label}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>{label}</span>
                    <span style={{ fontSize: 12, color: "var(--text-tertiary)" }}>
                      {plan === "pro" ? `${used} (unlimited)` : `${used} / ${max}`}
                    </span>
                  </div>
                  <div style={{ height: 6, borderRadius: 4, background: "var(--border)", overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${pct}%`, borderRadius: 4, background: pct >= 90 ? "var(--red, #ef4444)" : "var(--accent)" }} />
                  </div>
                </div>
              );
            })}
            {plan === "free" && (
              <button className="ix-btn-primary" style={{ width: "fit-content", fontSize: 12, padding: "6px 14px", marginTop: 2 }}
                onClick={() => onUpgrade("pro")}>
                <ArrowUpRight size={12} /> Upgrade for unlimited
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── Personalization ───────────────────────────────────── */}
      <div style={section}>
        <div style={sectionTitle}><Sparkles size={15} color="var(--accent)" /> Personalization</div>
        <hr style={divider} />
        {memory === null ? (
          <p style={{ fontSize: 13, color: "var(--text-tertiary)", margin: 0 }}>Loading…</p>
        ) : memory.summary ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <p style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", margin: "0 0 4px" }}>What Intellixy knows about you</p>
              <p style={{ fontSize: 13, color: "var(--text)", margin: 0 }}>{memory.summary}</p>
            </div>
            {memory.topics && memory.topics.length > 0 && (
              <div>
                <p style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", margin: "0 0 6px" }}>Topics you explore</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {memory.topics.map((t, i) => (
                    <span key={i} style={{ fontSize: 12, padding: "3px 10px", borderRadius: 20, background: "var(--brand-bg)", color: "var(--accent)", border: "1px solid var(--border)" }}>{t}</span>
                  ))}
                </div>
              </div>
            )}
            <button
              style={{ padding: "7px 14px", borderRadius: 8, border: "1px solid var(--border)", background: "none",
                color: "var(--text-secondary)", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", width: "fit-content" }}
              onClick={async () => {
                setMemReset(true);
                await fetch("/api/memory", { method: "DELETE", credentials: "include" }).catch(() => {});
                setMemory({ preferences: "", topics: [], summary: "" });
                setMemReset(false);
              }}
              disabled={memReset}
            >
              {memReset ? "Resetting…" : "Reset memory"}
            </button>
          </div>
        ) : (
          <p style={{ fontSize: 13, color: "var(--text-tertiary)", margin: 0 }}>
            No personalization data yet. Chat with a document to let Intellixy learn your preferences.
          </p>
        )}
      </div>

      {/* ── Danger zone ───────────────────────────────────────── */}
      <div style={{ ...section, borderColor: "rgba(239,68,68,0.18)", background: "rgba(239,68,68,0.03)" }}>
        <div style={{ ...sectionTitle, color: "var(--red)" }}>Danger zone</div>
        <hr style={{ ...divider, borderColor: "rgba(239,68,68,0.12)" }} />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <div>
            <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text)", margin: 0 }}>Sign out</p>
            <p style={{ fontSize: 12, color: "var(--text-tertiary)", margin: "3px 0 0" }}>Sign out of your account on this device.</p>
          </div>
          <button
            style={{ padding: "8px 16px", borderRadius: 9, border: "1px solid rgba(239,68,68,0.3)", background: "none",
              color: "var(--red)", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}
            onClick={handleSignOut}>
            Sign out
          </button>
        </div>
      </div>
    </motion.div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   DASHBOARD PAGE
   ════════════════════════════════════════════════════════════════════════════ */
export default function DashboardPage() {
  const router = useRouter();

  /* ── Auth + data state ──────────────────────────────────────────────────── */
  const [user,                  setUser]                 = useState<User | null>(null);
  const [loading,               setLoading]              = useState(true);
  const [docs,                  setDocs]                 = useState<Doc[]>([]);
  const [sharedDocs,            setSharedDocs]           = useState<SharedDoc[]>([]);
  const [docsLoaded,            setDocsLoaded]           = useState(false);
  const [docsFailed,            setDocsFailed]           = useState(false);
  const [ownPlan,               setPlan]                 = useState<"free" | "pro">("free");
  const [ownTier,               setPlanTier]             = useState<"free" | "pro" | "team">("free");
  // Name of the workspace whose Team plan covers this account, when the account has no paid plan of its own
  const [teamCover,             setTeamCover]            = useState<string | null>(null);
  const plan:     "free" | "pro"          = teamCover ? "pro"  : ownPlan;
  const planTier: "free" | "pro" | "team" = teamCover ? "team" : ownTier;
  const [proExpiresAt,          setProExpiresAt]         = useState<string | null>(null);
  const [graceUntil,            setGraceUntil]           = useState<string | null>(null);
  const [isTrial,               setIsTrial]              = useState(false);
  const [trialEnd,              setTrialEnd]             = useState<string | null>(null);
  const [subscriptionSource,    setSubscriptionSource]   = useState<string | null>(null);
  const [subscriptionCancelled, setSubscriptionCancelled]= useState(false);
  const [usage,                 setUsage]                = useState<Usage>({
    pdfs: 0, questions: 0, maxPdfs: 10, maxQuestions: 50, loading: true,
  });

  /* ── UI state ───────────────────────────────────────────────────────────── */
  const [darkMode,     setDarkMode]     = useState(false);
  const [activeTab,    setActiveTab]    = useState<DashTab>("overview");
  const [cmdOpen,      setCmdOpen]      = useState(false);
  const [navOpen,      setNavOpen]      = useState(false); // side menu, phones only
  const [cmdQuery,     setCmdQuery]     = useState("");
  const [cmdIdx,       setCmdIdx]       = useState(0);
  const [glowPos,      setGlowPos]      = useState({ x: 100, y: 100 });
  const [toastShow,    setToastShow]    = useState(false);
  const [toastIn,      setToastIn]      = useState(false);
  const [toastMsg,     setToastMsg]     = useState("");
  const [toastVariant, setToastVariant] = useState<"ok"|"err">("ok");
  const [inviteCopied, setInviteCopied] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboardStep,    setOnboardStep]    = useState(0);
  const [uploading,    setUploading]    = useState(false);
  const [greeting,     setGreeting]     = useState<string>("Good morning");
  const [todayLabel,   setTodayLabel]   = useState<string>("");
  const [heroDate,     setHeroDate]     = useState<string>("");
  const [uploadError,  setUploadError]  = useState<string | null>(null);
  const [linkOpen,     setLinkOpen]     = useState(false);
  const [linkUrl,      setLinkUrl]      = useState("");
  const [linkError,    setLinkError]    = useState<string | null>(null);
  const [menuOpenId,   setMenuOpenId]   = useState<string | null>(null);
  const [deleting,     setDeleting]     = useState<string | null>(null);
  const [dueCards,     setDueCards]     = useState<number>(0);
  const [lastSync,     setLastSync]     = useState<Date | null>(null);
  const [alerts,       setAlerts]       = useState<{ id: string; message: string; type: string; read: boolean; created_at: string }[]>([]);
  const [bellOpen,     setBellOpen]     = useState(false);

  const proCardRef   = useRef<HTMLDivElement>(null);
  const cmdInputRef  = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  /* ── Derived ────────────────────────────────────────────────────────────── */
  const userName     = user?.user_metadata?.full_name?.split(" ")[0] || user?.email?.split("@")[0] || "Scholar";
  const avatarLetter = userName[0]?.toUpperCase() ?? "S";
  const pdfPct       = Math.min(100, Math.round((usage.pdfs / (usage.maxPdfs || 10)) * 100));
  const qPct         = Math.min(100, Math.round((usage.questions / (usage.maxQuestions || 50)) * 100));
  const qLeft        = Math.max(0, (usage.maxQuestions || 50) - usage.questions);

  // Only ever the user's real documents. This used to fall back to three
  // invented files (and copied their page/Q&A counts onto real ones), so a new
  // or slow-loading account looked like it held someone else's reports.
  const recentDocs = docs.slice(0, 3);

  const filteredCmds = cmdQuery
    ? CMD_ITEMS.filter(it => it.label.toLowerCase().includes(cmdQuery.toLowerCase()))
    : CMD_ITEMS;
  const cmdSections = [...new Set(filteredCmds.map(it => it.section))];

  /* ── Effects ────────────────────────────────────────────────────────────── */

  useEffect(() => {
    if (localStorage.getItem("lp-theme") === "dark") setDarkMode(true);
  }, []);

  const toggleDark = () => {
    const next = !darkMode;
    setDarkMode(next);
    localStorage.setItem("lp-theme", next ? "dark" : "light");
  };

  /* A visitor who signed in from a shared chat ("Unlock full chat" on /share/[id]) or from a
     workspace invite (/invite/[token]) goes back to it once. Only those two kinds of path,
     saved in the last 30 minutes, count. */
  useEffect(() => {
    try {
      const raw = localStorage.getItem("ix_return_share");
      if (!raw) return;
      localStorage.removeItem("ix_return_share");
      const { path, at } = JSON.parse(raw);
      if (typeof path === "string" && /^\/(share\/[0-9a-f-]{36}|invite\/[0-9a-f]{48})$/i.test(path) && Date.now() - at < 30 * 60 * 1000) {
        router.replace(path);
      }
    } catch { /* nothing saved, or not readable */ }
  }, [router]);

  /* Date/greeting — client-only to avoid SSR/hydration mismatch */
  useEffect(() => {
    const h = new Date().getHours();
    setGreeting(h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening");
    setTodayLabel(new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }));
    setHeroDate(new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }));
  }, []);

  useEffect(() => {
    let started = false;
    // Render from the locally stored session straight away (no network round trip),
    // then confirm it with Supabase in the background. API routes verify auth server-side.
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      // The documents go first: this check holds the sign-in lock until its answer is here,
      // and a read that waits for the lock longer than five seconds fails.
      if (session?.user) await start(session.user);
      const { data: { user }, error } = await supabase.auth.getUser();
      if (user) start(user);
      // No answer from the server says nothing about the person: they can stay.
      else if (!started || !isAuthRetryableFetchError(error)) router.push("/login");
    }).catch((err) => { if (!started) throw err; });

    async function start(user: User) {
      if (started) return;
      started = true;
      setUser(user);
      setLoading(false);
      const documents = fetchDocs(user.id);
      // PDFs teammates shared with this user's Team workspace (empty for everyone else)
      fetch("/api/docs?only=shared", { credentials: "include" })
        .then(r => r.json())
        .then(d => setSharedDocs(Array.isArray(d) ? d : []))
        .catch(() => {});
      fetchPlan(user.id);
      try { if (!localStorage.getItem("ix_onboarded")) { setShowOnboarding(true); } } catch {}
      fetchUsage().then(() => setLastSync(new Date()));
      fetch("/api/flashcards?dueCount=true", { credentials: "include" })
        .then(r => r.json()).then(d => { if (typeof d.count === "number") setDueCards(d.count); }).catch(() => {});
      fetch("/api/alerts", { credentials: "include" })
        .then(r => r.json()).then(d => { if (Array.isArray(d)) setAlerts(d); }).catch(() => {});
      try {
        const pendingRef = sessionStorage.getItem("pendingRefCode");
        if (pendingRef) {
          sessionStorage.removeItem("pendingRefCode");
          fetch("/api/referral/claim", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ref_code: pendingRef }), credentials: "include",
          }).then(r => r.json()).then(result => { if (result?.ok) fetchUsage(); }).catch(() => {});
        }
      } catch {}
      // Where this visitor came from: the one word the first visit kept (app/components/FirstTouch.js).
      // Told to the server once a browser. Nobody waits for the answer and nothing is shown.
      try {
        const word = localStorage.getItem(STORAGE_KEY);
        if (word && !localStorage.getItem(SENT_KEY)) {
          fetch("/api/signup-source", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ source: word }), credentials: "include",
          }).then(r => { if (r.ok) localStorage.setItem(SENT_KEY, "1"); }).catch(() => {});
        }
      } catch {}
      return documents;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("upgraded") === "1") window.history.replaceState({}, "", "/dashboard");
    const viewParam = params.get("view");
    if (viewParam) window.history.replaceState({}, "", "/dashboard");
    if (viewParam === "billing") setActiveTab("billing");
    if (viewParam === "team") setActiveTab("members"); // where a new member lands after accepting an invite
    const planParam = params.get("plan");
    if (planParam === "team" || planParam === "pro") {
      window.history.replaceState({}, "", "/dashboard");
      // Auto-open checkout after a brief delay to let auth + plan state settle
      setTimeout(() => handleUpgrade(planParam as "pro" | "team"), 1200);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`user_plan_${user.id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "user_plans", filter: `user_id=eq.${user.id}` },
        (payload: { new: Record<string, unknown> }) => {
          const row = payload.new;
          if (!row) return;
          const now = new Date();
          const isActive = (row.plan === "pro" || row.plan === "team") && (
            row.subscription_status === "active" || row.subscription_status === "trial" ||
            (row.pro_expires_at && new Date(row.pro_expires_at as string) > now) ||
            (row.grace_until    && new Date(row.grace_until    as string) > now)
          );
          setPlan(isActive ? "pro" : "free");
          setPlanTier(isActive ? (row.plan as "pro" | "team") : "free");
          setProExpiresAt((row.pro_expires_at as string) ?? null);
          setGraceUntil((row.grace_until as string) ?? null);
          setIsTrial((row.is_trial as boolean) ?? false);
          setTrialEnd((row.trial_end as string) ?? null);
          if (row.subscription_status === "cancelled") setSubscriptionCancelled(true);
          if (row.subscription_status === "active")    setSubscriptionCancelled(false);
          if (isActive) {
            setUsage(p => ({ ...p, maxPdfs: Infinity, maxQuestions: Infinity }));
            if (row.razorpay_subscription_id) setSubscriptionSource("razorpay");
          } else {
            setUsage(p => ({ ...p, maxPdfs: 10, maxQuestions: 50 }));
            setSubscriptionSource(null);
          }
        })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user]);

  // (Removed a timed demo toast that told every visitor "sample.pdf processed".
  //  Toasts now only appear for real events through showToast.)


  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setCmdOpen(o => { if (!o) { setCmdQuery(""); setCmdIdx(0); } return !o; });
        return;
      }
      if (!cmdOpen) return;
      if (e.key === "Escape")    { e.preventDefault(); setCmdOpen(false); return; }
      if (e.key === "ArrowDown") { e.preventDefault(); setCmdIdx(i => Math.min(i + 1, filteredCmds.length - 1)); return; }
      if (e.key === "ArrowUp")   { e.preventDefault(); setCmdIdx(i => Math.max(i - 1, 0)); return; }
      if (e.key === "Enter")     { e.preventDefault(); handleCmdAction(filteredCmds[cmdIdx]?.action); return; }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cmdOpen, cmdIdx, filteredCmds]);

  useEffect(() => {
    if (cmdOpen) setTimeout(() => cmdInputRef.current?.focus(), 50);
  }, [cmdOpen]);

  useEffect(() => {
    if (!menuOpenId) return;
    function close() { setMenuOpenId(null); }
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [menuOpenId]);

  /* ── Data functions ─────────────────────────────────────────────────────── */
  async function fetchPlan(userId: string) {
    try {
      const { data } = await supabase
        .from("user_plans")
        .select("plan, pro_expires_at, grace_until, subscription_status, is_trial, trial_end, razorpay_subscription_id")
        .eq("user_id", userId)
        .maybeSingle();
      if (data?.plan) {
        const now = new Date();
        const isActive = (data.plan === "pro" || data.plan === "team") && (
          data.subscription_status === "active" || data.subscription_status === "trial" ||
          (data.pro_expires_at && new Date(data.pro_expires_at) > now) ||
          (data.grace_until    && new Date(data.grace_until)    > now)
        );
        setPlan(isActive ? "pro" : "free");
        setPlanTier(isActive ? (data.plan as "pro" | "team") : "free");
        setProExpiresAt(data.pro_expires_at ?? null);
        setGraceUntil(data.grace_until ?? null);
        if (data.subscription_status === "cancelled") setSubscriptionCancelled(true);
        setIsTrial(data.is_trial ?? false);
        setTrialEnd(data.trial_end ?? null);
        if (isActive) {
          setUsage(p => ({ ...p, maxPdfs: Infinity, maxQuestions: Infinity }));
          if (data.razorpay_subscription_id) setSubscriptionSource("razorpay");
        }
      }
    } catch {}
  }

  async function fetchUsage() {
    try {
      const res = await fetch("/api/usage", { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      if (data.plan) {
        const now = new Date();
        const isActive = data.is_pro_active === true || ((data.plan === "pro" || data.plan === "team") && (
          data.subscription_status === "active" || data.subscription_status === "trial" ||
          (data.pro_expires_at && new Date(data.pro_expires_at) > now) ||
          (data.grace_until    && new Date(data.grace_until)    > now)
        ));
        const cover: string | null = data.team_cover?.workspace ?? null;
        setTeamCover(cover);
        // Covered by a team: the account's own plan stays what it is (fetchPlan reads it)
        if (!cover) {
          setPlan(isActive ? "pro" : "free");
          if (isActive && (data.plan === "pro" || data.plan === "team")) setPlanTier(data.plan as "pro" | "team");
        }
        setProExpiresAt(data.pro_expires_at ?? null);
        if (isActive) {
          setUsage({ pdfs: 0, questions: 0, maxPdfs: Infinity, maxQuestions: Infinity, loading: false });
          return;
        }
      }
      setUsage({
        pdfs:         data.pdfs?.used      ?? 0,
        questions:    data.questions?.used ?? 0,
        maxPdfs:      data.pdfs?.max       ?? 10,
        maxQuestions: data.questions?.max  ?? 50,
        credits:      data.credits         ?? undefined,
        loading:      false,
      });
    } catch {
      setUsage(p => ({ ...p, loading: false }));
    }
  }

  const fetchDocs = useCallback(async (userId: string) => {
    setDocsFailed(false);
    const { data, error } = await readAgain(() => supabase
      .from("documents")
      .select("id, file_name, file_url, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }));

    // Never show an error as an empty list: it looks as if the documents are gone.
    if (error) {
      console.error("[dashboard] fetchDocs failed:", error.message, {
        code: error.code,
        details: error.details,
        hint: error.hint,
        userId,
      });
      setDocsFailed(true);
      return;
    }

    setDocs((data ?? []).map((d: Doc) => ({ ...d, created_at: asUtc(d.created_at) })));
    setDocsLoaded(true);
  }, []);

  /* ── Handlers ───────────────────────────────────────────────────────────── */
  function handleProMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = proCardRef.current?.getBoundingClientRect();
    if (!rect) return;
    setGlowPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  }

  function handleCopyInvite() {
    const refCode = user?.id?.slice(0, 8) ?? "share";
    navigator.clipboard.writeText(`${window.location.origin}/?ref=${refCode}`).catch(() => {});
    setInviteCopied(true);
    setTimeout(() => setInviteCopied(false), 2000);
  }

  function showToast(msg: string, variant: "ok"|"err" = "ok") {
    setToastMsg(msg); setToastVariant(variant); setToastShow(false); setToastIn(false);
    setTimeout(() => {
      setToastShow(true);
      setTimeout(() => setToastIn(true), 30);
      setTimeout(() => { setToastIn(false); setTimeout(() => setToastShow(false), 350); }, 5000);
    }, 0);
  }

  // Uploads whatever `prepare` returns. Resolves to null when it worked, or the message that was shown.
  async function uploadPrepared(prepare: () => Promise<{ file: File; pagesText: string | null }>): Promise<string | null> {
    setUploading(true); setUploadError(null);
    let file: File;
    const formData = new FormData();
    try {
      const ready = await prepare();
      file = ready.file;
      formData.append("file", file);
      if (ready.pagesText) formData.append("pages_text", ready.pagesText);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not read this file.";
      setUploadError(msg);
      setUploading(false);
      return msg;
    }
    try {
      const res = await fetch("/api/upload", { method: "POST", body: formData, credentials: "include" });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Upload failed. Please try again.";
        setUploadError(msg);
        reportError({ type: "upload", message: msg, page: "/dashboard", userEmail: user?.email });
        return msg;
      }
      if (user) await fetchDocs(user.id);
      await fetchUsage();
      if (data.unreadPages) showToast(`${file.name} uploaded · ${data.unreadPages} ${data.unreadPages === 1 ? "page" : "pages"} could not be read`, "err");
      else showToast(`${file.name} uploaded · ready to chat`);
      return null;
    } catch {
      const msg = "Upload failed. Please check your connection.";
      setUploadError(msg);
      reportError({ type: "upload", message: msg, page: "/dashboard", userEmail: user?.email });
      return msg;
    } finally {
      setUploading(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!picked.length) return;
    // Photos, Word files and text files are turned into a PDF here, in the browser.
    await uploadPrepared(() => prepareUpload(picked));
  }

  // A public web page: the server reads its text, the browser makes the PDF.
  async function handleAddLink(e: React.FormEvent) {
    e.preventDefault();
    if (uploading || !linkUrl.trim()) return;
    setLinkError(null);
    const problem = await uploadPrepared(async () => {
      const res = await fetch("/api/fetch-link", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ url: linkUrl.trim() }),
      });
      const page = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(page.error || "Could not open this page. Check the link and try again.");
      return prepareLink(page);
    });
    if (problem) setLinkError(problem);
    else { setLinkOpen(false); setLinkUrl(""); }
  }

  function handleOpenDoc(fileUrl: string) {
    router.push(`/viewer?url=${encodeURIComponent(fileUrl)}`);
  }

  // The pdfs bucket is private, so the stored URL no longer downloads on its
  // own; ask the server for a short-lived signed link to the caller's file.
  async function handleDownloadDoc(fileUrl: string) {
    // Open the tab synchronously so popup blockers allow it, then point it at the file.
    const win = window.open("", "_blank");
    try {
      const res = await fetch(`/api/pdf-signed-url?fileUrl=${encodeURIComponent(fileUrl)}`, { credentials: "include" });
      const json = await res.json();
      if (!res.ok || !json.signedUrl) throw new Error(json.error || `HTTP ${res.status}`);
      if (win) win.location.href = json.signedUrl; else window.location.href = json.signedUrl;
    } catch (err) {
      win?.close();
      console.error("[dashboard] download failed:", err);
      setToastVariant("err");
      setToastMsg("Couldn't download this file. Please try again.");
      setToastIn(true);
      setTimeout(() => setToastIn(false), 3000);
    }
  }

  async function handleDeleteDoc(docId: string, fileUrl: string) {
    if (!confirm("Delete this PDF? This action cannot be undone.")) return;
    setDeleting(docId); setMenuOpenId(null);
    try {
      const res = await fetch("/api/delete", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: docId, fileUrl }), credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.proRequired ? "Deleting PDFs requires a Pro plan." : (data.error || "Delete failed."), "err");
        return;
      }
      setDocs(prev => prev.filter(d => d.id !== docId));
      await fetchUsage();
      showToast("PDF deleted.");
    } catch {
      showToast("Delete failed. Please try again.", "err");
    } finally {
      setDeleting(null);
    }
  }

  function handleCmdAction(action?: string) {
    setCmdOpen(false);
    if (action === "upload") fileInputRef.current?.click();
    if (action === "pro") handleUpgrade();
    if (action === "billing") setActiveTab("billing");
    if (action === "settings") setActiveTab("settings");
  }

  async function handleUpgrade(targetTier: "pro" | "team" = "pro") {
    // If already on the target tier or higher, just navigate to billing
    if (planTier === "team" || (planTier === "pro" && targetTier === "pro")) {
      setActiveTab("billing"); return;
    }
    Events.upgradeClick();
    Events.paymentStart();

    const TIER_META = {
      pro:  { description: "Pro Plan — ₹299/month",  amount: 29900, successMsg: "Welcome to Pro! Unlimited reading unlocked." },
      team: { description: "Team Plan — ₹999/month", amount: 99900, successMsg: "Welcome to Team! Your workspace is ready." },
    };
    const meta = TIER_META[targetTier];

    try {
      // 1. Create Razorpay subscription on the server
      const res = await fetch("/api/create-subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: targetTier }),
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok || !data.subscription_id) throw new Error(data.error ?? "Failed to create subscription");

      // 2. Load Razorpay checkout.js if not already loaded
      if (!document.getElementById("rzp-checkout-js")) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement("script");
          s.id  = "rzp-checkout-js";
          s.src = "https://checkout.razorpay.com/v1/checkout.js";
          s.onload  = () => resolve();
          s.onerror = () => reject(new Error("Failed to load Razorpay"));
          document.head.appendChild(s);
        });
      }

      // 3. Open Razorpay checkout modal
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rzp = new (window as any).Razorpay({
        key:             process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        subscription_id: data.subscription_id,
        name:            "Intellixy",
        description:     meta.description,
        image:           "/logo.png",
        prefill: {
          name:  user?.user_metadata?.full_name ?? "",
          email: user?.email ?? "",
        },
        theme: { color: "#644231" },
        handler: async (response: { razorpay_payment_id: string; razorpay_subscription_id: string; razorpay_signature: string }) => {
          try {
            const verifyRes = await fetch("/api/razorpay/verify-subscription", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_payment_id:      response.razorpay_payment_id,
                razorpay_subscription_id: response.razorpay_subscription_id,
                razorpay_signature:       response.razorpay_signature,
              }),
              credentials: "include",
            });
            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData.success) throw new Error(verifyData.error ?? "Verification failed");
            const activatedTier = (verifyData.tier as "pro" | "team") ?? targetTier;
            Events.paymentSuccess(response.razorpay_payment_id, meta.amount);
            setPlan("pro");
            setPlanTier(activatedTier);
            setUsage(p => ({ ...p, maxPdfs: Infinity, maxQuestions: Infinity }));
            showToast(meta.successMsg);
            setActiveTab("billing");
          } catch (e: unknown) {
            const msg = (e as Error).message ?? "Payment verification failed. Contact support.";
            showToast(msg, "err");
            reportError({ type: "payment", message: msg, page: "/dashboard", userEmail: user?.email });
          }
        },
      });
      rzp.open();
    } catch (e: unknown) {
      const msg = (e as Error).message ?? "Could not start checkout. Try again.";
      showToast(msg, "err");
      reportError({ type: "payment", message: msg, page: "/dashboard", userEmail: user?.email });
    }
  }

  /* ── Loading ────────────────────────────────────────────────────────────── */
  if (loading) {
    return (
      <div className="ds-dash">
        <div className="ds-loading">
          <div className="ds-loading-mark">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <rect x="3" y="3" width="8" height="11" rx="1.5" fill="currentColor" opacity=".9"/>
              <rect x="13" y="3" width="8" height="5"  rx="1.5" fill="currentColor" opacity=".5"/>
              <rect x="13" y="10" width="8" height="11" rx="1.5" fill="currentColor" opacity=".7"/>
              <rect x="3" y="16" width="8" height="5"  rx="1.5" fill="currentColor" opacity=".4"/>
            </svg>
          </div>
          <div className="ds-loading-text">Loading your workspace…</div>
        </div>
      </div>
    );
  }

  /* ════════════════════════════════════════════════════════════════════════
     RENDER
  ════════════════════════════════════════════════════════════════════════ */
  const ONBOARD_STEPS = [
    { icon: "📄", title: "Upload your notes", desc: "Click 'Upload file' to add a PDF, photos of your notes, or a Word or text file." },
    { icon: "💬", title: "Ask questions", desc: "Type any question about your document. Get instant, cited answers from the exact pages." },
    { icon: "🚀", title: "Explore more", desc: "Use Flashcards, Quiz, Insights and Tutor to go deeper. All powered by AI." },
  ];

  return (
    <div className={`ds-dash${darkMode ? " dark" : ""}${navOpen ? " nav-open" : ""}`}>
      <Suspense fallback={null}><OAuthSignupTracker /></Suspense>

      {/* ── ONBOARDING MODAL ─────────────────────────────────────────────── */}
      {showOnboarding && (
        <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(47,31,24,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div style={{ background: "#FFFFFF", borderRadius: 16, padding: "32px 28px", maxWidth: 420, width: "100%", border: "1px solid #EBDDD2" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
              <span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "#644231" }}>Getting Started</span>
              <span style={{ fontSize: 12, color: "#75675F" }}>{onboardStep + 1} / {ONBOARD_STEPS.length}</span>
            </div>
            <div style={{ textAlign: "center", padding: "8px 0 24px" }}>
              <div style={{ fontSize: 48, marginBottom: 16 }}>{ONBOARD_STEPS[onboardStep].icon}</div>
              <h3 style={{ margin: "0 0 10px", fontSize: 20, fontWeight: 600, color: "#472A1F", letterSpacing: "-0.3px" }}>{ONBOARD_STEPS[onboardStep].title}</h3>
              <p style={{ margin: 0, fontSize: 14, color: "#475467", lineHeight: 1.65 }}>{ONBOARD_STEPS[onboardStep].desc}</p>
            </div>
            <div style={{ display: "flex", gap: 6, justifyContent: "center", marginBottom: 20 }}>
              {ONBOARD_STEPS.map((_, i) => (
                <div key={i} style={{ width: i === onboardStep ? 20 : 6, height: 6, borderRadius: 999, background: i === onboardStep ? "#644231" : "#EBDDD2", transition: "all 0.2s" }} />
              ))}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              {onboardStep > 0 && (
                <button onClick={() => setOnboardStep(s => s - 1)} style={{ flex: 1, padding: "10px", borderRadius: 8, border: "1px solid #D9C4B6", background: "none", fontSize: 13, fontWeight: 600, cursor: "pointer", color: "#472A1F" }}>Back</button>
              )}
              <button onClick={() => {
                if (onboardStep < ONBOARD_STEPS.length - 1) { setOnboardStep(s => s + 1); }
                else { try { localStorage.setItem("ix_onboarded", "1"); } catch {} setShowOnboarding(false); }
              }} style={{ flex: 2, padding: "10px", borderRadius: 8, border: "none", background: "#644231", fontSize: 13, fontWeight: 600, cursor: "pointer", color: "#FFFFFF" }}>
                {onboardStep < ONBOARD_STEPS.length - 1 ? "Next →" : "Get Started 🚀"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden file input */}
      <input ref={fileInputRef} type="file" accept={UPLOAD_ACCEPT} multiple style={{ display: "none" }} onChange={handleFileSelect} />

      {linkOpen && (
        <div className="ix-link-overlay" onClick={() => { if (!uploading) setLinkOpen(false); }}>
          <form className="ix-link-box" role="dialog" aria-modal="true" aria-labelledby="ix-link-title" onClick={e => e.stopPropagation()} onSubmit={handleAddLink}>
            <div className="ix-link-title" id="ix-link-title">Add a web page</div>
            <p className="ix-link-note">Paste the link to a public page, such as a Wikipedia article or a notes page. Its text is saved as a document you can ask questions about.</p>
            <input
              className="ix-link-input" type="url" inputMode="url" required autoFocus
              placeholder="https://" aria-label="Web page link"
              value={linkUrl} onChange={e => setLinkUrl(e.target.value)} disabled={uploading}
            />
            {linkError && <p className="ix-link-error" role="alert">{linkError}</p>}
            <div className="ix-link-actions">
              <button type="button" className="ix-btn-secondary" onClick={() => setLinkOpen(false)} disabled={uploading}>Cancel</button>
              <button type="submit" className="ix-btn-primary" disabled={uploading || !linkUrl.trim()}>{uploading ? "Reading the page…" : "Add page"}</button>
            </div>
            <p className="ix-link-small">Pages that need a sign-in and YouTube videos cannot be added this way.</p>
          </form>
        </div>
      )}

      {/* ── TOAST ───────────────────────────────────────────────────────── */}
      {toastShow && (
        <div className="ix-toast-wrap">
          <div className={`ix-toast${toastVariant === "err" ? " err" : ""}${toastIn ? " in" : ""}`}>
            <div className="ix-toast-dot" />
            <div>{toastMsg}</div>
          </div>
        </div>
      )}

      {/* ── COMMAND PALETTE ─────────────────────────────────────────────── */}
      <AnimatePresence>
        {cmdOpen && (
          <motion.div
            className="ix-cmd-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => setCmdOpen(false)}
          >
            <motion.div
              className="ix-cmd"
              initial={{ opacity: 0, scale: .97, y: -8 }}
              animate={{ opacity: 1, scale: 1,   y: 0  }}
              exit={{ opacity: 0, scale: .97, y: -8 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={e => e.stopPropagation()}
            >
              <div className="ix-cmd-input-row">
                <Search size={16} color="var(--text-3)" />
                <input
                  ref={cmdInputRef}
                  className="ix-cmd-input"
                  placeholder="What would you like to do?"
                  value={cmdQuery}
                  onChange={e => { setCmdQuery(e.target.value); setCmdIdx(0); }}
                />
                <span className="ix-cmd-esc">ESC</span>
              </div>
              <div className="ix-cmd-body">
                {cmdSections.map(sec => {
                  const items = filteredCmds.filter(it => it.section === sec);
                  const globalOffset = filteredCmds.indexOf(items[0]);
                  return (
                    <div key={sec}>
                      <div className="ix-cmd-section-label">{sec}</div>
                      {items.map((it, li) => {
                        const gi = globalOffset + li;
                        return (
                          <div
                            key={it.action}
                            className={`ix-cmd-item${cmdIdx === gi ? " sel" : ""}`}
                            onClick={() => handleCmdAction(it.action)}
                            onMouseEnter={() => setCmdIdx(gi)}
                          >
                            <div className="ix-cmd-ico">{it.icon}</div>
                            <span className="ix-cmd-lbl">{it.label}</span>
                            {it.meta && <span className="ix-cmd-meta">{it.meta}</span>}
                            {it.kbd  && <span className="ix-cmd-kbd">{it.kbd}</span>}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
                {filteredCmds.length === 0 && (
                  <div style={{ padding: "24px", textAlign: "center", fontSize: "13px", color: "var(--text-3)" }}>
                    No results for &ldquo;{cmdQuery}&rdquo;
                  </div>
                )}
              </div>
              <div className="ix-cmd-footer">
                <span className="ix-cmd-hint"><kbd>↑</kbd><kbd>↓</kbd> Navigate</span>
                <span className="ix-cmd-hint"><kbd>↵</kbd> Select</span>
                <span className="ix-cmd-hint"><kbd>ESC</kbd> Close</span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── LAYOUT ──────────────────────────────────────────────────────── */}
      <div className="ds-layout">

        {/* ── SIDEBAR ─────────────────────────────────────────────────── */}
        <Sidebar
          user={user}
          plan={plan}
          planTier={planTier}
          docsCount={docsLoaded ? docs.length : null}
          usage={usage}
          uploading={uploading}
          uploadError={uploadError}
          onUpload={() => { setUploadError(null); fileInputRef.current?.click(); }}
          activeTab={activeTab}
          onTabChange={(tab) => { setActiveTab(tab); setNavOpen(false); }}
        />
        <div className="ds-nav-scrim" onClick={() => setNavOpen(false)} aria-hidden />

        {/* ── MAIN ────────────────────────────────────────────────────── */}
        <div className="ds-main">

          {/* ── TOPBAR ────────────────────────────────────────────────── */}
          <header className="ds-topbar">
            <div className="ds-topbar-left">
              <button className="ds-menu-btn" aria-label="Open menu" onClick={() => setNavOpen(true)}>
                <Menu size={18} />
              </button>
              <div className="ds-breadcrumb">
                <Link href="/">Intellixy</Link>
                <ChevronRight size={12} className="ds-breadcrumb-sep" />
                <span className="ds-breadcrumb-cur" style={{ textTransform: "capitalize" }}>{activeTab}</span>
              </div>
            </div>
            <div className="ds-topbar-right">
              <button
                className="ds-search"
                onClick={() => { setCmdOpen(true); setCmdQuery(""); setCmdIdx(0); }}
              >
                <Search size={13} />
                <span>Search or run a command…</span>
                <kbd className="ds-search-kbd">⌘K</kbd>
              </button>
              <button className="ds-ai-btn" onClick={() => { setCmdOpen(true); setCmdQuery(""); setCmdIdx(0); }}>
                <Sparkles size={13} />
                AI Assistant
              </button>
              <button className="ds-bell" aria-label="Toggle theme" onClick={toggleDark} style={{ color: darkMode ? "var(--mark)" : undefined }}>
                {darkMode ? <Sun size={15} /> : <Moon size={15} />}
              </button>
              <div style={{ position: "relative" }}>
                <button className="ds-bell" aria-label="Notifications" onClick={() => {
                  setBellOpen(o => !o);
                  if (!bellOpen && alerts.some(a => !a.read)) {
                    fetch("/api/alerts", { method: "PATCH", credentials: "include" }).catch(() => {});
                    setAlerts(a => a.map(x => ({ ...x, read: true })));
                  }
                }}>
                  <Bell size={15} />
                  {alerts.some(a => !a.read) && <span className="ds-bell-dot" />}
                </button>
                {bellOpen && (
                  <div onClick={e => e.stopPropagation()} style={{
                    position: "absolute", top: "calc(100% + 8px)", right: 0, zIndex: 200,
                    width: 300, maxHeight: 360, overflowY: "auto",
                    background: "var(--bg-secondary)", border: "1px solid var(--border)",
                    borderRadius: 12, boxShadow: "0 8px 32px rgba(0,0,0,0.18)",
                  }}>
                    <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--border)", fontSize: 12, fontWeight: 700, color: "var(--text-secondary)" }}>
                      Notifications
                    </div>
                    {alerts.length === 0 ? (
                      <div style={{ padding: "24px 16px", textAlign: "center", color: "var(--text-tertiary)", fontSize: 13 }}>
                        No notifications yet
                      </div>
                    ) : alerts.map(a => (
                      <div key={a.id} style={{
                        padding: "10px 16px", borderBottom: "1px solid var(--border)",
                        background: a.read ? "transparent" : "var(--accent-pale)",
                        display: "flex", gap: 10, alignItems: "flex-start",
                      }}>
                        {!a.read && <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--accent)", flexShrink: 0, marginTop: 5 }} />}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ margin: 0, fontSize: 13, color: "var(--text)", lineHeight: 1.4 }}>{a.message}</p>
                          <p style={{ margin: "3px 0 0", fontSize: 11, color: "var(--text-tertiary)" }}>
                            {new Date(a.created_at).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="ds-topbar-av" title={userName}>{avatarLetter}</div>
            </div>
          </header>

          {/* ── CONTENT ─────────────────────────────────────────────── */}
          <main className="ds-content">

            {/* ── NON-OVERVIEW TABS ────────────────────────────────── */}
            {activeTab !== "overview" && (
              <TabContent
                key={activeTab}
                tab={activeTab}
                user={user}
                docs={docs}
                docsLoaded={docsLoaded}
                docsFailed={docsFailed && !docsLoaded}
                onRetryDocs={() => { if (user) fetchDocs(user.id); }}
                sharedDocs={sharedDocs}
                handleDownloadDoc={handleDownloadDoc}
                plan={plan}
                planTier={planTier}
                teamCover={teamCover}
                subscriptionCancelled={subscriptionCancelled}
                usage={usage}
                uploading={uploading}
                deleting={deleting}
                menuOpenId={menuOpenId}
                setMenuOpenId={setMenuOpenId}
                handleOpenDoc={handleOpenDoc}
                handleDeleteDoc={handleDeleteDoc}
                onUpload={() => { setUploadError(null); fileInputRef.current?.click(); }}
                inviteCopied={inviteCopied}
                handleCopyInvite={handleCopyInvite}
                onTabChange={setActiveTab}
                onUpgrade={handleUpgrade}
              />
            )}

            {/* ── OVERVIEW SECTIONS (1-8) ───────────────────────────── */}
            {activeTab === "overview" && (<>

            {/* ── 1. WELCOME HERO ───────────────────────────────────── */}
            <motion.div
              className="ix-hero"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            >
              <NoteWall className="hm-wall-sm" />
              <div className="ix-hero-shade" aria-hidden />
              <div className="ix-hero-left">
                <div className="ix-hero-eyebrow">
                  <span className="ix-hero-live-dot" />
                  {todayLabel}
                </div>
                <div className="ix-hero-greeting" aria-label={`${greeting}, ${userName}.`}>
                  {[...`${greeting},`.split(" "), userName + "."].map((word, i, all) => (
                    <motion.span
                      key={i}
                      className="ix-hero-word"
                      aria-hidden
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.45, delay: 0.15 + i * 0.09, ease: [0.22, 1, 0.36, 1] }}
                    >
                      {i === all.length - 1 ? <em>{word}</em> : word + " "}
                    </motion.span>
                  ))}
                </div>
                <p className="ix-hero-sub">
                  {!docsLoaded
                    ? docsFailed ? <>Your documents could not be loaded. They are safe.{" "}</> : <>Loading your library…{" "}</>
                    : docs.length === 0
                      ? <>Upload your first file to start asking questions.{" "}</>
                      : <>Your library has <strong>{docs.length} document{docs.length !== 1 ? "s" : ""}</strong> ready for inspection.{" "}</>}
                  {qLeft === 0 ? (
                    <>No free questions left — <button className="ix-hero-upgrade-link" onClick={() => handleUpgrade("pro")}>upgrade to continue →</button></>
                  ) : (
                    <>You have <strong>{qLeft === Infinity ? "unlimited" : qLeft} question{qLeft !== 1 ? "s" : ""}</strong>{qLeft === Infinity ? ` on the ${planTier === "team" ? "Team" : "Pro"} plan.` : " left on the Free plan."}</>
                  )}
                </p>
                <div className="ix-hero-btns">
                  <button
                    className="ix-btn-primary"
                    onClick={() => { if (!uploading) { setUploadError(null); fileInputRef.current?.click(); } }}
                    disabled={uploading}
                  >
                    <Upload size={14} />
                    {uploading ? "Uploading…" : "Upload file"}
                  </button>
                  <button className="ix-btn-secondary" onClick={() => { setLinkError(null); setLinkOpen(true); }} disabled={uploading}>
                    <Link2 size={14} />
                    Add web page
                  </button>
                  <button
                    className="ix-btn-secondary"
                    onClick={() => { setCmdOpen(true); setCmdQuery(""); setCmdIdx(0); }}
                  >
                    <Search size={14} />
                    Command palette
                    <kbd style={{ marginLeft: 4, fontSize: 10, background: "var(--bg-3)", padding: "1px 5px", borderRadius: 4, border: "1px solid var(--border-mid)", color: "var(--text-3)" }}>⌘K</kbd>
                  </button>
                </div>
              </div>
              <div className="ix-hero-right">
                <div className="ix-hero-date">{heroDate}</div>
                <div className="ix-hero-sync">
                  {lastSync ? `Last sync: ${timeAgo(lastSync.toISOString())}` : "Syncing…"}
                </div>
              </div>
            </motion.div>

            {/* ── 2. STATS ROW ──────────────────────────────────────── */}
            <motion.div
              className="ix-stats-row"
              variants={staggerContainer}
              initial="hidden"
              animate="show"
            >
              <motion.div className="ix-stat-card" variants={fadeUp}>
                <div className="ix-stat-icon-row">
                  <div className="ix-stat-icon gold"><FileText size={16} /></div>
                </div>
                <div className="ix-stat-val">{docsLoaded ? <CountUp value={docs.length} /> : "–"}</div>
                <div className="ix-stat-label">Documents</div>
                <div className="ix-stat-sub">{usage.maxPdfs === Infinity ? "Unlimited plan" : `of ${usage.maxPdfs} on the Free plan`}</div>
                {usage.maxPdfs !== Infinity && <FillBar pct={pdfPct} delay={0.25} />}
              </motion.div>

              <motion.div className="ix-stat-card" variants={fadeUp}>
                <div className="ix-stat-icon-row">
                  <div className="ix-stat-icon gold"><MessageCircle size={16} /></div>
                </div>
                <div className="ix-stat-val">
                  {qLeft === Infinity ? "∞" : <CountUp value={qLeft} />} <span>left</span>
                </div>
                <div className="ix-stat-label">Questions</div>
                <div className="ix-stat-sub">{usage.maxQuestions === Infinity ? "Unlimited plan" : `${usage.questions} of ${usage.maxQuestions} used`}</div>
                {usage.maxQuestions !== Infinity && <FillBar pct={qPct} delay={0.35} />}
              </motion.div>

              <motion.div
                className="ix-stat-card"
                variants={fadeUp}
                style={{ cursor: dueCards > 0 ? "pointer" : "default" }}
                onClick={() => dueCards > 0 && docs[0] && router.push(`/viewer?url=${encodeURIComponent(docs[0].file_url)}`)}
                title={dueCards > 0 ? "Go review your flashcards" : "No flashcards due"}
              >
                <div className="ix-stat-icon-row">
                  <div className="ix-stat-icon gold"><Zap size={16} /></div>
                  {dueCards > 0
                    ? <span className="ix-stat-delta up">{dueCards} due</span>
                    : <span className="ix-stat-delta up">All done</span>}
                </div>
                <div className="ix-stat-val"><CountUp value={dueCards} /></div>
                <div className="ix-stat-label">Flashcards due</div>
                <div className="ix-stat-sub">{dueCards > 0 ? "Tap to start review session" : "All cards reviewed!"}</div>
              </motion.div>

              <motion.div
                className={`ix-stat-card${plan === "free" ? " ix-stat-plan-free" : ""}`}
                variants={fadeUp}
                style={{ cursor: "pointer" }}
                onClick={() => setActiveTab("billing")}
                title="Plan and billing"
              >
                <div className="ix-stat-icon-row">
                  <div className="ix-stat-icon gold"><Shield size={16} /></div>
                </div>
                <div className="ix-stat-val">{planTier === "team" ? "Team" : planTier === "pro" ? "Pro" : "Free"}</div>
                <div className="ix-stat-label">Your plan</div>
                <div className="ix-stat-sub">
                  {plan === "pro" ? "Unlimited PDFs and questions" : <span className="ix-stat-upgrade">Upgrade for unlimited →</span>}
                </div>
              </motion.div>
            </motion.div>

            {/* ── 2b. STUDY TOOLS: streak, daily quiz, weekly report, answer language ── */}
            <Reveal><StudyBoard docs={docs} onOpenDoc={(d) => router.push(`/viewer?url=${encodeURIComponent(d.file_url)}`)} /></Reveal>
            <Reveal><ChapterTools docs={docs} /></Reveal>

            {/* ── 3. RECENT DOCUMENTS ───────────────────────────────── */}
            <Reveal>
              <div className="ix-doc-section-head">
                <div className="ix-section-title"><BookOpen size={16} /> Recent Documents</div>
                <button className="ix-section-action" onClick={() => setActiveTab("documents")}>View all →</button>
              </div>

              {docsFailed && !docsLoaded && <DocsFailed onRetry={() => { if (user) fetchDocs(user.id); }} />}

              {docsLoaded && recentDocs.length === 0 && (
                <div className="ix-doc-card" style={{ padding: "28px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
                  <div>
                    <div className="ix-doc-name" style={{ marginBottom: 4 }}>No documents yet</div>
                    <div className="ix-doc-summary">Upload a PDF, photos of your notes, or a Word or text file, and ask anything about it. Every answer cites the page it came from.</div>
                  </div>
                  <button className="ix-btn-primary" onClick={() => { if (!uploading) { setUploadError(null); fileInputRef.current?.click(); } }} disabled={uploading}>
                    <Upload size={14} /> {uploading ? "Uploading…" : "Upload your first file"}
                  </button>
                </div>
              )}

              <motion.div
                className="ix-doc-grid"
                variants={staggerContainer}
                initial="hidden"
                animate="show"
              >
                {!docsLoaded && !docsFailed && [0, 1, 2].map(i => (
                  <div key={`sk-${i}`} className="ix-doc-card ix-skeleton" aria-hidden="true">
                    <div className="ix-doc-thumb" />
                    <div className="ix-doc-body">
                      <div className="ix-doc-name" style={{ background: "var(--bg-3)", borderRadius: 6, color: "transparent", width: "70%" }}>Loading</div>
                      <div className="ix-doc-meta" style={{ background: "var(--bg-3)", borderRadius: 6, color: "transparent", width: "40%", marginTop: 8 }}>Loading</div>
                    </div>
                  </div>
                ))}
                {recentDocs.map((doc, i) => {
                  const isNew = i === 0;
                  const cleanName = doc.file_name.replace(/\.pdf$/i, "");
                  const summary = "Ready for questions. Every answer cites the page it came from.";
                  return (
                    <motion.div key={doc.id} variants={fadeUp}>
                      <div className="ix-doc-card">
                        <div className="ix-doc-thumb">
                          <DocCover name={cleanName} />
                          <span className={`ix-doc-badge ${isNew ? "new" : "read"}`}>
                            {isNew ? "New" : "Read"}
                          </span>
                        </div>

                        <div className="ix-doc-body">
                          <div className="ix-doc-name" title={cleanName}>{cleanName}</div>
                          <div className="ix-doc-meta">
                            <span>{timeAgo(doc.created_at)}</span>
                          </div>
                          <div className="ix-doc-summary">{summary}</div>
                        </div>

                        <div className="ix-doc-footer">
                          <div />
                          <div className="ix-doc-actions">
                            <button
                              className="ix-doc-open-btn"
                              onClick={() => doc.file_url && handleOpenDoc(doc.file_url)}
                              disabled={!doc.file_url || deleting === doc.id}
                            >
                              <ExternalLink size={11} />
                              {deleting === doc.id ? "…" : "Open"}
                            </button>
                            {doc.file_url && (
                              <div
                                className="ix-doc-more-btn"
                                onClick={e => { e.stopPropagation(); setMenuOpenId(menuOpenId === doc.id ? null : doc.id); }}
                              >
                                <MoreHorizontal size={14} />
                                {menuOpenId === doc.id && (
                                  <div className="ix-doc-menu" onClick={e => e.stopPropagation()}>
                                    <button className="ix-doc-menu-item" onClick={() => { setMenuOpenId(null); handleOpenDoc(doc.file_url); }}>
                                      <ExternalLink size={13} /> Open
                                    </button>
                                    <button className="ix-doc-menu-item" onClick={() => { setMenuOpenId(null); handleDownloadDoc(doc.file_url); }}>
                                      <Download size={13} /> Download
                                    </button>
                                    <button
                                      className={`ix-doc-menu-item danger${plan !== "pro" ? " locked" : ""}`}
                                      onClick={() => handleDeleteDoc(doc.id, doc.file_url)}
                                    >
                                      <Trash2 size={13} /> Delete{plan !== "pro" && <span style={{ fontSize:10, marginLeft:"auto", background:"var(--accent-pale)", color:"var(--accent)", padding:"1px 6px", borderRadius:20, fontWeight:700 }}>Pro</span>}
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}

              </motion.div>

              {plan === "free" && (
                <motion.div variants={fadeUp} initial="hidden" animate="show" style={{ marginTop: 14 }}>
                  <div
                    className="ix-pro-card ix-pro-card-row"
                    ref={proCardRef}
                    onMouseMove={handleProMouseMove}
                  >
                    <div
                      className="ix-pro-glow"
                      style={{ transform: `translate(${glowPos.x - 100}px, ${glowPos.y - 100}px)` }}
                    />
                    <div className="ix-pro-main">
                      <div className="ix-pro-eyebrow">Upgrade available</div>
                      <div className="ix-pro-title">Unlock <em>unlimited</em> reading</div>
                      <p className="ix-pro-sub">No caps. Just you and your documents.</p>
                      <div className="ix-pro-feats">
                        {["Unlimited documents", "Unlimited questions", "Unlimited flashcards and quizzes"].map(f => (
                          <div key={f} className="ix-pro-feat">{f}</div>
                        ))}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <button className="ix-pro-cta ix-pro-cta-row" onClick={() => handleUpgrade("pro")} style={{ border: "none", cursor: "pointer" }}>Go Pro — ₹299/month <ArrowUpRight size={13} /></button>
                      <button className="ix-pro-cta ix-pro-cta-row" onClick={() => handleUpgrade("team")} style={{ border: "1.5px solid rgba(255,255,255,0.35)", cursor: "pointer", background: "rgba(255,255,255,0.08)", color: "#ffffff" }}>Go Team — ₹999/month <ArrowUpRight size={13} /></button>
                    </div>
                  </div>
                </motion.div>
              )}
            </Reveal>

            {/* ── 7. SMART TEMPLATES ────────────────────────────────── */}
            <Reveal>
              <div className="ix-doc-section-head">
                <div className="ix-section-title"><Zap size={16} /> Quick Start Templates</div>
              </div>
              <motion.div
                className="ix-templates-grid"
                variants={staggerContainer}
                initial="hidden"
                animate="show"
              >
                {TEMPLATES.map((t, i) => (
                  <motion.div key={i} variants={fadeUp}>
                    <div className="ix-template-card">
                      <div className="ix-template-num">Template {t.n}</div>
                      <div className="ix-template-title">{t.title}</div>
                      <div className="ix-template-body">{t.body}</div>
                      <div className="ix-template-cta" onClick={() => { setUploadError(null); fileInputRef.current?.click(); }} style={{ cursor: "pointer" }}>Use template <ChevronRight size={12} /></div>
                    </div>
                  </motion.div>
                ))}
              </motion.div>
            </Reveal>

            {/* ── 8. INVITE / UPGRADE BANNER ────────────────────────── */}
            <Reveal>
            <div className="ix-banner">
              <div className="ix-banner-glow" />
              <div className="ix-banner-left">
                <div className="ix-banner-icon">
                  {plan === "free" ? <ArrowUpRight size={20} /> : <Users size={20} />}
                </div>
                <div>
                  <div className="ix-banner-title">
                    {plan === "free" ? "Share Intellixy with friends" : "Invite your team"}
                  </div>
                  <div className="ix-banner-sub">
                    {plan === "free"
                      ? "Send them the link. They can start for free."
                      : "Share Intellixy with colleagues and analyse documents together."}
                  </div>
                </div>
              </div>
              <button className={`ix-banner-cta${inviteCopied ? " copied" : ""}`} onClick={handleCopyInvite}>
                {inviteCopied ? <><CheckCircle2 size={14} /> Copied!</> : <><Upload size={14} /> {plan === "free" ? "Copy the link" : "Copy invite link"}</>}
              </button>
            </div>
            </Reveal>

            </>)}

          </main>
        </div>
      </div>

    </div>
  );
}
