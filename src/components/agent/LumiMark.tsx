"use client";

import React, { useId } from "react";

// at rest: the rainbow; at work: a brighter "aurora" set, so the two states are told apart by colour as well as by movement
const RESTING = ["#FF4D6D", "#FF9F1C", "#FFD60A", "#2EC4B6", "#3A86FF", "#8B5CF6"];
const WORKING = ["#00E5FF", "#7C4DFF", "#FF2BD6", "#FF6B6B", "#FFC400", "#00E676"];
const PETAL = "M50 52 C20 42 24 10 50 3 C76 10 80 42 50 52 Z";

/**
 * Lumi's mark: six see-through petals that overlap, in colours that keep flowing while the flower turns. While Lumi is working the
 * petals open and close one after another and the flower swirls. The movement stops for people who ask for less motion.
 */
export default function LumiMark({ size = 28, working = false, className = "" }: { size?: number; working?: boolean; className?: string }) {
  const id = `lumi${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const colors = working ? WORKING : RESTING;
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 100 100" className={`lumi-mark shrink-0 select-none overflow-visible ${working ? "lumi-mark-working" : ""} ${className}`}>
      <defs>
        {colors.map((color, i) => (
          <linearGradient key={i} id={`${id}-${i}`} gradientUnits="userSpaceOnUse" x1="50" y1="52" x2="50" y2="3">
            <stop offset="0" stopColor={colors[(i + 2) % colors.length]} />
            <stop offset="1" stopColor={color} />
          </linearGradient>
        ))}
      </defs>
      <g className="lumi-flower">
        {colors.map((_, i) => (
          <g key={i} transform={`rotate(${i * 60} 50 50)`}>
            <path d={PETAL} fill={`url(#${id}-${i})`} fillOpacity="0.68" className="lumi-petal" style={{ animationDelay: `${-i * (working ? 0.2 : 0.5)}s` }} />
          </g>
        ))}
      </g>
    </svg>
  );
}
