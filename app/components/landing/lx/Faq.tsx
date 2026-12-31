// FAQ as native <details> so every answer is in the page HTML (readable by
// search engines and screen readers) while still opening and closing on tap.

export const FAQS = [
  {
    q: "Who is Intellixy for?",
    a: "Students in Classes 9 to 12, junior colleges, degree colleges and coaching institutes who study from PDFs: class notes, textbooks, study material and previous year papers. Anyone else who reads PDFs can use it too.",
  },
  {
    q: "What does the Free plan include?",
    a: "10 PDFs of up to 100 pages each and 50 questions in total, with page numbers on every answer. No credit card is needed. Pro costs ₹299 a month and has no limit on PDFs or questions, with PDFs of up to 500 pages each.",
  },
  {
    q: "Can it explain in Hindi or Telugu?",
    a: "Yes. Pick English, Telugu or Hindi above the chat box or on your dashboard, and answers, the tutor and the daily quiz come in that language. Formulas and key terms stay in English. The tutor also has a Hinglish mode.",
  },
  {
    q: "What can I upload?",
    a: "PDFs, photos of your notes (JPG, PNG or WebP), Word files (.docx) and text files. You can also add a public web page by its link. Scanned pages and photos are read too; short, clear ones work best.",
  },
  {
    q: "Does it work on a phone?",
    a: "Yes. Intellixy runs in your phone's browser, and you can add it to your home screen like an app.",
  },
  {
    q: "Can our institute use it for a whole batch?",
    a: "Yes. A batch plan costs ₹1,999 a month for a batch of up to 50 students, and your first batch gets a free 2-week trial. Message us on WhatsApp or write to support@originutech.in to get started.",
  },
  {
    q: "Is my data private?",
    a: "Your documents are private to your account and encrypted in transit and at rest. To answer your questions and make study tools, the text is sent to AI services from OpenAI and Google. We never use your documents to train AI models, and our privacy policy says what each company may do with the text. Email support@originutech.in to have your data deleted.",
  },
];

export default function Faq() {
  return (
    <div className="lx-faq">
      {FAQS.map(f => (
        <details key={f.q} className="lx-faq-item">
          <summary>
            <span>{f.q}</span>
            <svg className="lx-faq-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </summary>
          <p>{f.a}</p>
        </details>
      ))}
    </div>
  );
}
