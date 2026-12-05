// How Lumi's flower moves and what its petals look like. Plain numbers in, plain numbers and SVG paths out, so it can be tested.
// Every moving part is a damped spring chasing a target: it starts late, overshoots a little and settles, as something with weight does.

export const PETALS = 5;

export interface Spring { x: number; v: number }
export interface PetalState { sway: Spring; stretch: Spring; bend: Spring }
export interface FlowerState { t: number; angle: number; spin: number; drift: Spring; petals: PetalState[] }

const spring = (x: number): Spring => ({ x, v: 0 });

export function createFlower(): FlowerState {
  return { t: 0, angle: 0, spin: 0, drift: spring(0), petals: Array.from({ length: PETALS }, () => ({ sway: spring(0), stretch: spring(1), bend: spring(4) })) };
}

function pull(s: Spring, target: number, stiffness: number, damping: number, dt: number) {
  s.v += (stiffness * (target - s.x) - damping * s.v) * dt;
  s.x += s.v * dt;
}

const clamp = (n: number, limit: number) => Math.max(-limit, Math.min(limit, n));
/** A gust blows from left to right every GUST seconds and takes BLOW seconds to pass; the first one comes soon after the mark appears. */
export const GUST = 3.5;
export const BLOW = 1.5;
const FIRST = 0.8;

/** How far through the passing gust a moment is (0 to 1) and how hard it blows then. Between gusts there is none. */
export function windAt(t: number): { p: number; strength: number } {
  const p = t < FIRST ? 1 : ((t - FIRST) % GUST) / BLOW;
  return p < 1 ? { p, strength: Math.sin(Math.PI * p) ** 0.8 } : { p: 1, strength: 0 };
}

function tick(f: FlowerState, dt: number, working: boolean) {
  f.t += dt;
  const spinTarget = working ? 120 + 70 * Math.sin(f.t * 3.2) : 12;
  f.spin += (spinTarget - f.spin) * Math.min(1, 2.5 * dt);
  f.angle = (f.angle + f.spin * dt) % 360;
  pull(f.drift, 4 * windAt(f.t).strength, 40, 6, dt); // the whole whorl is carried downwind a little, then swings home
  f.petals.forEach((p, i) => {
    const phase = (i * Math.PI * 2) / PETALS; // the movement travels round the flower, petal after petal
    const heading = phase + (f.angle * Math.PI) / 180; // where this leaf points, clockwise from straight up
    // the gust reaches the leaves on the left before those on the right
    const wind = windAt(f.t - 0.14 * (1 + Math.sin(heading))).strength * (working ? 0.5 : 1);
    const turnToWind = Math.cos(heading) * wind; // how hard it is pushed round to point downwind
    const flutter = wind * Math.sin(f.t * 17 - phase * 3);
    const sway = (working ? 15 * Math.sin(f.t * 6.5 - phase) : 3.5 * Math.sin(f.t * 1.6 - phase)) + 16 * turnToWind + 4 * flutter;
    const stretch = (working ? 0.94 + 0.16 * Math.sin(f.t * 6.5 - phase * 2) : 1 + 0.035 * Math.sin(f.t * 2.1 - phase)) + 0.08 * Math.sin(heading) * wind;
    pull(p.sway, sway, 55, 5.5, dt);
    pull(p.stretch, stretch, 80, 7, dt);
    // the tip is blown downwind and trails behind the way the petal is moving, then whips back
    pull(p.bend, clamp(4 - f.spin * 0.045 - p.sway.v * 0.11 + 10 * turnToWind + 3 * flutter, 12), 95, 6.5, dt);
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
const part = (p: number, from: number, span: number) => Math.max(0, Math.min(1, (p - from) / span));

/** The anime wind lines, drawn across the mark from left to right, the first and last ending in a curl. */
export const STREAKS = [
  "M-12 24 C14 12 40 34 68 20 C80 14 92 14 90 23 C89 29 81 27 82 22",
  "M-14 58 C18 48 52 68 114 50",
  "M-8 84 C22 94 48 74 76 84 C90 89 100 84 97 77 C94 72 87 76 90 80",
];

/** How much of wind line `i` shows at point `p` of a gust: a short stroke running along it (the line's length counts as 100). */
export function streakAt(p: number, i: number): { offset: number; opacity: number } {
  const q = part(p, i * 0.12, 0.7);
  return { offset: n(34 - 134 * q), opacity: n(Math.sin(Math.PI * q) * 0.75) };
}

export const MOTES = 9;

/** Where speck of dust `i` is at point `p` of a gust: it tumbles across, rising and falling, and fades in and out. */
export function moteAt(p: number, i: number): { x: number; y: number; turn: number; opacity: number } {
  const q = part(p, ((i * 7) % MOTES) * 0.035, 0.68);
  const y = 10 + ((i * 37) % 83) + 7 * Math.sin(q * 7 + i * 2) - 8 * q;
  return { x: n(-14 + 128 * q ** (0.8 + (i % 3) * 0.2)), y: n(y), turn: n(q * 540 + i * 40), opacity: n(Math.sin(Math.PI * q)) };
}

// one side of a maple leaf, from where it leaves the stalk to its tip, as [how far out, how far along]
const SIDE: [number, number][] = [
  [0.05, 0.36], [0.5, 0.3], [0.46, 0.43], [1, 0.54], [0.72, 0.6], [0.84, 0.72], [0.42, 0.68], [0.52, 0.82], [0.22, 0.77], [0.28, 0.9], [0.1, 0.87],
];
// the veins: from a point on the middle rib out towards the point of a lobe
const VEINS: [number, [number, number]][] = [[0.42, [0.38, 0.34]], [0.46, [0.76, 0.54]], [0.62, [0.4, 0.78]]];

/**
 * One maple leaf pointing up from the middle (50,50) on its stalk, bending more towards the tip. `body` is its outline, `shade` the
 * darker half, `veins` the stalk, middle rib and side veins,
 * `shine` the anime highlight on the lit half.
 */
export function leafPaths(length: number, width: number, bend: number): { body: string; shade: string; veins: string; shine: string } {
  const at = (out: number, along: number) => `${n(50 + out * width + bend * along * along)} ${n(50 - length * along)}`;
  const right = SIDE.map(([out, along]) => at(out, along));
  const left = SIDE.map(([out, along]) => at(-out, along)).reverse();
  const half = `M${at(0, 0.33)} L${right.join(" L")} L${at(0, 1)}`;
  const veins = VEINS.flatMap(([from, [out, along]]) => [1, -1].map((side) => `M${at(0, from)} L${at(out * side, along)}`));
  return {
    body: `${half} L${left.join(" L")} Z`,
    shade: `${half} L${at(0, 0.7)} Z`,
    veins: `M50 50 L${at(0, 0.42)} L${at(0, 0.68)} L${at(0, 0.94)} ${veins.join(" ")}`,
    shine: `M${at(-0.56, 0.54)} Q${at(-0.3, 0.58)} ${at(-0.2, 0.72)} M${at(-0.13, 0.8)} L${at(-0.09, 0.84)}`,
  };
}
