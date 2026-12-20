/**
 * Shared constants + GLSL chunks for the Cotton-Candy theme.
 * The SAME skyColor() function paints the sky dome, the clouds' atmospheric tint
 * and the water's horizon fog, which is what makes the ocean melt into the
 * horizon with zero visible seam.
 */

export const PALETTE = {
  brightBlue: '#51e2f5',
  blueGreen: '#9df9ef',
  creamYellow: '#edf756',
  pinkSand: '#ffa8b6',
  darkSand: '#a28089',
} as const;

/** Seconds between new concentric rings. */
export const RIPPLE_PERIOD = 6.0;
/** World-space size (units) of the ripple distortion texture window centred on the bot. */
export const RIPPLE_WINDOW = 28.0;

/** Palette as sRGB constants; LIN() converts to linear for lighting maths. */
export const PALETTE_GLSL = /* glsl */ `
#define LIN(c) pow(c, vec3(2.2))
const vec3 S_CYAN  = vec3(0.31765, 0.88627, 0.96078); // #51e2f5
const vec3 S_MINT  = vec3(0.61569, 0.97647, 0.93725); // #9df9ef
const vec3 S_CREAM = vec3(0.92941, 0.96863, 0.33725); // #edf756
const vec3 S_PINK  = vec3(1.00000, 0.65882, 0.71373); // #ffa8b6
const vec3 S_MAUVE = vec3(0.63529, 0.50196, 0.53725); // #a28089
`;

export const NOISE_GLSL = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm3(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}
`;

/** Pastel sky: pink left, mint-cyan zenith, warm cream-peach right horizon. d = normalised view direction. */
export const SKY_GLSL = /* glsl */ `
vec3 skyColor(vec3 d) {
  float e = clamp(d.y, 0.0, 1.0);
  float az = atan(d.x, -d.z + 0.0001);       // 0 = straight ahead, + = right
  float h = clamp(az / 0.62, -1.0, 1.0);

  vec3 pink  = LIN(S_PINK);
  vec3 mint  = LIN(S_MINT);
  vec3 cream = LIN(S_CREAM);
  vec3 cyan  = LIN(S_CYAN);
  vec3 white = vec3(1.0);
  vec3 creamSoft = mix(cream, white, 0.60);
  vec3 peach = mix(creamSoft, pink, 0.30);

  // Horizon band
  vec3 hzLeft   = mix(pink, white, 0.22);
  vec3 hzCenter = mix(mint, white, 0.50);
  float t = h * 0.5 + 0.5;
  vec3 hz = mix(hzLeft, hzCenter, smoothstep(0.08, 0.52, t));
  hz = mix(hz, peach, smoothstep(0.52, 0.98, t));

  // Upper sky: mint-cyan zenith with pink wash left and peach wash right
  vec3 up = mix(mint, mix(mint, cyan, 0.35), smoothstep(0.2, 0.9, e));
  up = mix(up, pink,  smoothstep(-0.05, -0.95, h) * 0.78 * (1.0 - 0.35 * e));
  up = mix(up, peach, smoothstep(0.35, 1.0, h) * 0.42 * (1.0 - 0.5 * e));

  vec3 col = mix(hz, up, smoothstep(0.0, 0.55, pow(e, 0.65)));

  // Soft sun-glow near the upper-right horizon
  vec3 sunDir = normalize(vec3(0.62, 0.20, -0.76));
  float s = max(dot(d, sunDir), 0.0);
  col = mix(col, creamSoft, pow(s, 12.0) * 0.32 + pow(s, 60.0) * 0.30);
  return col;
}
`;

/** Ripple + micro-wave height field. Needs uniforms uTime, uBot (declared here). */
export const RIPPLE_GLSL = /* glsl */ `
uniform float uTime;
uniform vec2 uBot;

const float RIPPLE_PERIOD = ${RIPPLE_PERIOD.toFixed(1)};
const float RIPPLE_SPEED = 0.62;

// Ambient FBM micro-waves that keep the whole surface alive
float microWaves(vec2 xz) {
  float t = uTime;
  float a = fbm3(xz * 0.85 + vec2(t * 0.055, t * 0.032));
  float b = fbm3(xz * 1.9 + vec2(-t * 0.04, t * 0.05) + 7.3);
  return (a - 0.44) * 0.9 + (b - 0.44) * 0.45;
}

// Up to 4 overlapping concentric rings, a new one born every RIPPLE_PERIOD seconds
float rippleHeight(vec2 xz) {
  float d = length(xz - uBot);
  float cycle = floor(uTime / RIPPLE_PERIOD);
  float h = 0.0;
  for (int k = 0; k < 4; k++) {
    float birth = (cycle - float(k)) * RIPPLE_PERIOD;
    if (birth < 0.0) continue;
    float age = uTime - birth;
    float fadeIn = smoothstep(0.0, 0.8, age);          // soft birth 0..0.8s
    float damp = exp(-0.26 * age);                     // exponential dissipation
    float radius = age * RIPPLE_SPEED + 0.15;          // steady outward expansion
    float sigma = 0.34 + 0.055 * age;                  // ring broadens as it travels
    float wl = 0.52 + 0.035 * age;                     // wavelength stretches too
    float x = d - radius;
    float env = exp(-0.5 * (x * x) / (sigma * sigma));
    float crest = cos(6.2831853 * x / wl);             // multi-crest: highlights + troughs
    float spread = inversesqrt(1.0 + 0.9 * d);         // energy spreads with radius
    h += fadeIn * damp * spread * env * crest;
  }
  float edge = 1.0 - smoothstep(8.0, 13.0, d);
  return h * 0.085 * edge;
}

float waterHeight(vec2 xz) {
  return rippleHeight(xz) + microWaves(xz) * 0.045;
}
`;

/** Vertex shader for any plane/sphere that needs uv + world position. */
export const PLANE_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
