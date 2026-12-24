import Link from "next/link";
import { IntellixyBrainIcon } from "@/app/components/IntellixyBrainIcon";

const COLS = [
  {
    head: "Product",
    links: [
      { label: "Demo",           href: "/#demo"       },
      { label: "For institutes", href: "/#institutes" },
      { label: "Pricing",        href: "/#pricing"    },
    ],
  },
  {
    head: "Tools",
    links: [
      { label: "Chat with PDF",     href: "/chat-with-pdf"     },
      { label: "PDF summarizer",    href: "/pdf-summarizer"    },
      { label: "PDF to quiz",       href: "/pdf-to-quiz"       },
      { label: "PDF to flashcards", href: "/pdf-to-flashcards" },
    ],
  },
  {
    head: "Legal",
    links: [
      { label: "Privacy policy",   href: "/privacy-policy" },
      { label: "Terms of service", href: "/terms"    },
      { label: "Refund policy",    href: "/refund-policy" },
    ],
  },
  {
    head: "Contact",
    links: [
      { label: "support@originutech.in", href: "mailto:support@originutech.in" },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="lp-footer">
      <div className="lp-footer-inner">
        <div>
          <Link href="/" className="lp-footer-logo">
            <span className="lp-footer-logo-mark" aria-hidden>
              <IntellixyBrainIcon size={24} />
            </span>
            Intellixy
          </Link>
          <p className="lp-footer-tagline">
            Every doubt, answered from your own notes.<br />With the page number.
          </p>
        </div>

        {COLS.map(col => (
          <div key={col.head}>
            <p className="lp-footer-col-head">{col.head}</p>
            <ul className="lp-footer-links" role="list">
              {col.links.map(l => (
                <li key={l.label}><a href={l.href}>{l.label}</a></li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="lp-footer-bottom">
        <span suppressHydrationWarning>© {new Date().getFullYear()} Intellixy. All rights reserved.</span>
        <span>
          <a href="/privacy-policy">Privacy</a> · <a href="/terms">Terms</a> · <a href="mailto:support@originutech.in">Contact</a>
        </span>
      </div>
    </footer>
  );
}
