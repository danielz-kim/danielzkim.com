"use client";

import { useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { createProgram } from "./charts/gl";
import { FRAGMENT, VERTEX } from "./text-shader";
import { textField } from "./text-sdf";

const MARGIN = 0.55; // ems of canvas around the text, for its shadow
const REACH = 320; // px from which the text notices the pointer
const MAX_TILT = 0.42; // radians
const MAX_SWING = 0.34; // ems either end may tip in depth, so long lines tilt less

/**
 * A single line of text as solid 3D letters. The real text stays in place,
 * invisible, so it can still be read out, selected and searched; it shows as
 * normal text wherever the 3D can't run. Rolls over when clicked.
 */
export default function Text3D({ children, className }: { children: string; className?: string }) {
  const textRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [solid, setSolid] = useState(false);

  useEffect(() => {
    const span = textRef.current;
    const canvas = canvasRef.current;
    if (!span || !canvas) return;
    let cancelled = false;
    let cleanup = () => {};

    const start = () => {
      const style = getComputedStyle(span);
      const field = textField(children, style);
      const gl = canvas.getContext("webgl2", { antialias: false });
      const program = gl && createProgram(gl, VERTEX, FRAGMENT);
      if (!field || !gl || !program) return;

      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texImage2D(
        gl.TEXTURE_2D, 0, gl.R16F, field.cols, field.rows, 0, gl.RED, gl.FLOAT, field.data
      );
      for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
        gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
      }
      for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) {
        gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
      }

      const u = {
        extent: program.uniform("extent"),
        pixel: program.uniform("pixel"),
        tilt: program.uniform("tilt"),
        light: program.uniform("light"),
      };
      gl.uniform2f(program.uniform("area"), field.width, field.height);

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
      const lean = Math.min(MAX_TILT, (2 * MAX_SWING) / field.width);
      const pose = { x: -0.3, y: lean * 0.6, roll: 0, rollV: 0, lx: 0, ly: 1.2 };
      let em = 16;
      let turns = 0;
      let pointer: { x: number; y: number } | null = null; // ems from the middle
      let visible = false;
      let last = 0;
      let frame = 0;

      const draw = (ms: number) => {
        const t = ms / 1000;
        const dt = Math.min(0.05, last ? t - last : 1 / 60);
        last = t;
        const half = field.width / 2;
        let x = -0.28 + Math.sin(t * 0.55) * 0.14;
        let y = lean * (0.35 + 0.65 * Math.cos(t * 0.45));
        let lx = Math.sin(t * 0.5) * half * 0.8;
        let ly = 1.2;
        if (pointer) {
          x = Math.max(-1, Math.min(1, pointer.y / 2)) * MAX_TILT;
          y = Math.max(-1, Math.min(1, pointer.x / half)) * lean;
          lx = pointer.x;
          ly = Math.max(0.5, Math.min(1.4, pointer.y)); // shadows always fall below
        }
        if (reduced.matches) {
          Object.assign(pose, { x: -0.28, y: lean * 0.6, roll: 0, lx: -half * 0.3, ly: 1.2 });
        } else {
          const ease = 1 - Math.exp(-dt * 6);
          pose.x += (x - pose.x) * ease;
          pose.y += (y - pose.y) * ease;
          pose.lx += (lx - pose.lx) * ease;
          pose.ly += (ly - pose.ly) * ease;
          pose.rollV += ((turns * Math.PI * 2 - pose.roll) * 38 - pose.rollV * 8) * dt;
          pose.roll += pose.rollV * dt;
        }
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(u.extent, canvas.clientWidth / em / 2, canvas.clientHeight / em / 2);
        gl.uniform1f(u.pixel, canvas.clientHeight / em / canvas.height);
        gl.uniform2f(u.tilt, pose.x + pose.roll, pose.y);
        gl.uniform3f(u.light, pose.lx, pose.ly, 2.4);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        frame = visible && !reduced.matches ? requestAnimationFrame(draw) : 0;
        if (!frame) last = 0;
      };
      const kick = () => {
        if (!frame && visible) frame = requestAnimationFrame(draw);
      };

      const resize = new ResizeObserver(() => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        em = parseFloat(getComputedStyle(span).fontSize);
        canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
        canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
        kick();
      });
      resize.observe(canvas);
      const inView = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        kick();
      });
      inView.observe(span);

      const onMove = (e: PointerEvent) => {
        if (!visible || e.pointerType !== "mouse") return;
        const b = span.getBoundingClientRect();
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
        kick();
      };
      const onLost = () => setSolid(false);
      window.addEventListener("pointermove", onMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
      span.addEventListener("click", onClick);
      canvas.addEventListener("webglcontextlost", onLost);
      setSolid(true);

      cleanup = () => {
        cancelAnimationFrame(frame);
        resize.disconnect();
        inView.disconnect();
        window.removeEventListener("pointermove", onMove);
        document.documentElement.removeEventListener("pointerleave", onLeave);
        span.removeEventListener("click", onClick);
        canvas.removeEventListener("webglcontextlost", onLost);
        gl.deleteTexture(texture);
        program.dispose();
      };
    };

    // The letters are cut from the web font, so wait until it's there.
    const { fontWeight, fontFamily } = getComputedStyle(span);
    document.fonts
      .load(`${fontWeight} 80px ${fontFamily}`, children)
      .catch(() => {})
      .then(() => {
        if (!cancelled) start();
      });
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [children]);

  return (
    <span
      ref={textRef}
      className={clsx("relative self-start whitespace-nowrap leading-[1.1]", className)}
    >
      <span className={solid ? "text-transparent" : undefined}>{children}</span>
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
