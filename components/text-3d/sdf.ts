// Turns text into a signed distance field: for every texel, how far it
// is from the nearest letter edge, negative inside. The shader extrudes that
// into solid letters. Distances and sizes are in ems.

const EM = 80; // texels per em, at most
const MAX_COLS = 1800;
const PAD = 0.3; // ems around the text
const LINE = 1.1; // line height, matching the text on the page
const BASELINE = 0.86; // from the top of a line
const FAR = 1e20;

export interface TextField {
  data: Float32Array;
  cols: number;
  rows: number;
  width: number;
  height: number;
}

/** Squared distance to the nearest zero along one line (Felzenszwalb). */
function sweep(grid: Float64Array, offset: number, stride: number, n: number) {
  const f = new Float64Array(n);
  const at = new Int32Array(n);
  const edge = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) f[i] = grid[offset + i * stride];
  let k = 0;
  edge[0] = -FAR;
  edge[1] = FAR;
  for (let q = 1; q < n; q++) {
    let s: number;
    do {
      const v = at[k];
      s = (f[q] - f[v] + q * q - v * v) / (q - v) / 2;
    } while (s <= edge[k] && --k > -1);
    k++;
    at[k] = q;
    edge[k] = s;
    edge[k + 1] = FAR;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (edge[k + 1] < q) k++;
    grid[offset + q * stride] = f[at[k]] + (q - at[k]) ** 2;
  }
}

function distances(grid: Float64Array, cols: number, rows: number) {
  for (let x = 0; x < cols; x++) sweep(grid, x, cols, rows);
  for (let y = 0; y < rows; y++) sweep(grid, y * cols, 1, cols);
}

/** `width` is how wide the text's box is on the page, in ems. */
export function textField(
  lines: string[],
  width: number,
  style: CSSStyleDeclaration
): TextField | null {
  const em = Math.min(EM, Math.floor(MAX_COLS / (width + PAD * 2)));
  const pad = Math.round(PAD * em);
  const cols = Math.ceil(width * em) + pad * 2;
  const rows = Math.ceil(lines.length * LINE * em) + pad * 2;
  const canvas = document.createElement("canvas");
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.font = `${style.fontWeight} ${em}px ${style.fontFamily}`;
  const spacing = (parseFloat(style.letterSpacing) || 0) / parseFloat(style.fontSize);
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${spacing * em}px`;
  lines.forEach((line, i) => ctx.fillText(line, pad, pad + (i * LINE + BASELINE) * em));

  const pixels = ctx.getImageData(0, 0, cols, rows).data;
  const outside = new Float64Array(cols * rows);
  const inside = new Float64Array(cols * rows);
  for (let i = 0; i < outside.length; i++) {
    // Partly covered texels place the edge between texels.
    const a = pixels[i * 4 + 3] / 255;
    outside[i] = a >= 1 ? 0 : a <= 0 ? FAR : Math.max(0, 0.5 - a) ** 2;
    inside[i] = a >= 1 ? FAR : a <= 0 ? 0 : Math.max(0, a - 0.5) ** 2;
  }
  distances(outside, cols, rows);
  distances(inside, cols, rows);
  const raw = Float32Array.from(outside, (d, i) => (Math.sqrt(d) - Math.sqrt(inside[i])) / em);

  // A light blur rounds the crease down the middle of each stroke.
  const data = new Float32Array(raw.length);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const cx = Math.min(cols - 1, Math.max(0, x + dx));
          const cy = Math.min(rows - 1, Math.max(0, y + dy));
          sum += raw[cy * cols + cx] * (dx ? 1 : 2) * (dy ? 1 : 2);
        }
      }
      data[y * cols + x] = sum / 16;
    }
  }
  return { data, cols, rows, width: cols / em, height: rows / em };
}
