"use client";

import React, { useEffect, useRef } from "react";
import { createLeaf, FOOT, LAYERS, leafShape, MOTES, moteAt, STALK, stepLeaf, streakAt, STREAKS, windAt, type LeafState } from "./lumiMotion";

// flat 2D art: one red for the whole leaf, and one darker red for its veins and stalk
const RED = "#EE1C25";
const VEIN = "#A90F19";
// the wind is the colour of air against a white page, and the dust it lifts a soft sandy brown
const AIR = "#8FA9C4";
const DUST = "#B98A63";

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

// how the whole leaf sits for a given moment: the same figures draw the first picture and every frame after it
const lean = (f: LeafState) => `translate(${f.drift.x.toFixed(2)} 0) rotate(${f.rock.x.toFixed(2)} ${FOOT.x} ${FOOT.y})`;
const shapeOf = (f: LeafState) => leafShape(f.lobes.map((lobe) => lobe.x));

const STILL = createLeaf();

/**
 * Lumi's mark: one red maple leaf in flat 2D art, with its veins and stalk. It rocks on the stalk and each of its points flexes on a
 * spring, so they lag, overshoot and settle. Every five seconds a gust crosses from the left with its currents and dust (larger marks
 * only) and leans the leaf downwind. While Lumi is working the leaf waves and ripples. The large mark draws at the screen's rate, small
 * ones at 30 frames a second, nothing is drawn while off screen, and it stays still for people who ask for less motion.
 */
export default function LumiMark({ size = 28, working = false, className = "" }: { size?: number; working?: boolean; className?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const leaf = useRef<LeafState | null>(null);
  const busy = useRef(working);
  useEffect(() => { busy.current = working; }, [working]);
  const detailed = size >= 44;

  useEffect(() => {
    const root = svg.current;
    if (!root || typeof requestAnimationFrame !== "function" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const f = (leaf.current ??= createLeaf());
    const whole = root.querySelector<SVGGElement>("[data-leaf]");
    const body = root.querySelector<SVGPathElement>("[data-body]");
    const veins = root.querySelector<SVGPathElement>("[data-veins]");
    const streaks = Array.from(root.querySelectorAll<SVGPathElement>("[data-streak]"));
    const motes = Array.from(root.querySelectorAll<SVGCircleElement>("[data-mote]"));
    const gap = size >= 90 ? 0 : 1000 / 30 - 4;
    let last = 0;
    const draw = (now: number) => {
      if (last && now - last < gap) return;
      stepLeaf(f, last ? (now - last) / 1000 : 0, busy.current);
      last = now;
      const shape = shapeOf(f);
      whole?.setAttribute("transform", lean(f));
      body?.setAttribute("d", shape.body);
      veins?.setAttribute("d", shape.veins);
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

  const shape = shapeOf(STILL);
  return (
    <svg ref={svg} aria-hidden width={size} height={size} viewBox="0 0 100 100" className={`lumi-mark shrink-0 select-none overflow-visible ${className}`}>
      <g data-leaf="" transform={lean(STILL)}>
        <path d={STALK} fill="none" stroke={VEIN} strokeWidth={detailed ? 2.2 : 4} strokeLinecap="round" />
        <path data-body="" d={shape.body} fill={RED} />
        {size >= 24 && <path data-veins="" d={shape.veins} fill="none" stroke={VEIN} strokeWidth={detailed ? 0.9 : 2} strokeLinecap="round" strokeLinejoin="round" />}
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
