import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Nav from "@/app/components/landing/Nav";
import Footer from "@/app/components/landing/Footer";
import { TOOL_PAGES, type ToolPageContent } from "@/lib/seo-pages";

export default function ToolPage({ page }: { page: ToolPageContent }) {
  const others = TOOL_PAGES.filter(p => p.slug !== page.slug);

  return (
    <div className="lp-page">
      <Nav />
      <main className="tp-main">
        <section className="tp-hero">
          <p className="lp-section-eyebrow">{page.eyebrow}</p>
          <h1 className="tp-h1">{page.h1}</h1>
          <p className="tp-sub">{page.sub}</p>
          <Link href="/login" className="lp-hero-cta-primary">
            Try Intellixy free <ArrowRight size={14} strokeWidth={2.5} />
          </Link>
          <p className="tp-note">Free plan: 10 PDFs and 50 questions. No card needed.</p>
        </section>

        <section className="tp-section">
          <h2 className="tp-h2">How it works</h2>
          <ol className="tp-steps">
            {page.steps.map((s, i) => (
              <li key={s.title} className="tp-step">
                <span className="tp-step-num" aria-hidden>{i + 1}</span>
                <h3 className="tp-h3">{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="tp-section">
          <h2 className="tp-h2">{page.getsTitle}</h2>
          <ul className="tp-list">
            {page.gets.map(g => <li key={g}>{g}</li>)}
          </ul>
        </section>

        <section className="tp-section">
          <h2 className="tp-h2">Who it&apos;s for</h2>
          <div className="tp-cards">
            {page.forWhom.map(f => (
              <div key={f.who} className="tp-card">
                <h3 className="tp-h3">{f.who}</h3>
                <p>{f.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="tp-section">
          <h2 className="tp-h2">Questions</h2>
          <div className="tp-faq">
            {page.faqs.map(f => (
              <div key={f.q} className="tp-faq-item">
                <h3 className="tp-h3">{f.q}</h3>
                <p>{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="tp-section tp-final">
          <h2 className="tp-h2">Try it on your own PDF</h2>
          <Link href="/login" className="lp-hero-cta-primary">
            Try Intellixy free <ArrowRight size={14} strokeWidth={2.5} />
          </Link>
          <p className="tp-related">
            Also from the same PDF:{" "}
            {others.map((o, i) => (
              <span key={o.slug}>
                <Link href={`/${o.slug}`}>{o.navLabel}</Link>
                {i < others.length - 1 ? " · " : ""}
              </span>
            ))}
          </p>
        </section>
      </main>
      <Footer />
    </div>
  );
}
