"use client";

import React, { useState, useSyncExternalStore } from "react";
import { normalHex } from "@/utils/hexColour";

type EyeDropperWindow = Window & { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } };
const never = () => () => {};

/**
 * The colour of an area's text: the colour picker, the hex code typed in, or (in browsers that can) picked straight off the screen, so it
 * can be matched to the design's own lettering. Give it a `key` per area so the typed text starts again for each one.
 */
export default function AreaColourField({ value, onChange }: { value: string; onChange: (colour: string) => void }) {
  // what is being typed; null shows the area's own colour
  const [typed, setTyped] = useState<string | null>(null);
  const canPick = useSyncExternalStore(never, () => "EyeDropper" in window, () => false);
  const set = (colour: string) => { setTyped(null); onChange(colour); };
  const pick = async () => {
    const Dropper = (window as EyeDropperWindow).EyeDropper;
    if (!Dropper) return;
    try {
      const colour = normalHex((await new Dropper().open()).sRGBHex);
      if (colour) set(colour);
    } catch { /* closed without picking */ }
  };
  const wrong = typed !== null && normalHex(typed) === null;

  return (
    <div className="text-xs font-medium text-[#4B4F52] col-span-2">
      Text colour
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <input type="color" value={value} onChange={(e) => set(e.target.value)} className="h-9 w-14 p-0.5 border border-[#E0E0E0] rounded-md cursor-pointer" aria-label="Pick the text colour" />
        <input
          type="text"
          value={typed ?? value.toUpperCase()}
          maxLength={7}
          spellCheck={false}
          onChange={(e) => { setTyped(e.target.value); const colour = normalHex(e.target.value); if (colour && e.target.value.replace("#", "").length === 6) onChange(colour); }}
          onBlur={() => { const colour = typed === null ? null : normalHex(typed); if (colour) onChange(colour); setTyped(null); }}
          onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
          aria-label="Text colour hex code"
          aria-invalid={wrong}
          className={`h-9 w-28 px-3 border rounded-md text-sm font-mono text-[#15191C] ${wrong ? "border-rose-400" : "border-[#E0E0E0]"}`}
        />
        {canPick && (
          <button type="button" onClick={pick} className="h-9 px-3 text-xs font-semibold rounded-md border border-[#DDD] hover:bg-gray-50 cursor-pointer">Pick from design</button>
        )}
      </div>
    </div>
  );
}
