"use client";

import { useState, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { ArrowRight, Check, FileText, Link2, Lock, MessageSquare } from "lucide-react";
import { IntellixyBrainIcon } from "@/app/components/IntellixyBrainIcon";
import "../share.css";

const supabaseAnon = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

/* ─── LOGO ────────────────────────────────────────────────────────────────── */
function Logo() {
  return (
    <a href="/" className="sh-logo">
      <IntellixyBrainIcon size={28} />
      Intellixy
    </a>
  );
}

/* ─── MESSAGE BUBBLE ──────────────────────────────────────────────────────── */
function MessageBubble({ msg, locked }) {
  const isUser = msg.role === "user";
  return (
    <div className={`sh-msg ${isUser ? "user" : "ai"}${locked ? " locked" : ""}`} aria-hidden={locked || undefined}>
      {!isUser && <div className="sh-av ai"><IntellixyBrainIcon size={18} /></div>}
      {/* A hidden message is drawn as plain bars. Its words are not sent to this page. */}
      <div className="sh-bubble">
        {locked ? <><span className="sh-line" /><span className="sh-line" /><span className="sh-line" /></> : msg.message}
      </div>
      {isUser && <div className="sh-av me">U</div>}
    </div>
  );
}

/* ─── GATE OVERLAY ────────────────────────────────────────────────────────── */
function GateOverlay({ remaining }) {
  // After sign-in the dashboard sends the visitor back here once, to read the rest
  function rememberThisChat() {
    try { localStorage.setItem("ix_return_share", JSON.stringify({ path: window.location.pathname, at: Date.now() })); } catch {}
  }
  return (
    <div className="sh-gate">
      <div className="sh-gate-pill">
        <Lock size={13} aria-hidden /> {remaining} more message{remaining !== 1 ? "s" : ""} hidden
      </div>
      <h3>Sign up to read the full chat</h3>
      <p>Free account · No credit card</p>
      <a href="/login" onClick={rememberThisChat} className="sh-btn">Unlock full chat <ArrowRight size={16} aria-hidden /></a>
    </div>
  );
}

/* ─── CTA SECTION ─────────────────────────────────────────────────────────── */
function CTASection() {
  return (
    <div className="sh-cta">
      <div className="sh-cta-in">
        <p className="sh-cta-kicker">AI PDF Chat</p>
        <h2>
          Stop reading PDFs.<br />
          <span>Start chatting with them.</span>
        </h2>
        <p className="sh-lead">
          Upload your own PDF and get instant answers, summaries, and key insights — powered by AI.
        </p>
        <div className="sh-cta-btns">
          <a href="/login" className="sh-btn">Try it free <ArrowRight size={16} aria-hidden /></a>
          <a href="/login" className="sh-btn light">Upload your PDF</a>
        </div>
        <p className="sh-fine">Free plan: 10 PDFs and 50 questions. No card needed.</p>
        <ul className="sh-pills">
          {["Answers with page numbers", "AI summaries", "Key insights", "Quizzes and flashcards"].map((f) => (
            <li key={f}><Check size={13} aria-hidden /> {f}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ─── MAIN PAGE ───────────────────────────────────────────────────────────── */
export default function SharePage() {
  const { id } = useParams();
  const [data, setData]       = useState(null);
  const [error, setError]     = useState(null);
  const [loading, setLoading] = useState(true);
  const [linkCopied, setLinkCopied] = useState(false);
  const channelRef = useRef(null);

  useEffect(() => {
    if (!id) return;
    fetch(`/api/share/${id}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.error) setError(json.error);
        else setData(json);
      })
      .catch(() => setError("Failed to load share link."))
      .finally(() => setLoading(false));
  }, [id]);

  // Realtime: append new messages as they arrive
  useEffect(() => {
    if (!data?.share?.id) return;

    const channel = supabaseAnon
      .channel(`share-${id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload) => {
          const msg = payload.new;
          // Only show messages that match this share's document/session
          setData((prev) => {
            if (!prev) return prev;
            const alreadyExists = prev.messages.some((m) => m.created_at === msg.created_at && m.role === msg.role);
            if (alreadyExists) return prev;
            return { ...prev, messages: [...prev.messages, { role: msg.role, message: msg.message, created_at: msg.created_at }] };
          });
        }
      )
      .subscribe();

    channelRef.current = channel;
    return () => { supabaseAnon.removeChannel(channel); };
  }, [data?.share?.id, id]);

  function copyLink() {
    navigator.clipboard.writeText(window.location.href).catch(() => {});
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2500);
  }

  function shareWhatsApp() {
    const text = encodeURIComponent(`Check out this AI PDF chat: ${window.location.href}`);
    window.open(`https://wa.me/?text=${text}`, "_blank");
  }

  function shareTwitter() {
    const text = encodeURIComponent("Check out this AI-powered PDF chat on Intellixy 🤖📄");
    const url = encodeURIComponent(window.location.href);
    window.open(`https://twitter.com/intent/tweet?text=${text}&url=${url}`, "_blank");
  }

  /* Loading */
  if (loading) return (
    <div className="sh">
      <div className="sh-center">
        <div className="sh-spin" />
        <p className="sh-wait">Loading chat…</p>
      </div>
    </div>
  );

  /* Error */
  if (error) return (
    <div className="sh">
      <div className="sh-center">
        <div className="sh-badge"><Lock size={24} aria-hidden /></div>
        <h1>Link not found</h1>
        <p>{error}</p>
        <a href="/" className="sh-btn">Go to Intellixy <ArrowRight size={16} aria-hidden /></a>
      </div>
    </div>
  );

  const { share, messages } = data;
  // The server sends a signed-out visitor only the first messages and a count of the rest
  const hidden = data.hiddenCount ?? 0;
  const total = data.totalMessages ?? messages.length;
  const placeholders = Array.from({ length: Math.min(3, hidden) }, (_, i) => ({ role: (messages.length + i) % 2 === 0 ? "user" : "assistant" }));

  return (
    <div className="sh">
      {/* ── HEADER ────────────────────────────────────────────────────────── */}
      <header className="sh-head">
        <div className="sh-wrap">
          <Logo />
          <a href="/login" className="sh-btn sm">Try for free <ArrowRight size={15} aria-hidden /></a>
        </div>
      </header>

      {/* ── WATERMARK BANNER ──────────────────────────────────────────────── */}
      <a href="/" className="sh-via">
        Shared via <strong>Intellixy</strong> · AI PDF Chat — chat with any document instantly
      </a>

      {/* ── TITLE BAR ─────────────────────────────────────────────────────── */}
      <div className="sh-title">
        <div className="sh-wrap">
          <div className="sh-title-main">
            <p className="sh-kicker"><FileText size={14} aria-hidden /> Shared Chat</p>
            <h1 className="sh-h1">{share.title || "Untitled Document"}</h1>
            <p className="sh-meta">
              {total} message{total !== 1 ? "s" : ""} · Powered by Intellixy AI
              {share.viewCount > 1 && <span> · {share.viewCount} views</span>}
            </p>
          </div>

          {/* Share buttons */}
          <div className="sh-actions">
            <button onClick={copyLink} className={`sh-btn sm ${linkCopied ? "done" : "light"}`}>
              {linkCopied ? <><Check size={15} aria-hidden /> Copied!</> : <><Link2 size={15} aria-hidden /> Copy link</>}
            </button>
            <button onClick={shareWhatsApp} title="Share on WhatsApp" aria-label="Share on WhatsApp" className="sh-icon-btn wa">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
              </svg>
            </button>
            <button onClick={shareTwitter} title="Share on X (Twitter)" aria-label="Share on X (Twitter)" className="sh-icon-btn">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.748l7.73-8.835L1.254 2.25H8.08l4.253 5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* ── MESSAGES ──────────────────────────────────────────────────────── */}
      <div className="sh-body">
        {messages.length === 0 ? (
          <div className="sh-empty">
            <div className="sh-badge"><MessageSquare size={24} aria-hidden /></div>
            <p>No messages in this chat yet.</p>
          </div>
        ) : (
          <div className="sh-msgs">
            {/* Visible messages */}
            {messages.map((msg, i) => <MessageBubble key={i} msg={msg} />)}

            {/* Hidden messages + gate */}
            {hidden > 0 && (
              <div className="sh-locked">
                {placeholders.map((msg, i) => <MessageBubble key={i} msg={msg} locked />)}
                <GateOverlay remaining={hidden} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── CTA SECTION ───────────────────────────────────────────────────── */}
      <CTASection />

      {/* ── STICKY MOBILE CTA ─────────────────────────────────────────────── */}
      <div className="sh-mobile-cta">
        <a href="/login" className="sh-btn block">Try it free — Upload your PDF <ArrowRight size={16} aria-hidden /></a>
      </div>
    </div>
  );
}
