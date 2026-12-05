"use client";

import React, { useEffect, useRef } from "react";
import { createFlower, petalPaths, PETALS, stepFlower, twinkle, type FlowerState } from "./lumiMotion";

// six petal colours going round the spectrum, each as (lit side, shaded side, outline); at work a brighter "aurora" set, so the two
// states are told apart by colour as well as by movement
const RESTING = [["#FF8FB4", "#E83E7C", "#8E1546"], ["#FFB470", "#F57A1F", "#8F3A08"], ["#FFDC5C", "#F2AA0C", "#8A5A00"], ["#6EE7CF", "#12AE98", "#05574C"], ["#7DB6FF", "#3A72EE", "#16338C"], ["#B99BFF", "#7F45E6", "#3B1684"]];
const WORKING = [["#7EEFFF", "#12A8E0", "#04547A"], ["#AE98FF", "#6A35F0", "#2D0F8A"], ["#FF8FE8", "#DE22AE", "#7A0A5E"], ["#FF9E92", "#F0405A", "#8A1026"], ["#FFE27A", "#F79A0A", "#8A4A00"], ["#85F2B8", "#0CBB78", "#045C3A"]];
const OUTER = { length: 47, width: 17 };
const INNER = { length: 27, width: 11 };
const SPARKLES = [{ x: 88, y: 16, r: 8, every: 2.6, at: 0 }, { x: 9, y: 30, r: 5.5, every: 3.4, at: 1.1 }, { x: 82, y: 84, r: 6, every: 3, at: 1.9 }];

// every mark on the page is driven by one animation loop, which only runs while there is something on screen to move
const moving = new Set<(now: number) => void>();
let frame = 0;
const loop = (now: number) => {
  moving.forEach((draw) => draw(now));
  frame = moving.size ? requestAnimationFrame(loop) : 0;
};
function animate(draw: (now: number) => void): () => void {
  moving.add(draw);
  if (!frame) frame = requestAnimationFrame(loop);
  return () => { moving.delete(draw); };
}

// where each part is for a given moment: the same figures draw the first picture and every frame after it
function pose(f: FlowerState, i: number, inner: boolean) {
  const p = f.petals[i];
  const size = inner ? INNER : OUTER;
  // the inner ring sits between the outer petals and swings the other way, a little behind
  const turn = inner ? i * (360 / PETALS) + 30 - f.angle * 0.45 - p.sway.x * 0.8 : i * (360 / PETALS) + f.angle + p.sway.x;
  const stretch = inner ? 2 - p.stretch.x : p.stretch.x;
  return { transform: `rotate(${Math.round(turn * 100) / 100} 50 50)`, ...petalPaths(size.length * stretch, size.width, inner ? p.bend.x * 0.6 : p.bend.x) };
}

const STILL = createFlower();

/**
 * Lumi's mark: an anime flower. Pointed petals with flat two-tone shading, an ink outline and a streak of light turn round a bright
 * heart, with twinkles beside the larger one. The petals move on springs, so they lag, overshoot and flick at the tips. While Lumi is
 * working they spin and beat one after another. The large mark draws at the screen's rate, small ones at 30 frames a second, nothing is
 * drawn while off screen, and it stays still for people who ask for less motion.
 */
export default function LumiMark({ size = 28, working = false, className = "" }: { size?: number; working?: boolean; className?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const flower = useRef<FlowerState | null>(null);
  const busy = useRef(working);
  useEffect(() => { busy.current = working; }, [working]);
  const detailed = size >= 44;

  useEffect(() => {
    const root = svg.current;
    if (!root || typeof requestAnimationFrame !== "function" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const f = (flower.current ??= createFlower());
    const petals = Array.from(root.querySelectorAll<SVGGElement>("[data-petal]"), (g) => ({
      g,
      i: Number(g.dataset.petal),
      inner: g.dataset.ring === "inner",
      paths: Array.from(g.querySelectorAll("path")),
    }));
    const sparkles = Array.from(root.querySelectorAll<SVGPathElement>("[data-sparkle]"));
    const heart = root.querySelector<SVGGElement>("[data-heart]");
    const gap = size >= 90 ? 0 : 1000 / 30 - 4;
    let last = 0;
    const draw = (now: number) => {
      if (last && now - last < gap) return;
      stepFlower(f, last ? (now - last) / 1000 : 0, busy.current);
      last = now;
      for (const { g, i, inner, paths } of petals) {
        const at = pose(f, i, inner);
        g.setAttribute("transform", at.transform);
        paths[0].setAttribute("d", at.body);
        paths[1].setAttribute("d", at.shade);
        paths[2].setAttribute("d", at.body);
        paths[3]?.setAttribute("d", at.shine);
      }
      const beat = 1 + 0.12 * Math.sin(f.t * (busy.current ? 9 : 2.4));
      heart?.setAttribute("transform", `translate(50 50) rotate(${Math.round(f.angle * -1.5)}) scale(${beat.toFixed(3)}) translate(-50 -50)`);
      sparkles.forEach((path, k) => {
        const s = SPARKLES[k];
        // a twinkle flashes up quickly, spins a little and is gone until its next turn
        const life = ((f.t + s.at) % s.every) / 0.9;
        const grow = life < 1 ? Math.sin(Math.PI * life) : 0;
        path.setAttribute("transform", `translate(${s.x} ${s.y}) rotate(${Math.round(life * 60)}) scale(${grow.toFixed(3)}) translate(${-s.x} ${-s.y})`);
      });
    };
    let stop: (() => void) | null = null;
    const run = (on: boolean) => {
      if (on && !stop) { last = 0; stop = animate(draw); }
      else if (!on && stop) { stop(); stop = null; }
    };
    if (typeof IntersectionObserver !== "function") { run(true); return () => run(false); }
    const seen = new IntersectionObserver((entries) => run(entries[entries.length - 1].isIntersecting));
    seen.observe(root);
    return () => { seen.disconnect(); run(false); };
  }, [size]);

  const colors = working ? WORKING : RESTING;
  const ink = detailed ? 1.1 : 2;
  const ring = (inner: boolean) =>
    colors.map((_, i) => {
      const [light, shade, line] = colors[inner ? (i + 1) % PETALS : i];
      const at = pose(STILL, i, inner);
      return (
        <g key={`${inner}-${i}`} data-petal={i} data-ring={inner ? "inner" : "outer"} transform={at.transform}>
          <path d={at.body} fill={light} />
          <path d={at.shade} fill={shade} />
          <path d={at.body} fill="none" stroke={line} strokeWidth={ink} strokeLinejoin="round" />
          {size >= 24 && <path d={at.shine} fill="none" stroke="#fff" strokeWidth={inner ? 1.4 : 2.2} strokeLinecap="round" />}
        </g>
      );
    });

  return (
    <svg ref={svg} aria-hidden width={size} height={size} viewBox="0 0 100 100" className={`lumi-mark shrink-0 select-none overflow-visible ${className}`}>
      {ring(false)}
      {ring(true)}
      <g data-heart="">
        <circle cx="50" cy="50" r="9" fill="#FFF3C4" stroke="#B45309" strokeWidth={ink * 0.8} />
        <path d={twinkle(50, 50, 11)} fill="#fff" />
      </g>
      {detailed && SPARKLES.map((s) => <path key={s.x} data-sparkle="" d={twinkle(s.x, s.y, s.r)} fill="#FFD54A" stroke="#fff" strokeWidth={0.8} />)}
    </svg>
  );
}
