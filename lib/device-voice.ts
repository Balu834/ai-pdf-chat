// Reading aloud with the device's own voice: free, and it needs no server.

export const VOICE_TAG: Record<string, string> = { en: "en-IN", te: "te-IN", hi: "hi-IN" };

// undefined: the device has not listed its voices; null: it has, and none speaks this language.
export function findVoice(lang: string): SpeechSynthesisVoice | null | undefined {
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return undefined;
  const want = lang === "te" || lang === "hi" ? lang : "en";
  const tag = (v: SpeechSynthesisVoice) => v.lang.replace("_", "-").toLowerCase();
  return voices.find(v => tag(v) === `${want}-in`) || voices.find(v => tag(v).startsWith(want)) || null;
}

// One sentence at a time: some browsers stop part-way through a long passage.
// A symbol that slipped into the spoken text is said as a word, not skipped. An emoji is skipped: some voices read out its name.
export const spokenParts = (text: string) => text
  .replace(/×/g, " times ").replace(/÷/g, " divided by ").replace(/=/g, " equals ").replace(/²/g, " squared").replace(/[*#_|•]/g, " ").replace(/[\p{Extended_Pictographic}\uFE0F]/gu, " ").replace(/ {2,}/g, " ")
  .replace(/([.!?।])\s+/g, "$1\n").split("\n").map(s => s.trim()).filter(Boolean);

let run = 0;                                     // bumped to cancel whatever is being read
let finish: (() => void) | null = null;          // tells whoever started the current reading that it is over
let speaking: SpeechSynthesisUtterance | null = null; // held so the browser keeps it until it ends

/** Stops whatever speakText is reading. */
export function stopSpeaking() {
  run++;
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  const done = finish;
  finish = null;
  done?.();
}

/**
 * Reads text aloud, in place of anything it was already reading, with a Telugu,
 * Hindi or English voice chosen by the script the text is written in. onDone
 * runs when the reading ends or is stopped. Returns false and says nothing
 * when there is nothing to read, the device cannot read aloud or it has no
 * voice for that language.
 */
export function speakText(text: string, onDone?: () => void): boolean {
  if (!("speechSynthesis" in window)) return false;
  const lang = /[\u0C00-\u0C7F]/.test(text) ? "te" : /[\u0900-\u097F]/.test(text) ? "hi" : "en";
  const synth = window.speechSynthesis;
  const voice = findVoice(lang);
  if (voice === null && lang !== "en") return false;
  const parts = spokenParts(text);
  if (!parts.length) return false;
  const wasBusy = synth.speaking || synth.pending;
  stopSpeaking();
  const mine = run;
  finish = onDone ?? null;
  const part = (k: number) => {
    if (mine !== run) return;
    if (k >= parts.length) { stopSpeaking(); return; }
    const u = new SpeechSynthesisUtterance(parts[k]);
    if (voice) u.voice = voice;
    u.lang = voice ? voice.lang.replace("_", "-") : VOICE_TAG[lang] || "en-IN";
    u.rate = 0.95;
    u.onend = () => part(k + 1);
    u.onerror = () => setTimeout(() => { if (mine === run) stopSpeaking(); }, 0); // not at once: a browser that refuses to speak says so inside speak(), before the caller knows the reading began
    speaking = u;
    synth.speak(u);
  };
  // Right after a cancel some browsers drop the next sentence: give them a moment.
  if (wasBusy) setTimeout(() => part(0), 120); else part(0);
  return true;
}
