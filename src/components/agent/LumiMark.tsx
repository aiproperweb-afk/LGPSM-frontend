"use client";

import React, { useId } from "react";

// six jewel tones going round the spectrum, each as (light at the tip, deep at the heart); at work a brighter "aurora" set, so the
// two states are told apart by colour as well as by movement
const RESTING = [["#FF9BB3", "#E11D63"], ["#FFC58A", "#F2600C"], ["#FFE27A", "#E59500"], ["#7FF0D6", "#059B8A"], ["#93C5FF", "#2155E8"], ["#C9AEFF", "#6D28D9"]];
const WORKING = [["#8FF6FF", "#0097D6"], ["#B9A6FF", "#5B21E6"], ["#FF9BEA", "#D1109F"], ["#FFB0A6", "#E8304B"], ["#FFE59A", "#F08A00"], ["#98F7C4", "#00A96B"]];
const PETAL = "M50 51 C34 47 22.5 33.4 25 21 C27.5 8.6 40 3.2 50 2.5 C60 3.2 72.5 8.6 75 21 C77.5 33.4 66 47 50 51 Z";

/**
 * Lumi's mark: a glass flower. Six see-through petals with a lit tip, a fine bright edge and a deeper heart overlap round a glowing
 * centre, with a smaller ring of petals inside. The flower turns and its colours keep flowing. While Lumi is working the petals open
 * and close one after another and the flower swirls. The movement stops for people who ask for less motion.
 */
export default function LumiMark({ size = 28, working = false, className = "" }: { size?: number; working?: boolean; className?: string }) {
  const id = `lumi${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const colors = working ? WORKING : RESTING;
  // the fine detail only shows, and is only worth drawing, on the larger marks
  const detailed = size >= 44;
  const delay = (i: number) => ({ animationDelay: `${-i * (working ? 0.2 : 0.5)}s` });
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 100 100" className={`lumi-mark shrink-0 select-none overflow-visible ${working ? "lumi-mark-working" : ""} ${className}`}>
      <defs>
        {colors.map(([light, deep], i) => (
          <radialGradient key={i} id={`${id}-${i}`} gradientUnits="userSpaceOnUse" cx="50" cy="50" r="50">
            <stop offset="0" stopColor={deep} />
            <stop offset="0.52" stopColor={deep} stopOpacity="0.86" />
            <stop offset="1" stopColor={light} stopOpacity="0.92" />
          </radialGradient>
        ))}
        <linearGradient id={`${id}-gloss`} gradientUnits="userSpaceOnUse" x1="34" y1="6" x2="56" y2="40">
          <stop offset="0" stopColor="#fff" stopOpacity="0.85" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${id}-core`}>
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.35" stopColor="#FFF6DC" stopOpacity="0.95" />
          <stop offset="1" stopColor="#FFF6DC" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="lumi-flower">
        {colors.map((_, i) => (
          <g key={i} transform={`rotate(${i * 60} 50 50)`}>
            <g className="lumi-petal" style={delay(i)}>
              <path d={PETAL} fill={`url(#${id}-${i})`} fillOpacity="0.74" stroke="#fff" strokeOpacity="0.7" strokeWidth={detailed ? 0.5 : 0} />
              {detailed && <path d={PETAL} fill={`url(#${id}-gloss)`} fillOpacity="0.55" transform="translate(50 24) scale(0.74) translate(-52 -26)" />}
            </g>
          </g>
        ))}
        {colors.map((_, i) => (
          <g key={i} transform={`rotate(${i * 60 + 30} 50 50) translate(50 50) scale(0.56) translate(-50 -50)`}>
            <g className="lumi-petal" style={delay(i + 3)}>
              <path d={PETAL} fill={`url(#${id}-${(i + 1) % colors.length})`} fillOpacity="0.62" stroke="#fff" strokeOpacity="0.85" strokeWidth={detailed ? 0.9 : 0} />
            </g>
          </g>
        ))}
      </g>
      <circle cx="50" cy="50" r="15" fill={`url(#${id}-core)`} className="lumi-core" />
      <circle cx="50" cy="50" r="3.6" fill="#fff" />
    </svg>
  );
}
