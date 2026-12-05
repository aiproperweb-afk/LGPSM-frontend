// How Lumi's maple leaf is shaped and how it moves. Plain numbers in, plain numbers and SVG paths out, so it can be tested.
// The website and the app each keep a copy of this file; keep the two alike.
// Every moving part is a damped spring chasing a target: it starts late, overshoots a little and settles, as something with weight does.

// the five lobes of the one leaf, from the lower left round to the lower right, as the way each points in degrees from straight up
const LOBE_AT = [-95, -56, 0, 56, 95];

export interface Spring { x: number; v: number }
export interface LeafState { t: number; rock: Spring; drift: Spring; lobes: Spring[] }

const spring = (x: number): Spring => ({ x, v: 0 });

export function createLeaf(): LeafState {
  return { t: 0, rock: spring(0), drift: spring(0), lobes: LOBE_AT.map(() => spring(0)) };
}

function pull(s: Spring, target: number, stiffness: number, damping: number, dt: number) {
  s.v += (stiffness * (target - s.x) - damping * s.v) * dt;
  s.x += s.v * dt;
}

const part = (p: number, from: number, span: number) => Math.max(0, Math.min(1, (p - from) / span));

/** A gust blows from left to right every GUST seconds and takes BLOW seconds to pass; the first one comes soon after the mark appears. */
export const GUST = 5;
export const BLOW = 2.4;
const FIRST = 0.8;
const ease = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };

/**
 * How far through the passing gust a moment is (0 to 1) and how hard it blows then. As real wind does, it picks up quickly, flutters
 * while it blows and dies away slowly. Between gusts there is none.
 */
export function windAt(t: number): { p: number; strength: number } {
  const p = t < FIRST ? 1 : ((t - FIRST) % GUST) / BLOW;
  if (p >= 1) return { p: 1, strength: 0 };
  const swell = ease(p / 0.25) * (1 - ease((p - 0.35) / 0.65));
  return { p, strength: swell * (1 + 0.16 * Math.sin(p * 23) + 0.08 * Math.sin(p * 41)) };
}

function tick(f: LeafState, dt: number, working: boolean) {
  f.t += dt;
  const { strength } = windAt(f.t);
  // the whole leaf rocks on the end of its stalk; a gust leans it downwind, and at work it waves to and fro
  const rock = (working ? 11 * Math.sin(f.t * 4.6) : 3 * Math.sin(f.t * 1.4)) + strength * (13 + 2.5 * Math.sin(f.t * 13));
  pull(f.rock, rock, 42, 5, dt);
  pull(f.drift, 3 * strength, 40, 6, dt);
  f.lobes.forEach((lobe, i) => {
    // the gust reaches the lobes on the left before those on the right
    const wind = windAt(f.t - 0.07 * i).strength * (working ? 0.5 : 1);
    const flex = (working ? 7 * Math.sin(f.t * 8 - i * 1.25) : 1.8 * Math.sin(f.t * 1.9 - i * 1.3)) + wind * (6 + 5 * Math.sin(f.t * 15 - i * 2.1));
    // each lobe trails behind the way the leaf is rocking, then whips back
    pull(lobe, flex - f.rock.v * 0.09, 90, 6, dt);
  });
}

/** Moves the leaf on by `seconds`. A long gap (a hidden tab) is not replayed, and large steps are split so the springs stay calm. */
export function stepLeaf(f: LeafState, seconds: number, working: boolean): LeafState {
  let left = Math.min(Math.max(seconds, 0), 0.1);
  while (left > 0) {
    const dt = Math.min(left, 1 / 60);
    tick(f, dt, working);
    left -= dt;
  }
  return f;
}

const n = (value: number) => Math.round(value * 100) / 100;

/** The wind: long, gently waving currents crossing the mark from left to right. */
export const STREAKS = [
  "M-16 22 C6 14 24 30 50 23 C74 17 92 8 116 14",
  "M-16 45 C10 51 30 38 56 44 C80 50 96 46 116 38",
  "M-16 66 C8 58 32 76 58 68 C82 61 98 66 116 60",
  "M-16 86 C12 94 36 80 62 85 C84 89 100 80 116 76",
];
/** Each current is drawn as a comet: a long faint tail under shorter, stronger strokes at its head, as [length of 100, width, opacity]. */
export const LAYERS: [number, number, number][] = [[44, 0.6, 0.45], [24, 1.1, 0.55], [9, 1.7, 0.75]];

/** How long a path of "M x y C ..." curves is. The phone's SVG cannot be told to treat a line as 100 long, so strokes are measured. */
export function curveLength(d: string): number {
  const v = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  let total = 0;
  let [x, y] = v;
  for (let c = 2; c + 5 < v.length; c += 6) {
    const [x0, y0, [x1, y1, x2, y2, x3, y3]] = [x, y, v.slice(c, c + 6)];
    for (let k = 1; k <= 20; k++) {
      const t = k / 20;
      const u = 1 - t;
      const nx = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
      const ny = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
      total += Math.hypot(nx - x, ny - y);
      [x, y] = [nx, ny];
    }
  }
  return total;
}

/** Where the head of current `i` has reached (the line counts as 100 long) at point `p` of a gust, and how much of it shows. */
export function streakAt(p: number, i: number): { head: number; opacity: number } {
  const q = part(p, [0.1, 0, 0.2, 0.06][i % 4], 0.72);
  return { head: n(144 * q ** 0.9), opacity: n(Math.sin(Math.PI * q)) };
}

export const MOTES = 18;
// the path of a speck: carried along, stirred by small eddies and lifted a little
const drifting = (q: number, i: number) => ({
  x: -16 + 132 * q ** (0.75 + (i % 5) * 0.12),
  y: 8 + ((i * 37) % 86) + (3 + (i % 3) * 2) * Math.sin(q * 8 + i * 2.3) + 2 * Math.sin(q * 19 + i * 5) - 10 * q * q,
});

/**
 * Speck of dust `i` at point `p` of a gust: its place, its size, the way it is heading and how far its movement smears it into a
 * streak, and how much it shows.
 */
export function moteAt(p: number, i: number): { x: number; y: number; size: number; turn: number; smear: number; opacity: number } {
  const q = part(p, ((i * 11) % MOTES) * 0.017, 0.68);
  const at = drifting(q, i);
  const next = drifting(Math.min(1, q + 0.03), i);
  const [dx, dy] = [next.x - at.x, next.y - at.y];
  return {
    x: n(at.x),
    y: n(at.y),
    size: 0.5 + ((i * 5) % 7) * 0.16,
    turn: n((Math.atan2(dy, dx || 0.001) * 180) / Math.PI),
    smear: n(1 + Math.min(2.4, Math.hypot(dx, dy) * 0.45)),
    opacity: n(Math.sin(Math.PI * q) * (0.45 + (i % 4) * 0.14)),
  };
}

// the right half of the leaf standing upright on its stalk at (0,0), from the stalk round to the top point
const HALF: [number, number][] = [
  [3, 0], [15, 7], [14, 0], [26, 1], [23, -7], [31, -12], [23, -17], [46, -23], [42, -27], [52, -34], [40, -34], [41, -41],
  [31, -38], [32, -45], [20, -37], [13, -30], [14, -46], [19, -44], [15, -55], [20, -56], [8, -62], [8, -68], [4, -66], [0, -78],
];
const OUTLINE: [number, number][] = [[0, 0], ...HALF, ...HALF.slice(0, -1).reverse().map(([x, y]): [number, number] => [-x, y])];
// the veins, each from where it branches out towards a point of the leaf
const VEINS: [number, number][][] = [
  [[0, 0], [0, -24], [0, -48], [0, -69]],
  [[0, 0], [15, -11], [29, -20], [44, -29]],
  [[0, 0], [-15, -11], [-29, -20], [-44, -29]],
  [[0, 0], [10, -1], [21, 0]],
  [[0, 0], [-10, -1], [-21, 0]],
  [[0, -24], [7, -33], [12, -43]],
  [[0, -24], [-7, -33], [-12, -43]],
  [[0, -48], [6, -53], [12, -56]],
  [[0, -48], [-6, -53], [-12, -56]],
  [[15, -11], [23, -11], [28, -11]],
  [[-15, -11], [-23, -11], [-28, -11]],
];

// the leaf sits tipped to the left, its point up and its stalk running down to the right
const BASE = { x: 56, y: 66 };
const TILT = (-32 * Math.PI) / 180;
const SCALE = 0.9;
/** Where the stalk ends: the leaf rocks about this point. */
export const FOOT = { x: 74, y: 97 };
export const STALK = `M${BASE.x} ${BASE.y} Q${BASE.x + 10} ${BASE.y + 15} ${FOOT.x} ${FOOT.y}`;

/**
 * The leaf's outline and veins with each lobe flexed by its own angle. The flex grows towards the tips and passes smoothly from one
 * lobe to the next, so the leaf stays in one piece.
 */
export function leafShape(lobes: number[]): { body: string; veins: string } {
  const at = ([x, y]: [number, number]) => {
    const r = Math.hypot(x, y);
    const way = (Math.atan2(x, -y) * 180) / Math.PI;
    let i = 0;
    while (i < LOBE_AT.length - 2 && way > LOBE_AT[i + 1]) i++;
    const q = part(way, LOBE_AT[i], LOBE_AT[i + 1] - LOBE_AT[i]);
    const flex = ((lobes[i] * (1 - q) + lobes[i + 1] * q) * Math.min(1, r / 55) ** 2 * Math.PI) / 180;
    const turn = TILT + flex;
    return `${n(BASE.x + SCALE * (x * Math.cos(turn) - y * Math.sin(turn)))} ${n(BASE.y + SCALE * (x * Math.sin(turn) + y * Math.cos(turn)))}`;
  };
  return {
    body: `M${OUTLINE.map(at).join(" L")} Z`,
    veins: VEINS.map((vein) => `M${vein.map(at).join(" L")}`).join(" "),
  };
}
