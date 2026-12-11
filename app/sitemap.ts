import type { MetadataRoute } from "next";

const BASE_URL = "https://intellixy.originutech.in";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: BASE_URL,                        lastModified: new Date(), changeFrequency: "weekly",  priority: 1 },
    ...["chat-with-pdf", "pdf-summarizer", "pdf-to-quiz", "pdf-to-flashcards"].map(slug => (
      { url: `${BASE_URL}/${slug}`, lastModified: new Date(), changeFrequency: "monthly" as const, priority: 0.8 }
    )),
    { url: `${BASE_URL}/login`,             lastModified: new Date(), changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE_URL}/privacy-policy`,    lastModified: new Date(), changeFrequency: "yearly",  priority: 0.3 },
    { url: `${BASE_URL}/terms`,             lastModified: new Date(), changeFrequency: "yearly",  priority: 0.3 },
    { url: `${BASE_URL}/refund-policy`,     lastModified: new Date(), changeFrequency: "yearly",  priority: 0.3 },
  ];
}
