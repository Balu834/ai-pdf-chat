// Content for the search landing pages (/chat-with-pdf, /pdf-summarizer,
// /pdf-to-quiz, /pdf-to-flashcards). Every claim here must match what the
// app does today: check app/viewer/page.tsx and app/api before editing.

export type ToolPageContent = {
  slug: string;
  navLabel: string;
  title: string;        // <title>, " | Intellixy" is appended by the layout
  description: string;  // meta description, keep under ~160 characters
  eyebrow: string;
  h1: string;
  sub: string;
  steps: { title: string; text: string }[];
  getsTitle: string;
  gets: string[];
  forWhom: { who: string; text: string }[];
  faqs: { q: string; a: string }[];
};

const FREE_PLAN_ANSWER =
  "Yes, to start. The free plan gives you 10 PDFs of up to 100 pages each, 50 questions and 5 flashcard sets or quizzes, with no card needed. Pro is ₹299 a month with no limits and PDFs of up to 500 pages.";

const WHICH_PDFS_ANSWER =
  "Notes, textbook chapters, past papers, research papers, reports and contracts. Scanned pages are read too; short, clear scans work best. You can also add photos of your notes, Word (.docx) and text files, or a public web page by its link.";

const PRIVACY_ANSWER =
  "Your PDFs are private to your account and encrypted. To answer you and make study tools, the text is sent to AI services from OpenAI and Google. We never use it to train AI models, and our privacy policy says what each company may do with it. On Pro you can delete a document yourself at any time; on the free plan, email support@originutech.in and we delete it for you.";

export const TOOL_PAGES: ToolPageContent[] = [
  {
    slug: "chat-with-pdf",
    navLabel: "Chat with PDF",
    title: "Chat with PDF: Answers With the Exact Page",
    description:
      "Upload a PDF and ask questions in plain English. Every answer shows the page it came from, so you can check it. Free plan: 10 PDFs and 50 questions.",
    eyebrow: "Chat with PDF",
    h1: "Chat with your PDF and see the page every answer came from",
    sub: "Upload notes, a textbook chapter, a research paper or a contract. Ask a question in plain English and get an answer with page references you can click to check.",
    steps: [
      { title: "Upload a PDF", text: "Drop in your PDF, typed or a clear scan. Intellixy reads it and makes every page searchable." },
      { title: "Ask your question", text: "Type it the way you'd ask a friend, such as \"What are the three causes this chapter gives?\" Hinglish questions work too." },
      { title: "Check the page", text: "Each answer lists the pages it used. Click one to open that page and read it yourself." },
    ],
    getsTitle: "What you get",
    gets: [
      "Answers written from your PDF, with the page numbers they came from",
      "\"Not mentioned in this document\" when the PDF doesn't cover it, instead of a made-up answer",
      "All your PDFs in one place, so you can come back and ask more later",
      "One click to turn the same PDF into a summary, a quiz or flashcards",
    ],
    forWhom: [
      { who: "Students", text: "Ask your notes, chapters and past papers before an exam, and jump straight to the page with the answer." },
      { who: "Researchers", text: "Pull findings, methods and figures out of long papers without reading them end to end." },
      { who: "Professionals", text: "Find the clause, date or number you need in a contract or report, with the page to check it." },
    ],
    faqs: [
      { q: "Is it free?", a: FREE_PLAN_ANSWER },
      { q: "Which PDFs work?", a: WHICH_PDFS_ANSWER },
      { q: "How is this different from pasting a PDF into ChatGPT?", a: "Intellixy shows the page each answer came from, so you can check it in one click. Your PDFs stay saved in one place, and the same PDF becomes a summary, a quiz or flashcards." },
      { q: "Can I trust the answers?", a: "Answers come from AI, so check anything important. That's why every answer shows its pages: one click and you're reading the source." },
      { q: "Is my PDF private?", a: PRIVACY_ANSWER },
    ],
  },
  {
    slug: "pdf-summarizer",
    navLabel: "PDF summarizer",
    title: "PDF Summarizer: Summarize Any PDF in Seconds",
    description:
      "Summarize any PDF in seconds: a summary, key insights, action items or a simple explanation. Then ask follow-up questions with page references. Free to start.",
    eyebrow: "PDF summarizer",
    h1: "Summarize any PDF, then ask about the parts that matter",
    sub: "Get the main points of a long PDF in seconds. Pick the kind of summary you need, then ask follow-up questions and see the page each answer came from.",
    steps: [
      { title: "Upload a PDF", text: "A chapter, a research paper, a report or a policy, typed or a clear scan." },
      { title: "Pick a summary", text: "Choose Summary, Key Insights, Action Items or Explain Simply." },
      { title: "Ask follow-ups", text: "Want more on one point? Ask, and the answer shows the page it came from." },
    ],
    getsTitle: "Four kinds of summary",
    gets: [
      "Summary: an overview with the most important findings and decisions",
      "Key Insights: the main facts, trends, opportunities and risks",
      "Action Items: what needs doing now, what's recommended and the next steps",
      "Explain Simply: the same PDF in plain language, written for a beginner",
    ],
    forWhom: [
      { who: "Students", text: "See what a chapter covers before you read it, and use Explain Simply for the hard parts." },
      { who: "Researchers", text: "Decide in a minute whether a paper is worth reading in full." },
      { who: "Professionals", text: "Get the key points and action items out of a long report before a meeting." },
    ],
    faqs: [
      { q: "Is it free?", a: FREE_PLAN_ANSWER },
      { q: "Which PDFs work?", a: WHICH_PDFS_ANSWER },
      { q: "How long can the PDF be?", a: "Up to 100 pages per PDF on the free plan and up to 500 pages on Pro." },
      { q: "Can I ask questions after the summary?", a: "Yes. The PDF stays open next to the chat, so you can ask about anything in it and each answer shows the page it came from." },
      { q: "Is my PDF private?", a: PRIVACY_ANSWER },
    ],
  },
  {
    slug: "pdf-to-quiz",
    navLabel: "PDF to quiz",
    title: "PDF to Quiz: Make MCQs From Any PDF",
    description:
      "Turn any PDF into an MCQ quiz: 5, 10 or 15 questions, four options each, the right answer and why. Easy, medium or hard. Free to start.",
    eyebrow: "PDF to quiz",
    h1: "Turn any PDF into an MCQ quiz",
    sub: "Upload a chapter or your notes and get multiple-choice questions made from that PDF, each with the right answer and a short explanation.",
    steps: [
      { title: "Upload a PDF", text: "A textbook chapter, your notes or other study material, typed or a clear scan." },
      { title: "Choose the quiz", text: "Pick 5, 10 or 15 questions and a level: easy, medium or hard." },
      { title: "Test yourself", text: "Answer each question, then see the right answer and why it's right." },
    ],
    getsTitle: "What each quiz has",
    gets: [
      "Questions made from your PDF, not from a generic question bank",
      "Four options per question, the correct answer and a 1 to 2 sentence explanation",
      "Easy: recall and definitions. Medium: understanding, cause and effect. Hard: analysis and multi-step reasoning",
      "A fresh quiz any time, from the same PDF or a different one",
    ],
    forWhom: [
      { who: "Students", text: "Check what you remember from a chapter before the exam, not during it." },
      { who: "Teachers", text: "Get a set of MCQs from a chapter in seconds as a starting point for class." },
      { who: "Anyone learning", text: "Turn a manual, a course PDF or a policy into questions to test yourself." },
    ],
    faqs: [
      { q: "Is it free?", a: FREE_PLAN_ANSWER },
      { q: "Which PDFs work?", a: WHICH_PDFS_ANSWER },
      { q: "How many questions can I make?", a: "5, 10 or 15 per quiz. The free plan includes 5 quizzes or flashcard sets in total; Pro has no limit." },
      { q: "Are the answers always right?", a: "The questions come from AI, so check anything that looks off. You can also ask about any question in the chat and see the page in your PDF that covers it." },
      { q: "Is my PDF private?", a: PRIVACY_ANSWER },
    ],
  },
  {
    slug: "pdf-to-flashcards",
    navLabel: "PDF to flashcards",
    title: "PDF to Flashcards: AI Flashcard Maker",
    description:
      "Turn any PDF into flashcards in one click: 10, 15 or 20 cards, with spaced review so hard cards come back sooner. Free to start.",
    eyebrow: "PDF to flashcards",
    h1: "Turn any PDF into flashcards in one click",
    sub: "Upload a chapter or your notes and get a set of question-and-answer flashcards made from it. Review them, and the ones you find hard come back sooner.",
    steps: [
      { title: "Upload a PDF", text: "A chapter, your notes or a past paper, typed or a clear scan." },
      { title: "Make the cards", text: "Pick 10, 15 or 20 cards and Intellixy writes them from your PDF." },
      { title: "Review", text: "Flip each card and rate it Again, Hard or Good. Cards you know well come back later, hard ones sooner." },
    ],
    getsTitle: "What you get",
    gets: [
      "Flashcards written from your PDF, so they match what you're studying",
      "Spaced review: each card's next review depends on how well you knew it",
      "Your sets saved with the PDF, ready for the next review",
      "The same PDF as a quiz, a summary or a chat when you want to go deeper",
    ],
    forWhom: [
      { who: "Students", text: "Revise a chapter in short sessions instead of rereading it." },
      { who: "Exam aspirants", text: "Turn notes for competitive exams into cards you can review every day." },
      { who: "Anyone learning", text: "Remember terms, dates and definitions from any course PDF." },
    ],
    faqs: [
      { q: "Is it free?", a: FREE_PLAN_ANSWER },
      { q: "Which PDFs work?", a: WHICH_PDFS_ANSWER },
      { q: "How many flashcards can I make?", a: "10, 15 or 20 per set. The free plan includes 5 flashcard sets or quizzes in total; Pro has no limit." },
      { q: "How does the review work?", a: "After each card you rate it Again, Hard or Good. Cards you rate Good come back after a longer gap each time; cards you rate Again come back the next day." },
      { q: "Is my PDF private?", a: PRIVACY_ANSWER },
    ],
  },
];

export function getToolPage(slug: string): ToolPageContent {
  const page = TOOL_PAGES.find(p => p.slug === slug);
  if (!page) throw new Error(`Unknown tool page: ${slug}`);
  return page;
}
