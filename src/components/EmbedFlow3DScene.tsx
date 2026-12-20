import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { InteractiveWaterRipple } from './InteractiveWaterRipple';
import type { FeatureScreenAnchor } from './LandingShowcase';

interface EmbedFlow3DSceneProps {
  /** 0..1 continuous scroll progress through the showcase */
  scrollProgress: number;
  /** True when the login/register frosted popup is open */
  authMode?: boolean;
  /** Optional shared ref updated per frame with 2D screen coordinates of the 4 feature nodes */
  featureAnchorsRef?: React.MutableRefObject<FeatureScreenAnchor[]>;
}

const PALETTE = {
  brightBlue: '#51e2f5',
  blueGreen: '#9df9ef',
  dustyWhite: '#edf756',
  pinkSand: '#ffa8B6',
  darkSand: '#a28089',
  inkDark: '#161925',
  inkMuted: '#525866',
} as const;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Feature 1 (Connect Website): Glowing 3D Infinity Loop in Bright Blue & Blue Green */
function createConnectInfinityNode(): { group: THREE.Group; comet: THREE.Mesh; curve: THREE.CatmullRomCurve3 } {
  const group = new THREE.Group();
  const pts: THREE.Vector3[] = [];
  const count = 64;
  for (let i = 0; i <= count; i++) {
    const t = (i / count) * Math.PI * 2;
    const scale = 0.85;
    const denom = 1 + Math.sin(t) * Math.sin(t);
    pts.push(new THREE.Vector3((scale * Math.cos(t)) / denom, (scale * Math.sin(t) * Math.cos(t)) / denom, Math.sin(t) * 0.14));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);

  const haloDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 36),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.82, side: THREE.DoubleSide }),
  );
  haloDisc.position.z = -0.2;
  group.add(haloDisc);

  const ringBorder = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.036, 16, 48),
    new THREE.MeshBasicMaterial({ color: PALETTE.brightBlue }),
  );
  ringBorder.position.z = -0.18;
  group.add(ringBorder);

  const loop = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 80, 0.08, 12, true),
    new THREE.MeshPhysicalMaterial({
      color: PALETTE.inkDark,
      emissive: PALETTE.brightBlue,
      emissiveIntensity: 0.65,
      roughness: 0.14,
      metalness: 0.25,
      clearcoat: 1,
    }),
  );
  group.add(loop);

  const comet = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 16, 16),
    new THREE.MeshBasicMaterial({ color: PALETTE.pinkSand }),
  );
  group.add(comet);

  return { group, comet, curve };
}

/** Feature 2 (Knowledge Base): Network Hub in Pink Sand, Blue Green & Charcoal */
function createKnowledgeHubNode(): { group: THREE.Group; globe: THREE.Mesh } {
  const group = new THREE.Group();

  const back = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 36),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.84, side: THREE.DoubleSide }),
  );
  back.position.z = -0.22;
  group.add(back);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.036, 16, 48),
    new THREE.MeshBasicMaterial({ color: PALETTE.pinkSand }),
  );
  rim.position.z = -0.2;
  group.add(rim);

  const nodeMat = new THREE.MeshPhysicalMaterial({
    color: PALETTE.inkDark,
    emissive: PALETTE.blueGreen,
    emissiveIntensity: 0.4,
    roughness: 0.18,
    clearcoat: 0.9,
  });

  const hub = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.3, 0.14), nodeMat);
  hub.position.set(0, -0.02, 0.04);
  group.add(hub);

  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 10),
    new THREE.MeshBasicMaterial({ color: PALETTE.darkSand, wireframe: true }),
  );
  globe.position.set(0.46, 0.44, 0.06);
  group.add(globe);

  const laptop = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.06), nodeMat);
  laptop.position.set(-0.46, 0.44, 0.06);
  group.add(laptop);

  const db = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.38, 18), nodeMat);
  db.position.set(-0.46, -0.44, 0.06);
  group.add(db);

  const mon = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.06), nodeMat);
  mon.position.set(0.46, -0.42, 0.06);
  group.add(mon);

  const spokes: Array<[number, number]> = [
    [-0.46, 0.44],
    [0.46, 0.44],
    [-0.46, -0.44],
    [0.46, -0.42],
  ];
  for (const [tx, ty] of spokes) {
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0.04),
      new THREE.Vector3(tx, ty, 0.04),
    ]);
    group.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: PALETTE.pinkSand })));
  }

  return { group, globe };
}

/** Feature 3 (3D Bot Studio): Cute Glossy Porcelain Waving Bot Node */
function createWavingStudioBotNode(): { group: THREE.Group; waveArm: THREE.Group } {
  const group = new THREE.Group();

  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.14,
    metalness: 0.06,
    clearcoat: 1,
  });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: PALETTE.brightBlue,
    emissive: PALETTE.brightBlue,
    emissiveIntensity: 0.85,
    roughness: 0.15,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: PALETTE.inkDark,
    roughness: 0.08,
    clearcoat: 1,
  });

  const back = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 36),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.84, side: THREE.DoubleSide }),
  );
  back.position.z = -0.22;
  group.add(back);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.036, 16, 48),
    new THREE.MeshBasicMaterial({ color: PALETTE.dustyWhite }),
  );
  rim.position.z = -0.2;
  group.add(rim);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 24), whiteMat);
  body.position.set(0, -0.34, 0);
  group.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 28, 24), whiteMat);
  head.scale.set(1.15, 0.88, 0.88);
  head.position.set(0, 0.26, 0);
  group.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.18), visorMat);
  visor.position.set(0, 0.26, 0.36);
  group.add(visor);

  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 16), cyanMat);
    eye.position.set(s * 0.2, 0.26, 0.46);
    group.add(eye);
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 20), new THREE.MeshBasicMaterial({ color: PALETTE.pinkSand }));
    ear.rotation.z = Math.PI / 2;
    ear.position.set(s * 0.6, 0.26, 0);
    group.add(ear);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 8), whiteMat);
    ant.position.set(s * 0.56, 0.56, 0);
    group.add(ant);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), cyanMat);
    tip.position.set(s * 0.56, 0.72, 0);
    group.add(tip);
  }

  const waveArm = new THREE.Group();
  waveArm.position.set(-0.34, -0.22, 0.05);
  const wUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.3, 10, 14), whiteMat);
  wUpper.position.set(-0.18, 0.18, 0);
  wUpper.rotation.z = 0.7;
  waveArm.add(wUpper);
  const wHand = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 14), new THREE.MeshBasicMaterial({ color: PALETTE.blueGreen }));
  wHand.position.set(-0.34, 0.38, 0);
  waveArm.add(wHand);
  group.add(waveArm);

  const rArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 10, 14), whiteMat);
  rArm.position.set(0.42, -0.36, 0.05);
  rArm.rotation.z = -0.35;
  group.add(rArm);

  return { group, waveArm };
}

/** Feature 4 (One-Line Embed): Crisp `< / >` node on frosted white disc */
function createEmbedNode(): { group: THREE.Group; bolt: THREE.Group } {
  const group = new THREE.Group();

  const back = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 36),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.86, side: THREE.DoubleSide }),
  );
  back.position.z = -0.22;
  group.add(back);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.036, 16, 48),
    new THREE.MeshBasicMaterial({ color: PALETTE.darkSand }),
  );
  rim.position.z = -0.2;
  group.add(rim);

  const bracketMat = new THREE.MeshStandardMaterial({
    color: PALETTE.inkDark,
    roughness: 0.22,
  });

  const bolt = new THREE.Group();
  const leftTop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.075), bracketMat);
  leftTop.position.set(-0.46, 0.14, 0.06);
  leftTop.rotation.z = 0.65;
  bolt.add(leftTop);

  const leftBot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.075), bracketMat);
  leftBot.position.set(-0.46, -0.14, 0.06);
  leftBot.rotation.z = -0.65;
  bolt.add(leftBot);

  const rightTop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.075), bracketMat);
  rightTop.position.set(0.46, 0.14, 0.06);
  rightTop.rotation.z = -0.65;
  bolt.add(rightTop);

  const rightBot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.075), bracketMat);
  rightBot.position.set(0.46, -0.14, 0.06);
  rightBot.rotation.z = 0.65;
  bolt.add(rightBot);

  const slash = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.08, 0.08),
    new THREE.MeshBasicMaterial({ color: PALETTE.brightBlue }),
  );
  slash.position.set(0, 0, 0.08);
  slash.rotation.z = 1.2;
  bolt.add(slash);

  group.add(bolt);
  return { group, bolt };
}

export function EmbedFlow3DScene({
  scrollProgress,
  authMode = false,
  featureAnchorsRef,
}: EmbedFlow3DSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const flashOverlayRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(scrollProgress);
  const authModeRef = useRef(authMode);
  const anchorsRef = useRef(featureAnchorsRef);

  progressRef.current = scrollProgress;
  authModeRef.current = authMode;
  anchorsRef.current = featureAnchorsRef;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    // Transparent scene so the Cotton-Candy Pastel Sky & clouds shine seamlessly behind EVE
    scene.background = null;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 140);
    // Start FAR & WIDE on Hero; camera dollies NEAR as scrolling begins
    camera.position.set(0, 4.4, 17.6);

    // Clean airy studio lighting for EVE & feature nodes over the Interactive WebGL2 Water Ripple background
    scene.add(new THREE.HemisphereLight('#ffffff', '#ffa8B6', 1.55));
    const keyLight = new THREE.DirectionalLight('#ffffff', 2.05);
    keyLight.position.set(6, 12, 10);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(PALETTE.brightBlue, 1.45);
    rimLight.position.set(-10, 7, -8);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(PALETTE.blueGreen, 0.95);
    fillLight.position.set(-6, 4, 12);
    scene.add(fillLight);

    // Delicate horizon-locked perspective water tiles — mathematically clamped to the ocean surface below horizonY
    // so tiles lie in the exact same perspective angle as the water and NEVER cross up into the sky or clouds.
    const drawingSize = new THREE.Vector2();
    renderer.getDrawingBufferSize(drawingSize);
    const gridBaseGeo = new THREE.PlaneGeometry(2, 2);
    const gridBaseMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color('#7f90c6') },
        uResolution: { value: drawingSize.clone() },
        uImageAspect: { value: 1344 / 756 },
        uHorizonY: { value: 0.63 },
        uTileSize: { value: 0.62 },
        uCameraHeight: { value: 0.24 },
        uPanX: { value: 0.0 },
        uPanZ: { value: 0.0 },
        uOpacity: { value: 0.28 },
      },
      vertexShader: /* glsl */ `
        void main() {
          // Fullscreen clip-space quad (bypasses camera pitch so vanishing line locks 100% flush to ocean horizon)
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform vec2 uResolution;
        uniform float uImageAspect;
        uniform float uHorizonY;
        uniform float uTileSize;
        uniform float uCameraHeight;
        uniform float uPanX;
        uniform float uPanZ;
        uniform float uOpacity;
        void main() {
          vec2 screenTopUv = vec2(gl_FragCoord.x / max(uResolution.x, 1.0), 1.0 - gl_FragCoord.y / max(uResolution.y, 1.0));
          float screenRatio = uResolution.x / max(uResolution.y, 1.0);
          float scaleY = screenRatio > uImageAspect ? uImageAspect / screenRatio : 1.0;
          float imgUvY = (screenTopUv.y - 0.5) * scaleY + 0.5;

          // Strictly discard everything at or above the water horizon line — zero lines in the sky/clouds
          float dy = imgUvY - uHorizonY;
          if (dy <= 0.001) discard;

          // Exact 1/dy perspective projection onto a flat horizontal ocean plane matching the horizon vanishing line
          float zPlane = uCameraHeight / dy;
          float xPlane = (screenTopUv.x - 0.5) * screenRatio * zPlane;
          vec2 tileCoord = vec2(xPlane + uPanX, zPlane + uPanZ) / uTileSize;

          vec2 fw = max(fwidth(tileCoord), vec2(0.0001));
          vec2 grid = abs(fract(tileCoord - 0.5) - 0.5) / fw;
          float line = 1.0 - min(min(grid.x, grid.y), 1.0);

          // Softly fade out dense lines right at the vanishing horizon & very subtle radial vignette on sides
          float horizonFade = smoothstep(0.0, 0.055, dy);
          float sideFade = 1.0 - smoothstep(0.32, 0.65, abs(screenTopUv.x - 0.5));
          // Prevent moiré when tiles flatten near the horizon
          float antiMoire = 1.0 - smoothstep(0.35, 1.15, max(fw.x, fw.y));

          gl_FragColor = vec4(uColor, line * uOpacity * horizonFade * sideFade * antiMoire);
        }
      `,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const gridBaseMesh = new THREE.Mesh(gridBaseGeo, gridBaseMat);
    gridBaseMesh.frustumCulled = false;
    gridBaseMesh.renderOrder = -10;
    scene.add(gridBaseMesh);

    // CENTRAL BOT: Load EVE 3D GLB (/models/eve.glb) and separate her WHOLE arms via pooled connected-component analysis
    let eveRoot: THREE.Group | null = null;
    let eveLeftArm: THREE.Group | null = null;
    let eveRightArm: THREE.Group | null = null;
    let smoothArmL = 0;
    let smoothArmR = 0;

    const gltfLoader = new GLTFLoader();
    gltfLoader.load('/models/eve.glb', (gltf) => {
      const rawModel = gltf.scene;
      rawModel.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(rawModel);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const scale = 2.75 / maxDim;

      // Collect all sub-meshes sharing EVE's sculpted shell (split at uint16 boundary in the GLB)
      const subMeshes: THREE.Mesh[] = [];
      let sourceMat: THREE.MeshStandardMaterial | null = null;
      rawModel.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          subMeshes.push(m);
          if (!sourceMat) {
            sourceMat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
          }
        }
      });

      const resolvedMat = sourceMat as THREE.MeshStandardMaterial | null;
      const mat = new THREE.MeshPhysicalMaterial({
        map: resolvedMat?.map ?? null,
        color: resolvedMat?.color ? resolvedMat.color.clone() : new THREE.Color('#ffffff'),
        roughness: 0.16,
        metalness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        envMapIntensity: 0.85,
        side: THREE.DoubleSide,
      });

      // Pool every vertex & triangle across all primitives so no arm triangle is ever split across chunks
      const allPos: number[] = [];
      const allNorm: number[] = [];
      const allUv: number[] = [];
      const hasNormAll = subMeshes.every((m) => Boolean(m.geometry.attributes.normal));
      const hasUvAll = subMeshes.every((m) => Boolean(m.geometry.attributes.uv));
      const allTris: Array<[number, number, number]> = [];
      const keyToCanon = new Map<string, number>();
      const vertCanon: number[] = [];
      let nextCanon = 0;

      for (const mesh of subMeshes) {
        const geo = mesh.geometry;
        const pos = geo.attributes.position as THREE.BufferAttribute;
        const norm = geo.attributes.normal as THREE.BufferAttribute | undefined;
        const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
        const baseV = allPos.length / 3;

        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const y = pos.getY(i);
          const z = pos.getZ(i);
          allPos.push(x, y, z);
          if (hasNormAll && norm) allNorm.push(norm.getX(i), norm.getY(i), norm.getZ(i));
          if (hasUvAll && uv) allUv.push(uv.getX(i), uv.getY(i));
          const key = `${Math.round(x * 10000)},${Math.round(y * 10000)},${Math.round(z * 10000)}`;
          let cid = keyToCanon.get(key);
          if (cid === undefined) {
            cid = nextCanon++;
            keyToCanon.set(key, cid);
          }
          vertCanon.push(cid);
        }

        const idx = geo.index;
        const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
        for (let t = 0; t < triCount; t++) {
          const a = baseV + (idx ? idx.getX(t * 3) : t * 3);
          const b = baseV + (idx ? idx.getX(t * 3 + 1) : t * 3 + 1);
          const c = baseV + (idx ? idx.getX(t * 3 + 2) : t * 3 + 2);
          allTris.push([a, b, c]);
        }
      }

      // Union-Find across welded canonical vertex positions
      const parent = new Int32Array(nextCanon);
      for (let i = 0; i < nextCanon; i++) parent[i] = i;
      const find = (x: number): number => {
        let r = x;
        while (parent[r] !== r) r = parent[r];
        let curr = x;
        while (parent[curr] !== r) {
          const nxt = parent[curr];
          parent[curr] = r;
          curr = nxt;
        }
        return r;
      };
      const union = (a: number, b: number) => {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) parent[rb] = ra;
      };

      for (let t = 0; t < allTris.length; t++) {
        const [a, b, c] = allTris[t];
        union(vertCanon[a], vertCanon[b]);
        union(vertCanon[b], vertCanon[c]);
      }

      // Group triangles into whole disconnected components (Torso, Head, Left Arm, Right Arm)
      const compMap = new Map<number, { tris: Array<[number, number, number]>; sumX: number; sumY: number; maxY: number }>();
      for (let t = 0; t < allTris.length; t++) {
        const tri = allTris[t];
        const root = find(vertCanon[tri[0]]);
        let bucket = compMap.get(root);
        if (!bucket) {
          bucket = { tris: [], sumX: 0, sumY: 0, maxY: -Infinity };
          compMap.set(root, bucket);
        }
        bucket.tris.push(tri);
        const ax = allPos[tri[0] * 3];
        const ay = allPos[tri[0] * 3 + 1];
        bucket.sumX += ax;
        bucket.sumY += ay;
        if (ay > bucket.maxY) bucket.maxY = ay;
      }

      const bodyP: number[] = [];
      const bodyN: number[] = [];
      const bodyU: number[] = [];
      const leftP: number[] = [];
      const leftN: number[] = [];
      const leftU: number[] = [];
      const rightP: number[] = [];
      const rightN: number[] = [];
      const rightU: number[] = [];

      const pushTri = (arrP: number[], arrN: number[], arrU: number[], tri: [number, number, number]) => {
        for (let k = 0; k < 3; k++) {
          const vi = tri[k];
          arrP.push(allPos[vi * 3], allPos[vi * 3 + 1], allPos[vi * 3 + 2]);
          if (hasNormAll) arrN.push(allNorm[vi * 3], allNorm[vi * 3 + 1], allNorm[vi * 3 + 2]);
          if (hasUvAll) arrU.push(allUv[vi * 2], allUv[vi * 2 + 1]);
        }
      };

      const computeShoulderPivot = (tris: Array<[number, number, number]>, maxY: number, fallback: [number, number, number]): THREE.Vector3 => {
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let n = 0;
        const cutY = maxY - 0.085;
        for (let t = 0; t < tris.length; t++) {
          const vi = tris[t][0];
          const y = allPos[vi * 3 + 1];
          if (y >= cutY) {
            sx += allPos[vi * 3];
            sy += y;
            sz += allPos[vi * 3 + 2];
            n++;
          }
        }
        if (n === 0) return new THREE.Vector3(...fallback);
        // Slightly tuck pivot below the very tip of the rounded shoulder so rotation feels ball-joint natural
        return new THREE.Vector3(sx / n, sy / n - 0.015, sz / n);
      };

      let leftPivotPos = new THREE.Vector3(-0.368, 0.73, -0.008);
      let rightPivotPos = new THREE.Vector3(0.368, 0.73, -0.008);

      for (const bucket of compMap.values()) {
        const count = bucket.tris.length || 1;
        const cx = bucket.sumX / count;
        const cy = bucket.sumY / count;
        if (cx < -0.22 && cy < 0.85) {
          leftPivotPos = computeShoulderPivot(bucket.tris, bucket.maxY, [-0.368, 0.73, -0.008]);
          for (const tri of bucket.tris) pushTri(leftP, leftN, leftU, tri);
        } else if (cx > 0.22 && cy < 0.85) {
          rightPivotPos = computeShoulderPivot(bucket.tris, bucket.maxY, [0.368, 0.73, -0.008]);
          for (const tri of bucket.tris) pushTri(rightP, rightN, rightU, tri);
        } else {
          for (const tri of bucket.tris) pushTri(bodyP, bodyN, bodyU, tri);
        }
      }

      const makeGeo = (pArr: number[], nArr: number[], uArr: number[]) => {
        const g = new THREE.BufferGeometry();
        if (pArr.length > 0) {
          g.setAttribute('position', new THREE.Float32BufferAttribute(pArr, 3));
          if (hasNormAll && nArr.length === pArr.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(nArr, 3));
          else g.computeVertexNormals();
          if (hasUvAll && uArr.length > 0) g.setAttribute('uv', new THREE.Float32BufferAttribute(uArr, 2));
        }
        return g;
      };

      const wrapper = new THREE.Group();
      wrapper.scale.setScalar(scale);

      const bodyGroup = new THREE.Group();
      const bodyGeo = makeGeo(bodyP, bodyN, bodyU);
      if (bodyGeo.attributes.position) {
        const bm = new THREE.Mesh(bodyGeo, mat);
        bm.castShadow = true;
        bm.receiveShadow = true;
        bodyGroup.add(bm);
      }

      const lArmPivot = new THREE.Group();
      lArmPivot.position.copy(leftPivotPos);
      const leftGeo = makeGeo(leftP, leftN, leftU);
      if (leftGeo.attributes.position) {
        leftGeo.translate(-leftPivotPos.x, -leftPivotPos.y, -leftPivotPos.z);
        const lm = new THREE.Mesh(leftGeo, mat);
        lm.castShadow = true;
        lm.receiveShadow = true;
        lArmPivot.add(lm);
      }

      const rArmPivot = new THREE.Group();
      rArmPivot.position.copy(rightPivotPos);
      const rightGeo = makeGeo(rightP, rightN, rightU);
      if (rightGeo.attributes.position) {
        rightGeo.translate(-rightPivotPos.x, -rightPivotPos.y, -rightPivotPos.z);
        const rm = new THREE.Mesh(rightGeo, mat);
        rm.castShadow = true;
        rm.receiveShadow = true;
        rArmPivot.add(rm);
      }

      const inner = new THREE.Group();
      inner.position.set(-center.x, -box.min.y, -center.z);
      inner.add(bodyGroup, lArmPivot, rArmPivot);
      wrapper.add(inner);

      const containerGroup = new THREE.Group();
      containerGroup.position.set(0, -0.35, 0);
      containerGroup.add(wrapper);
      scene.add(containerGroup);

      eveRoot = containerGroup;
      eveLeftArm = lArmPivot;
      eveRightArm = rArmPivot;
    });

    // 4 Feature Nodes arranged around EVE
    const featurePositions: Array<[number, number, number]> = [
      [-4.1, 2.05, -0.7],
      [-2.35, 3.0, -3.2],
      [2.35, 3.0, -3.2],
      [4.1, 2.05, -0.7],
    ];

    const f1 = createConnectInfinityNode();
    const f2 = createKnowledgeHubNode();
    const f3 = createWavingStudioBotNode();
    const f4 = createEmbedNode();
    const featureGroups = [f1.group, f2.group, f3.group, f4.group];

    featureGroups.forEach((g, idx) => {
      g.position.set(...featurePositions[idx]);
      g.scale.setScalar(0.001);
      g.visible = false;
      scene.add(g);
    });

    // Thin glowing Bright Blue / Pink Sand neon connector lines
    const lineMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      emissive: PALETTE.brightBlue,
      emissiveIntensity: 1.85,
      roughness: 0.1,
      clearcoat: 1.0,
    });
    const lineGlowMat = new THREE.MeshBasicMaterial({
      color: PALETTE.pinkSand,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const connectorMeshes: THREE.Mesh[] = [];
    const connectorGlowMeshes: THREE.Mesh[] = [];
    const totalIndicesList: number[] = [];
    const totalGlowIndicesList: number[] = [];

    featurePositions.forEach(([fx, fy, fz]) => {
      const start = new THREE.Vector3(fx * 0.12, 0.24, fz * 0.12 + 0.1);
      const mid1 = new THREE.Vector3(fx * 0.44, 0.18, fz * 0.36);
      const mid2 = new THREE.Vector3(fx * 0.86, 0.3, fz * 0.84);
      const end = new THREE.Vector3(fx, fy - 1.12, fz);
      const curve = new THREE.CatmullRomCurve3([start, mid1, mid2, end]);

      const geo = new THREE.TubeGeometry(curve, 64, 0.022, 10, false);
      const mesh = new THREE.Mesh(geo, lineMat);
      totalIndicesList.push(geo.index ? geo.index.count : geo.attributes.position.count);
      geo.setDrawRange(0, 0);
      scene.add(mesh);
      connectorMeshes.push(mesh);

      const glowGeo = new THREE.TubeGeometry(curve, 64, 0.052, 10, false);
      const glowMesh = new THREE.Mesh(glowGeo, lineGlowMat);
      totalGlowIndicesList.push(glowGeo.index ? glowGeo.index.count : glowGeo.attributes.position.count);
      glowGeo.setDrawRange(0, 0);
      scene.add(glowMesh);
      connectorGlowMeshes.push(glowMesh);
    });

    // Wind streaks during final optical glide into EVE's visor
    const streakCount = 88;
    const streakPositions = new Float32Array(streakCount * 6);
    const streakMeta: Array<{ x: number; y: number; z: number; len: number; speed: number }> = [];
    for (let i = 0; i < streakCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.5 + Math.random() * 5.0;
      const x = Math.cos(angle) * radius;
      const y = 2.25 + Math.sin(angle) * radius * 0.6;
      const z = -2 + Math.random() * 18;
      const len = 0.8 + Math.random() * 1.8;
      const speed = 14 + Math.random() * 18;
      streakMeta.push({ x, y, z, len, speed });
      streakPositions[i * 6 + 0] = x;
      streakPositions[i * 6 + 1] = y;
      streakPositions[i * 6 + 2] = z;
      streakPositions[i * 6 + 3] = x;
      streakPositions[i * 6 + 4] = y;
      streakPositions[i * 6 + 5] = z - len;
    }
    const streakGeo = new THREE.BufferGeometry();
    streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPositions, 3));
    const streakMat = new THREE.LineBasicMaterial({
      color: PALETTE.brightBlue,
      transparent: true,
      opacity: 0,
    });
    const windStreaks = new THREE.LineSegments(streakGeo, streakMat);
    scene.add(windStreaks);

    const eyeFlare = new THREE.Mesh(
      new THREE.CircleGeometry(1.1, 32),
      new THREE.MeshBasicMaterial({
        color: '#f7fbfc',
        transparent: true,
        opacity: 0,
        depthTest: false,
      }),
    );
    eyeFlare.position.set(0, 1.82, 0.55);
    scene.add(eyeFlare);

    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (e: PointerEvent) => {
      pointerX = (e.clientX / window.innerWidth) * 2 - 1;
      pointerY = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.getDrawingBufferSize(gridBaseMat.uniforms.uResolution.value);
    };
    window.addEventListener('resize', onResize, { passive: true });

    let rafId = 0;
    const clock = new THREE.Clock();
    const curPos = new THREE.Vector3(0.0, 2.75, 14.8);
    const curLook = new THREE.Vector3(0.0, 1.48, 0.0);
    let curFov = 42;
    let curRoll = 0;
    const targetPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();
    const projVec = new THREE.Vector3();
    const rimVec = new THREE.Vector3();
    const camRightVec = new THREE.Vector3();

    const camCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.0, 2.75, 14.8),  // 0: Hero FAR wide shot — grid aligned right along water plane
        new THREE.Vector3(-5.2, 2.25, 6.2),  // 1: Feature 1 — dolly-in left
        new THREE.Vector3(-4.5, 3.6, 3.1),   // 2: Feature 2 — elevated dolly
        new THREE.Vector3(0.0, 4.4, 5.2),    // mid-arc bridge
        new THREE.Vector3(4.9, 3.45, 3.5),   // 3: Feature 3 — right orbit
        new THREE.Vector3(4.6, 2.1, 7.6),    // 4: Feature 4 — pulls slightly back so text sits cleanly to the RIGHT of </>
        new THREE.Vector3(0.0, 4.6, 17.8),   // 5: Grand FAR pullback (all 4 features + both hands neutral)
      ],
      false,
      'centripetal',
      0.5,
    );

    const lookCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.0, 1.55, 0.0),
        new THREE.Vector3(-2.4, 2.0, -0.45),
        new THREE.Vector3(-1.3, 2.5, -2.5),
        new THREE.Vector3(0.0, 1.9, -1.6),
        new THREE.Vector3(2.35, 2.55, -2.5),
        new THREE.Vector3(4.55, 1.95, -0.55), // Shift look right so </> sits left-of-center with wide space on its RIGHT
        new THREE.Vector3(0.0, 1.75, -1.3),
      ],
      false,
      'centripetal',
      0.5,
    );

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      clock.getDelta();
      const t = clock.elapsedTime;
      const p = clamp(progressRef.current, 0, 1);

      const envTime = prefersReduced ? 0 : t;
      void envTime;

      const reveals = [
        smoothstep(0.10, 0.19, p),
        smoothstep(0.27, 0.36, p),
        smoothstep(0.44, 0.53, p),
        smoothstep(0.61, 0.70, p),
      ];
      const lineDraws = [
        smoothstep(0.15, 0.26, p),
        smoothstep(0.32, 0.43, p),
        smoothstep(0.49, 0.60, p),
        smoothstep(0.66, 0.77, p),
      ];

      if (authModeRef.current) {
        for (let i = 0; i < 4; i++) {
          featureGroups[i].visible = false;
          (connectorMeshes[i].geometry as THREE.BufferGeometry).setDrawRange(0, 0);
          (connectorGlowMeshes[i].geometry as THREE.BufferGeometry).setDrawRange(0, 0);
        }
        if (eveRoot) eveRoot.visible = false;
      } else {
        if (eveRoot) eveRoot.visible = true;
        for (let i = 0; i < 4; i++) {
          const rv = reveals[i];
          const g = featureGroups[i];
          g.visible = rv > 0.01;
          g.scale.setScalar(0.2 + rv * 0.78);
          g.position.y = featurePositions[i][1] + (prefersReduced ? 0 : Math.sin(t * 1.4 + i * 1.5) * 0.1);
          g.lookAt(camera.position.x, g.position.y, camera.position.z);

          (connectorMeshes[i].geometry as THREE.BufferGeometry).setDrawRange(
            0,
            Math.floor(totalIndicesList[i] * lineDraws[i]),
          );
          (connectorGlowMeshes[i].geometry as THREE.BufferGeometry).setDrawRange(
            0,
            Math.floor(totalGlowIndicesList[i] * lineDraws[i]),
          );
        }
      }

      if (!prefersReduced) {
        f1.comet.position.copy(f1.curve.getPointAt((t * 0.32) % 1));
        f2.globe.rotation.y = t * 0.45;
        f3.waveArm.rotation.z = Math.sin(t * 4.2) * 0.38;
        f4.bolt.rotation.z = Math.sin(t * 1.6) * 0.08;
      }

      // STRICT ONE-HAND POINTING:
      // Left-side features (0.11..0.45): ONLY left arm lifts & points; right arm returns to rest (0).
      // Right-side features (0.45..0.78): ONLY right arm lifts & points; left arm returns to rest (0).
      // Hero (< 0.11) & Wide pullback (>= 0.78): BOTH hands return to original neutral rest position (0).
      const isLeftFeature = !authModeRef.current && p >= 0.11 && p < 0.45;
      const isRightFeature = !authModeRef.current && p >= 0.45 && p < 0.78;
      smoothArmL += ((isLeftFeature ? 1.0 : 0.0) - smoothArmL) * 0.085;
      smoothArmR += ((isRightFeature ? 1.0 : 0.0) - smoothArmR) * 0.085;

      let targetYaw = 0;
      let targetTiltZ = 0;
      if (isLeftFeature) {
        targetYaw = p < 0.28 ? -0.34 : -0.22;
        targetTiltZ = p < 0.28 ? 0.04 : 0.025;
      } else if (isRightFeature) {
        targetYaw = p < 0.62 ? 0.22 : 0.34;
        targetTiltZ = p < 0.62 ? -0.025 : -0.04;
      }
      if (eveRoot) {
        eveRoot.rotation.y += (targetYaw - eveRoot.rotation.y) * 0.07;
        eveRoot.rotation.z += (targetTiltZ - eveRoot.rotation.z) * 0.07;
        eveRoot.position.y = prefersReduced ? -0.35 : -0.35 + Math.sin(t * 1.8) * 0.045;
      }
      if (eveLeftArm) {
        eveLeftArm.rotation.z = -smoothArmL * 0.88;
        eveLeftArm.rotation.x = -smoothArmL * 0.36;
      }
      if (eveRightArm) {
        eveRightArm.rotation.z = smoothArmR * 0.88;
        eveRightArm.rotation.x = -smoothArmR * 0.36;
      }

      // Camera spline + slow, un-rushed, silky cinematic glide with wind/force into EVE's visor (0.86..0.99)
      let targetFov = 40;
      let targetRoll = 0;
      const diveT = authModeRef.current ? 0 : smoothstep(0.86, 0.99, p);
      const windIntensity = authModeRef.current ? 0 : Math.sin(diveT * Math.PI);

      if (authModeRef.current) {
        const driftX = prefersReduced ? 0 : Math.sin(t * 0.22) * 1.25;
        const driftY = prefersReduced ? 0 : Math.cos(t * 0.18) * 0.2;
        targetPos.set(driftX + pointerX * 0.4, 3.55 + driftY - pointerY * 0.16, 13.6);
        targetLook.set(0, 1.9, -1.2);
        targetFov = 42;
        targetRoll = prefersReduced ? 0 : Math.sin(t * 0.2) * 0.01;
      } else if (p > 0.86) {
        // Cinematic flight-swing glide toward EVE's eyes: banks smoothly right, then left, landing dead-center
        const accel = diveT * diveT * diveT * (diveT * (diveT * 6 - 15) + 10);
        const swingEnv = Math.sin(diveT * Math.PI);
        const swingX = prefersReduced ? 0 : Math.sin(diveT * Math.PI * 2) * 1.65 * swingEnv;
        const swingY = prefersReduced ? 0 : swingEnv * 0.42;
        targetPos.set(swingX, lerp(4.6, 1.72, accel) + swingY, lerp(17.8, 1.35, accel));
        targetLook.set(swingX * 0.14, lerp(1.55, 1.72, accel), 0.15);
        targetFov = 42 + windIntensity * 12;
        targetRoll = prefersReduced ? 0 : Math.sin(diveT * Math.PI * 2) * 0.052 * swingEnv;
      } else {
        const splineU = clamp(p / 0.86, 0, 1);
        camCurve.getPointAt(splineU, targetPos);
        lookCurve.getPointAt(splineU, targetLook);
        if (!prefersReduced) {
          targetPos.x += Math.sin(t * 0.45) * 0.12 + pointerX * 0.36;
          targetPos.y += Math.cos(t * 0.38) * 0.08 - pointerY * 0.16;
        }
        targetFov = splineU < 0.2 ? 42 : 38 + Math.sin(splineU * Math.PI) * 3.5 + (splineU > 0.8 ? (splineU - 0.8) * 20 : 0);
        if (splineU > 0.08 && splineU < 0.46) {
          targetRoll = -0.022 * Math.sin(((splineU - 0.08) / 0.38) * Math.PI);
        } else if (splineU >= 0.5 && splineU < 0.88) {
          targetRoll = 0.022 * Math.sin(((splineU - 0.5) / 0.38) * Math.PI);
        }
      }

      streakMat.opacity = prefersReduced ? 0 : windIntensity * 0.65;
      if (streakMat.opacity > 0.01) {
        const arr = streakGeo.attributes.position.array as Float32Array;
        const dt = 0.016;
        for (let i = 0; i < streakCount; i++) {
          const m = streakMeta[i];
          m.z += m.speed * dt * (0.7 + diveT * 1.1);
          if (m.z > 15.5) m.z = -1.5;
          const tail = m.len * (0.8 + windIntensity * 0.9);
          arr[i * 6 + 2] = m.z;
          arr[i * 6 + 5] = m.z - tail;
        }
        streakGeo.attributes.position.needsUpdate = true;
      }

      const flareMat = eyeFlare.material as THREE.MeshBasicMaterial;
      flareMat.opacity = 0;

      // Soft sunlit flash bloom as camera nears EVE's eyes to hand off cleanly into Login (zero pop burst/blur)
      if (flashOverlayRef.current) {
        const flashAmt = authModeRef.current ? 0 : smoothstep(0.72, 0.99, diveT) * 0.9;
        flashOverlayRef.current.style.opacity = flashAmt > 0.004 ? flashAmt.toFixed(3) : '0';
      }

      const ease = prefersReduced ? 1 : p > 0.77 ? 0.13 : 0.068;
      curPos.lerp(targetPos, ease);
      curLook.lerp(targetLook, ease);
      curFov += (targetFov - curFov) * ease;
      curRoll += (targetRoll - curRoll) * ease;

      camera.position.copy(curPos);
      camera.lookAt(curLook);
      camera.rotateZ(curRoll);
      if (Math.abs(camera.fov - curFov) > 0.02) {
        camera.fov = curFov;
        camera.updateProjectionMatrix();
      }

      // Gently glide water tiles with camera X/Z so tiles stay anchored to the water below EVE
      gridBaseMat.uniforms.uPanX.value = curPos.x * 0.08;
      gridBaseMat.uniforms.uPanZ.value = curPos.z * 0.05;
      gridBaseMat.uniforms.uOpacity.value = authModeRef.current ? 0.0 : 0.28 * (1.0 - diveT);

      // Update projected 2D screen centers AND exact outer rim pixel radii so text never overlaps any 3D symbol
      const sharedAnchors = anchorsRef.current?.current;
      if (sharedAnchors) {
        const w = window.innerWidth;
        const h = window.innerHeight;
        camRightVec.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
        for (let i = 0; i < 4; i++) {
          const g = featureGroups[i];
          if (!g.visible || authModeRef.current) {
            sharedAnchors[i].visible = false;
            continue;
          }
          projVec.setFromMatrixPosition(g.matrixWorld);
          rimVec.copy(projVec).addScaledVector(camRightVec, 1.19 * g.scale.x);
          projVec.project(camera);
          rimVec.project(camera);
          const cx = (projVec.x * 0.5 + 0.5) * w;
          const cy = (-projVec.y * 0.5 + 0.5) * h;
          const rx = (rimVec.x * 0.5 + 0.5) * w;
          sharedAnchors[i].x = cx;
          sharedAnchors[i].y = cy;
          sharedAnchors[i].radius = Math.max(72, Math.abs(rx - cx));
          sharedAnchors[i].visible = projVec.z >= -1 && projVec.z <= 1;
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      gridBaseGeo.dispose();
      gridBaseMat.dispose();
      renderer.dispose();
      streakGeo.dispose();
      streakMat.dispose();
      envTarget.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <>
      <InteractiveWaterRipple
        imageUrl="/hero-bg.jpg"
        horizonY={0.63}
        damping={0.982}
        refraction={0.032}
        autoRippleIntervalMs={0}
      />
      <div
        ref={containerRef}
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none bg-transparent"
      />
      <div
        ref={flashOverlayRef}
        aria-hidden="true"
        className="fixed inset-0 z-30 pointer-events-none"
        style={{
          opacity: 0,
          background:
            'radial-gradient(circle at 50% 48%, rgba(255,255,255,0.98) 0%, rgba(235,253,251,0.94) 55%, rgba(255,244,246,0.90) 100%)',
        }}
      />
    </>
  );
}
