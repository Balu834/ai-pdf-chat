"use client";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const FAQS = [
  {
    q: "What are the file limits?",
    a: "The Free plan lets you upload 10 PDFs of up to 100 pages each and ask 50 questions in total. Pro (₹299/month) has no limit on PDFs or questions and accepts PDFs of up to 500 pages each.",
  },
  {
    q: "Is my data private?",
    a: "Yes. Your documents are private to your account and encrypted in transit and at rest. To answer your questions, the relevant text is sent to OpenAI's API; we never use your documents to train AI models. See our privacy policy for details.",
  },
  {
    q: "What file formats are supported?",
    a: "PDF only, for now. The PDF needs selectable text: scanned, image-only PDFs aren't supported yet. DOCX, XLSX and other formats are on the roadmap.",
  },
  {
    q: "Can I cancel anytime?",
    a: "Yes. Cancel Pro from your dashboard whenever you like. You keep Pro until the end of the period you've paid for, and you won't be charged again. No cancellation fees.",
  },
  {
    q: "How do I delete my data?",
    a: "You can delete any document from your dashboard at any time. To delete your account and everything in it, email support@originutech.in; all your data is permanently removed within 30 days.",
  },
];

export default function FaqAccordion() {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <div className="lp-faq-list">
      {FAQS.map((faq, i) => (
        <div key={i} className="lp-faq-item">
          <button
            className="lp-faq-question"
            onClick={() => setOpen(open === i ? null : i)}
            aria-expanded={open === i}
          >
            <span>{faq.q}</span>
            <ChevronDown
              size={16}
              strokeWidth={2}
              className={`lp-faq-chevron${open === i ? " open" : ""}`}
              aria-hidden
            />
          </button>
          <AnimatePresence initial={false}>
            {open === i && (
              <motion.div
                key="body"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                style={{ overflow: "hidden" }}
              >
                <p className="lp-faq-body">{faq.a}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ))}
    </div>
  );
}
