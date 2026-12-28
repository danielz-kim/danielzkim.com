"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { clsx } from "clsx";
import type { WhoopNight } from "@/lib/whoop-api";
import { LABEL_ROW, gridFor, layoutFor, type View } from "./layout";
import { drawShadow, drawSphere, project, type Camera, type Vec3 } from "./scene";

const VIEWS: { id: View; label: string }[] = [
  { id: "bedtime", label: "Bedtime" },
  { id: "date", label: "Date" },
  { id: "ranked", label: "Recovery" },
];

const DEFAULT_VIEW: View = "bedtime";

const EMPTY = "#d4d4d2";
const BLEED = 40; // canvas margin around the dots, so lifted ones aren't clipped
const MAX_TILT = 0.26; // radians the field leans towards the pointer
const MAX_SWING = 60; // px an edge may tip in depth, so wide fields lean less
const PICK_LIFT = 1.9; // how far the picked dot rises, in dot spacings
const RIPPLE_SPEED = 620; // px per second
const RIPPLE_LIFE = 1.6; // seconds

interface Dot {
  x: number;
  y: number;
  z: number;
  r: number;
  vx: number;
  vy: number;
  vz: number;
  vr: number;
  wake: number; // when this dot starts moving, in seconds
}

const maxLean = (length: number) => Math.min(MAX_TILT, (2 * MAX_SWING) / length);

/** The field leans towards the pointer, less so while it's being read. */
const leanTo = (
  pointer: { x: number; y: number },
  { width, height }: { width: number; height: number },
  open: boolean,
): Camera => {
  const ease = open ? 0.45 : 1;
  return {
    width,
    height,
    tiltX: (pointer.y / height - 0.5) * 2 * maxLean(height) * ease,
    tiltY: (pointer.x / width - 0.5) * 2 * maxLean(width) * ease,
  };
};

/** Recovery as a gray: light at 0, near-black at 100. Null if never scored. */
const toneOf = (recovery: number | null) =>
  recovery === null ? null : 195 - 175 * (recovery / 100);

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
      <div className="font-mono text-[10px] tracking-[0.14em] uppercase text-secondary">
        {label}
      </div>
      <div className="font-mono text-[13px] text-primary mt-1 whitespace-nowrap">{value}</div>
    </div>
  );
}

export default function NightField({
  nights,
  sample = false,
}: {
  nights: WhoopNight[];
  sample?: boolean; // made-up nights, on previews only
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [measured, setMeasured] = useState(0);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>(DEFAULT_VIEW);
  const [selected, setSelected] = useState<number | null>(null);
  const reduceMotion = useReducedMotion();

  const grid = useMemo(() => gridFor(nights.length, measured || 640), [nights.length, measured]);
  const { cols, pitch, width, height } = grid;
  const layout = useMemo(() => layoutFor(view, nights, grid), [view, nights, grid]);

  const current = selected ?? nights.length - 1;
  const night = nights[current];
  const average = useMemo(
    () => duration(Math.round(nights.reduce((sum, n) => sum + n.asleepMin, 0) / nights.length)),
    [nights],
  );

  // Everything the animation loop reads. Kept out of React state so moving the
  // pointer never re-renders, and so the dots survive a change of view.
  const sim = useRef({
    dots: [] as Dot[],
    pointer: null as { x: number; y: number } | null,
    ripples: [] as { x: number; y: number; t: number }[],
    selected: null as number | null,
    open: false,
    camera: { width: 0, height: 0, tiltX: 0, tiltY: 0 } as Camera,
    light: null as Vec3 | null,
    revealed: false,
    kick: () => {},
  });
  sim.current.selected = selected;
  sim.current.open = open;

  useEffect(() => {
    const canvas = canvasRef.current!;
    const measure = () => setMeasured(canvas.clientWidth - BLEED * 2);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!measured) return;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const s = sim.current;
    const { targets, labels } = layout;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fontFamily = getComputedStyle(canvas).fontFamily;
    const tones = nights.map((n) => toneOf(n.recovery));
    const paint = targets.map((_, i) => i);
    Object.assign(s.camera, { width, height });

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round((width + BLEED * 2) * dpr);
    canvas.height = Math.round((height + BLEED * 2) * dpr);
    const fromCenter = (p: { x: number; y: number }) =>
      Math.hypot(p.x - width / 2, p.y - height / 2);
    // 0 in the middle, 1 in the corners: staggers the entrance and rearranging.
    const spread = (p: { x: number; y: number }) => (fromCenter(p) * 2) / Math.hypot(width, height);

    const now = performance.now() / 1000;
    if (s.revealed) {
      // A change of view leaves from the center outwards.
      s.dots.forEach((d) => (d.wake = now + spread(d) * 0.3));
    }
    // Nights keep their dot when a resize changes the grid; only the number of
    // spare slots after them differs.
    s.dots = targets.map(
      (t, i) =>
        s.dots[i] ?? {
          ...t,
          z: -pitch * 3,
          r: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          vr: 0,
          wake: s.revealed ? now : Infinity,
        },
    );

    let frame = 0;
    let last = 0;
    let visible = false;

    // The light hangs above the pointer, or up and to the left without one.
    const lightHome = (): Vec3 =>
      s.pointer && !reduced.matches
        ? { ...s.pointer, z: 210 }
        : { x: width * 0.1, y: -70, z: Math.max(345, width * 0.5) };
    s.light ??= lightHome();

    /** Ease the camera and light. Returns whether they're still travelling. */
    const aim = (t: number, dt: number) => {
      const { camera } = s;
      const light = s.light!;
      let tiltX = 0;
      let tiltY = 0;
      if (!reduced.matches && s.pointer) {
        ({ tiltX, tiltY } = leanTo(s.pointer, grid, s.open));
      } else if (!reduced.matches && !s.open) {
        tiltY = Math.sin(t * 0.45) * maxLean(width) * 0.6;
        tiltX = Math.cos(t * 0.36) * maxLean(height) * 0.45;
      }
      const goal = lightHome();
      const ease = reduced.matches ? 1 : 1 - Math.exp(-dt * 6);
      const gap =
        Math.abs(tiltX - camera.tiltX) * height +
        Math.abs(tiltY - camera.tiltY) * width +
        Math.abs(goal.x - light.x) +
        Math.abs(goal.y - light.y) +
        Math.abs(goal.z - light.z);
      camera.tiltX += (tiltX - camera.tiltX) * ease;
      camera.tiltY += (tiltY - camera.tiltY) * ease;
      light.x += (goal.x - light.x) * ease;
      light.y += (goal.y - light.y) * ease;
      light.z += (goal.z - light.z) * ease;
      return gap > 0.5;
    };

    const step = (t: number, dt: number) => {
      const reach = Math.max(46, pitch * 2.6);
      let moving = false;
      s.dots.forEach((d, i) => {
        if (t < d.wake) {
          moving = true;
          return;
        }
        const home = targets[i];
        const isNight = i < nights.length;
        let tx = home.x;
        let ty = home.y;
        let tz = 0;
        let tr = home.r;
        const picked = i === s.selected && home.r > 0;
        if (picked) {
          tr = Math.max(home.r * 1.3, 5);
          tz = pitch * PICK_LIFT;
        }
        if (!reduced.matches && isNight) {
          // Idle, waves of height travel out from the center. Once the
          // explanation is open the dots settle, so size means only sleep.
          if (!s.open) {
            moving = true;
            if (!picked) tz += pitch * (0.75 + 0.75 * Math.sin(t * 1.5 - fromCenter(home) / 51));
          }
          if (s.pointer && !picked) {
            const at = project({ ...home, z: 0 }, s.camera);
            const dx = at.x - s.pointer.x;
            const dy = at.y - s.pointer.y;
            const dist = Math.hypot(dx, dy) || 1;
            const push = Math.exp(-((dist / reach) ** 2)) * pitch;
            tx += (dx / dist) * push * 0.7;
            ty += (dy / dist) * push * 0.7;
            tz -= push * 0.6;
          }
          for (const ripple of s.ripples) {
            const dx = home.x - ripple.x;
            const dy = home.y - ripple.y;
            const dist = Math.hypot(dx, dy) || 1;
            const age = t - ripple.t;
            const front = (dist - age * RIPPLE_SPEED) / 46;
            const lift = Math.exp(-front * front) * (1 - age / RIPPLE_LIFE) * pitch;
            tx += (dx / dist) * lift * 0.5;
            ty += (dy / dist) * lift * 0.5;
            tz += lift * 4.5;
          }
        }
        if (reduced.matches) {
          Object.assign(d, { x: tx, y: ty, z: tz, r: tr, vx: 0, vy: 0, vz: 0, vr: 0 });
          return;
        }
        d.vx += ((tx - d.x) * 190 - d.vx * 21) * dt;
        d.vy += ((ty - d.y) * 190 - d.vy * 21) * dt;
        d.vz += ((tz - d.z) * 170 - d.vz * 17) * dt;
        d.vr += ((tr - d.r) * 260 - d.vr * 24) * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        d.r += d.vr * dt;
        if (
          Math.abs(d.vx) + Math.abs(d.vy) + Math.abs(d.vz) + Math.abs(d.vr) > 0.5 ||
          Math.abs(tx - d.x) + Math.abs(ty - d.y) + Math.abs(tz - d.z) + Math.abs(tr - d.r) > 0.05
        ) {
          moving = true;
        }
      });
      return moving;
    };

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width + BLEED * 2, height + BLEED * 2);
      ctx.translate(BLEED, BLEED);
      const light = s.light!;
      const placed = s.dots.map((d) => project(d, s.camera));
      paint.sort((a, b) => placed[a].z - placed[b].z);

      // Every shadow falls on the page, so they all go under every sphere.
      s.dots.forEach((d, i) => {
        if (i >= nights.length || d.r < 0.4) return;
        const floor = project({ x: d.x, y: d.y, z: 0 }, s.camera);
        const tone = tones[i];
        const strength = tone === null ? 0.35 : 1 - tone / 400;
        drawShadow(ctx, floor, d.r * floor.scale, Math.max(0, d.z), strength, light);
      });
      for (const i of paint) {
        const p = placed[i];
        const r = s.dots[i].r * p.scale;
        if (r < 0.1) continue;
        if (i < nights.length) {
          drawSphere(ctx, p, r, tones[i], light);
        } else {
          ctx.fillStyle = EMPTY;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.font = `10px ${fontFamily}`;
      ctx.fillStyle = "#6f6f6d";
      ctx.textBaseline = "alphabetic";
      // Until they're explained, the dots stand on their own, without hours.
      if (s.open)
        labels.forEach((l) => {
          ctx.textAlign = l.align;
          ctx.fillText(l.text, l.x, height + LABEL_ROW - 6);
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
      const aiming = aim(t, elapsed);
      for (let i = 0; i < steps; i++) moving = step(t, elapsed / steps);
      draw();
      frame =
        visible && (moving || aiming || s.ripples.length > 0) ? requestAnimationFrame(tick) : 0;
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
          d.wake = reduced.matches ? 0 : t + 0.25 + spread(targets[i]);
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
  }, [measured, grid, width, height, pitch, nights, layout]);

  useEffect(() => sim.current.kick(), [selected, open]);

  const point = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - box.left - BLEED, y: e.clientY - box.top - BLEED };
  };

  // Hit-test where dots belong once the field has finished leaning, not where
  // they are mid-move, and at the height a picked dot rises to. That keeps the
  // pick under the pointer and stops it flickering.
  const nearest = (p: { x: number; y: number }) => {
    let best: number | null = null;
    let bestDist = pitch * 1.2;
    const camera = reduceMotion ? { width, height, tiltX: 0, tiltY: 0 } : leanTo(p, grid, open);
    layout.targets.forEach((t, i) => {
      if (i >= nights.length) return;
      const at = project({ ...t, z: pitch * PICK_LIFT }, camera);
      const dist = Math.hypot(at.x - p.x, at.y - p.y);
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
    [layout, nights, view],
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

  // Closing puts the dots back how they started.
  const toggle = () => {
    if (open) setView(DEFAULT_VIEW);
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
          height: height + BLEED * 2,
          margin: `${-BLEED}px ${-BLEED}px ${LABEL_ROW - BLEED}px`,
          touchAction: "pan-y",
        }}
        className="block max-w-none font-mono cursor-crosshair rounded-xl outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-tertiary"
      />

      <button
        type="button"
        aria-expanded={open}
        aria-controls="night-field-explanation"
        onClick={toggle}
        className="relative text-[13px] text-secondary underline underline-offset-4 decoration-border hover:text-primary hover:decoration-primary transition-colors duration-200 py-2"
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
              className="overflow-hidden max-w-[560px]"
            >
              <p className="text-[15px] leading-[1.6] text-primary mt-3 mb-0">
                Each one is a night of my sleep, synced from WHOOP. The bigger the dot, the longer I
                slept. The darker it is, the better I recovered. The white ones weren&apos;t scored
                {view === "bedtime"
                  ? ". Left to right is when I went to bed."
                  : ", and the faint specks are nights that haven\u2019t happened yet."}
              </p>
              <p className="text-[14px] leading-[1.6] text-secondary mt-2 mb-0">
                {nights.length} nights so far, averaging {average}. Pick a dot to see that night.
                {sample && " (Preview only: these are made-up nights.)"}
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
                        : "text-secondary border-transparent hover:text-primary",
                    )}
                  >
                    {v.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-x-6 gap-y-4 mt-5 pb-1">
                <Stat label="Night" value={longDate(night.date)} />
                <Stat
                  label="Recovery"
                  value={night.recovery !== null ? `${night.recovery}%` : "—"}
                />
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
