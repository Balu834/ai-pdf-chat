import type { Metadata } from "next";
import "../landing.css";
import "../hm.css";
import "../seo.css";
import ToolPage from "@/app/components/seo/ToolPage";
import { getToolPage } from "@/lib/seo-pages";

const page = getToolPage("pdf-to-flashcards");

export const metadata: Metadata = {
  title: page.title,
  description: page.description,
  alternates: { canonical: `/${page.slug}` },
};

export default function Page() {
  return <ToolPage page={page} />;
}
