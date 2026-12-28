"use client";

import { useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { getTextRenderer } from "./renderer";
import { textField, type TextField } from "./sdf";

const MARGIN = 0.55; // ems of canvas around the text, for its shadow
const DENSITY = 2; // canvas pixels per CSS pixel; smooths edges on ordinary screens
const REACH = 320; // px from which the text notices the pointer
const MAX_TILT = 0.42; // radians
const MAX_SWING = 0.34; // ems an edge may tip in depth, so long lines tilt less
const IDLE_FRAME = 1 / 32; // seconds; the slow sway doesn't need every frame

/** The text as the browser wrapped it, one string per line. */
function wrappedLines(node: Text) {
  const lines: string[] = [];
  const range = document.createRange();
  let top = -Infinity;
  for (let i = 0; i < node.data.length; i++) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const box = range.getBoundingClientRect();
    if (box.width && box.top > top + box.height / 2) {
      lines.push("");
      top = box.top;
    }
    if (lines.length) lines[lines.length - 1] += node.data[i];
  }
  return lines.map((line) => line.trim());
}

/**
 * Text as solid 3D letters. The real text stays in place, invisible, so it can
 * still be read out, selected and searched; it shows as normal text wherever
 * the 3D can't run. Rolls over when clicked.
 */
export default function Text3D({ children, className }: { children: string; className?: string }) {
  const boxRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [solid, setSolid] = useState(false);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    const text = textRef.current?.firstChild;
    const target = canvas?.getContext("2d");
    if (!box || !canvas || !target || !(text instanceof Text)) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pose = { x: -0.3, y: 0, roll: 0, rollV: 0, lx: 0, ly: 1.2 };
    let field: TextField | null = null;
    let texture: WebGLTexture | null = null;
    let shape = ""; // what the field was made from
    let em = 16;
    let turns = 0;
    let pointer: { x: number; y: number } | null = null; // ems from the middle
    let fontReady = false;
    let visible = false;
    let last = 0;
    let frame = 0;

    /** Fit the canvas, and cut the letters again if they wrap differently now. */
    const measure = () => {
      const renderer = getTextRenderer();
      if (!renderer) return;
      const style = getComputedStyle(box);
      em = parseFloat(style.fontSize);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * DENSITY));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * DENSITY));
      const lines = wrappedLines(text);
      const width = box.clientWidth / em;
      const next = `${width.toFixed(2)}|${lines.join("\n")}`;
      if (next === shape || !lines.length) return;
      shape = next;
      renderer.release(texture);
      field = textField(lines, width, style);
      texture = field && renderer.upload(field);
    };

    const step = (t: number, dt: number, leanX: number, leanY: number, half: number) => {
      let x = leanX * (-0.67 + Math.sin(t * 0.55) * 0.33);
      let y = leanY * (0.35 + 0.65 * Math.cos(t * 0.45));
      let lx = Math.sin(t * 0.5) * half * 0.8;
      let ly = 1.2;
      if (pointer) {
        x = Math.max(-1, Math.min(1, pointer.y / 2)) * leanX;
        y = Math.max(-1, Math.min(1, pointer.x / half)) * leanY;
        lx = pointer.x;
        ly = Math.max(0.5, Math.min(1.4, pointer.y)); // shadows always fall below
      }
      const ease = 1 - Math.exp(-dt * 6);
      pose.x += (x - pose.x) * ease;
      pose.y += (y - pose.y) * ease;
      pose.lx += (lx - pose.lx) * ease;
      pose.ly += (ly - pose.ly) * ease;
      pose.rollV += ((turns * Math.PI * 2 - pose.roll) * 38 - pose.rollV * 8) * dt;
      pose.roll += pose.rollV * dt;
    };

    const draw = (ms: number) => {
      frame = 0;
      const renderer = getTextRenderer();
      if (!renderer || !field || !texture) {
        setSolid(false);
        return;
      }
      const t = ms / 1000;
      const rolling = Math.abs(turns * Math.PI * 2 - pose.roll) > 0.01;
      if (reduced.matches || !last || pointer || rolling || t - last > IDLE_FRAME) {
        const half = field.width / 2;
        const leanX = Math.min(MAX_TILT, (2 * MAX_SWING) / field.height);
        const leanY = Math.min(MAX_TILT, (2 * MAX_SWING) / field.width);
        if (reduced.matches) {
          Object.assign(pose, { x: -0.67 * leanX, y: leanY * 0.6, roll: 0, lx: -half * 0.3 });
        } else {
          step(t, Math.min(0.05, last ? t - last : 1 / 60), leanX, leanY, half);
        }
        last = t;
        renderer.draw(target, texture, field, (em * canvas.width) / canvas.clientWidth, {
          tiltX: pose.x + pose.roll,
          tiltY: pose.y,
          lightX: pose.lx,
          lightY: pose.ly,
        });
        setSolid(true);
      }
      if (visible && !reduced.matches) frame = requestAnimationFrame(draw);
      else last = 0;
    };
    const wake = () => {
      if (!visible || !fontReady) return;
      if (!field) measure();
      if (field && !frame) frame = requestAnimationFrame(draw);
    };

    const resize = new ResizeObserver(() => {
      if (!field) return;
      measure();
      wake();
    });
    resize.observe(canvas);
    // Letters are cut shortly before they scroll into view, not all at once.
    const inView = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        wake();
      },
      { rootMargin: "200px" }
    );
    inView.observe(box);

    const onMove = (e: PointerEvent) => {
      if (!visible || e.pointerType !== "mouse") return;
      const b = box.getBoundingClientRect();
      const dx = Math.max(b.left - e.clientX, 0, e.clientX - b.right);
      const dy = Math.max(b.top - e.clientY, 0, e.clientY - b.bottom);
      pointer =
        Math.hypot(dx, dy) < REACH
          ? {
              x: (e.clientX - (b.left + b.width / 2)) / em,
              y: (b.top + b.height / 2 - e.clientY) / em,
            }
          : null;
    };
    const onLeave = () => (pointer = null);
    const onClick = () => {
      turns += 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    box.addEventListener("click", onClick);

    // The letters are cut from the web font, so wait until it's there.
    let cancelled = false;
    const { fontWeight, fontFamily } = getComputedStyle(box);
    document.fonts
      .load(`${fontWeight} 80px ${fontFamily}`, children)
      .catch(() => {})
      .then(() => {
        if (cancelled) return;
        fontReady = true;
        wake();
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      inView.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      box.removeEventListener("click", onClick);
      getTextRenderer()?.release(texture);
    };
  }, [children]);

  return (
    <span
      ref={boxRef}
      className={clsx("relative block w-fit max-w-full self-start font-bold", className)}
      style={{ lineHeight: 1.1 }}
    >
      <span ref={textRef} className={solid ? "text-transparent" : undefined}>
        {children}
      </span>
      <canvas
        ref={canvasRef}
        aria-hidden
        className="absolute max-w-none pointer-events-none"
        style={{
          left: `-${MARGIN}em`,
          top: `-${MARGIN}em`,
          width: `calc(100% + ${MARGIN * 2}em)`,
          height: `calc(100% + ${MARGIN * 2}em)`,
          visibility: solid ? "visible" : "hidden",
        }}
      />
    </span>
  );
}
