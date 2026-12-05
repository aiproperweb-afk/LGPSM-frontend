"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import AssistantMessageText from "@/components/agent/AssistantMessageText";
import { parseReply, wordsAfter, wordsSpoken } from "@/utils/lumiText";

/** What the voice for this reply is doing: not used, being prepared, being heard, or over (finished, stopped or failed) */
export type VoiceStage = "none" | "preparing" | "speaking" | "over";

/**
 * A new reply written out word by word. With a voice, the words wait for the audio and then keep pace with it; when the voice ends
 * or is stopped, the rest is shown at once.
 */
export default function RevealingReply({ text, voice, position, onStep, onDone }: {
  text: string;
  voice: VoiceStage;
  /** where the audio being played stands, in seconds */
  position: () => { time: number; duration: number } | null;
  onStep: () => void;
  onDone: () => void;
}) {
  const parsed = useMemo(() => parseReply(text), [text]);
  const total = parsed.starts.length;
  const [count, setCount] = useState(0);
  const calls = useRef({ position, onStep, onDone });
  useEffect(() => { calls.current = { position, onStep, onDone }; });

  useEffect(() => {
    if (voice === "preparing") return;
    // someone who asked for less motion gets the whole reply at once, unless it is keeping pace with a voice
    const still = voice === "none" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (voice === "over" || still || total === 0) {
      queueMicrotask(() => { setCount(total); calls.current.onDone(); });
      return;
    }
    const started = performance.now();
    const timer = setInterval(() => {
      const heard = voice === "speaking" ? calls.current.position() : null;
      if (voice === "speaking" && !heard) return;
      const next = heard ? wordsSpoken(parsed, heard.time, heard.duration) : wordsAfter(performance.now() - started, total);
      setCount((n) => Math.max(n, next));
      if (voice === "none" && next >= total) { clearInterval(timer); calls.current.onDone(); }
    }, 40);
    return () => clearInterval(timer);
  }, [voice, parsed, total]);

  useEffect(() => { calls.current.onStep(); }, [count]);

  return (
    <>
      {count === 0 && <p role="status" className="lumi-thinking-shimmer pt-0.5 text-[15px] italic">{voice === "preparing" ? "Preparing my voice…" : "Writing…"}</p>}
      {count > 0 && <AssistantMessageText text={text} visible={count} />}
    </>
  );
}
