"use client";
import { useState } from "react";

/*
 * Small working previews for the feature cards: a flashcard that turns over,
 * a quiz question that can be answered and a tutor whose style can be changed.
 * Sample content written for the demo, from the same sample chapter as the hero.
 */

export function FlipCard() {
  const [flipped, setFlipped] = useState(false);
  return (
    <button
      type="button" className={`l3-flip${flipped ? " on" : ""}`} aria-pressed={flipped}
      aria-label={flipped ? "Flashcard, answer side. Tap to see the question." : "Flashcard, question side. Tap to see the answer."}
      onClick={() => setFlipped(f => !f)}
    >
      <span className="l3-flip-in">
        <span className="l3-flip-face">
          <span className="lx-card-tag">Due today · 6 cards</span>
          <b>State Newton&apos;s first law of motion.</b>
          <span className="lx-card-flip">Tap to see the answer</span>
        </span>
        <span className="l3-flip-face l3-flip-back">
          <span className="lx-card-tag">Page 37</span>
          <b>A body stays at rest, or in uniform motion in a straight line, unless an external force acts on it.</b>
          <span className="lx-card-flip">Tap to turn back</span>
        </span>
      </span>
    </button>
  );
}

const OPTIONS = ["Momentum", "Inertia", "Acceleration"];
const RIGHT = 1;

export function QuizDemo() {
  const [pick, setPick] = useState<number | null>(null);
  return (
    <div className="lx-mock lx-quiz l3-quiz">
      <p className="lx-quiz-q">Q3. Which property makes a body resist a change in its motion?</p>
      {OPTIONS.map((o, i) => {
        const state = pick === null ? "" : i === RIGHT ? " right" : i === pick ? " wrong" : "";
        return (
          <button type="button" key={o} className={`lx-opt l3-opt${state}`} aria-pressed={pick === i} onClick={() => setPick(i)}>
            {o}
          </button>
        );
      })}
      <p className="l3-quiz-why" aria-live="polite">
        {pick === null ? "Tap an answer to try it" : pick === RIGHT ? "Correct. It is on page 37, section 5.3." : "Not quite. It is inertia: page 37, section 5.3."}
      </p>
    </div>
  );
}

const STYLES = [
  { k: "Simple", a: "Inertia means a body keeps doing what it is already doing, until a force changes it." },
  { k: "Explain like I'm 5", a: "A ball on the floor stays still until you kick it. That \"staying the same\" is inertia." },
  { k: "Exam mode", a: "Inertia is the property by which a body resists any change in its state of rest or of uniform motion. Mass is a measure of inertia." },
  { k: "Hinglish", a: "Inertia ka matlab: body apni state khud change nahi karti, jab tak us par koi force na lage." },
];

export function TutorStyles() {
  const [i, setI] = useState(2);
  return (
    <div className="lx-mock l3-tutor">
      <div className="lx-pills" role="group" aria-label="Tutor style">
        {STYLES.map((s, n) => (
          <button type="button" key={s.k} className={n === i ? "on" : ""} aria-pressed={n === i} onClick={() => setI(n)}>{s.k}</button>
        ))}
      </div>
      <p className="l3-tutor-q">What is inertia?</p>
      <p className="l3-tutor-a" key={i} aria-live="polite">{STYLES[i].a}</p>
    </div>
  );
}
