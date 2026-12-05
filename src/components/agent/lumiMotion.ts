// How Lumi's flower moves and what its petals look like. Plain numbers in, plain numbers and SVG paths out, so it can be tested.
// Every moving part is a damped spring chasing a target: it starts late, overshoots a little and settles, as something with weight does.

export const PETALS = 6;

export interface Spring { x: number; v: number }
export interface PetalState { sway: Spring; stretch: Spring; bend: Spring }
export interface FlowerState { t: number; angle: number; spin: number; petals: PetalState[] }

const spring = (x: number): Spring => ({ x, v: 0 });

export function createFlower(): FlowerState {
  return { t: 0, angle: 0, spin: 0, petals: Array.from({ length: PETALS }, () => ({ sway: spring(0), stretch: spring(1), bend: spring(4) })) };
}

function pull(s: Spring, target: number, stiffness: number, damping: number, dt: number) {
  s.v += (stiffness * (target - s.x) - damping * s.v) * dt;
  s.x += s.v * dt;
}

const clamp = (n: number, limit: number) => Math.max(-limit, Math.min(limit, n));
// how often a breeze catches the resting flower, in seconds
const GUST = 3.6;

function tick(f: FlowerState, dt: number, working: boolean) {
  const before = f.t;
  f.t += dt;
  const spinTarget = working ? 120 + 70 * Math.sin(f.t * 3.2) : 12;
  f.spin += (spinTarget - f.spin) * Math.min(1, 2.5 * dt);
  f.angle = (f.angle + f.spin * dt) % 360;
  f.petals.forEach((p, i) => {
    const phase = (i * Math.PI * 2) / PETALS; // the movement travels round the flower, petal after petal
    const sway = working ? 15 * Math.sin(f.t * 6.5 - phase) : 4.5 * Math.sin(f.t * 1.6 - phase);
    const stretch = working ? 0.94 + 0.16 * Math.sin(f.t * 6.5 - phase * 2) : 1 + 0.045 * Math.sin(f.t * 2.1 - phase);
    if (!working && Math.floor((f.t - i * 0.09) / GUST) > Math.floor((before - i * 0.09) / GUST)) {
      p.sway.v += 75;
      p.stretch.v += 0.55;
    }
    pull(p.sway, sway, 55, 5.5, dt);
    pull(p.stretch, stretch, 80, 7, dt);
    // the tip trails behind the way the petal is moving, and whips back when it stops
    pull(p.bend, clamp(4 - f.spin * 0.045 - p.sway.v * 0.11, 11), 95, 6.5, dt);
  });
}

/** Moves the flower on by `seconds`. A long gap (a hidden tab) is not replayed, and large steps are split so the springs stay calm. */
export function stepFlower(f: FlowerState, seconds: number, working: boolean): FlowerState {
  let left = Math.min(Math.max(seconds, 0), 0.1);
  while (left > 0) {
    const dt = Math.min(left, 1 / 60);
    tick(f, dt, working);
    left -= dt;
  }
  return f;
}

const n = (value: number) => Math.round(value * 100) / 100;

/**
 * One petal pointing up from the middle (50,50): narrow where it joins, full on one side, drawn out to a sharp tip that can bend.
 * `body` is its outline, `shade` the darker side of the cel shading, `shine` the stroke of light along it.
 */
export function petalPaths(length: number, width: number, bend: number): { body: string; shade: string; shine: string } {
  const x = (dx: number) => n(50 + dx);
  const y = (part: number) => n(50 - length * part);
  const tip = `${x(bend)} ${y(1)}`;
  const full = `M50 50 C${x(width * 0.72)} ${y(0.14)} ${x(width * 1.08)} ${y(0.62)} ${tip}`;
  return {
    body: `${full} C${x(bend * 0.45 - width * 0.34)} ${y(0.76)} ${x(-width * 0.92)} ${y(0.44)} 50 50 Z`,
    shade: `${full} C${x(bend * 0.4 + width * 0.12)} ${y(0.66)} ${x(width * 0.16)} ${y(0.32)} 50 50 Z`,
    shine: `M${x(-width * 0.46)} ${y(0.4)} Q${x(-width * 0.44)} ${y(0.66)} ${x(bend * 0.55 - width * 0.08)} ${y(0.81)}`,
  };
}

/** A four-pointed anime twinkle centred on (cx, cy) with arms of length r */
export function twinkle(cx: number, cy: number, r: number): string {
  const s = n(r * 0.16);
  return `M${cx} ${n(cy - r)} Q${n(cx + s)} ${n(cy - s)} ${n(cx + r)} ${cy} Q${n(cx + s)} ${n(cy + s)} ${cx} ${n(cy + r)} Q${n(cx - s)} ${n(cy + s)} ${n(cx - r)} ${cy} Q${n(cx - s)} ${n(cy - s)} ${cx} ${n(cy - r)} Z`;
}
