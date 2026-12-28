"use client";

import { useEffect, useRef, useState } from "react";
import ProgressRing from "./ProgressRing";
import { EXTENT, FRAGMENT, OUTER, VERTEX } from "./ring-shader";

interface Props {
  percent: number;
  tone: number; // gray of the filled arc, 0 black to 1 white
}

const REACH = 380; // px from which the ring notices the pointer
const MAX_TILT = 0.55; // radians
const FILL_SECONDS = 1.4;
const OVERFLOW = EXTENT / OUTER; // canvas size relative to the ring, for its shadow

function createProgram(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** Fills whatever box it's put in. Leans away from the pointer; spins on click. */
export default function Ring3D({ percent, tone }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [flat, setFlat] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const box = boxRef.current;
    if (!canvas || !box) return;
    const gl = canvas.getContext("webgl", { antialias: false });
    const program = gl && createProgram(gl);
    if (!gl || !program) {
      setFlat(true);
      return;
    }

    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "corner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const u = {
      pixel: uniform("pixel"),
      progress: uniform("progress"),
      tone: uniform("tone"),
      tilt: uniform("tilt"),
      light: uniform("light"),
    };

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const goal = Math.min(1, Math.max(0, percent / 100));
    const pose = { x: -0.32, y: 0.3, spin: 0, spinV: 0, lx: -0.8, ly: 1.2 };
    let turns = 0;
    let pointer: { x: number; y: number } | null = null;
    let visible = false;
    let started = 0;
    let last = 0;
    let frame = 0;

    const draw = (ms: number) => {
      const t = ms / 1000;
      const dt = Math.min(0.05, last ? t - last : 1 / 60);
      last = t;
      started ||= t;

      // Offset the sway by position so the three rings don't move in lockstep.
      const phase = box.offsetLeft * 0.01;
      let x = -0.3 + Math.sin(t * 0.55 + phase) * 0.14;
      let y = 0.28 + Math.cos(t * 0.45 + phase) * 0.18;
      let lx = -0.8;
      let ly = 1.2;
      if (pointer) {
        x = pointer.y * MAX_TILT;
        y = pointer.x * MAX_TILT;
        lx = pointer.x * 1.2;
        ly = pointer.y * 1.2;
      }
      let filled = goal;
      if (reduced.matches) {
        Object.assign(pose, { x: -0.3, y: 0.28, spin: 0, lx: -0.8, ly: 1.2 });
      } else {
        const ease = 1 - Math.exp(-dt * 6);
        pose.x += (x - pose.x) * ease;
        pose.y += (y - pose.y) * ease;
        pose.lx += (lx - pose.lx) * ease;
        pose.ly += (ly - pose.ly) * ease;
        pose.spinV += ((turns * Math.PI * 2 - pose.spin) * 38 - pose.spinV * 8) * dt;
        pose.spin += pose.spinV * dt;
        const p = Math.min(1, (t - started) / FILL_SECONDS);
        filled = goal * (1 - (1 - p) ** 4);
      }

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(u.pixel, (2 * EXTENT) / canvas.width);
      gl.uniform1f(u.progress, filled);
      gl.uniform1f(u.tone, tone);
      gl.uniform2f(u.tilt, pose.x, pose.y + pose.spin);
      gl.uniform3f(u.light, pose.lx, pose.ly, 3);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      frame = visible && !reduced.matches ? requestAnimationFrame(draw) : 0;
      if (!frame) last = 0;
    };
    const kick = () => {
      if (!frame && visible) frame = requestAnimationFrame(draw);
    };

    const resize = new ResizeObserver(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = canvas.height = Math.max(1, Math.round(canvas.clientWidth * dpr));
      kick();
    });
    resize.observe(canvas);
    const inView = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      kick();
    });
    inView.observe(box);

    const onMove = (e: PointerEvent) => {
      if (!visible || e.pointerType !== "mouse") return;
      const b = box.getBoundingClientRect();
      const dx = e.clientX - (b.left + b.width / 2);
      const dy = b.top + b.height / 2 - e.clientY;
      const dist = Math.hypot(dx, dy);
      const reach = Math.max(dist, b.width * 0.8);
      pointer = dist < REACH ? { x: dx / reach, y: dy / reach } : null;
    };
    const onLeave = () => (pointer = null);
    const onDown = () => {
      turns += 1;
      kick();
    };
    // A lost context can't draw again, so show the flat ring instead.
    const onLost = () => setFlat(true);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    box.addEventListener("click", onDown);
    canvas.addEventListener("webglcontextlost", onLost);

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      inView.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      box.removeEventListener("click", onDown);
      canvas.removeEventListener("webglcontextlost", onLost);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    };
  }, [percent, tone]);

  const gray = Math.round(tone * 255);
  return (
    <div ref={boxRef} className="absolute inset-0" aria-hidden>
      {flat ? (
        <ProgressRing percent={percent} color={`rgb(${gray},${gray},${gray})`} />
      ) : (
        <canvas
          ref={canvasRef}
          className="absolute max-w-none pointer-events-none"
          style={{
            width: `${OVERFLOW * 100}%`,
            height: `${OVERFLOW * 100}%`,
            left: `${(1 - OVERFLOW) * 50}%`,
            top: `${(1 - OVERFLOW) * 50}%`,
          }}
        />
      )}
    </div>
  );
}
