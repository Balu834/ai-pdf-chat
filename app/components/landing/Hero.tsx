"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Shield, Zap, CreditCard } from "lucide-react";
import HeroDemo from "./HeroDemo";

const ease = [0.22, 1, 0.36, 1] as const;
const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.09, delayChildren: 0.05 } } };
const rise = { hidden: { opacity: 0, y: 22 }, show: { opacity: 1, y: 0, transition: { duration: 0.6, ease } } };

export default function Hero() {
  return (
    <section className="lp-hero">
      <div className="lp-hero-inner">

        {/* ── LEFT: Copy ─────────────────────────────────────────────── */}
        <motion.div className="lp-hero-copy" variants={stagger} initial="hidden" animate="show">
          <motion.div className="lp-hero-eyebrow" variants={rise}>
            <span className="lp-hero-eyebrow-live" aria-hidden />
            AI Document Intelligence
          </motion.div>

          <motion.h1 className="lp-hero-h1" variants={rise}>
            Stop reading PDFs.<br />
            <span className="lp-hero-h1-accent">Get cited answers in seconds.</span>
          </motion.h1>

          <motion.p className="lp-hero-sub" variants={rise}>
            Upload any PDF. Ask a question. Get an instant answer with the exact page it came from, so you can check it yourself.
          </motion.p>

          <motion.div className="lp-hero-actions" variants={rise}>
            <Link href="/login" className="lp-hero-cta-primary">
              Try Intellixy Free <ArrowRight size={14} strokeWidth={2.5} />
            </Link>
            <a href="#demo" className="lp-hero-cta-ghost">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
                <path d="M10 8l6 4-6 4V8z" fill="currentColor"/>
              </svg>
              Watch the demo
            </a>
          </motion.div>

          <motion.div className="lp-hero-trust" variants={rise}>
            <div className="lp-hero-trust-item">
              <Zap size={18} strokeWidth={2} />
              Answers in seconds
            </div>
            <div className="lp-hero-trust-sep" />
            <div className="lp-hero-trust-item">
              <Shield size={18} strokeWidth={2} />
              Encrypted in transit
            </div>
            <div className="lp-hero-trust-sep" />
            <div className="lp-hero-trust-item">
              <CreditCard size={18} strokeWidth={2} />
              No credit card required
            </div>
          </motion.div>
        </motion.div>

        {/* ── RIGHT: live product demo ───────────────────────────────── */}
        <div className="lp-hero-preview">
          <HeroDemo />
        </div>

      </div>
    </section>
  );
}
