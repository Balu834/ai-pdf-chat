"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import "./note-wall.css";

/*
 * The two moving pieces of the Intellixy look, shared by the home page,
 * the sign-in page and the dashboard:
 *   NoteWall  a slow, tilted wall of note pages. The pages carry no words
 *             (only ruled lines and one marked sentence), so they can drift
 *             and tilt without anything going soft or unreadable.
 *   TypedAsk  one line that types sample doubts in the three languages the
 *             product answers in.
 */

// Each column of the wall: where the marked sentence sits on each of its pages.
const COLUMNS = [
  [28, 61, 44, 18, 70],
  [52, 22, 66, 38, 12],
  [16, 48, 30, 72, 56],
  [64, 34, 20, 50, 26],
  [40, 14, 58, 68, 32],
  [24, 54, 36, 10, 62],
  [46, 30, 74, 22, 42],
  [18, 60, 38, 52, 28],
  [66, 24, 48, 14, 58],
];

export function NoteWall({ className = "" }: { className?: string }) {
  return (
    <div className={`hm-wall${className ? ` ${className}` : ""}`} aria-hidden>
      <div className="hm-wall-plane">
        {COLUMNS.map((marks, c) => (
          <div className="hm-wall-col" key={c}>
            {[...marks, ...marks].map((top, i) => (
              <span className="hm-sheet" key={i}><i style={{ top: `${top}%` }} /></span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

const ASKS = [
  "why a bus passenger falls forward",
  "జడత్వం అంటే ఏమిటి?",
  "which page says this",
  "संवेग का SI मात्रक क्या है?",
  "for a quiz on Chapter 5",
];

const TYPE_MS = 62;
const ERASE_MS = 26;
const HOLD_MS = 1700;

// Telugu and Hindi letters are built from several code points; type them whole.
function letters(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    return Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), s => s.segment);
  }
  return Array.from(text);
}

export function TypedAsk({ className }: { className: string }) {
  const reduce = useReducedMotion();
  const [idx, setIdx] = useState(0);
  const [count, setCount] = useState(0);
  const [erasing, setErasing] = useState(false);

  const parts = letters(ASKS[idx]);

  useEffect(() => {
    if (reduce) return;
    let delay = erasing ? ERASE_MS : TYPE_MS;
    if (!erasing && count === parts.length) delay = HOLD_MS;
    const id = setTimeout(() => {
      if (!erasing && count < parts.length) setCount(count + 1);
      else if (!erasing) setErasing(true);
      else if (count > 0) setCount(count - 1);
      else { setErasing(false); setIdx((idx + 1) % ASKS.length); }
    }, delay);
    return () => clearTimeout(id);
  }, [reduce, erasing, count, idx, parts.length]);

  const typed = reduce ? ASKS[0] : parts.slice(0, count).join("");

  return (
    <p className={className}>
      <span className="hm-sr">Ask me: {ASKS.join(". ")}.</span>
      <span aria-hidden>
        <span className="hm-ask-lead">Ask me </span>
        {typed}
        <i className="hm-caret" />
      </span>
    </p>
  );
}
