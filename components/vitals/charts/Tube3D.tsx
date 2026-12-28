"use client";

import { useEffect, useRef, useState } from "react";
import ProgressBar from "./ProgressBar";
import ProgressRing from "./ProgressRing";
import { EXTENT, OUTER, TUBE, VERTEX, fragment, type Shape } from "./tube-shader";

interface Props {
  shape: Shape;
  percent: number;
  tone: number; // gray of the filled arc, 0 black to 1 white
}

const REACH = 380; // px from which it notices the pointer
const MAX_TILT = 0.55; // radians
const FILL_SECONDS = 1.4;
const OVERFLOW = EXTENT / OUTER; // canvas size relative to the ring, for its shadow
const BAR_MARGIN = 26; // px of canvas around a bar, for its shadow

function createProgram(gl: WebGLRenderingContext, shape: Shape) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, fragment(shape)],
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

/**
 * Fills whatever box it's put in. A ring leans with the pointer and spins on
 * click; a bar's highlight follows the pointer, and a click fills it again.
 */
export default function Tube3D({ shape, percent, tone }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [flat, setFlat] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const box = boxRef.current;
    if (!canvas || !box) return;
    const gl = canvas.getContext("webgl", { antialias: false });
    const program = gl && createProgram(gl, shape);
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
      extent: uniform("extent"),
      span: uniform("span"),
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
    const extent = { x: EXTENT, y: EXTENT, span: 0, unit: 1 }; // unit: px per scene unit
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
      let lz = 3;
      if (shape === "bar") {
        lx = pointer ? pointer.x / extent.unit : Math.sin(t * 0.5) * extent.span * 0.8;
        ly = pointer ? Math.max(-1.6, Math.min(1.6, pointer.y / extent.unit)) : 1.4;
        lz = 2.2;
      } else if (pointer) {
        x = pointer.y * MAX_TILT;
        y = pointer.x * MAX_TILT;
        lx = pointer.x * 1.2;
        ly = pointer.y * 1.2;
      }
      let filled = goal;
      if (reduced.matches) {
        const lit = shape === "bar" ? -extent.span * 0.4 : -0.8;
        Object.assign(pose, { x: -0.3, y: 0.28, spin: 0, lx: lit, ly: 1.2 });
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
      gl.uniform2f(u.extent, extent.x, extent.y);
      gl.uniform1f(u.span, extent.span);
      gl.uniform1f(u.pixel, (2 * extent.y) / canvas.height);
      gl.uniform1f(u.progress, filled);
      gl.uniform1f(u.tone, tone);
      gl.uniform2f(u.tilt, pose.x, pose.y + pose.spin);
      gl.uniform3f(u.light, pose.lx, pose.ly, lz);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      frame = visible && !reduced.matches ? requestAnimationFrame(draw) : 0;
      if (!frame) last = 0;
    };
    const kick = () => {
      if (!frame && visible) frame = requestAnimationFrame(draw);
    };

    const resize = new ResizeObserver(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (shape === "bar") {
        // The filled tube is as thick as the box is tall.
        extent.unit = box.clientHeight / (2 * TUBE);
        extent.x = canvas.clientWidth / 2 / extent.unit;
        extent.y = canvas.clientHeight / 2 / extent.unit;
        extent.span = box.clientWidth / 2 / extent.unit - TUBE;
      }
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
      if (shape === "bar") {
        const near = Math.abs(dy) < REACH / 2 && Math.abs(dx) < b.width / 2 + 60;
        pointer = near ? { x: dx, y: dy } : null;
        return;
      }
      const dist = Math.hypot(dx, dy);
      const reach = Math.max(dist, b.width * 0.8);
      pointer = dist < REACH ? { x: dx / reach, y: dy / reach } : null;
    };
    const onLeave = () => (pointer = null);
    const onDown = () => {
      if (shape === "bar") started = 0;
      else turns += 1;
      kick();
    };
    // A lost context can't draw again, so show the flat version instead.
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
  }, [shape, percent, tone]);

  const gray = Math.round(tone * 255);
  const color = `rgb(${gray},${gray},${gray})`;
  const canvasStyle =
    shape === "bar"
      ? {
          width: `calc(100% + ${BAR_MARGIN * 2}px)`,
          height: `calc(100% + ${BAR_MARGIN * 2}px)`,
          left: -BAR_MARGIN,
          top: -BAR_MARGIN,
        }
      : {
          width: `${OVERFLOW * 100}%`,
          height: `${OVERFLOW * 100}%`,
          left: `${(1 - OVERFLOW) * 50}%`,
          top: `${(1 - OVERFLOW) * 50}%`,
        };

  return (
    <div ref={boxRef} className="absolute inset-0" aria-hidden>
      {!flat && (
        <canvas
          ref={canvasRef}
          className="absolute max-w-none pointer-events-none"
          style={canvasStyle}
        />
      )}
      {flat && shape === "ring" && <ProgressRing percent={percent} color={color} />}
      {flat && shape === "bar" && (
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2">
          <ProgressBar percent={percent} color={color} />
        </div>
      )}
    </div>
  );
}
