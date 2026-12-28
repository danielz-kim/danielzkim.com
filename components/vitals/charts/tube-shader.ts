// Progress as a real 3D tube, bent into a ring or laid out as a straight bar: a
// light track, with a darker, fatter tube wrapped around the filled part. Every
// pixel marches a ray through that scene.

export type Shape = "ring" | "bar";

export const VERTEX = `
attribute vec2 corner;
varying vec2 uv;
void main() { uv = corner; gl_Position = vec4(corner, 0.0, 1.0); }
`;

/** Half the ring's canvas, in units where the ring's radius is 1. */
export const EXTENT = 1.6;
/** The ring's outer edge in the same units. */
export const OUTER = 1.18;

/** Radius of the filled tube, for either shape. */
export const TUBE = 0.18;

export const fragment = (shape: Shape) => `
${shape === "bar" ? "#define BAR" : ""}
precision highp float;
varying vec2 uv;
uniform vec2 extent;    // half the canvas, in scene units
uniform float span;     // half the length of a bar
uniform float pixel;    // size of one pixel in scene units
uniform float progress; // 0 to 1
uniform float tone;     // gray of the arc, 0 to 1
uniform vec2 tilt;      // radians around x and y
uniform vec3 light;

const float PI = 3.14159265;
const float FLOOR = -0.42;

mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

vec3 toRing(vec3 p) {
  p.xz = turn(tilt.y) * p.xz;
  p.yz = turn(tilt.x) * p.yz;
  return p;
}

float torus(vec3 p, float tube) {
  return length(vec2(length(p.xy) - 1.0, p.z)) - tube;
}

// The arc starts at 12 o'clock and runs clockwise, with round ends.
float arc(vec3 p, float tube) {
  float half_ = PI * min(progress, 1.0);
  p.xy = turn(-half_) * p.xy;
  p.x = abs(p.x);
  vec2 end = vec2(sin(half_), cos(half_));
  float k = end.y * p.x > end.x * p.y ? dot(p.xy, end) : length(p.xy);
  return sqrt(max(dot(p, p) + 1.0 - 2.0 * k, 0.0)) - tube;
}

float capsule(vec3 p, float from, float to, float tube) {
  p.x -= clamp(p.x, from, to);
  return length(p) - tube;
}

// x: distance to the scene, y: 1 on the arc and 0 on the track
vec2 scene(vec3 p) {
#ifdef BAR
  float track = capsule(p, -span, span, 0.115);
  float filled = capsule(p, -span, span * (2.0 * progress - 1.0), ${TUBE});
#else
  p = toRing(p);
  float track = torus(p, 0.115);
  float filled = arc(p, ${TUBE});
#endif
  if (progress < 0.004) filled = 1e3;
  return vec2(min(track, filled), smoothstep(-pixel, pixel, track - filled));
}

vec3 normal(vec3 p) {
  vec2 e = vec2(0.002, 0.0);
  return normalize(vec3(
    scene(p + e.xyy).x - scene(p - e.xyy).x,
    scene(p + e.yxy).x - scene(p - e.yxy).x,
    scene(p + e.yyx).x - scene(p - e.yyx).x));
}

// A bar is long, so its main light runs overhead along the whole length and only
// the glossy highlight comes from one spot.
vec3 overhead(vec3 p) {
#ifdef BAR
  return normalize(vec3(p.x, light.y, 3.0) - p);
#else
  return normalize(light - p);
#endif
}

float shadow(vec3 from, float softness) {
  vec3 dir = overhead(from);
  float lit = 1.0;
  float t = 0.05;
  for (int i = 0; i < 28; i++) {
    float d = scene(from + dir * t).x;
    lit = min(lit, 0.5 + 0.5 * softness * d / t);
    if (lit < 0.0 || t > 2.6) break;
    t += clamp(d, 0.03, 0.25);
  }
  lit = max(lit, 0.0);
  return lit * lit * (3.0 - 2.0 * lit);
}

void main() {
#ifdef BAR
  vec3 eye = vec3(uv * extent, 6.0);
  vec3 ray = vec3(0.0, 0.0, -1.0);
#else
  vec3 eye = vec3(0.0, 0.0, 6.0);
  vec3 ray = normalize(vec3(uv * extent, 0.0) - eye);
#endif

  float t = 4.4;
  float nearest = 1e3;
  float nearestT = t;
  bool hit = false;
  for (int i = 0; i < 64; i++) {
    float d = scene(eye + ray * t).x;
    if (d < nearest) { nearest = d; nearestT = t; }
    if (d < 0.001) { hit = true; break; }
    t += d;
    if (t > 7.8) break;
  }

  vec3 ground = eye + ray * ((FLOOR - eye.z) / ray.z);
#ifdef BAR
  float edge = smoothstep(extent.y, extent.y * 0.4, abs(ground.y));
#else
  float edge = smoothstep(extent.y, 1.08, length(ground.xy));
#endif
  vec4 color = vec4(0.0, 0.0, 0.0, 0.26 * (1.0 - shadow(ground, 3.0)) * edge);

  // Grazing rays count for part of a pixel, which smooths the outline.
  float cover = hit ? 1.0 : clamp(1.0 - nearest / pixel, 0.0, 1.0);
  if (cover > 0.0) {
    vec3 p = eye + ray * nearestT;
    vec3 n = normal(p);
    vec3 l = overhead(p);
    vec3 spot = normalize(light - p);
    float base = mix(0.87, tone, scene(p).y);
    float diffuse = max(dot(n, l), 0.0);
    float gloss = max(dot(n, normalize(spot - ray)), 0.0);
#ifdef BAR
    float sheen = pow(max(dot(n, normalize(l - ray)), 0.0), 40.0) * 0.45;
#else
    float sheen = 0.0;
#endif
    float rim = pow(1.0 - max(dot(n, -ray), 0.0), 3.0);
    float self = mix(0.55, 1.0, shadow(p + n * 0.02, 10.0));
    float v = base * (0.5 + 0.62 * diffuse * self);
    v += (1.0 - base) * (0.55 * pow(gloss, 60.0) + 0.16 * pow(gloss, 9.0) + sheen) * self;
    v += rim * 0.07;
    color = mix(color, vec4(vec3(min(v, 1.0)), 1.0), cover);
  }
  gl_FragColor = color; // premultiplied: the shadow is black, so rgb is already 0
}
`;
