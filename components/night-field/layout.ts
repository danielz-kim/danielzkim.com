import type { WhoopNight, WhoopNights } from "@/lib/whoop-api";

export type View = "year" | "bedtime" | "ranked";

export interface Cell {
  date: string;
  night: WhoopNight | null;
}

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

export interface Grid {
  weeks: number;
  pitch: number;
  height: number; // of the dots, without the label row
}

const DAY_MS = 86_400_000;
const MAX_WEEKS = 53;
const MIN_PITCH = 12;
const MIN_PITCH_TOUCH = 15; // phone-width fields need dots you can tap
export const LABEL_ROW = 26;

const utc = (date: string) => Date.parse(`${date}T00:00:00Z`);

/**
 * Fit as much of the year as stays legible; phones get the recent months. The
 * field starts at the first recorded night, so a short history gets bigger dots.
 */
export function gridFor(width: number, data: WhoopNights): Grid {
  const fits = Math.floor(width / (width < 480 ? MIN_PITCH_TOUCH : MIN_PITCH));
  const end = utc(data.end);
  const days = (end - utc(data.nights[0].date)) / DAY_MS;
  const recorded = Math.ceil((days - new Date(end).getUTCDay()) / 7) + 1;
  const weeks = Math.max(16, Math.min(MAX_WEEKS, fits, recorded));
  const pitch = width / weeks;
  return { weeks, pitch, height: pitch * 7 };
}

/** One cell per day, column by column, ending on the last day. */
export function buildCells(data: WhoopNights, weeks: number): Cell[] {
  const byDate = new Map(data.nights.map((n) => [n.date, n]));
  const end = utc(data.end);
  const weekday = new Date(end).getUTCDay();
  const count = (weeks - 1) * 7 + weekday + 1;
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(end - (count - 1 - i) * DAY_MS).toISOString().slice(0, 10);
    return { date, night: byDate.get(date) ?? null };
  });
}

/** 4h or less is the smallest dot, 9h or more the largest. */
function radius(night: WhoopNight, pitch: number) {
  const t = Math.min(1, Math.max(0, (night.asleepMin - 240) / 300));
  return pitch * (0.17 + 0.27 * t);
}

const slot = (i: number, pitch: number) => ({
  x: (Math.floor(i / 7) + 0.5) * pitch,
  y: ((i % 7) + 0.5) * pitch,
});

function yearLayout(cells: Cell[], { pitch }: Grid): Layout {
  const labels: Label[] = [];
  let lastX = -Infinity;
  cells.forEach((c, i) => {
    if (!c.date.endsWith("-01")) return;
    const x = Math.floor(i / 7) * pitch;
    if (x - lastX < 34) return;
    lastX = x;
    const text = new Date(utc(c.date)).toLocaleDateString("en-US", {
      month: "short",
      timeZone: "UTC",
    });
    labels.push({ text, x, align: "left" });
  });
  return {
    targets: cells.map((c, i) => ({
      ...slot(i, pitch),
      r: c.night ? radius(c.night, pitch) : 1.25,
    })),
    labels,
  };
}

function rankedLayout(cells: Cell[], { pitch }: Grid): Layout {
  const targets: Target[] = cells.map((_, i) => ({ ...slot(i, pitch), r: 0 }));
  const order = cells
    .map((c, i) => ({ i, night: c.night }))
    .filter((c): c is { i: number; night: WhoopNight } => c.night?.recovery != null)
    .sort((a, b) => b.night.recovery! - a.night.recovery! || b.night.asleepMin - a.night.asleepMin);
  order.forEach(({ i, night }, rank) => {
    targets[i] = { ...slot(rank, pitch), r: radius(night, pitch) };
  });
  return {
    targets,
    labels: [
      { text: "Best recovery", x: 0, align: "left" },
      { text: "Worst", x: Math.ceil(order.length / 7) * pitch, align: "right" },
    ],
  };
}

/** Minutes after noon, so an 11pm and a 1am bedtime sit next to each other. */
const afterNoon = (minutes: number) => (minutes + 720) % 1440;

export function hourLabel(minutes: number) {
  const h = Math.floor(minutes / 60) % 24;
  return `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
}

/** Beeswarm: x is the exact bedtime, y only moves dots apart. */
function bedtimeLayout(cells: Cell[], { weeks, pitch, height }: Grid): Layout {
  const width = weeks * pitch;
  const dots = cells
    .map((c, i) => ({ i, night: c.night, t: c.night ? afterNoon(c.night.bed) : 0 }))
    .filter((d): d is { i: number; night: WhoopNight; t: number } => d.night !== null)
    .sort((a, b) => a.t - b.t);
  const targets: Target[] = cells.map((_, i) => ({ ...slot(i, pitch), r: 0 }));
  if (dots.length === 0) return { targets, labels: [] };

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

export function layoutFor(view: View, cells: Cell[], grid: Grid): Layout {
  if (view === "bedtime") return bedtimeLayout(cells, grid);
  if (view === "ranked") return rankedLayout(cells, grid);
  return yearLayout(cells, grid);
}
