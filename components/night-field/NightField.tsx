"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { clsx } from "clsx";
import type { WhoopNight } from "@/lib/whoop-api";
import { LABEL_ROW, columnsFor, layoutFor, type View } from "./layout";

const VIEWS: { id: View; label: string }[] = [
  { id: "date", label: "Date" },
  { id: "bedtime", label: "Bedtime" },
  { id: "ranked", label: "Recovery" },
];

const EMPTY = "#d4d4d2";
const BLEED = 24; // canvas margin around the dots, so pushed ones aren't clipped
const BREATH = 0.17; // how much the idle wave swells each dot
const RIPPLE_SPEED = 620; // px per second
const RIPPLE_LIFE = 1.6; // seconds

interface Dot {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  vr: number;
  wake: number; // when this dot starts moving, in seconds
}

/** Recovery as ink: light gray at 0, near-black at 100. */
function ink(recovery: number | null) {
  if (recovery === null) return null;
  const v = Math.round(200 - 185 * (recovery / 100));
  return `rgb(${v},${v},${v})`;
}

function clock(minutes: number) {
  const h = Math.floor(minutes / 60);
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

const duration = (min: number) => `${Math.floor(min / 60)}h ${min % 60}m`;

const longDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

function describe(night: WhoopNight) {
  const recovery = night.recovery === null ? "recovery not scored" : `${night.recovery}% recovery`;
  return `${longDate(night.date)}: ${recovery}, ${duration(night.asleepMin)} asleep, ${clock(night.bed)} to ${clock(night.wake)}`;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="font-mono text-[10px] tracking-[0.14em] uppercase text-secondary">{label}</div>
      <div className="font-mono text-[13px] text-primary mt-1 whitespace-nowrap">{value}</div>
    </div>
  );
}

export default function NightField({ nights }: { nights: WhoopNight[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState(0);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("date");
  const [selected, setSelected] = useState<number | null>(null);
  const reduceMotion = useReducedMotion();

  const cols = columnsFor(nights.length);
  const pitch = (size || 440) / cols;
  const layout = useMemo(() => layoutFor(view, nights, cols, pitch), [view, nights, cols, pitch]);

  const current = selected ?? nights.length - 1;
  const night = nights[current];
  const average = useMemo(
    () => duration(Math.round(nights.reduce((sum, n) => sum + n.asleepMin, 0) / nights.length)),
    [nights]
  );

  // Everything the animation loop reads. Kept out of React state so moving the
  // pointer never re-renders, and so the dots survive a change of view.
  const sim = useRef({
    dots: [] as Dot[],
    pointer: null as { x: number; y: number } | null,
    ripples: [] as { x: number; y: number; t: number }[],
    selected: null as number | null,
    open: false,
    revealed: false,
    kick: () => {},
  });
  sim.current.selected = selected;
  sim.current.open = open;

  useEffect(() => {
    const canvas = canvasRef.current!;
    const measure = () => setSize(canvas.clientWidth - BLEED * 2);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!size) return;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const s = sim.current;
    const { targets, labels } = layout;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fontFamily = getComputedStyle(canvas).fontFamily;
    const colors = targets.map((_, i) => (i < nights.length ? ink(nights[i].recovery) : EMPTY));

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round((size + BLEED * 2) * dpr);
    canvas.height = Math.round((size + LABEL_ROW + BLEED) * dpr);
    const fromCenter = (p: { x: number; y: number }) => Math.hypot(p.x - size / 2, p.y - size / 2) / size;

    const now = performance.now() / 1000;
    if (s.dots.length !== targets.length) {
      s.dots = targets.map((t) => ({ x: t.x, y: t.y, r: 0, vx: 0, vy: 0, vr: 0, wake: Infinity }));
      s.revealed = false;
    } else if (s.revealed) {
      // A change of view leaves from the center outwards.
      s.dots.forEach((d) => (d.wake = now + fromCenter(d) * 0.35));
    }

    let frame = 0;
    let last = 0;
    let visible = false;

    const step = (t: number, dt: number) => {
      const reach = Math.max(46, pitch * 2.6);
      let moving = false;
      s.dots.forEach((d, i) => {
        if (t < d.wake) {
          moving = true;
          return;
        }
        const home = targets[i];
        let tx = home.x;
        let ty = home.y;
        let tr = home.r;
        if (i === s.selected && home.r > 0) tr = Math.max(home.r * 1.45, 5);
        if (!reduced.matches) {
          // Idle, rings of swell travel out from the center. Once the
          // explanation is open the dots hold still, so size means only sleep.
          if (!s.open) {
            moving = true;
            tr *= 1 + BREATH * Math.sin(t * 1.5 - fromCenter(home) * 9);
          }
          if (s.pointer && i !== s.selected) {
            const dx = home.x - s.pointer.x;
            const dy = home.y - s.pointer.y;
            const dist = Math.hypot(dx, dy) || 1;
            const push = Math.exp(-((dist / reach) ** 2)) * pitch * 0.75;
            tx += (dx / dist) * push;
            ty += (dy / dist) * push;
          }
          for (const ripple of s.ripples) {
            const dx = home.x - ripple.x;
            const dy = home.y - ripple.y;
            const dist = Math.hypot(dx, dy) || 1;
            const age = t - ripple.t;
            const front = (dist - age * RIPPLE_SPEED) / 42;
            const lift = Math.exp(-front * front) * (1 - age / RIPPLE_LIFE) * pitch * 1.1;
            tx += (dx / dist) * lift;
            ty += (dy / dist) * lift;
          }
        }
        if (reduced.matches) {
          Object.assign(d, { x: tx, y: ty, r: tr, vx: 0, vy: 0, vr: 0 });
          return;
        }
        d.vx += ((tx - d.x) * 190 - d.vx * 21) * dt;
        d.vy += ((ty - d.y) * 190 - d.vy * 21) * dt;
        d.vr += ((tr - d.r) * 260 - d.vr * 24) * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.r += d.vr * dt;
        if (
          Math.abs(d.vx) + Math.abs(d.vy) + Math.abs(d.vr) > 0.5 ||
          Math.abs(tx - d.x) + Math.abs(ty - d.y) + Math.abs(tr - d.r) > 0.05
        ) {
          moving = true;
        }
      });
      return moving;
    };

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size + BLEED * 2, size + LABEL_ROW + BLEED);
      ctx.translate(BLEED, BLEED);
      s.dots.forEach((d, i) => {
        if (d.r < 0.1) return;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        const color = colors[i];
        if (color) {
          ctx.fillStyle = color;
          ctx.fill();
        } else {
          // Slept, but WHOOP never scored a recovery: an open ring.
          ctx.strokeStyle = "#8c8c8c";
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      });
      const marked = s.selected === null ? null : s.dots[s.selected];
      if (marked && marked.r > 0.5) {
        ctx.beginPath();
        ctx.arc(marked.x, marked.y, marked.r + 3, 0, Math.PI * 2);
        ctx.strokeStyle = "#0f0f0f";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.font = `10px ${fontFamily}`;
      ctx.fillStyle = "#6f6f6d";
      ctx.textBaseline = "alphabetic";
      labels.forEach((l) => {
        ctx.textAlign = l.align;
        ctx.fillText(l.text, l.x, size + LABEL_ROW - 6);
      });
    };

    // Runs only while something is moving and on screen, then goes quiet.
    const tick = (ms: number) => {
      const t = ms / 1000;
      const elapsed = Math.min(0.05, last ? t - last : 1 / 60);
      last = t;
      s.ripples = s.ripples.filter((r) => t - r.t < RIPPLE_LIFE);
      const steps = Math.max(1, Math.ceil(elapsed * 120));
      let moving = false;
      for (let i = 0; i < steps; i++) moving = step(t, elapsed / steps);
      draw();
      frame = visible && (moving || s.ripples.length > 0) ? requestAnimationFrame(tick) : 0;
      if (!frame) last = 0;
    };
    const kick = () => {
      if (!frame && visible) frame = requestAnimationFrame(tick);
    };
    s.kick = kick;

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !s.revealed) {
        s.revealed = true;
        const t = performance.now() / 1000;
        s.dots.forEach((d, i) => {
          d.wake = reduced.matches ? 0 : t + 0.25 + fromCenter(targets[i]) * 1.3;
        });
      }
      kick();
    });
    observer.observe(canvas);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      s.kick = () => {};
    };
  }, [size, pitch, nights, layout]);

  useEffect(() => sim.current.kick(), [selected, open]);

  const point = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - box.left - BLEED, y: e.clientY - box.top - BLEED };
  };

  // Hit-test where dots belong, not where they've been pushed to, so the
  // selection doesn't flicker as they move out of the way.
  const nearest = (p: { x: number; y: number }) => {
    let best: number | null = null;
    let bestDist = pitch * 1.2;
    layout.targets.forEach((t, i) => {
      if (i >= nights.length) return;
      const dist = Math.hypot(t.x - p.x, t.y - p.y);
      if (dist < bestDist) {
        best = i;
        bestDist = dist;
      }
    });
    return best;
  };

  const track = (e: React.PointerEvent) => {
    const p = point(e);
    sim.current.pointer = p;
    const hit = nearest(p);
    if (hit !== null) setSelected(hit);
    sim.current.kick();
  };

  const release = (e: React.PointerEvent) => {
    sim.current.pointer = null;
    // Lifting a finger keeps the night on screen; a mouse leaving clears it.
    if (e.pointerType === "mouse") setSelected(null);
    sim.current.kick();
  };

  // Arrow keys walk the dots in the order they're laid out on screen.
  const order = useMemo(
    () =>
      nights
        .map((_, i) => ({ ...layout.targets[i], i }))
        .sort((a, b) => (view === "bedtime" ? a.x - b.x || a.y - b.y : a.y - b.y || a.x - b.x))
        .map((t) => t.i),
    [layout, nights, view]
  );
  const position = order.indexOf(current);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const moves: Record<string, number> = {
      ArrowLeft: position - 1,
      ArrowRight: position + 1,
      ArrowUp: position - cols,
      ArrowDown: position + cols,
      Home: 0,
      End: order.length - 1,
    };
    if (!(e.key in moves)) return;
    e.preventDefault();
    setSelected(order[Math.min(order.length - 1, Math.max(0, moves[e.key]))]);
  };

  // Closing puts the square back together.
  const toggle = () => {
    if (open) setView("date");
    setOpen(!open);
  };

  return (
    <div>
      <canvas
        ref={canvasRef}
        role="slider"
        tabIndex={0}
        aria-label="Nights of sleep"
        aria-valuemin={1}
        aria-valuemax={nights.length}
        aria-valuenow={position + 1}
        aria-valuetext={describe(night)}
        onPointerMove={track}
        onPointerDown={(e) => {
          track(e);
          sim.current.ripples.push({ ...point(e), t: performance.now() / 1000 });
        }}
        onPointerUp={(e) => e.pointerType !== "mouse" && release(e)}
        onPointerLeave={release}
        onPointerCancel={release}
        onKeyDown={onKeyDown}
        onBlur={() => setSelected(null)}
        style={{
          width: `calc(100% + ${BLEED * 2}px)`,
          height: (size || 440) + LABEL_ROW + BLEED,
          margin: `${-BLEED}px ${-BLEED}px 0`,
          touchAction: "pan-y",
        }}
        className="block max-w-none font-mono cursor-crosshair rounded-xl outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-tertiary"
      />

      <button
        type="button"
        aria-expanded={open}
        aria-controls="night-field-explanation"
        onClick={toggle}
        className="text-[13px] text-secondary underline underline-offset-4 decoration-border hover:text-primary hover:decoration-primary transition-colors duration-200 py-2"
      >
        What are these dots?
      </button>

      <div id="night-field-explanation">
        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <p className="text-[15px] leading-[1.6] text-primary mt-3 mb-0">
                Each one is a night of my sleep, synced from WHOOP. The bigger the dot, the longer I
                slept. The darker it is, the better I recovered. Open rings weren&apos;t scored, and
                the faint specks are nights that haven&apos;t happened yet.
              </p>
              <p className="text-[14px] leading-[1.6] text-secondary mt-2 mb-0">
                {nights.length} nights so far, averaging {average}. Pick a dot to see that night.
              </p>

              <div className="flex items-center gap-5 mt-3" role="group" aria-label="Sort dots by">
                <span className="text-[13px] text-secondary" aria-hidden>
                  Sort by
                </span>
                {VIEWS.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    aria-pressed={view === v.id}
                    onClick={() => setView(v.id)}
                    className={clsx(
                      "text-[13px] py-1.5 border-b transition-colors duration-200",
                      view === v.id
                        ? "text-primary border-primary"
                        : "text-secondary border-transparent hover:text-primary"
                    )}
                  >
                    {v.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-x-6 gap-y-4 mt-5 pb-1">
                <Stat label="Night" value={longDate(night.date)} />
                <Stat label="Recovery" value={night.recovery !== null ? `${night.recovery}%` : "—"} />
                <Stat label="Asleep" value={duration(night.asleepMin)} />
                <Stat label="In bed" value={`${clock(night.bed)} – ${clock(night.wake)}`} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
