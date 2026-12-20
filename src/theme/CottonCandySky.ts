import * as THREE from 'three';
import {
  NOISE_GLSL,
  PALETTE,
  PALETTE_GLSL,
  PLANE_VERT,
  SKY_GLSL,
} from './themeShared';

export interface CottonCandySkyOptions {
  botXZ?: [number, number];
  waterY?: number;
  /** Number of drifting bokeh motes. */
  bokehCount?: number;
}

export interface CottonCandySkyHandle {
  group: THREE.Group;
  update: (
    elapsedTime: number,
    camera: THREE.PerspectiveCamera,
    viewportHeight: number,
    viewportWidth: number,
    pixelRatio: number,
  ) => void;
  dispose: () => void;
}

/* ================================================================== */
/* Sky dome — lives IN the scene so the planar reflector can mirror it */
/* ================================================================== */

const DOME_FRAG = /* glsl */ `
${PALETTE_GLSL}
${NOISE_GLSL}
${SKY_GLSL}
varying vec3 vWorld;
void main() {
  vec3 d = normalize(vWorld - cameraPosition);
  vec3 col = skyColor(d);
  col += (hash21(gl_FragCoord.xy) - 0.5) / 255.0;   // dither to kill banding
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

/* ================================================================== */
/* Drifting cumulus clouds (procedural, billowy, semi-translucent)     */
/* ================================================================== */

const CLOUD_FRAG = /* glsl */ `
${PALETTE_GLSL}
${NOISE_GLSL}
${SKY_GLSL}
varying vec2 vUv;
varying vec3 vWorld;
uniform float uTime;
uniform float uSeed;
uniform float uOpacity;
uniform float uOpenScale;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  vec3 pink  = LIN(S_PINK);
  vec3 cream = LIN(S_CREAM);
  vec3 mauve = LIN(S_MAUVE);

  // Billowy shape: ellipse + two noise octaves, flattened underside
  float n1 = fbm3(p * vec2(2.1, 2.6) + uSeed * 11.3 + vec2(uTime * 0.010, 0.0));
  float n2 = fbm3(p * vec2(4.8, 5.6) - uSeed * 5.7 + vec2(-uTime * 0.018, uTime * 0.008));
  float ell = 1.0 - length((p + vec2(0.0, 0.16)) * vec2(0.95, 1.35));
  float dens = ell + (n1 - 0.44) * 1.05 + (n2 - 0.44) * 0.42;
  dens -= smoothstep(-0.25, -0.85, p.y) * 0.55;
  float a = smoothstep(0.03, 0.46, dens);
  float edge = 1.0 - smoothstep(0.78, 1.0, max(abs(p.x), abs(p.y)));

  // Lighting: sun upper-right, pink body, mauve underside, cream rim
  float light = clamp(0.46 + p.y * 0.5 + p.x * 0.16 + (n1 - 0.44) * 0.9 - dens * 0.18, 0.0, 1.0);
  vec3 under = mix(mauve, pink, 0.38);
  vec3 body = mix(under, mix(pink, vec3(1.0), 0.35), smoothstep(0.18, 0.58, light));
  vec3 top = mix(mix(cream, vec3(1.0), 0.62), pink, 0.12);
  vec3 col = mix(body, top, smoothstep(0.58, 0.95, light));
  float rim = smoothstep(0.02, 0.2, dens) * (1.0 - smoothstep(0.2, 0.42, dens)) * smoothstep(-0.2, 0.6, p.x + p.y);
  col = mix(col, top, rim * 0.55);

  // Atmospheric perspective: tint toward the sky behind it
  vec3 dir = normalize(vWorld - cameraPosition);
  col = mix(col, skyColor(dir), 0.16);

  // Keep the centre of the sky open behind the robot
  float tanX = vWorld.x / max(cameraPosition.z - vWorld.z, 1.0);
  float open = smoothstep(0.13 * uOpenScale, 0.36 * uOpenScale, abs(tanX));
  float wrapFade = 1.0 - smoothstep(0.85, 1.0, abs(tanX));

  gl_FragColor = vec4(col, a * edge * uOpacity * open * wrapFade * 0.92);
  #include <colorspace_fragment>
}
`;

interface CloudDef {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  speed: number;
  seed: number;
  opacity: number;
}

const CLOUDS: CloudDef[] = [
  // left frame
  { x: -30, y: 8.0, z: -38, w: 24, h: 12, speed: 0.30, seed: 1.3, opacity: 0.85 },
  { x: -18, y: 12.8, z: -44, w: 20, h: 9, speed: 0.22, seed: 4.1, opacity: 0.70 },
  { x: -38, y: 3.4, z: -36, w: 22, h: 8, speed: 0.35, seed: 7.7, opacity: 0.80 },
  { x: -10, y: 4.2, z: -54, w: 18, h: 6, speed: 0.18, seed: 9.2, opacity: 0.60 },
  { x: -46, y: 11.0, z: -48, w: 26, h: 10, speed: 0.26, seed: 12.6, opacity: 0.65 },
  // right frame
  { x: 28, y: 8.6, z: -40, w: 26, h: 12, speed: 0.28, seed: 2.9, opacity: 0.85 },
  { x: 16, y: 13.2, z: -46, w: 20, h: 9, speed: 0.20, seed: 5.5, opacity: 0.70 },
  { x: 38, y: 3.6, z: -37, w: 22, h: 8, speed: 0.33, seed: 8.4, opacity: 0.80 },
  { x: 22, y: 4.4, z: -52, w: 18, h: 6, speed: 0.17, seed: 10.8, opacity: 0.60 },
  { x: 44, y: 11.4, z: -50, w: 26, h: 10, speed: 0.24, seed: 14.1, opacity: 0.65 },
];

const wrap = (x: number, span: number) => {
  const period = span * 2;
  return ((((x + span) % period) + period) % period) - span;
};

/* ================================================================== */
/* Soft diagonal sunbeams (crepuscular rays) from behind upper-right   */
/* ================================================================== */

const BEAM_FRAG = /* glsl */ `
${PALETTE_GLSL}
${NOISE_GLSL}
varying vec2 vUv;
varying vec3 vWorld;
uniform float uTime;
uniform vec2 uOrigin;
uniform vec2 uSize;
uniform float uIntensity;

void main() {
  vec2 p = (vUv - uOrigin) * uSize;
  float r = length(p);
  vec2 dir = p / max(r, 0.001);

  // Angle measured from the beam axis (down-left) so noise never hits a seam
  vec2 A = normalize(vec2(-0.78, -0.62));
  vec2 B = vec2(-A.y, A.x);
  float ang = atan(dot(dir, B), dot(dir, A));

  float rayA = vnoise(vec2(ang * 8.0, uTime * 0.025));
  float rayB = vnoise(vec2(ang * 21.0 + 5.0, -uTime * 0.018));
  float rays = smoothstep(0.38, 0.92, rayA * 0.62 + rayB * 0.38);

  float cone = smoothstep(0.62, 0.97, dot(dir, A));
  float atten = exp(-r / 62.0) * smoothstep(4.0, 22.0, r);
  float horizonFade = smoothstep(0.6, 9.0, vWorld.y);

  float a = rays * cone * atten * horizonFade * uIntensity;
  vec3 col = mix(mix(LIN(S_CREAM), vec3(1.0), 0.62), LIN(S_PINK), 0.15);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}
`;

/* ================================================================== */
/* Sparse pastel bokeh drifting just above the water                    */
/* ================================================================== */

const BOKEH_VERT = /* glsl */ `
${PALETTE_GLSL}
attribute vec4 aSeed;          // x phase, y speed, z size, w colour pick
uniform float uTime;
uniform float uScale;          // pixels per world unit at distance 1
varying vec3 vColor;
varying float vAlpha;

void main() {
  float t = uTime * aSeed.y;
  vec3 p = position;
  p.x += sin(t + aSeed.x * 6.2831) * 0.9;
  p.y += sin(t * 0.7 + aSeed.x * 12.56) * 0.28;
  p.z += cos(t * 0.8 + aSeed.x * 6.2831) * 0.6;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(aSeed.z * uScale / max(-mv.z, 0.1), 120.0);

  float k = aSeed.w;
  vec3 c = LIN(S_CYAN);
  if (k > 0.25) c = LIN(S_MINT);
  if (k > 0.50) c = LIN(S_PINK);
  if (k > 0.75) c = mix(LIN(S_CREAM), vec3(1.0), 0.55);
  vColor = c;
  vAlpha = (0.5 + 0.5 * sin(t * 1.7 + aSeed.x * 9.0)) * 0.55;
}
`;

const BOKEH_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float disc = smoothstep(1.0, 0.85, d);
  float rim = smoothstep(0.55, 0.95, d) * smoothstep(1.0, 0.9, d) * 0.6;
  float a = (disc * 0.35 + rim) * vAlpha;
  gl_FragColor = vec4(vColor, a);
  #include <colorspace_fragment>
}
`;

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createCottonCandySky({
  botXZ = [0, 0],
  waterY = 0.0,
  bokehCount = 56,
}: CottonCandySkyOptions = {}): CottonCandySkyHandle {
  const group = new THREE.Group();
  const [bx, bz] = botXZ;

  // PastelLights
  const ambient = new THREE.AmbientLight('#fff4f4', 2.2);
  const hemi = new THREE.HemisphereLight(PALETTE.blueGreen, PALETTE.pinkSand, 0.9);
  const sunLight = new THREE.DirectionalLight('#fff6c8', 1.6);
  sunLight.position.set(10, 7, -12);
  group.add(ambient, hemi, sunLight);

  // SkyDome — lives IN the scene so the planar reflector can mirror it
  const domeGeo = new THREE.SphereGeometry(300, 32, 16);
  const domeMat = new THREE.ShaderMaterial({
    vertexShader: PLANE_VERT,
    fragmentShader: DOME_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
  });
  const domeMesh = new THREE.Mesh(domeGeo, domeMat);
  domeMesh.renderOrder = -1000;
  domeMesh.frustumCulled = false;
  group.add(domeMesh);

  // SunBeams — soft diagonal crepuscular rays from upper-right
  const beamGeo = new THREE.PlaneGeometry(120, 70);
  const beamMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOrigin: { value: new THREE.Vector2(0.88, 0.63) },
      uSize: { value: new THREE.Vector2(120, 70) },
      uIntensity: { value: 0.26 },
    },
    vertexShader: PLANE_VERT,
    fragmentShader: BEAM_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.set(0, 6, -48);
  beamMesh.renderOrder = -20;
  group.add(beamMesh);

  // DriftingClouds
  const timeU = { value: 0 };
  const openU = { value: 1 };
  const cloudGeo = new THREE.PlaneGeometry(1, 1);
  const cloudMats: THREE.ShaderMaterial[] = [];
  const cloudMeshes: THREE.Mesh[] = [];

  CLOUDS.forEach((c, i) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeU,
        uOpenScale: openU,
        uSeed: { value: c.seed },
        uOpacity: { value: c.opacity },
      },
      vertexShader: PLANE_VERT,
      fragmentShader: CLOUD_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    cloudMats.push(mat);
    const mesh = new THREE.Mesh(cloudGeo, mat);
    mesh.position.set(c.x, c.y, c.z);
    mesh.scale.set(c.w, c.h, 1);
    mesh.renderOrder = -10 + i;
    group.add(mesh);
    cloudMeshes.push(mesh);
  });

  // BotUnderGlow — cyan hover aura beneath the robot
  const underLight = new THREE.PointLight(PALETTE.brightBlue, 7, 7, 2);
  underLight.position.set(bx, waterY + 0.7, bz);
  group.add(underLight);

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const gCtx = glowCanvas.getContext('2d');
  if (gCtx) {
    const g = gCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.25, 'rgba(81,226,245,0.55)');
    g.addColorStop(1, 'rgba(81,226,245,0)');
    gCtx.fillStyle = g;
    gCtx.fillRect(0, 0, 128, 128);
  }
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  const glowSpriteMat = new THREE.SpriteMaterial({
    map: glowTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const glowSprite = new THREE.Sprite(glowSpriteMat);
  glowSprite.position.set(bx, waterY + 0.45, bz);
  glowSprite.scale.set(3.4, 1.5, 1);
  group.add(glowSprite);

  // Bokeh — sparse pastel motes drifting just above the water
  const rand = mulberry32(1337);
  const positions = new Float32Array(bokehCount * 3);
  const seeds = new Float32Array(bokehCount * 4);
  for (let i = 0; i < bokehCount; i++) {
    const z = -30 + rand() * 35;
    const spread = 6 + (8 - z) * 0.45;
    positions[i * 3] = (rand() * 2 - 1) * spread;
    positions[i * 3 + 1] = waterY + 0.15 + rand() * 2.3;
    positions[i * 3 + 2] = z;
    seeds[i * 4] = rand();
    seeds[i * 4 + 1] = 0.25 + rand() * 0.35;
    seeds[i * 4 + 2] = 0.18 + rand() * 0.34;
    seeds[i * 4 + 3] = rand();
  }
  const bokehGeo = new THREE.BufferGeometry();
  bokehGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  bokehGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  const bokehMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: { value: 600 } },
    vertexShader: BOKEH_VERT,
    fragmentShader: BOKEH_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const bokehPoints = new THREE.Points(bokehGeo, bokehMat);
  bokehPoints.frustumCulled = false;
  bokehPoints.renderOrder = 6;
  group.add(bokehPoints);

  const update = (
    elapsedTime: number,
    camera: THREE.PerspectiveCamera,
    viewportHeight: number,
    viewportWidth: number,
    pixelRatio: number,
  ) => {
    timeU.value = elapsedTime;
    beamMat.uniforms.uTime.value = elapsedTime;
    const aspect = viewportWidth / Math.max(viewportHeight, 1);
    openU.value = THREE.MathUtils.clamp(aspect / 1.7, 0.35, 1.0);

    CLOUDS.forEach((c, i) => {
      cloudMeshes[i].position.x = wrap(c.x + elapsedTime * c.speed, 8 - c.z);
    });

    underLight.intensity = 7 + 1.3 * Math.sin(elapsedTime * 1.6);

    bokehMat.uniforms.uTime.value = elapsedTime;
    const fov = camera.fov ?? 38;
    bokehMat.uniforms.uScale.value =
      (viewportHeight * pixelRatio) / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
  };

  const dispose = () => {
    domeGeo.dispose();
    domeMat.dispose();
    beamGeo.dispose();
    beamMat.dispose();
    cloudGeo.dispose();
    cloudMats.forEach((m) => m.dispose());
    glowTex.dispose();
    glowSpriteMat.dispose();
    bokehGeo.dispose();
    bokehMat.dispose();
  };

  return { group, update, dispose };
}
