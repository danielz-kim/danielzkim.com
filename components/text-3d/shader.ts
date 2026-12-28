// Extruded letters with rounded edges, lit like the rings and bar in vitals/charts.
// Units are ems, with the origin in the middle of the text.

export const VERTEX = `#version 300 es
in vec2 corner;
out vec2 uv;
void main() { uv = corner; gl_Position = vec4(corner, 0.0, 1.0); }
`;

export const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 result;
uniform sampler2D field; // distance to the nearest letter edge
uniform vec2 area;       // size the field covers
uniform vec2 extent;     // half the canvas
uniform float pixel;
uniform vec2 tilt;
uniform vec3 light;

const float DEPTH = 0.105; // half the thickness of the letters
const float ROUND = 0.08;
const float FLOOR = -0.24;
const float TONE = 0.07;

mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float scene(vec3 p) {
  p.xz = turn(tilt.y) * p.xz;
  p.yz = turn(tilt.x) * p.yz;
  vec2 inside = clamp(p.xy, -area * 0.5, area * 0.5);
  float edge = texture(field, vec2(inside.x, -inside.y) / area + 0.5).r + length(p.xy - inside);
  vec2 w = vec2(edge + ROUND, abs(p.z) - DEPTH + ROUND);
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - ROUND;
}

vec3 normal(vec3 p) {
  vec2 e = vec2(0.009, 0.0);
  return normalize(vec3(
    scene(p + e.xyy) - scene(p - e.xyy),
    scene(p + e.yxy) - scene(p - e.yxy),
    scene(p + e.yyx) - scene(p - e.yyx)));
}

// Text is wide, so the main light keeps the same angle along the whole line and
// only the glossy highlight comes from one spot.
vec3 overhead(vec3 p) { return normalize(vec3(p.x - 0.7, light.y, 3.0) - p); }

float shadow(vec3 from, float softness) {
  vec3 dir = overhead(from);
  float lit = 1.0;
  float t = 0.03;
  for (int i = 0; i < 26; i++) {
    float d = scene(from + dir * t);
    lit = min(lit, 0.5 + 0.5 * softness * d / t);
    if (lit < 0.0 || t > 1.4) break;
    t += clamp(d, 0.02, 0.15);
  }
  lit = max(lit, 0.0);
  return lit * lit * (3.0 - 2.0 * lit);
}

void main() {
  // Long lines are seen from further back, or their ends would lean.
  vec3 eye = vec3(0.0, 0.0, max(14.0, area.x * 4.0));
  vec3 ray = normalize(vec3(uv * extent, 0.0) - eye);
  // Far enough either way for the whole block to roll over.
  float reach = max(1.0, area.y * 0.5 + 0.1);
  float t = (eye.z - reach) / -ray.z;
  float end = (eye.z + reach + 0.2) / -ray.z;
  float nearest = 1e3;
  float nearestT = t;
  bool hit = false;
  for (int i = 0; i < 56; i++) {
    float d = scene(eye + ray * t);
    if (d < nearest) { nearest = d; nearestT = t; }
    if (d < 0.001) { hit = true; break; }
    t += d * 0.9;
    if (t > end) break;
  }

  vec3 ground = eye + ray * ((FLOOR - eye.z) / ray.z);
  vec2 border = smoothstep(extent, extent - 0.3, abs(uv * extent));
  vec4 color = vec4(0.0, 0.0, 0.0, 0.2 * (1.0 - shadow(ground, 4.0)) * border.x * border.y);

  float cover = hit ? 1.0 : clamp(1.0 - nearest / pixel, 0.0, 1.0);
  if (cover > 0.0) {
    vec3 p = eye + ray * nearestT;
    vec3 n = normal(p);
    vec3 l = overhead(p);
    vec3 spot = normalize(light - p);
    float gloss = max(dot(n, normalize(spot - ray)), 0.0);
    float sheen = max(dot(n, normalize(l - ray)), 0.0);
    float self = mix(0.55, 1.0, shadow(p + n * 0.015, 10.0));
    float rim = pow(1.0 - max(dot(n, -ray), 0.0), 2.0);
    float v = TONE * (0.5 + 0.62 * max(dot(n, l), 0.0) * self);
    // Fine highlights turn to noise on small text, so they fade with size.
    float shine = mix(0.35, 1.0, smoothstep(50.0, 130.0, 1.0 / pixel));
    // Only the rounded edges shine; flat faces would turn grey all at once.
    float edge = smoothstep(0.02, 0.3, length(n.xy));
    v += (0.6 * pow(gloss, 50.0) + 0.42 * pow(sheen, 40.0)) * mix(0.12, 1.0, edge) * self * shine;
    v += 0.07 * pow(gloss, 8.0) * self;
    v += rim * 0.16;
    color = mix(color, vec4(vec3(min(v, 1.0)), 1.0), cover);
  }
  result = color; // premultiplied: the shadow is black, so rgb is already 0
}
`;
