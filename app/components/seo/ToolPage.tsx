import Link from "next/link";
import { ArrowRight, CircleCheck } from "lucide-react";
import Nav from "@/app/components/landing/Nav";
import Footer from "@/app/components/landing/Footer";
import { TOOL_PAGES, type ToolPageContent } from "@/lib/seo-pages";

export default function ToolPage({ page }: { page: ToolPageContent }) {
  const others = TOOL_PAGES.filter(p => p.slug !== page.slug);

  return (
    <div className="lp-page hm hm-solid">
      <Nav />
      <main>
        <section className="tp-hero">
          <div className="hm-wrap">
            <p className="hm-pill">{page.eyebrow}</p>
            <h1 className="tp-h1">{page.h1}</h1>
            <p className="hm-sub">{page.sub}</p>
            <div className="hm-btns center">
              <Link href="/login?mode=signup" className="hm-btn hm-btn-brown">
                Try Intellixy free <ArrowRight size={18} aria-hidden />
              </Link>
            </div>
            <p className="tp-note">Free plan: 10 PDFs and 50 questions. No card needed.</p>
          </div>
        </section>

        <section className="hm-section">
          <div className="hm-wrap">
            <div className="hm-head">
              <h2 className="hm-h2">How it works</h2>
            </div>
            <ol className="tp-steps">
              {page.steps.map((s, i) => (
                <li key={s.title}>
                  <span className="hm-num" aria-hidden>{i + 1}</span>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="hm-section hm-grey">
          <div className="hm-wrap tp-narrow">
            <div className="hm-head">
              <h2 className="hm-h2">{page.getsTitle}</h2>
            </div>
            <ul className="tp-list">
              {page.gets.map(g => (
                <li key={g}><CircleCheck size={22} strokeWidth={1.8} aria-hidden /><span>{g}</span></li>
              ))}
            </ul>
          </div>
        </section>

        <section className="hm-section">
          <div className="hm-wrap">
            <div className="hm-head">
              <h2 className="hm-h2">Who it&apos;s for</h2>
            </div>
            <div className="tp-cards">
              {page.forWhom.map(f => (
                <div key={f.who} className="tp-card">
                  <h3>{f.who}</h3>
                  <p>{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="hm-section hm-grey">
          <div className="hm-wrap tp-narrow">
            <div className="hm-head">
              <h2 className="hm-h2">Questions</h2>
            </div>
            <div className="tp-faq">
              {page.faqs.map(f => (
                <div key={f.q} className="tp-faq-item">
                  <h3>{f.q}</h3>
                  <p>{f.a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="hm-close tp-final">
          <div className="hm-wrap">
            <h2>Try it on your own PDF</h2>
            <div className="hm-btns center">
              <Link href="/login?mode=signup" className="hm-btn hm-btn-brown">
                Try Intellixy free <ArrowRight size={18} aria-hidden />
              </Link>
            </div>
            <p className="tp-related">
              Also from the same PDF:{" "}
              {others.map((o, i) => (
                <span key={o.slug}>
                  <Link href={`/${o.slug}`}>{o.navLabel}</Link>
                  {i < others.length - 1 ? " · " : ""}
                </span>
              ))}
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
