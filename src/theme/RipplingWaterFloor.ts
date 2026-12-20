import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import {
  NOISE_GLSL,
  PALETTE_GLSL,
  PLANE_VERT,
  RIPPLE_GLSL,
  RIPPLE_WINDOW,
  SKY_GLSL,
} from './themeShared';

export interface RipplingWaterFloorOptions {
  /** (x, z) centre of the robot; rings are emitted from here every 6 s. */
  botXZ?: [number, number];
  /** World Y of the water surface. */
  waterY?: number;
  /** Plane size in world units (large so the far edge is lost in fog). */
  size?: number;
  /** Planar reflection render-target resolution. 512 keeps 60fps on most GPUs. */
  reflectorResolution?: number;
  /** How strongly the reflection shows (multiplies the mirrored image). */
  reflectionStrength?: number;
  /** Strength of ripple wobble inside the reflection. */
  reflectionDistortion?: number;
}

export interface RipplingWaterFloorHandle {
  group: THREE.Group;
  update: (renderer: THREE.WebGLRenderer, elapsedTime: number) => void;
  dispose: () => void;
}

/* ------------------------------------------------------------------ */
/* Ripple "distortion map": a small half-float render target holding    */
/* the live height field around the bot. The planar reflector samples   */
/* it so the robot's mirror image wobbles cleanly with every ring.      */
/* ------------------------------------------------------------------ */

const RT_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const RT_FRAG = /* glsl */ `
${NOISE_GLSL}
${RIPPLE_GLSL}
varying vec2 vUv;
void main() {
  vec2 xz = (vUv - 0.5) * ${RIPPLE_WINDOW.toFixed(1)} + uBot;
  float h = waterHeight(xz);
  float edge = 1.0 - smoothstep(0.38, 0.5, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)));
  gl_FragColor = vec4(h * edge * 9.0, 0.0, 0.0, 1.0);
}
`;

/* ------------------------------------------------------------------ */
/* Custom Reflector shader sampling the live rippleRT height field      */
/* so EVE, sky dome, clouds and bokeh wobble with every concentric ring */
/* ------------------------------------------------------------------ */

const REFLECTOR_SHADER = {
  name: 'CottonCandyPlanarReflectorShader',
  uniforms: {
    color: { value: null as THREE.Color | null },
    tDiffuse: { value: null as THREE.Texture | null },
    textureMatrix: { value: null as THREE.Matrix4 | null },
    tRipple: { value: null as THREE.Texture | null },
    uDistortion: { value: 0.2 },
    uStrength: { value: 0.9 },
    uBot: { value: new THREE.Vector2(0, 0) },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vReflUv;
    varying vec2 vUv;
    varying vec3 vWorld;
    void main() {
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorld = wp.xyz;
      vReflUv = textureMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform sampler2D tRipple;
    uniform float uDistortion;
    uniform float uStrength;
    varying vec4 vReflUv;
    varying vec2 vUv;
    varying vec3 vWorld;

    void main() {
      // Sample live ripple height gradient around this world point
      float texel = 1.0 / 512.0;
      vec2 rUv = clamp(vUv, 0.0, 1.0);
      float hL = texture2D(tRipple, rUv - vec2(texel, 0.0)).r;
      float hR = texture2D(tRipple, rUv + vec2(texel, 0.0)).r;
      float hD = texture2D(tRipple, rUv - vec2(0.0, texel)).r;
      float hU = texture2D(tRipple, rUv + vec2(0.0, texel)).r;
      vec2 grad = vec2(hR - hL, hU - hD);

      // Inside ripple window fade out smoothly near edges
      float inWindow = 1.0 - smoothstep(0.42, 0.5, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)));
      vec4 distUv = vReflUv;
      distUv.xy += grad * uDistortion * 0.42 * inWindow * max(vReflUv.w, 1.0);

      vec4 refl = texture2DProj(tDiffuse, distUv);
      vec3 baseTint = pow(color, vec3(2.2));
      vec3 mixed = mix(baseTint, refl.rgb * uStrength + baseTint * 0.14, 0.88);
      gl_FragColor = vec4(mixed, 1.0);
      #include <colorspace_fragment>
    }
  `,
};

/* ------------------------------------------------------------------ */
/* Surface overlay: ripple crests/troughs, sky tint on slopes, sun      */
/* glints, cyan hover pool, foreground caustics and horizon fog.        */
/* ------------------------------------------------------------------ */

const OVERLAY_FRAG = /* glsl */ `
${PALETTE_GLSL}
${NOISE_GLSL}
${SKY_GLSL}
${RIPPLE_GLSL}

varying vec2 vUv;
varying vec3 vWorld;

vec4 over(vec4 dst, vec3 c, float a) {
  float oa = a + dst.a * (1.0 - a);
  vec3 oc = (c * a + dst.rgb * dst.a * (1.0 - a)) / max(oa, 0.0001);
  return vec4(oc, oa);
}

// Tileable water caustics
float caustics(vec2 uv, float time) {
  const float TAU = 6.28318530718;
  const float inten = 0.005;
  vec2 p = mod(uv * TAU, TAU) - 250.0;
  vec2 i = p;
  float c = 1.0;
  for (int n = 0; n < 4; n++) {
    float t = time * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.0);
}

void main() {
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec2 xz = vWorld.xz;

  // Surface slope from the height field (finite differences)
  float eps = 0.04;
  float h0 = waterHeight(xz);
  vec2 g = vec2(waterHeight(xz + vec2(eps, 0.0)) - h0,
                waterHeight(xz + vec2(0.0, eps)) - h0) / eps;
  float detail = 1.0 - smoothstep(22.0, 70.0, dist);
  g *= detail;
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));

  vec3 L = normalize(vec3(0.62, 0.20, -0.76));   // sun, upper right behind the scene
  vec3 R = reflect(-V, N);
  float lit = -(g.x * L.x + g.y * L.z);          // slope facing the sun (+) or away (-)
  float crest = smoothstep(0.02, 0.30, lit);
  float trough = smoothstep(0.02, 0.30, -lit);
  float rd = max(dot(R, L), 0.0);
  float spec = pow(rd, 90.0);
  float sheen = pow(rd, 14.0);

  vec3 cyan  = LIN(S_CYAN);
  vec3 mint  = LIN(S_MINT);
  vec3 cream = LIN(S_CREAM);
  vec3 pink  = LIN(S_PINK);
  vec3 mauve = LIN(S_MAUVE);
  vec3 creamSoft = mix(cream, vec3(1.0), 0.60);

  vec4 col = vec4(0.0);

  // 1) Foreground caustics (mint -> cyan)
  float nearMask = (1.0 - smoothstep(8.0, 24.0, dist)) * smoothstep(-5.0, 2.5, vWorld.z);
  float c = clamp(caustics(xz * 0.16 + g * 0.25, uTime * 0.55), 0.0, 1.0);
  col = over(col, mix(mint, cyan, c * 0.7), c * 0.36 * nearMask);

  // 2) Ripple troughs: muted mauve depth
  col = over(col, mix(mauve, pink, 0.30), trough * 0.34 * detail);

  // 3) Ripple crests: bright cyan-white with a warm sheen toward the sun
  vec3 crestCol = mix(mix(cyan, vec3(1.0), 0.5), creamSoft, sheen * 0.5);
  col = over(col, crestCol, crest * 0.50 * detail + sheen * 0.16 * detail);

  // 4) Sun glints
  col = over(col, creamSoft, spec * 0.85);

  // 5) Cyan hover pool directly beneath the bot
  float dB = length(xz - uBot);
  float pool = exp(-dB * dB / 2.6);
  float pulse = 0.78 + 0.22 * sin(uTime * 1.6);
  col = over(col, mix(cyan, vec3(1.0), 0.25), pool * 0.46 * pulse);
  col = over(col, vec3(1.0), pool * crest * 0.28);

  // 6) Horizon fog — same skyColor() as the dome, so the far edge has no seam
  float fogAmt = pow(smoothstep(12.0, 105.0, dist), 1.1);
  vec3 hz = skyColor(normalize(vec3(-V.x, 0.0, -V.z)));
  col = over(col, hz, fogAmt);

  gl_FragColor = col;
  #include <colorspace_fragment>
}
`;

export function createRipplingWaterFloor({
  botXZ = [0, 0],
  waterY = 0.0,
  size = 400,
  reflectorResolution = 512,
  reflectionStrength = 0.9,
  reflectionDistortion = 0.2,
}: RipplingWaterFloorOptions = {}): RipplingWaterFloorHandle {
  const [bx, bz] = botXZ;
  const group = new THREE.Group();

  const shared = {
    uTime: { value: 0 },
    uBot: { value: new THREE.Vector2(bx, bz) },
  };

  // Plane whose UVs map onto the ripple window centred on the bot
  const geometry = new THREE.PlaneGeometry(size, size, 1, 1);
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const worldX = pos.getX(i);
    const worldZ = -pos.getY(i); // plane is rotated -90deg about X
    uv.setXY(i, (worldX - bx) / RIPPLE_WINDOW + 0.5, (worldZ - bz) / RIPPLE_WINDOW + 0.5);
  }
  uv.needsUpdate = true;

  // Ripple distortion render target + its tiny scene
  const rippleRT = new THREE.WebGLRenderTarget(512, 512, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    generateMipmaps: false,
  });

  const rtScene = new THREE.Scene();
  const rtQuadGeo = new THREE.PlaneGeometry(2, 2);
  const rtMat = new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uBot: shared.uBot },
    vertexShader: RT_VERT,
    fragmentShader: RT_FRAG,
    depthTest: false,
    depthWrite: false,
  });
  const rtQuad = new THREE.Mesh(rtQuadGeo, rtMat);
  rtQuad.frustumCulled = false;
  rtScene.add(rtQuad);
  const rtCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // Real-time planar reflection of robot, sky dome, clouds and bokeh with ripple wobble
  const reflector = new Reflector(geometry, {
    clipBias: 0.004,
    textureWidth: reflectorResolution,
    textureHeight: reflectorResolution,
    color: 0xdff8f8,
    multisample: 0,
    shader: REFLECTOR_SHADER,
  });
  reflector.position.set(0, waterY, 0);
  reflector.rotation.x = -Math.PI / 2;
  const reflMat = reflector.material as THREE.ShaderMaterial;
  reflMat.uniforms.tRipple.value = rippleRT.texture;
  reflMat.uniforms.uDistortion.value = reflectionDistortion;
  reflMat.uniforms.uStrength.value = reflectionStrength;
  reflMat.uniforms.uBot.value = shared.uBot.value;
  group.add(reflector);

  // Ripples, caustics, glints, hover pool and horizon fog
  const overlayMat = new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uBot: shared.uBot },
    vertexShader: PLANE_VERT,
    fragmentShader: OVERLAY_FRAG,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const overlayMesh = new THREE.Mesh(geometry, overlayMat);
  overlayMesh.position.set(0, waterY + 0.01, 0);
  overlayMesh.rotation.x = -Math.PI / 2;
  overlayMesh.renderOrder = 5;
  group.add(overlayMesh);

  const update = (renderer: THREE.WebGLRenderer, elapsedTime: number) => {
    shared.uTime.value = elapsedTime;
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(rippleRT);
    renderer.render(rtScene, rtCamera);
    renderer.setRenderTarget(prev);
  };

  const dispose = () => {
    geometry.dispose();
    reflMat.dispose();
    reflector.getRenderTarget().dispose();
    overlayMat.dispose();
    rippleRT.dispose();
    rtQuadGeo.dispose();
    rtMat.dispose();
  };

  return { group, update, dispose };
}
