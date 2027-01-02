import Link from "next/link";
import { NoteWall, TypedAsk } from "./NoteWall";

/* The first screen: a slow, dim wall of note pages behind one typed line. */
export default function HeroTyped() {
  return (
    <section className="hm-hero">
      <NoteWall />
      <div className="hm-hero-shade" aria-hidden />

      <div className="hm-hero-copy">
        <h1 className="hm-hero-line">Every doubt, answered from your own notes</h1>
        <TypedAsk className="hm-hero-ask" />
        <Link href="/login?mode=signup" className="hm-btn hm-hero-start">Start free</Link>
      </div>
    </section>
  );
}
