import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

interface EmbedFlow3DSceneProps {
  /** 0..1 continuous scroll progress through the showcase */
  scrollProgress: number;
  /** True when the login/register frosted popup is open */
  authMode?: boolean;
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

export function EmbedFlow3DScene({ scrollProgress, authMode = false }: EmbedFlow3DSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(scrollProgress);
  const authModeRef = useRef(authMode);

  progressRef.current = scrollProgress;
  authModeRef.current = authMode;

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
    renderer.toneMappingExposure = 1.18;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    // Transparent scene so the Cotton-Candy Pastel Mesh & blurred ambient orbs shine cleanly behind EVE
    scene.background = null;
    scene.fog = new THREE.FogExp2('#f7fbfc', 0.014);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 140);
    // Start FAR & WIDE on Hero; camera dollies NEAR as scrolling begins
    camera.position.set(0, 4.4, 17.6);

    // Airy, luminous studio lighting matching Cotton-Candy Pastel Mesh
    scene.add(new THREE.HemisphereLight('#ffffff', '#ffa8B6', 1.65));
    const keyLight = new THREE.DirectionalLight('#ffffff', 2.2);
    keyLight.position.set(6, 12, 10);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(PALETTE.brightBlue, 1.55);
    rimLight.position.set(-10, 7, -8);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(PALETTE.blueGreen, 1.0);
    fillLight.position.set(-6, 4, 12);
    scene.add(fillLight);

    // Subtle translucent pearl-frosted floor & whisper-thin pastel grid
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140).rotateX(-Math.PI / 2),
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        roughness: 0.22,
        metalness: 0.06,
        clearcoat: 0.9,
        clearcoatRoughness: 0.14,
        transparent: true,
        opacity: 0.28,
      }),
    );
    scene.add(floor);

    const grid = new THREE.GridHelper(90, 36, PALETTE.brightBlue, PALETTE.darkSand);
    grid.position.y = 0.015;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.16;
    scene.add(grid);

    // CENTRAL BOT: Load EVE 3D GLB (/models/eve.glb) and split her floating arms into independent pivots
    let eveRoot: THREE.Group | null = null;
    let eveLeftArm: THREE.Group | null = null;
    let eveRightArm: THREE.Group | null = null;
    let smoothArmL = 0;
    let smoothArmR = 0;

    const splitMeshByArms = (
      mesh: THREE.Mesh,
      material: THREE.Material,
    ): { bodyGeo: THREE.BufferGeometry; leftGeo: THREE.BufferGeometry; rightGeo: THREE.BufferGeometry } => {
      const geo = mesh.geometry;
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const norm = geo.attributes.normal as THREE.BufferAttribute | undefined;
      const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
      const index = geo.index;
      const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);

      const bodyP: number[] = [];
      const bodyN: number[] = [];
      const bodyU: number[] = [];
      const leftP: number[] = [];
      const leftN: number[] = [];
      const leftU: number[] = [];
      const rightP: number[] = [];
      const rightN: number[] = [];
      const rightU: number[] = [];

      const pushVert = (arrP: number[], arrN: number[], arrU: number[], vi: number) => {
        arrP.push(pos.getX(vi), pos.getY(vi), pos.getZ(vi));
        if (norm) arrN.push(norm.getX(vi), norm.getY(vi), norm.getZ(vi));
        if (uv) arrU.push(uv.getX(vi), uv.getY(vi));
      };

      for (let t = 0; t < triCount; t++) {
        const a = index ? index.getX(t * 3) : t * 3;
        const b = index ? index.getX(t * 3 + 1) : t * 3 + 1;
        const c = index ? index.getX(t * 3 + 2) : t * 3 + 2;
        const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
        const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;

        let targetP = bodyP;
        let targetN = bodyN;
        let targetU = bodyU;
        if (cy > 0.14 && cy < 0.88 && cx < -0.302) {
          targetP = leftP;
          targetN = leftN;
          targetU = leftU;
        } else if (cy > 0.14 && cy < 0.88 && cx > 0.302) {
          targetP = rightP;
          targetN = rightN;
          targetU = rightU;
        }
        pushVert(targetP, targetN, targetU, a);
        pushVert(targetP, targetN, targetU, b);
        pushVert(targetP, targetN, targetU, c);
      }

      const makeGeo = (pArr: number[], nArr: number[], uArr: number[]) => {
        const g = new THREE.BufferGeometry();
        if (pArr.length > 0) {
          g.setAttribute('position', new THREE.Float32BufferAttribute(pArr, 3));
          if (nArr.length === pArr.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(nArr, 3));
          if (uArr.length > 0) g.setAttribute('uv', new THREE.Float32BufferAttribute(uArr, 2));
        }
        return g;
      };

      void material;
      return {
        bodyGeo: makeGeo(bodyP, bodyN, bodyU),
        leftGeo: makeGeo(leftP, leftN, leftU),
        rightGeo: makeGeo(rightP, rightN, rightU),
      };
    };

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

      const wrapper = new THREE.Group();
      wrapper.scale.setScalar(scale);

      const bodyGroup = new THREE.Group();
      const lArmPivot = new THREE.Group();
      lArmPivot.position.set(-0.32, 0.78, 0.04);
      const rArmPivot = new THREE.Group();
      rArmPivot.position.set(0.32, 0.78, 0.04);

      rawModel.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          const src = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
          const mat = new THREE.MeshPhysicalMaterial({
            map: src.map ?? null,
            color: src.color ? src.color.clone() : new THREE.Color('#ffffff'),
            roughness: 0.14,
            metalness: 0.06,
            clearcoat: 1.0,
            clearcoatRoughness: 0.06,
            envMapIntensity: 1.85,
            side: THREE.DoubleSide,
          });

          const { bodyGeo, leftGeo, rightGeo } = splitMeshByArms(mesh, mat);
          if (bodyGeo.attributes.position) {
            const bm = new THREE.Mesh(bodyGeo, mat);
            bm.castShadow = true;
            bm.receiveShadow = true;
            bodyGroup.add(bm);
          }
          if (leftGeo.attributes.position) {
            leftGeo.translate(0.32, -0.78, -0.04);
            const lm = new THREE.Mesh(leftGeo, mat);
            lm.castShadow = true;
            lm.receiveShadow = true;
            lArmPivot.add(lm);
          }
          if (rightGeo.attributes.position) {
            rightGeo.translate(-0.32, -0.78, -0.04);
            const rm = new THREE.Mesh(rightGeo, mat);
            rm.castShadow = true;
            rm.receiveShadow = true;
            rArmPivot.add(rm);
          }
        }
      });

      const inner = new THREE.Group();
      inner.position.set(-center.x, -box.min.y, -center.z);
      inner.add(bodyGroup, lArmPivot, rArmPivot);
      wrapper.add(inner);

      const containerGroup = new THREE.Group();
      containerGroup.position.set(0, 0.28, 0);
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
    eyeFlare.position.set(0, 2.25, 0.55);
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
    };
    window.addEventListener('resize', onResize, { passive: true });

    let rafId = 0;
    const clock = new THREE.Clock();
    const curPos = new THREE.Vector3(0.0, 4.4, 17.6);
    const curLook = new THREE.Vector3(0.0, 1.55, 0.0);
    let curFov = 42;
    let curRoll = 0;
    const targetPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();

    const camCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.0, 4.4, 17.6),   // 0: Hero FAR wide shot
        new THREE.Vector3(-5.2, 2.25, 6.2),  // 1: Feature 1 — dolly-in left
        new THREE.Vector3(-4.5, 3.6, 3.1),   // 2: Feature 2 — elevated dolly
        new THREE.Vector3(0.0, 4.4, 5.2),    // mid-arc bridge
        new THREE.Vector3(4.9, 3.45, 3.5),   // 3: Feature 3 — right orbit
        new THREE.Vector3(5.4, 2.1, 6.4),    // 4: Feature 4 — low right angle
        new THREE.Vector3(0.0, 5.2, 18.8),   // 5: Grand FAR pullback (all 4 features + both hands neutral)
      ],
      false,
      'centripetal',
      0.5,
    );

    const lookCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.0, 1.55, 0.0),
        new THREE.Vector3(-2.4, 2.0, -0.45),
        new THREE.Vector3(-1.6, 2.5, -2.5),
        new THREE.Vector3(0.0, 1.9, -1.6),
        new THREE.Vector3(1.8, 2.55, -2.5),
        new THREE.Vector3(2.55, 1.95, -0.45),
        new THREE.Vector3(0.0, 1.75, -1.3),
      ],
      false,
      'centripetal',
      0.5,
    );

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const p = clamp(progressRef.current, 0, 1);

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
        eveRoot.position.y = prefersReduced ? 0.28 : 0.28 + Math.sin(t * 1.8) * 0.085;
      }
      if (eveLeftArm) {
        eveLeftArm.rotation.z = -smoothArmL * 0.78;
        eveLeftArm.rotation.x = -smoothArmL * 0.32;
      }
      if (eveRightArm) {
        eveRightArm.rotation.z = smoothArmR * 0.78;
        eveRightArm.rotation.x = -smoothArmR * 0.32;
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
        const accel = diveT * diveT * diveT * (diveT * (diveT * 6 - 15) + 10);
        targetPos.set(0, lerp(5.2, 2.25, accel), lerp(18.8, 1.35, accel));
        targetLook.set(0, lerp(1.7, 2.25, accel), 0.15);
        targetFov = 42 + windIntensity * 16;
        targetRoll = prefersReduced ? 0 : windIntensity * 0.02;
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
      flareMat.opacity = authModeRef.current ? 0 : clamp((diveT - 0.74) / 0.26, 0, 1) * 0.92;
      eyeFlare.scale.setScalar(1 + diveT * 3.2);

      const ease = prefersReduced ? 1 : 0.068;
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

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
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
      {/* Cotton-Candy Pastel Mesh Background + 3 Soft Slow-Drifting Blurred Orbs */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
        style={{
          backgroundColor: '#f7fbfc',
          backgroundImage:
            'radial-gradient(at 8% 12%, rgba(157, 249, 239, 0.45) 0px, transparent 50%), radial-gradient(at 92% 10%, rgba(255, 168, 182, 0.42) 0px, transparent 52%), radial-gradient(at 80% 55%, rgba(81, 226, 245, 0.30) 0px, transparent 50%), radial-gradient(at 12% 88%, rgba(237, 247, 86, 0.28) 0px, transparent 50%), radial-gradient(at 52% 95%, rgba(162, 128, 137, 0.22) 0px, transparent 55%)',
        }}
      >
        <div
          className="auth-orb-a absolute -top-20 -left-16 w-[440px] h-[440px] rounded-full opacity-40"
          style={{ background: '#9df9ef', filter: 'blur(80px)' }}
        />
        <div
          className="auth-orb-b absolute top-[18%] -right-24 w-[480px] h-[480px] rounded-full opacity-35"
          style={{ background: '#ffa8B6', filter: 'blur(80px)' }}
        />
        <div
          className="auth-orb-c absolute -bottom-24 left-[28%] w-[460px] h-[460px] rounded-full opacity-28"
          style={{ background: '#edf756', filter: 'blur(80px)' }}
        />
      </div>
      <div ref={containerRef} aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none bg-transparent" />
    </>
  );
}
