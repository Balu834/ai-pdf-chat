import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight, CalendarCheck, CircleCheck, FileSearch, FileText, Layers, ListChecks,
  LockKeyhole, MessageCircleQuestion, MessagesSquare, Network, SearchCheck,
} from "lucide-react";
import "./landing.css";
import "./lx.css";
import "./hm.css";
import Nav from "@/app/components/landing/Nav";
import Footer from "@/app/components/landing/Footer";
import AppMockup from "@/app/components/landing/lx/AppMockup";
import HeroTyped from "@/app/components/landing/hm/HeroTyped";
import Faq, { FAQS } from "@/app/components/landing/lx/Faq";
import { FlipCard, QuizDemo, TutorStyles } from "@/app/components/landing/lx/FeatureDemos";
import { IntellixyBrainIcon } from "@/app/components/IntellixyBrainIcon";
import { TEAM_SEATS } from "@/lib/team-seats";

export const metadata: Metadata = {
  title: { absolute: "Intellixy – Doubts answered from your own notes, with the page number" },
  description:
    "Students upload class notes, textbooks and previous papers as PDFs, ask doubts any time and get answers with the exact page. Quizzes, flashcards and study plans from the same notes. Free to start.",
};

// Institute section settings. Left empty until they are confirmed:
// no price or phone number is shown while these are null.
const INSTITUTE_PRICE: string | null = "₹1,999"; // per batch, per month — chosen by Balu, 16 Dec 2026
const WHATSAPP_NUMBER: string | null = "919505141818"; // confirmed by Balu, 16 Dec 2026
const INSTITUTE_MAIL =
  "mailto:support@originutech.in?subject=" +
  encodeURIComponent("Intellixy for our institute") +
  "&body=" +
  encodeURIComponent("Institute name:\nCity:\nNumber of students:\nClasses / courses:\n");

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQS.map(f => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

const Check = () => <CircleCheck size={22} strokeWidth={1.8} aria-hidden />;

export default function Page() {
  return (
    <div className="lp-page lx hm">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      <Nav />
      <main>
        {/* ── First screen: a wall of note pages and one typed line ── */}
        <HeroTyped />

        {/* ── The reading screen, on a panel that rises over the hero ── */}
        <section className="hm-lead" aria-label="The reading screen">
          <div className="hm-tab" aria-hidden><span><IntellixyBrainIcon size={28} /></span></div>
          <div className="hm-wrap">
            <div className="hm-head">
              <p className="hm-pill">Free plan: 10 PDFs and 50 questions. No card needed.</p>
              <h2 className="hm-h2 hm-h2-xl">Your PDF on one side. Your doubt, answered, on the other.</h2>
              <p className="hm-sub">
                Every answer shows the page it came from.
                <Link href="/login?mode=signup" className="hm-link">Start free <ArrowRight size={18} aria-hidden /></Link>
              </p>
            </div>
            <div className="hm-frame">
              <AppMockup />
            </div>
            <div className="hm-works">
              <p>Works with the material you already study from</p>
              <ul>
                <li>Class notes</li>
                <li>NCERT and state board textbooks</li>
                <li>Intermediate MPC and BiPC</li>
                <li>JEE, NEET and EAMCET material</li>
                <li>Previous year papers</li>
              </ul>
            </div>
          </div>
        </section>

        {/* ── Features around a phone ───────────────────────────── */}
        <section className="hm-section" id="features">
          <div className="hm-wrap">
            <div className="hm-head">
              <p className="hm-kicker">What students get</p>
              <h2 className="hm-h2">Everything needed to revise a chapter, in one place</h2>
              <p className="hm-sub">
                Ask a doubt, check the page, then practise from the same notes. In English, Telugu or Hindi.
              </p>
            </div>

            <div className="hm-feat3">
              <div className="hm-feat-col">
                <div className="hm-item">
                  <span className="hm-ic" aria-hidden><FileSearch size={22} strokeWidth={1.8} /></span>
                  <h3>Answers with the page number</h3>
                  <p>No guessing where an answer came from. Each one points to the page in the student&apos;s own PDF, so they can read it in context and check it.</p>
                </div>
                <div className="hm-item">
                  <span className="hm-ic" aria-hidden><MessageCircleQuestion size={22} strokeWidth={1.8} /></span>
                  <h3>A doubt tutor that changes its style</h3>
                  <p>Simple, Explain like I&apos;m 5, Exam mode or Hinglish. Answers can be read aloud.</p>
                </div>
              </div>

              <div className="hm-phone-wrap" aria-hidden>
                <div className="hm-phone">
                  <span className="hm-phone-notch" />
                  <div className="hm-phone-bar"><b>Intellixy</b><span>Physics · Chapter 5</span></div>
                  <div className="hm-phone-page">
                    <p className="hm-phone-ph">5.3 Inertia</p>
                    <p>A body does not change its state of rest or of uniform motion by itself. This property is called inertia.</p>
                    <p><mark>When a moving bus stops suddenly, the passengers fall forward, because the upper part of the body keeps moving.</mark></p>
                  </div>
                  <div className="hm-phone-chat">
                    <p className="hm-phone-q">Why does a bus passenger fall forward?</p>
                    <p className="hm-phone-a">
                      The feet stop with the bus, but the upper body keeps moving. That is inertia of motion.
                      <span className="hm-chip">Page 37</span>
                    </p>
                    <div className="hm-phone-input"><span>Ask a doubt…</span><i><ArrowRight size={15} /></i></div>
                  </div>
                </div>
              </div>

              <div className="hm-feat-col">
                <div className="hm-item">
                  <span className="hm-ic" aria-hidden><ListChecks size={22} strokeWidth={1.8} /></span>
                  <h3>Quizzes from any chapter</h3>
                  <p>Pick easy, medium or hard and how many questions. See the right answers after you submit.</p>
                </div>
                <div className="hm-item">
                  <span className="hm-ic" aria-hidden><Layers size={22} strokeWidth={1.8} /></span>
                  <h3>Flashcards that come back</h3>
                  <p>Cards are made from the notes, and the ones due for review come back until they stick.</p>
                </div>
              </div>
            </div>

            <div className="hm-feat-row">
              <div className="hm-item">
                <span className="hm-ic" aria-hidden><FileText size={22} strokeWidth={1.8} /></span>
                <h3>Short summaries</h3>
                <p>A simple summary of a long chapter before class, or the night before the exam.</p>
              </div>
              <div className="hm-item">
                <span className="hm-ic" aria-hidden><Network size={22} strokeWidth={1.8} /></span>
                <h3>Mind maps, formula sheets and likely exam questions</h3>
                <p>Turn any chapter into a mind map with the page for each idea, a one-page formula sheet, or the questions exams usually ask, with model answers.</p>
              </div>
              <div className="hm-item">
                <span className="hm-ic" aria-hidden><CalendarCheck size={22} strokeWidth={1.8} /></span>
                <h3>A study plan to the exam date</h3>
                <p>Enter subjects, the exam date and hours a day, and get a day-by-day plan to tick off.</p>
              </div>
            </div>
          </div>
        </section>

        {/* ── One-line band ─────────────────────────────────────── */}
        <section className="hm-band" aria-label="Start free">
          <div className="hm-wrap hm-band-in">
            <p>Upload one PDF and ask your first doubt. It&apos;s free.</p>
            <div className="hm-btns">
              <a href="#pricing" className="hm-btn hm-btn-light">View pricing</a>
              <Link href="/login?mode=signup" className="hm-btn hm-btn-brown">Start free</Link>
            </div>
          </div>
        </section>

        {/* ── How it works, beside the demo video ───────────────── */}
        <section className="hm-section" id="how">
          <div className="hm-wrap hm-split">
            <div>
              <p className="hm-kicker">How it works</p>
              <h2 className="hm-h2">From PDF to a cleared doubt in under a minute</h2>
              <ol className="hm-steps">
                <li>
                  <span className="hm-num" aria-hidden>1</span>
                  <h3>Add your notes</h3>
                  <p>A PDF, photos of your notes, a Word or text file, or a link to a web page. Up to 100 pages each on the Free plan.</p>
                </li>
                <li>
                  <span className="hm-num" aria-hidden>2</span>
                  <h3>Ask the doubt in your own words</h3>
                  <p>Type it the way you&apos;d ask your teacher. Ask for a simpler explanation, or one in Hinglish.</p>
                </li>
                <li>
                  <span className="hm-num" aria-hidden>3</span>
                  <h3>Check the page, then practise</h3>
                  <p>Every answer shows the page it came from. Turn the same chapter into a quiz or flashcards.</p>
                </li>
              </ol>
            </div>
            <div id="demo">
              <div className="hm-video">
                <video
                  src="/intellixy-demo.mp4"
                  poster="/intellixy-demo-poster.jpg"
                  controls
                  playsInline
                  preload="none"
                  aria-label="Intellixy demo: upload a PDF, ask a question, get an answer with its page"
                />
              </div>
              <p className="hm-video-cap">See it in 30 seconds: upload a PDF, ask a question and see the answer with its page.</p>
            </div>
          </div>
        </section>

        {/* ── Three small demos that work ───────────────────────── */}
        <section className="hm-section hm-grey" aria-label="Try it here">
          <div className="hm-wrap">
            <div className="hm-head">
              <p className="hm-kicker">Try it here</p>
              <h2 className="hm-h2">Tap the tutor, the quiz and the flashcard</h2>
              <p className="hm-sub">These are samples from one physics chapter. In the app they are made from your own notes.</p>
            </div>
            <div className="hm-try">
              <div className="hm-card">
                <h3>Doubt tutor</h3>
                <TutorStyles />
              </div>
              <div className="hm-card">
                <h3>Quiz</h3>
                <QuizDemo />
              </div>
              <div className="hm-card">
                <h3>Flashcard</h3>
                <FlipCard />
              </div>
            </div>
          </div>
        </section>

        {/* ── For institutes ────────────────────────────────────── */}
        <section className="hm-section hm-cream" id="institutes">
          <div className="hm-wrap hm-split">
            <div>
              <p className="hm-kicker">For coaching institutes, schools and colleges</p>
              <h2 className="hm-h2">Give your whole batch a doubt helper that knows your material</h2>
              <p className="hm-sub left">
                Students study from the notes and modules you already give them. Doubts that come up at night or
                on a Sunday get an answer from those same pages, instead of waiting for the next class.
              </p>
              <ul className="hm-ticks">
                <li><Check /> Answers point to the page in your notes, so students go back to your material</li>
                <li><Check /> Quizzes and flashcards from each chapter for revision before tests</li>
                <li><Check /> Works in any phone&apos;s browser, nothing to install</li>
              </ul>
            </div>
            <div className="hm-inst-card">
              <p className="hm-inst-k">Batch plan</p>
              <p className={`hm-price${INSTITUTE_PRICE ? "" : " sm"}`}>
                {INSTITUTE_PRICE ?? "Priced for your batch"}
                {INSTITUTE_PRICE && <span className="hm-per">per batch / month</span>}
              </p>
              {INSTITUTE_PRICE && (
                <ul>
                  <li><Check /> Up to 50 students per batch</li>
                  <li><Check /> Free 2-week trial for one batch</li>
                </ul>
              )}
              <p className="hm-inst-p">Tell us your institute, city and number of students, and we&apos;ll help you get your batch started.</p>
              <div className="hm-inst-btns">
                {WHATSAPP_NUMBER && (
                  <a
                    className="hm-btn hm-btn-wa"
                    href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hi, I'd like to know about Intellixy for our institute.")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Chat on WhatsApp
                  </a>
                )}
                <a className={`hm-btn ${WHATSAPP_NUMBER ? "hm-btn-light" : "hm-btn-brown"}`} href={INSTITUTE_MAIL}>
                  Email us
                </a>
              </div>
              <p className="hm-inst-mail">or write to support@originutech.in</p>
            </div>
          </div>
        </section>

        {/* ── Trust ─────────────────────────────────────────────── */}
        <section className="hm-section" aria-label="Trust">
          <div className="hm-wrap">
            <div className="hm-head">
              <p className="hm-kicker">Trust</p>
              <h2 className="hm-h2">Answers you can check. Notes that stay yours.</h2>
            </div>
            <div className="hm-trust">
              <div>
                <span className="hm-round" aria-hidden><SearchCheck size={22} strokeWidth={1.8} /></span>
                <h3>You can check every answer</h3>
                <p>AI can misread a passage, so Intellixy never asks you to take an answer on faith. It shows the page, and you can open it.</p>
              </div>
              <div>
                <span className="hm-round" aria-hidden><LockKeyhole size={22} strokeWidth={1.8} /></span>
                <h3>Your notes stay yours</h3>
                <p>Documents are private to your account, and encrypted in transit and at rest. OpenAI, an AI company, reads the text to answer you. We never use it to train AI models.</p>
              </div>
              <div>
                <span className="hm-round" aria-hidden><MessagesSquare size={22} strokeWidth={1.8} /></span>
                <h3>A team you can reach</h3>
                <p>Built by OriginU Technologies in Hyderabad. Questions go to support@originutech.in.</p>
              </div>
            </div>
          </div>
        </section>

        {/* ── Pricing ───────────────────────────────────────────── */}
        <section className="hm-section hm-grey" id="pricing">
          <div className="hm-wrap">
            <div className="hm-head">
              <p className="hm-kicker">Pricing</p>
              <h2 className="hm-h2">Start free. Upgrade when you need more.</h2>
              <p className="hm-sub">Cancel Pro or Team any time from your dashboard. No setup fees.</p>
            </div>
            <div className="hm-plans">
              <div className="hm-plan">
                <p className="hm-plan-name">Free</p>
                <p className="hm-plan-price">₹0</p>
                <p className="hm-plan-per">forever</p>
                <ul>
                  <li><Check /> 10 PDFs, up to 100 pages each</li>
                  <li><Check /> 50 questions</li>
                  <li><Check /> Page numbers on every answer</li>
                </ul>
                <Link href="/login?mode=signup" className="hm-btn hm-btn-brown hm-btn-block">Start free</Link>
              </div>
              <div className="hm-plan hm-plan-main">
                <p className="hm-plan-strip">For daily study</p>
                <p className="hm-plan-name">Pro</p>
                <p className="hm-plan-price">₹299</p>
                <p className="hm-plan-per">per month</p>
                <ul>
                  <li><Check /> Unlimited PDFs, up to 500 pages each</li>
                  <li><Check /> Unlimited questions</li>
                  <li><Check /> Page numbers on every answer</li>
                  <li><Check /> Priority support</li>
                </ul>
                <Link href="/login" className="hm-btn hm-btn-brown">Get Pro</Link>
              </div>
              <div className="hm-plan">
                <p className="hm-plan-name">Team</p>
                <p className="hm-plan-price">₹999</p>
                <p className="hm-plan-per">per month</p>
                <ul>
                  <li><Check /> Everything in Pro for up to {TEAM_SEATS} people</li>
                  <li><Check /> One workspace: invite people with a link</li>
                  <li><Check /> Share PDFs with your team</li>
                </ul>
                <Link href="/login" className="hm-btn hm-btn-brown hm-btn-block">Get Team</Link>
              </div>
              <div className="hm-plan">
                <p className="hm-plan-name">Institutes</p>
                <p className={`hm-plan-price${INSTITUTE_PRICE ? "" : " sm"}`}>{INSTITUTE_PRICE ?? "Batch pricing"}</p>
                <p className="hm-plan-per">{INSTITUTE_PRICE ? "per batch, per month" : "for your students"}</p>
                <ul>
                  <li><Check /> Up to 50 students per batch</li>
                  <li><Check /> Free 2-week trial for one batch</li>
                  <li><Check /> Message us on WhatsApp to get started</li>
                </ul>
                <a href="#institutes" className="hm-btn hm-btn-brown hm-btn-block">Talk to us</a>
              </div>
            </div>
          </div>
        </section>

        {/* ── FAQ ───────────────────────────────────────────────── */}
        <section className="hm-section" id="faq">
          <div className="hm-wrap hm-faq-wrap">
            <div className="hm-head">
              <h2 className="hm-h2">Questions, answered</h2>
              <p className="hm-sub">Short answers to what students and institutes ask first.</p>
            </div>
            <Faq />
            <div className="hm-still">
              <h3>Still have questions?</h3>
              <p>Can&apos;t find your answer here? Write to us.</p>
              <a href="mailto:support@originutech.in" className="hm-btn hm-btn-brown">Email support@originutech.in</a>
            </div>
          </div>
        </section>

        {/* ── Closing words ─────────────────────────────────────── */}
        <section className="hm-close">
          <div className="hm-wrap">
            <h2>Try it on tonight&apos;s chapter</h2>
            <p>Upload one PDF and ask your first doubt. It&apos;s free.</p>
            <div className="hm-btns center">
              <Link href="/login?mode=signup" className="hm-btn hm-btn-brown">Start free <ArrowRight size={18} aria-hidden /></Link>
              <a href="#institutes" className="hm-btn hm-btn-light">For institutes</a>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
