// A small 3D scene for the dots, drawn on a 2D canvas. A sphere always projects
// to a circle, so real depth only needs three things: perspective, spheres
// painted far to near, and shading that follows the light.

export interface Vec3 {
  x: number;
  y: number;
  z: number; // towards the viewer
}

export interface Camera {
  width: number;
  height: number;
  tiltX: number; // radians, around the horizontal axis
  tiltY: number; // radians, around the vertical axis
}

export interface Projected extends Vec3 {
  scale: number;
}

/** Camera distance. Wide fields are seen from further back, so edges stay calm. */
const distance = (width: number) => Math.max(960, width * 1.5);

/** Turn the field around its center, then apply perspective. */
export function project(p: Vec3, { width, height, tiltX, tiltY }: Camera): Projected {
  const cx = p.x - width / 2;
  const cy = p.y - height / 2;
  const x = cx * Math.cos(tiltY) + p.z * Math.sin(tiltY);
  const z1 = p.z * Math.cos(tiltY) - cx * Math.sin(tiltY);
  const y = cy * Math.cos(tiltX) - z1 * Math.sin(tiltX);
  const z = z1 * Math.cos(tiltX) + cy * Math.sin(tiltX);
  const scale = distance(width) / (distance(width) - z);
  return { x: width / 2 + x * scale, y: height / 2 + y * scale, z, scale };
}

const gray = (v: number, a = 1) => {
  const c = Math.round(Math.min(255, Math.max(0, v)));
  return `rgba(${c},${c},${c},${a})`;
};

/** Where the highlight sits, as a fraction of the radius from the center. */
function highlight(p: Vec3, light: Vec3) {
  const dx = light.x - p.x;
  const dy = light.y - p.y;
  const d = Math.hypot(dx, dy, light.z - p.z) || 1;
  return { x: (dx / d) * 0.62, y: (dy / d) * 0.62 };
}

/** tone is the sphere's gray, 0 to 255, or null for clear glass. */
export function drawSphere(
  ctx: CanvasRenderingContext2D,
  p: Projected,
  r: number,
  tone: number | null,
  light: Vec3
) {
  const h = highlight(p, light);
  const hx = p.x + h.x * r;
  const hy = p.y + h.y * r;
  const g = ctx.createRadialGradient(hx, hy, 0, p.x, p.y, r);
  if (tone === null) {
    g.addColorStop(0, gray(255, 0.95));
    g.addColorStop(0.55, gray(250, 0.5));
    g.addColorStop(0.85, gray(200, 0.4));
    g.addColorStop(1, gray(120, 0.65));
  } else {
    // The middle of the sphere keeps the true tone, so darkness still reads
    // as recovery; only the highlight and the far edge move away from it.
    g.addColorStop(0, gray(tone + (255 - tone) * 0.82));
    g.addColorStop(0.1, gray(tone + (255 - tone) * 0.5));
    g.addColorStop(0.36, gray(tone + (255 - tone) * 0.14));
    g.addColorStop(0.68, gray(tone));
    g.addColorStop(0.93, gray(tone * 0.62));
    g.addColorStop(1, gray(tone * 0.74 + 12));
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Soft shadow on the page: further away and fainter the higher the sphere. */
export function drawShadow(
  ctx: CanvasRenderingContext2D,
  floor: Projected,
  r: number,
  lift: number,
  strength: number,
  light: Vec3
) {
  const h = highlight(floor, light);
  const reach = r * 0.5 + lift * 0.55;
  const x = floor.x - h.x * reach;
  const y = floor.y - h.y * reach + r * 0.25 + lift * 0.12;
  const blur = r * 1.2 + lift * 0.18;
  const alpha = (0.32 * strength) / (1 + lift / (r * 1.1));
  const g = ctx.createRadialGradient(x, y, 0, x, y, blur);
  g.addColorStop(0, gray(0, alpha));
  g.addColorStop(0.5, gray(0, alpha * 0.55));
  g.addColorStop(1, gray(0, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, blur, 0, Math.PI * 2);
  ctx.fill();
}
