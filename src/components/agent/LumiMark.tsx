"use client";

import React, { useEffect, useRef } from "react";
import { createFlower, LAYERS, leafPaths, MOTES, moteAt, PETALS, stepFlower, streakAt, STREAKS, windAt, type FlowerState } from "./lumiMotion";

// one autumn colour for the whole mark, as [lit half, shaded half, veins and outline]; at work it glows a shade brighter
const RESTING = ["#F4602F", "#D2411A", "#7C1F06"];
const WORKING = ["#FF7A36", "#EE5214", "#8A2A04"];
const LEAF = { length: 50, width: 17 };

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
function pose(f: FlowerState, i: number) {
  const p = f.petals[i];
  const turn = i * (360 / PETALS) + f.angle + p.sway.x;
  // a leaf also turns a little face-on and edge-on as it flutters: narrower as it reaches out
  return { transform: `rotate(${Math.round(turn * 100) / 100} 50 50)`, ...leafPaths(LEAF.length * p.stretch.x, LEAF.width * (2 - p.stretch.x), p.bend.x) };
}

const STILL = createFlower();
// the wind is the colour of air against a white page, and the dust it lifts a soft sandy brown
const AIR = "#8FA9C4";
const DUST = "#B98A63";

/**
 * Lumi's mark, drawn anime fashion: a whorl of five autumn maple leaves in one colour, each with hard two-tone shading, an ink outline
 * and a white shine, turning on their stalks round a small heart. The leaves move on springs, so they lag, overshoot and flick at the tips. Every five
 * seconds a gust crosses from the left with its wind lines and dust (larger marks only), pushing the leaves downwind. While Lumi is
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
      paths: Array.from(g.querySelectorAll("path")),
    }));
    const heart = root.querySelector<SVGGElement>("[data-heart]");
    const streaks = Array.from(root.querySelectorAll<SVGPathElement>("[data-streak]"));
    const motes = Array.from(root.querySelectorAll<SVGCircleElement>("[data-mote]"));
    const whorl = root.querySelector<SVGGElement>("[data-whorl]");
    const gap = size >= 90 ? 0 : 1000 / 30 - 4;
    let last = 0;
    const draw = (now: number) => {
      if (last && now - last < gap) return;
      stepFlower(f, last ? (now - last) / 1000 : 0, busy.current);
      last = now;
      for (const { g, i, paths } of petals) {
        const at = pose(f, i);
        g.setAttribute("transform", at.transform);
        paths[0].setAttribute("d", at.body);
        paths[1].setAttribute("d", at.shade);
        paths[2].setAttribute("d", at.body);
        paths[3]?.setAttribute("d", at.veins);
        paths[4]?.setAttribute("d", at.shine);
      }
      whorl?.setAttribute("transform", `translate(${f.drift.x.toFixed(2)} 0)`);
      const { p } = windAt(f.t);
      streaks.forEach((stroke) => {
        const at = streakAt(p, Number(stroke.dataset.streak));
        const [length, , strength] = LAYERS[Number(stroke.dataset.layer)];
        stroke.setAttribute("stroke-dashoffset", String(length - at.head));
        stroke.setAttribute("opacity", (at.opacity * strength).toFixed(3));
      });
      motes.forEach((mote, i) => {
        const at = moteAt(p, i);
        mote.setAttribute("transform", `translate(${at.x} ${at.y}) rotate(${at.turn}) scale(${at.smear} 1)`);
        mote.setAttribute("opacity", String(at.opacity));
      });
      const beat = 1 + 0.12 * Math.sin(f.t * (busy.current ? 9 : 2.4));
      heart?.setAttribute("transform", `translate(50 50) scale(${beat.toFixed(3)}) translate(-50 -50)`);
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

  const [light, shade, line] = working ? WORKING : RESTING;
  const ink = detailed ? 0.9 : 1.8;
  return (
    <svg ref={svg} aria-hidden width={size} height={size} viewBox="0 0 100 100" className={`lumi-mark shrink-0 select-none overflow-visible ${className}`}>
      <g data-whorl="">
        {Array.from({ length: PETALS }, (_, i) => {
          const at = pose(STILL, i);
          return (
            <g key={i} data-petal={i} transform={at.transform}>
              <path d={at.body} fill={light} />
              <path d={at.shade} fill={shade} />
              <path d={at.body} fill="none" stroke={line} strokeWidth={ink} strokeLinejoin="round" />
              {size >= 24 && <path d={at.veins} fill="none" stroke={line} strokeWidth={ink * 0.65} strokeOpacity={detailed ? 0.5 : 1} strokeLinecap="round" />}
              {size >= 24 && <path d={at.shine} fill="none" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" />}
            </g>
          );
        })}
        <g data-heart="">
          <circle cx="50" cy="50" r="6" fill={shade} stroke={line} strokeWidth={ink} />
          <circle cx="48" cy="48" r="2" fill="#fff" />
        </g>
      </g>
      {detailed && (
        <g>
          {STREAKS.map((d, i) =>
            LAYERS.map(([length, width], layer) => (
              <path key={`${d}${layer}`} data-streak={i} data-layer={layer} d={d} pathLength={100} fill="none" stroke={AIR} strokeWidth={width} strokeLinecap="round" strokeDasharray={`${length} 300`} opacity={0} />
            )),
          )}
          {Array.from({ length: MOTES }, (_, i) => (
            <circle key={i} data-mote="" r={moteAt(0, i).size} fill={DUST} opacity={0} />
          ))}
        </g>
      )}
    </svg>
  );
}
