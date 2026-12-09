"use client";
import { motion } from "framer-motion";
import { CheckCircle2 } from "lucide-react";

const POINTS = [
  "Answers show the page number of the passage they came from",
  "Open that page and check the answer yourself in seconds",
  "Your documents are private to your account and never used to train AI models",
];

export default function Trust() {
  return (
    <section className="lp-testimonials-section">
      <div className="lp-testimonials-inner">
        <div className="lp-section-head">
          <p className="lp-section-eyebrow">Why you can trust it</p>
          <h2 className="lp-section-title">Every answer includes a citation to the source page</h2>
        </div>

        <motion.div
          className="lp-early-card"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <p className="lp-early-lead">
            AI can misread a passage. That&apos;s why Intellixy never asks you to take an answer on faith: it points you to where in your PDF the answer came from.
          </p>
          <ul className="lp-early-promises">
            {POINTS.map(p => (
              <li key={p} className="lp-early-promise">
                <CheckCircle2 size={16} strokeWidth={2} className="lp-early-check" aria-hidden />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </motion.div>
      </div>
    </section>
  );
}
