import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

export interface RipplingWaterFloorOptions {
  /** World [x, z] position directly beneath the floating 3D robot */
  botXZ?: [number, number];
  /** Vertical height of the water surface (place just below the robot) */
  waterY?: number;
}

export interface RipplingWaterFloorHandle {
  group: THREE.Group;
  update: (delta: number) => void;
  dispose: () => void;
}

const reflectorWaterShader = {
  name: 'CottonCandyReflectorShader',
  uniforms: {
    color: { value: null as THREE.Color | null },
    tDiffuse: { value: null as THREE.Texture | null },
    textureMatrix: { value: null as THREE.Matrix4 | null },
    uTime: { value: 0 },
    uBotPos: { value: new THREE.Vector2(0, 0) },
    uColorMint: { value: new THREE.Color('#9df9ef') },
    uColorPink: { value: new THREE.Color('#ffa8B6') },
    uColorBlue: { value: new THREE.Color('#51e2f5') },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vWorldPos;

    void main() {
      vec4 worldPosition = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPosition.xyz;
      vUv = textureMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * viewMatrix * worldPosition;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uBotPos;
    uniform vec3 uColorMint;
    uniform vec3 uColorPink;
    uniform vec3 uColorBlue;

    varying vec4 vUv;
    varying vec3 vWorldPos;

    void main() {
      vec2 pos = vWorldPos.xz;
      float distFromBot = length(pos - uBotPos);

      // Gentle UV distortion synced with the 6.0s concentric ripples so the robot's reflection shimmers
      float rippleDisp = 0.0;
      float speed = 1.15;
      for (int i = 0; i < 3; i++) {
        float age = mod(uTime + float(i) * 6.0, 18.0);
        float radius = age * speed;
        float bandWidth = 0.65 + age * 0.05;
        float d = distFromBot - radius;
        float env = exp(-(d * d) / (2.0 * bandWidth * bandWidth));
        float strength = smoothstep(0.0, 0.8, age) * exp(-age * 0.22) * smoothstep(18.0, 14.0, age);
        rippleDisp += sin(d * 6.2) * env * strength;
      }

      vec2 radialDir = distFromBot > 0.001 ? (pos - uBotPos) / distFromBot : vec2(0.0, 1.0);
      float micro = sin(pos.x * 1.4 + uTime * 0.6) * cos(pos.y * 1.4 - uTime * 0.45) * 0.003;
      vec4 distUv = vUv;
      float distortAmp = (rippleDisp * 0.028 + micro) * max(vUv.w, 1.0);
      distUv.xy += radialDir * distortAmp;

      vec4 refl = texture2DProj(tDiffuse, distUv);

      // Blend reflection softly using refl.a so transparent sky never renders dark/black
      float horizMix = smoothstep(-14.0, 14.0, pos.x);
      vec3 skyWaterBase = mix(uColorMint, uColorPink, horizMix);
      skyWaterBase = mix(color, skyWaterBase, 0.36);

      // Smooth soft reflection presence (brighter near robot center, soft pastel wash outward)
      float reflFade = (1.0 - smoothstep(4.0, 18.0, distFromBot)) * refl.a;
      vec3 waterCol = mix(skyWaterBase, refl.rgb * 1.06, clamp(reflFade * 0.68, 0.0, 0.70));

      // Subtle bright blue fresnel sheen on ripples
      waterCol += uColorBlue * max(rippleDisp, 0.0) * 0.14;

      // Seamless horizon radial fade into the cotton-candy sky background
      float horizonFade = 1.0 - smoothstep(11.0, 32.0, distFromBot);
      float alpha = clamp((0.32 + reflFade * 0.45) * horizonFade, 0.0, 0.85);

      gl_FragColor = vec4(waterCol, alpha);
    }
  `,
};

const rippleVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const rippleFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec2 uBotPos;
  uniform vec3 uColorBlue;
  uniform vec3 uColorMint;
  uniform vec3 uColorPink;
  uniform vec3 uColorYellow;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p = p * 2.05 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 pos = vWorldPos.xz;
    float distFromBot = length(pos - uBotPos);

    // 1. Ambient gentle flowing micro-waves
    float wave1 = fbm(pos * 0.45 + vec2(uTime * 0.14, uTime * 0.09));
    float wave2 = fbm(pos * 0.85 - vec2(uTime * 0.10, -uTime * 0.12));
    float ambientFlow = (wave1 + wave2) * 0.5;

    // 2. Exact 6.0-second concentric circular ripples expanding naturally from the bot
    // 3 overlapping slots * 6.0s interval = 18.0s smooth lifetime
    float rippleHighlight = 0.0;
    float rippleShadow = 0.0;
    float speed = 1.15;

    for (int i = 0; i < 3; i++) {
      float age = mod(uTime + float(i) * 6.0, 18.0);
      float currentRadius = age * speed;

      // Soft envelope around the expanding ring crest (broadens slightly over time)
      float bandWidth = 0.55 + age * 0.05;
      float d = distFromBot - currentRadius;
      float envelope = exp(-(d * d) / (2.0 * bandWidth * bandWidth));

      // Smooth birth fade-in (0..0.8s) and natural exponential damping
      float fadeIn = smoothstep(0.0, 0.8, age);
      float fadeOut = exp(-age * 0.22) * smoothstep(18.0, 14.0, age);
      float strength = fadeIn * fadeOut;

      // Multi-crest natural water ring profile
      float crest = cos(d * 6.5) * envelope * strength;
      rippleHighlight += max(crest, 0.0);
      rippleShadow += max(-crest, 0.0);
    }

    // 3. Cotton-candy pastel reflection tint across the water
    float horizMix = smoothstep(-14.0, 14.0, pos.x);
    vec3 pastelTint = mix(uColorMint, uColorPink, horizMix);
    pastelTint = mix(pastelTint, uColorYellow, smoothstep(8.0, -4.0, pos.y) * 0.24);
    pastelTint = mix(pastelTint, uColorBlue, ambientFlow * 0.30);

    // Subtle shimmering caustics near the foreground
    float caustic = smoothstep(0.58, 0.88, ambientFlow) * 0.28;

    vec3 finalColor = pastelTint;
    finalColor += vec3(1.0) * (rippleHighlight * 0.62 + caustic);
    finalColor -= vec3(0.12, 0.10, 0.15) * (rippleShadow * 0.20);

    // Seamless horizon fade
    float horizonFade = 1.0 - smoothstep(10.0, 34.0, distFromBot);
    float alpha = clamp((0.24 + rippleHighlight * 0.44 + caustic * 0.32) * horizonFade, 0.0, 0.82);

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

export function createRipplingWaterFloor({
  botXZ = [0, 0],
  waterY = 0.0,
}: RipplingWaterFloorOptions = {}): RipplingWaterFloorHandle {
  const group = new THREE.Group();
  group.position.set(0, waterY, 0);

  // Layer 1: Real-time reflective water surface with seamless horizon radial fade
  const reflGeo = new THREE.PlaneGeometry(80, 80);
  const reflector = new Reflector(reflGeo, {
    clipBias: 0.004,
    textureWidth: 512,
    textureHeight: 512,
    color: 0xe8f7f9,
    multisample: 0,
    shader: reflectorWaterShader,
  });
  reflector.rotation.x = -Math.PI / 2;
  const reflMat = reflector.material as THREE.ShaderMaterial;
  reflMat.transparent = true;
  reflMat.depthWrite = false;
  reflMat.uniforms.uBotPos.value = new THREE.Vector2(botXZ[0], botXZ[1]);
  reflMat.uniforms.uColorMint.value = new THREE.Color('#9df9ef');
  reflMat.uniforms.uColorPink.value = new THREE.Color('#ffa8B6');
  reflMat.uniforms.uColorBlue.value = new THREE.Color('#51e2f5');
  group.add(reflector);

  // Soft pastel contact glow ring right underneath floating EVE
  const underGlowGeo = new THREE.CircleGeometry(1.75, 48);
  const underGlowCanvas = document.createElement('canvas');
  underGlowCanvas.width = 128;
  underGlowCanvas.height = 128;
  const gCtx = underGlowCanvas.getContext('2d');
  if (gCtx) {
    const grad = gCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(81, 226, 245, 0.34)');
    grad.addColorStop(0.5, 'rgba(157, 249, 239, 0.16)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    gCtx.fillStyle = grad;
    gCtx.fillRect(0, 0, 128, 128);
  }
  const underGlowTex = new THREE.CanvasTexture(underGlowCanvas);
  const underGlowMat = new THREE.MeshBasicMaterial({
    map: underGlowTex,
    transparent: true,
    depthWrite: false,
  });
  const underGlow = new THREE.Mesh(underGlowGeo, underGlowMat);
  underGlow.rotation.x = -Math.PI / 2;
  underGlow.position.set(botXZ[0], 0.01, botXZ[1]);
  group.add(underGlow);

  // Layer 2: 6-second concentric circular ripples + ambient flow + caustics
  const rippleGeo = new THREE.PlaneGeometry(80, 80, 1, 1);
  const rippleMat = new THREE.ShaderMaterial({
    vertexShader: rippleVertexShader,
    fragmentShader: rippleFragmentShader,
    uniforms: {
      uTime: { value: 0 },
      uBotPos: { value: new THREE.Vector2(botXZ[0], botXZ[1]) },
      uColorBlue: { value: new THREE.Color('#51e2f5') },
      uColorMint: { value: new THREE.Color('#9df9ef') },
      uColorPink: { value: new THREE.Color('#ffa8B6') },
      uColorYellow: { value: new THREE.Color('#edf756') },
    },
    transparent: true,
    depthWrite: false,
  });
  const rippleMesh = new THREE.Mesh(rippleGeo, rippleMat);
  rippleMesh.rotation.x = -Math.PI / 2;
  rippleMesh.position.y = 0.02;
  group.add(rippleMesh);

  const update = (delta: number) => {
    const dt = Math.min(delta, 0.05);
    reflMat.uniforms.uTime.value += dt;
    rippleMat.uniforms.uTime.value += dt;
  };

  const dispose = () => {
    reflGeo.dispose();
    reflMat.dispose();
    reflector.getRenderTarget().dispose();
    underGlowGeo.dispose();
    underGlowMat.dispose();
    underGlowTex.dispose();
    rippleGeo.dispose();
    rippleMat.dispose();
  };

  return { group, update, dispose };
}
