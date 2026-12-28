import type { WhoopNight } from "@/lib/whoop-api";

export type View = "date" | "bedtime" | "ranked";

/** Where a dot wants to be. r = 0 hides it. */
export interface Target {
  x: number;
  y: number;
  r: number;
}

export interface Label {
  text: string;
  x: number;
  align: CanvasTextAlign;
}

export interface Layout {
  targets: Target[];
  labels: Label[];
}

export const LABEL_ROW = 26;

export interface Grid {
  cols: number;
  rows: number;
  pitch: number; // distance between dots
  width: number;
  height: number;
}

const PHONE = 480; // below this width the field stays roughly square
const HEIGHT = 420; // otherwise about as tall as the intro beside it

/**
 * Choose rows and columns so the dots fill the full width at close to the
 * wanted height, without leaving much of the last row empty. Spare slots are
 * nights to come.
 */
export function gridFor(count: number, width: number): Grid {
  const wanted = width < PHONE ? width : HEIGHT;
  let best: Grid | null = null;
  let bestCost = Infinity;
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    const pitch = width / cols;
    const height = rows * pitch;
    const spare = (cols * rows - count) / cols;
    const cost = Math.abs(height - wanted) / wanted + spare * 0.15;
    if (cost < bestCost) {
      bestCost = cost;
      best = { cols, rows, pitch, width, height };
    }
  }
  return best!;
}

/** 4h or less is the smallest dot, 9h or more the largest. */
function radius(night: WhoopNight, pitch: number) {
  const t = Math.min(1, Math.max(0, (night.asleepMin - 240) / 300));
  return pitch * (0.13 + 0.27 * t);
}

const slot = (i: number, cols: number, pitch: number) => ({
  x: ((i % cols) + 0.5) * pitch,
  y: (Math.floor(i / cols) + 0.5) * pitch,
});

/** Oldest night top left, newest last, reading like text. */
function dateLayout(nights: WhoopNight[], grid: Grid): Layout {
  const { cols, rows, pitch } = grid;
  const targets = Array.from({ length: cols * rows }, (_, i) => ({
    ...slot(i, cols, pitch),
    r: i < nights.length ? radius(nights[i], pitch) : 1.25,
  }));
  return { targets, labels: [] };
}

function rankedLayout(nights: WhoopNight[], grid: Grid): Layout {
  const { cols, pitch } = grid;
  const { targets } = dateLayout(nights, grid);
  // Unscored nights have no rank, so they go last.
  nights
    .map((night, i) => ({ night, i }))
    .sort(
      (a, b) =>
        (b.night.recovery ?? -1) - (a.night.recovery ?? -1) || b.night.asleepMin - a.night.asleepMin
    )
    .forEach(({ night, i }, rank) => {
      targets[i] = { ...slot(rank, cols, pitch), r: radius(night, pitch) };
    });
  return { targets, labels: [] };
}

/** Minutes after noon, so an 11pm and a 1am bedtime sit next to each other. */
const afterNoon = (minutes: number) => (minutes + 720) % 1440;

function hourLabel(minutes: number) {
  const h = Math.floor(minutes / 60) % 24;
  return `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
}

/** Beeswarm: x is the exact bedtime, y only moves dots apart. */
function bedtimeLayout(nights: WhoopNight[], grid: Grid): Layout {
  const { cols, rows, pitch, width, height } = grid;
  const targets: Target[] = Array.from({ length: cols * rows }, (_, i) => ({
    ...slot(i, cols, pitch),
    r: 0,
  }));
  const dots = nights
    .map((night, i) => ({ i, night, t: afterNoon(night.bed) }))
    .sort((a, b) => a.t - b.t);

  const from = Math.floor(dots[0].t / 60) * 60;
  const to = Math.max(from + 60, Math.ceil(dots[dots.length - 1].t / 60) * 60);
  const pad = pitch / 2;
  const xOf = (t: number) => pad + ((t - from) / (to - from)) * (width - pad * 2);

  // Shrink the dots together until the tallest pile fits.
  for (let scale = 1; ; scale *= 0.88) {
    const placed: Target[] = [];
    let fits = true;
    for (const d of dots) {
      const x = xOf(d.t);
      const r = radius(d.night, pitch) * scale;
      const near = placed.filter((p) => Math.abs(p.x - x) < p.r + r + 1);
      const limit = height / 2 - r;
      let y: number | null = null;
      for (let off = 0; off <= limit && y === null; off += 1.5) {
        for (const candidate of [height / 2 - off, height / 2 + off]) {
          if (near.every((p) => Math.hypot(p.x - x, p.y - candidate) >= p.r + r + 1)) {
            y = candidate;
            break;
          }
        }
      }
      if (y === null) fits = false;
      const target = { x, y: y ?? height / 2, r };
      placed.push(target);
      targets[d.i] = target;
    }
    if (fits || scale < 0.25) break;
  }

  const hours = (to - from) / 60;
  const step = Math.max(1, Math.ceil((hours * 52) / width));
  const labels: Label[] = [];
  for (let h = 0; h <= hours; h += step) {
    const t = from + h * 60;
    labels.push({
      text: hourLabel((t + 720) % 1440),
      x: h === 0 ? 0 : h === hours ? width : xOf(t),
      align: h === 0 ? "left" : h === hours ? "right" : "center",
    });
  }
  return { targets, labels };
}

export function layoutFor(view: View, nights: WhoopNight[], grid: Grid): Layout {
  if (view === "bedtime") return bedtimeLayout(nights, grid);
  if (view === "ranked") return rankedLayout(nights, grid);
  return dateLayout(nights, grid);
}
