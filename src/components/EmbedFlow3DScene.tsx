import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

interface EmbedFlow3DSceneProps {
  /** 0..1 continuous scroll progress through the showcase (0=hero, 0.2=f1, 0.4=f2, 0.6=f3, 0.8=f4, 1.0=login popup) */
  scrollProgress: number;
  /** True when the login/register frosted popup is open */
  authMode?: boolean;
}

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

/** Generate a detailed radial blue-black glass eye iris texture */
function createIrisTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.fillStyle = '#030712';
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(c, c, size * 0.14, c, c, size * 0.44);
  grad.addColorStop(0, '#020617');
  grad.addColorStop(0.24, '#0369a1');
  grad.addColorStop(0.52, '#00b4ff');
  grad.addColorStop(0.76, '#38e8ff');
  grad.addColorStop(0.9, '#0284c7');
  grad.addColorStop(1, '#020617');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, size * 0.44, 0, Math.PI * 2);
  ctx.fill();

  // Radial fiber lines for expressive lifelike iris
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(186,230,253,0.42)' : 'rgba(12,74,110,0.45)';
    ctx.lineWidth = i % 4 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * size * 0.17, c + Math.sin(a) * size * 0.17);
    ctx.lineTo(c + Math.cos(a) * size * 0.41, c + Math.sin(a) * size * 0.41);
    ctx.stroke();
  }

  // Deep glossy pupil center
  ctx.fillStyle = '#010308';
  ctx.beginPath();
  ctx.arc(c, c, size * 0.21, 0, Math.PI * 2);
  ctx.fill();

  // Crisp studio catchlights
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.ellipse(c - size * 0.11, c - size * 0.12, size * 0.075, size * 0.055, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(224,242,254,0.75)';
  ctx.beginPath();
  ctx.arc(c + size * 0.12, c + size * 0.11, size * 0.032, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Generate a weathered metallic yellow painted canvas texture with panel seams & scuffs */
function createWeatheredMetalTexture(baseHex: string, grimeAlpha: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical grime & worn edges
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, `rgba(60, 40, 18, ${grimeAlpha * 0.6})`);
  grad.addColorStop(0.18, 'rgba(255,255,255,0.06)');
  grad.addColorStop(0.82, 'rgba(0,0,0,0.04)');
  grad.addColorStop(1, `rgba(45, 28, 12, ${grimeAlpha})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Fine scuff specks & weathering
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() * 2.2;
    ctx.fillStyle =
      Math.random() > 0.35
        ? `rgba(72, 48, 22, ${Math.random() * grimeAlpha * 0.55})`
        : `rgba(255, 250, 235, ${Math.random() * 0.25})`;
    ctx.fillRect(x, y, r, r);
  }

  // Subtle panel seam & rivets
  ctx.strokeStyle = 'rgba(40, 28, 14, 0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, size - 16, size - 16);
  ctx.fillStyle = 'rgba(40, 28, 14, 0.35)';
  for (const [rx, ry] of [
    [18, 18],
    [size - 18, 18],
    [18, size - 18],
    [size - 18, size - 18],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Build the cute boxy yellow tracked robot with glossy clearcoat shine, weathered details, sprout & tracking eyes */
function createCentralBot(): {
  root: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  chestCore: THREE.Mesh;
  eyePupils: THREE.Group[];
  textures: THREE.Texture[];
} {
  const root = new THREE.Group();

  const yellowTex = createWeatheredMetalTexture('#ffbf1a', 0.24);
  const eyeFaceTex = createWeatheredMetalTexture('#f8fafc', 0.14);
  const irisTex = createIrisTexture();

  const yellowMat = new THREE.MeshPhysicalMaterial({
    map: yellowTex,
    roughness: 0.2,
    metalness: 0.36,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
  });
  const warmYellowMat = new THREE.MeshPhysicalMaterial({
    color: '#fde047',
    roughness: 0.18,
    metalness: 0.32,
    clearcoat: 0.96,
    clearcoatRoughness: 0.08,
  });
  const treadMat = new THREE.MeshStandardMaterial({
    color: '#22272f',
    roughness: 0.65,
    metalness: 0.36,
  });
  const slateMat = new THREE.MeshPhysicalMaterial({
    color: '#475569',
    roughness: 0.28,
    metalness: 0.68,
    clearcoat: 0.55,
  });
  const podWhiteMat = new THREE.MeshPhysicalMaterial({
    map: eyeFaceTex,
    roughness: 0.22,
    metalness: 0.25,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
  const darkMetal = new THREE.MeshPhysicalMaterial({
    color: '#1e293b',
    roughness: 0.26,
    metalness: 0.78,
    clearcoat: 0.6,
  });
  const eyeGlass = new THREE.MeshPhysicalMaterial({
    color: '#030a12',
    emissive: '#0284c7',
    emissiveIntensity: 0.32,
    roughness: 0.04,
    metalness: 0.22,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
  });
  const eyeGlint = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  // 1. Triangular Tank Treads on left & right
  const treadShape = new THREE.Shape();
  treadShape.moveTo(-0.52, 0.0);
  treadShape.lineTo(0.56, 0.0);
  treadShape.quadraticCurveTo(0.72, 0.0, 0.66, 0.18);
  treadShape.lineTo(0.28, 0.68);
  treadShape.quadraticCurveTo(0.16, 0.82, 0.0, 0.74);
  treadShape.lineTo(-0.46, 0.34);
  treadShape.quadraticCurveTo(-0.62, 0.2, -0.52, 0.0);

  const treadGeo = new THREE.ExtrudeGeometry(treadShape, {
    depth: 0.38,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });

  for (const side of [-1, 1]) {
    const tread = new THREE.Mesh(treadGeo, treadMat);
    tread.position.set(side * 0.72 - 0.19, 0.02, -0.1);
    tread.rotation.y = Math.PI / 2;
    root.add(tread);

    // Metallic drive wheel hubs peeking out the side
    for (const [wy, wz, wr] of [
      [0.2, -0.32, 0.14],
      [0.2, 0.26, 0.14],
      [0.54, 0.02, 0.12],
    ] as Array<[number, number, number]>) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, 0.44, 18), slateMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 0.72, wy, wz);
      root.add(wheel);
    }

    // Yellow track guard fender arch (smooth beveled)
    const fender = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.62, 0.58, 3, 0.03), yellowMat);
    fender.position.set(side * 0.55, 0.72, -0.02);
    fender.rotation.x = 0.22;
    root.add(fender);

    // Individual 3D rubber tread cleats around the track perimeter
    const cleatGeo = new THREE.BoxGeometry(0.41, 0.045, 0.085);
    for (let c = 0; c < 7; c++) {
      const cleatBot = new THREE.Mesh(cleatGeo, darkMetal);
      cleatBot.position.set(side * 0.72, 0.03, -0.42 + c * 0.14);
      root.add(cleatBot);
    }
    for (let c = 0; c < 5; c++) {
      const cleatFront = new THREE.Mesh(cleatGeo, darkMetal);
      cleatFront.position.set(side * 0.72, 0.16 + c * 0.12, 0.48 - c * 0.09);
      cleatFront.rotation.x = 0.68;
      root.add(cleatFront);
    }
    for (let c = 0; c < 5; c++) {
      const cleatBack = new THREE.Mesh(cleatGeo, darkMetal);
      cleatBack.position.set(side * 0.72, 0.18 + c * 0.11, -0.46 + c * 0.1);
      cleatBack.rotation.x = -0.68;
      root.add(cleatBack);
    }
  }

  // 2. Smooth Beveled Boxy Yellow Cube Torso
  const torso = new THREE.Mesh(new RoundedBoxGeometry(1.08, 0.96, 0.92, 4, 0.09), yellowMat);
  torso.position.set(0, 0.9, 0);
  root.add(torso);

  // Top chest trim bezel
  const topTrim = new THREE.Mesh(new RoundedBoxGeometry(1.12, 0.09, 0.96, 3, 0.03), warmYellowMat);
  topTrim.position.set(0, 1.38, 0);
  root.add(topTrim);

  // Dark metallic recessed chest control panel
  const panel = new THREE.Mesh(new RoundedBoxGeometry(0.88, 0.28, 0.09, 3, 0.025), slateMat);
  panel.position.set(0, 1.17, 0.44);
  root.add(panel);

  // Left chest indicator lens
  const lensRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.02, 12, 20), podWhiteMat);
  lensRing.position.set(-0.28, 1.18, 0.49);
  root.add(lensRing);

  // Subtle glowing blue status core dot on chest
  const chestCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 16, 16),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
  );
  chestCore.position.set(0.24, 1.18, 0.49);
  root.add(chestCore);

  // Tiny yellow charge bars
  for (let b = 0; b < 3; b++) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.09, 0.03),
      new THREE.MeshBasicMaterial({ color: '#fde047' }),
    );
    bar.position.set(-0.04 + b * 0.065, 1.18, 0.49);
    root.add(bar);
  }

  // Lower front bumper bolts
  for (const bx of [-0.28, 0.08]) {
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 14), darkMetal);
    vent.rotation.x = Math.PI / 2;
    vent.position.set(bx, 0.62, 0.46);
    root.add(vent);
  }

  // 3. Articulated Yellow Arms with Pincer Fingers
  const makeArm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.62, 1.08, 0.05);

    const mount = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), darkMetal);
    shoulder.add(mount);

    const armBar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.56, 0.22), yellowMat);
    armBar.position.set(side * 0.14, -0.26, 0.14);
    armBar.rotation.z = side * 0.24;
    armBar.rotation.x = -0.22;
    shoulder.add(armBar);

    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 14), slateMat);
    wrist.position.set(side * 0.22, -0.54, 0.22);
    shoulder.add(wrist);

    // Pincer claws (expressive pointing hand!)
    for (const f of [-1, 1]) {
      const claw = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.1), darkMetal);
      claw.position.set(side * 0.22 + f * 0.06, -0.68, 0.28);
      claw.rotation.z = f * 0.18;
      shoulder.add(claw);
    }

    return shoulder;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Cute tiny green plant sprout in left hand (iconic detail from the user's photo!)
  const stemMat = new THREE.MeshStandardMaterial({ color: '#4d7c0f', roughness: 0.65 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#84cc16', roughness: 0.5, side: THREE.DoubleSide });
  const sprout = new THREE.Group();
  sprout.position.set(-0.24, -0.62, 0.34);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.34, 8), stemMat);
  stem.position.y = 0.16;
  sprout.add(stem);
  for (const s of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), leafMat);
    leaf.scale.set(1.6, 0.28, 0.72);
    leaf.position.set(s * 0.09, 0.31, 0);
    leaf.rotation.z = s * 0.35;
    sprout.add(leaf);
  }
  leftArm.add(sprout);

  root.add(leftArm);
  root.add(rightArm);

  // 4. Slender Articulated Neck + Oversized Iconic Binocular Eyes Head
  const head = new THREE.Group();
  head.position.set(0, 1.42, 0);
  root.add(head);

  const neckBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.12, 16), darkMetal);
  neckBase.position.y = 0.04;
  head.add(neckBase);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.54, 16), yellowMat);
  neck.position.y = 0.34;
  head.add(neck);

  const neckJoint = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 14), darkMetal);
  neckJoint.position.y = 0.62;
  head.add(neckJoint);

  // Binocular eye bridge
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.34), slateMat);
  bridge.position.set(0, 0.88, 0.04);
  head.add(bridge);

  // Left & right oversized rounded binocular eye pods with TRACKING PUPILS
  const eyePupils: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const podGroup = new THREE.Group();
    podGroup.position.set(side * 0.34, 0.88, 0.04);
    podGroup.rotation.z = -side * 0.14; // adorable soulful inward tilt!

    const outerPod = new THREE.Mesh(new THREE.SphereGeometry(0.38, 28, 24), darkMetal);
    outerPod.scale.set(1.08, 0.96, 0.86);
    podGroup.add(outerPod);

    const whiteFace = new THREE.Mesh(new THREE.SphereGeometry(0.34, 28, 24), podWhiteMat);
    whiteFace.scale.set(1.06, 0.93, 0.4);
    whiteFace.position.z = 0.2;
    podGroup.add(whiteFace);

    // Movable pupil assembly (tracks whichever feature the bot points to!)
    const pupilGroup = new THREE.Group();
    pupilGroup.position.set(0, 0, 0.23);

    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.225, 28, 28), eyeGlass);
    pupilGroup.add(lens);

    // High-detail radial blue iris disc right behind glossy glass dome
    const irisDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.19, 32),
      new THREE.MeshBasicMaterial({ map: irisTex }),
    );
    irisDisc.position.set(0, 0, 0.205);
    pupilGroup.add(irisDisc);

    // Crisp sky-blue outer rim glow
    const iris = new THREE.Mesh(
      new THREE.TorusGeometry(0.17, 0.016, 12, 28),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
    );
    iris.position.set(0, 0, 0.208);
    pupilGroup.add(iris);

    // Big glossy specular eye glint
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), eyeGlint);
    glint.position.set(-0.065, 0.075, 0.215);
    pupilGroup.add(glint);

    podGroup.add(pupilGroup);
    eyePupils.push(pupilGroup);

    head.add(podGroup);
  }

  return { root, head, leftArm, rightArm, chestCore, eyePupils, textures: [yellowTex, eyeFaceTex, irisTex] };
}

/** Feature 1 (Connect Website): Glowing 3D Infinity Loop (inspired by connect.mp4) */
function createConnectInfinityNode(): { group: THREE.Group; comet: THREE.Mesh; curve: THREE.CatmullRomCurve3 } {
  const group = new THREE.Group();
  const pts: THREE.Vector3[] = [];
  const count = 64;
  for (let i = 0; i <= count; i++) {
    const t = (i / count) * Math.PI * 2;
    const scale = 0.85;
    const denom = 1 + Math.sin(t) * Math.sin(t);
    const x = (scale * Math.cos(t)) / denom;
    const y = (scale * Math.sin(t) * Math.cos(t)) / denom;
    const z = Math.sin(t) * 0.14;
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);

  // Dark glossy backing aura ring so the white-blue neon pops cleanly on the light periwinkle stage
  const haloDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 36),
    new THREE.MeshBasicMaterial({ color: '#0f172a', transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  );
  haloDisc.position.z = -0.2;
  group.add(haloDisc);

  const ringBorder = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.035, 16, 48),
    new THREE.MeshBasicMaterial({ color: '#818cf8' }),
  );
  ringBorder.position.z = -0.18;
  group.add(ringBorder);

  const loop = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 80, 0.08, 12, true),
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      emissive: '#818cf8',
      emissiveIntensity: 1.45,
      roughness: 0.08,
      metalness: 0.2,
    }),
  );
  group.add(loop);

  const comet = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 16, 16),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  );
  group.add(comet);

  return { group, comet, curve };
}

/** Feature 2 (Knowledge Base): Glowing 3D Network Hub (inspired by kbase.mp4, no watermark) */
function createKnowledgeHubNode(): { group: THREE.Group; globe: THREE.Mesh } {
  const group = new THREE.Group();

  const back = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 36),
    new THREE.MeshBasicMaterial({ color: '#0f172a', transparent: true, opacity: 0.74, side: THREE.DoubleSide }),
  );
  back.position.z = -0.22;
  group.add(back);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.035, 16, 48),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
  );
  rim.position.z = -0.2;
  group.add(rim);

  const neonCyan = new THREE.MeshStandardMaterial({
    color: '#e0f7ff',
    emissive: '#00c8ff',
    emissiveIntensity: 1.35,
    roughness: 0.12,
  });

  // Central hub bar
  const hub = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.3, 0.14), neonCyan);
  hub.position.set(0, -0.02, 0.04);
  group.add(hub);

  // Globe (top-right)
  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 10),
    new THREE.MeshBasicMaterial({ color: '#7dd3fc', wireframe: true }),
  );
  globe.position.set(0.46, 0.44, 0.06);
  group.add(globe);

  // Laptop (top-left)
  const laptop = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.06), neonCyan);
  laptop.position.set(-0.46, 0.44, 0.06);
  group.add(laptop);

  // Database cylinder (bottom-left)
  const db = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.38, 18), neonCyan);
  db.position.set(-0.46, -0.44, 0.06);
  group.add(db);

  // Monitor (bottom-right)
  const mon = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.06), neonCyan);
  mon.position.set(0.46, -0.42, 0.06);
  group.add(mon);

  // Thin connecting spoke lines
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
    group.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#7dd3fc' })));
  }

  return { group, globe };
}

/** Feature 3 (3D Bot Studio): Cute Glossy White & Cyan Waving Bot (inspired by attachment 5) */
function createWavingStudioBotNode(): { group: THREE.Group; waveArm: THREE.Group } {
  const group = new THREE.Group();

  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.16,
    metalness: 0.06,
    clearcoat: 1,
  });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: '#7ef3ff',
    emissive: '#00d4ff',
    emissiveIntensity: 1.05,
    roughness: 0.15,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    roughness: 0.08,
    clearcoat: 1,
  });

  const back = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 36),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
  );
  back.position.z = -0.22;
  group.add(back);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.035, 16, 48),
    new THREE.MeshBasicMaterial({ color: '#22d3ee' }),
  );
  rim.position.z = -0.2;
  group.add(rim);

  // Body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 24), whiteMat);
  body.position.set(0, -0.34, 0);
  group.add(body);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 28, 24), whiteMat);
  head.scale.set(1.15, 0.88, 0.88);
  head.position.set(0, 0.26, 0);
  group.add(head);

  // Visor
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.18), visorMat);
  visor.position.set(0, 0.26, 0.36);
  group.add(visor);

  // Glowing cyan eyes
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 16), cyanMat);
    eye.position.set(s * 0.2, 0.26, 0.46);
    group.add(eye);

    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 20), cyanMat);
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

  // Waving left arm (viewer's left, raised!)
  const waveArm = new THREE.Group();
  waveArm.position.set(-0.34, -0.22, 0.05);
  const wUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.3, 10, 14), whiteMat);
  wUpper.position.set(-0.18, 0.18, 0);
  wUpper.rotation.z = 0.7;
  waveArm.add(wUpper);
  const wHand = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 14), cyanMat);
  wHand.position.set(-0.34, 0.38, 0);
  waveArm.add(wHand);
  group.add(waveArm);

  // Relaxed right arm
  const rArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 10, 14), whiteMat);
  rArm.position.set(0.42, -0.36, 0.05);
  rArm.rotation.z = -0.35;
  group.add(rArm);

  return { group, waveArm };
}

/** Feature 4 (One-Line Embed): Sleek glowing 3D code-bolt / embed node (inspired by one_line_embed.mp4) */
function createEmbedNode(): { group: THREE.Group; bolt: THREE.Group } {
  const group = new THREE.Group();

  const back = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 36),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.88, side: THREE.DoubleSide }),
  );
  back.position.z = -0.22;
  group.add(back);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.04, 16, 48),
    new THREE.MeshBasicMaterial({ color: '#4338ca' }),
  );
  rim.position.z = -0.2;
  group.add(rim);

  const inkMat = new THREE.MeshStandardMaterial({
    color: '#1e1b4b',
    emissive: '#312e81',
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });

  const bolt = new THREE.Group();
  // Clean geometric `< / >` line-art glyph in 3D space
  const leftTop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.075), inkMat);
  leftTop.position.set(-0.46, 0.14, 0.06);
  leftTop.rotation.z = 0.65;
  bolt.add(leftTop);

  const leftBot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.075), inkMat);
  leftBot.position.set(-0.46, -0.14, 0.06);
  leftBot.rotation.z = -0.65;
  bolt.add(leftBot);

  const rightTop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.075), inkMat);
  rightTop.position.set(0.46, 0.14, 0.06);
  rightTop.rotation.z = -0.65;
  bolt.add(rightTop);

  const rightBot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.075), inkMat);
  rightBot.position.set(0.46, -0.14, 0.06);
  rightBot.rotation.z = 0.65;
  bolt.add(rightBot);

  const slash = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.08, 0.08),
    new THREE.MeshBasicMaterial({ color: '#4f46e5' }),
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
    renderer.toneMappingExposure = 1.38;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#e8eeff');
    scene.fog = new THREE.FogExp2('#dde6ff', 0.02);

    // Real studio environment reflections so all metals, clearcoat panels & glass eyes genuinely SHINE
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 140);
    camera.position.set(0, 2.25, 9.4);

    // Vivid OLED-bright studio lighting
    scene.add(new THREE.HemisphereLight('#ffffff', '#8fa6ff', 1.85));
    const keyLight = new THREE.DirectionalLight('#fffef8', 2.35);
    keyLight.position.set(6, 12, 10);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#a5b4fc', 1.65);
    rimLight.position.set(-10, 7, -8);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight('#e0f2fe', 0.95);
    fillLight.position.set(-6, 4, 12);
    scene.add(fillLight);

    // Warm studio accent light to make WALL-E's yellow paint & glass eyes pop vibrantly
    const heroAccent = new THREE.PointLight('#fff6d6', 2.4, 9.5);
    heroAccent.position.set(1.2, 3.2, 3.6);
    scene.add(heroAccent);

    // Undulating Satin Periwinkle Mountains
    const hillGeo = new THREE.PlaneGeometry(120, 62, 84, 48);
    hillGeo.rotateX(-Math.PI / 2);
    const posAttr = hillGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const valley = Math.min(1, Math.pow(Math.abs(x) / 24, 1.55));
      const backRise = Math.max(0, (-z - 6) / 28);
      const wave =
        Math.sin(x * 0.13 + z * 0.06) * 2.1 +
        Math.cos(x * 0.07 - z * 0.1) * 3.0;
      posAttr.setY(i, Math.max(0, (wave + 4.2) * (0.28 + valley * 0.92) * (0.25 + backRise * 1.15)));
    }
    hillGeo.computeVertexNormals();
    const hills = new THREE.Mesh(
      hillGeo,
      new THREE.MeshStandardMaterial({ color: '#b9c8f5', roughness: 0.62, metalness: 0.08 }),
    );
    hills.position.set(0, -0.35, -24);
    scene.add(hills);

    // Reflective frosted floor & subtle grid
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#ced9f8', roughness: 0.34, metalness: 0.12 }),
    );
    scene.add(floor);

    const grid = new THREE.GridHelper(90, 36, '#7f93de', '#a4b5ec');
    grid.position.y = 0.015;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.28;
    scene.add(grid);

    // CENTRAL 3D BOT standing DIRECTLY on the ground (no cubical pedestal!)
    // Drop your exact sculpted model at public/models/central-bot.glb to swap it in automatically.
    const bot = createCentralBot();
    bot.root.position.set(0, 0.02, 0);
    scene.add(bot.root);

    let customBotRoot: THREE.Object3D | null = null;
    let botMixer: THREE.AnimationMixer | null = null;
    let walleNeckBone: THREE.Object3D | null = null;
    let walleEyesBone: THREE.Object3D | null = null;
    let walleLeftArmBone: THREE.Object3D | null = null;
    let walleLeftHandBone: THREE.Object3D | null = null;
    let walleRightArmBone: THREE.Object3D | null = null;
    let walleRightHandBone: THREE.Object3D | null = null;
    let wallePupilLeft: THREE.Object3D | null = null;
    let wallePupilRight: THREE.Object3D | null = null;
    let wallePupilBaseL = new THREE.Vector3(-0.165, 2.26, 0.53);
    let wallePupilBaseR = new THREE.Vector3(0.165, 2.26, 0.53);
    const walleIdleTracked = new Set<string>();
    const walleRestQuat = new Map<string, THREE.Quaternion>();
    let smoothAim = 0;
    let smoothPointL = 0;
    let smoothPointR = 0;
    let smoothPupilX = 0;
    let smoothPupilY = 0;
    const smoothTargetL = new THREE.Vector3(-4.1, 2.05, -0.7);
    const smoothTargetR = new THREE.Vector3(4.1, 2.05, -0.7);
    const _shoulderPos = new THREE.Vector3();
    const _handPos = new THREE.Vector3();
    const _curDir = new THREE.Vector3();
    const _targetDir = new THREE.Vector3();
    const _qFull = new THREE.Quaternion();
    const _qIdent = new THREE.Quaternion();
    const _parentQ = new THREE.Quaternion();
    const _boneWorldQ = new THREE.Quaternion();

    // Mathematically aim a rigged shoulder bone so its hand tip points straight at targetWorld
    const aimArmAtWorldTarget = (
      shoulder: THREE.Object3D | null,
      handTip: THREE.Object3D | null,
      targetWorld: THREE.Vector3,
      blend: number,
    ) => {
      if (!shoulder || !handTip || !shoulder.parent || blend <= 0.005) return;
      shoulder.parent.updateWorldMatrix(true, true);
      shoulder.getWorldPosition(_shoulderPos);
      handTip.getWorldPosition(_handPos);

      _curDir.subVectors(_handPos, _shoulderPos);
      if (_curDir.lengthSq() < 1e-6) return;
      _curDir.normalize();

      _targetDir.subVectors(targetWorld, _shoulderPos);
      if (_targetDir.lengthSq() < 1e-6) return;
      _targetDir.normalize();

      _qFull.setFromUnitVectors(_curDir, _targetDir);
      _qIdent.identity().slerp(_qFull, clamp(blend, 0, 1));

      shoulder.parent.getWorldQuaternion(_parentQ);
      shoulder.getWorldQuaternion(_boneWorldQ);
      _boneWorldQ.premultiply(_qIdent);
      shoulder.quaternion.copy(_parentQ.invert().multiply(_boneWorldQ));
    };

    // Enhance a texture's color saturation, contrast & brightness via offscreen canvas
    const enhanceTextureVibrancy = (tex: THREE.Texture | null, filterCss: string) => {
      if (!tex || !tex.image) return;
      const img = tex.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap;
      const w = (img as HTMLImageElement).naturalWidth || (img as HTMLCanvasElement).width || 0;
      const h = (img as HTMLImageElement).naturalHeight || (img as HTMLCanvasElement).height || 0;
      if (w < 4 || h < 4) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.filter = filterCss;
        ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
        tex.image = canvas;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
      } catch {
        // Ignore if browser rejects canvas filter
      }
    };

    const gltfLoader = new GLTFLoader();
    gltfLoader.load(
      '/models/wall-e.glb',
      (gltf) => {
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);

        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 2.45 / maxDim;
        model.scale.setScalar(scale);

        // Recompute scaled bounds to sit flush directly on the floor (y = 0.02)
        const scaledBox = new THREE.Box3().setFromObject(model);
        const scaledCenter = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);
        model.position.x -= scaledCenter.x;
        model.position.z -= scaledCenter.z;
        model.position.y -= scaledBox.min.y;

        // Grab rigged shoulder & hand-tip bones so WALL-E points directly at each revealing feature
        walleNeckBone = model.getObjectByName('bone_019') ?? null;
        walleEyesBone = model.getObjectByName('bone_024') ?? null;
        walleLeftArmBone = model.getObjectByName('bone_052') ?? null;   // +X side (viewer's right)
        walleLeftHandBone = model.getObjectByName('bone_055') ?? model.getObjectByName('bone_054') ?? null;
        walleRightArmBone = model.getObjectByName('bone_066') ?? null;  // -X side (viewer's left)
        walleRightHandBone = model.getObjectByName('bone_069') ?? model.getObjectByName('bone_068') ?? null;
        [walleNeckBone, walleEyesBone, walleLeftArmBone, walleRightArmBone].forEach((b) => {
          if (b) walleRestQuat.set(b.name, b.quaternion.clone());
        });

        // Enhance WALL-E's colors, texture saturation, PBR sheen & glossy glass eye lenses
        const processedMaps = new Set<THREE.Texture>();
        model.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;

            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((m) => {
              if (!m || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) return;
              const mat = m as THREE.MeshStandardMaterial;
              const name = (mat.name || '').toLowerCase();

              if (name.includes('lens')) {
                mat.color.set('#d8f3ff');
                mat.roughness = 0.04;
                mat.metalness = 0.94;
                mat.envMapIntensity = 2.55;
                mat.emissive = new THREE.Color('#38bdf8');
                mat.emissiveIntensity = 0.45;
              } else if (name.includes('body')) {
                if (mat.map && !processedMaps.has(mat.map)) {
                  processedMaps.add(mat.map);
                  enhanceTextureVibrancy(mat.map, 'saturate(1.55) contrast(1.14) brightness(1.08)');
                }
                mat.color.offsetHSL(0, 0.22, 0.08);
                mat.roughness = 0.29;
                mat.metalness = 0.34;
                mat.envMapIntensity = 1.78;
              } else {
                if (mat.map && !processedMaps.has(mat.map)) {
                  processedMaps.add(mat.map);
                  enhanceTextureVibrancy(mat.map, 'saturate(1.30) contrast(1.12) brightness(1.08)');
                }
                mat.color.offsetHSL(0, 0.08, 0.09);
                mat.roughness = 0.28;
                mat.metalness = 0.62;
                mat.envMapIntensity = 1.85;
              }
              mat.needsUpdate = true;
            });
          }
        });

        // Start WALL-E's built-in idle skeletal animation
        if (gltf.animations && gltf.animations.length > 0) {
          botMixer = new THREE.AnimationMixer(model);
          const idleClip =
            gltf.animations.find((a) => a.name === 'WALE_Idle') || gltf.animations[0];
          idleClip.tracks.forEach((tr) => {
            walleIdleTracked.add(tr.name.split('.')[0]);
          });
          const action = botMixer.clipAction(idleClip);
          action.setEffectiveTimeScale(0.85);
          action.play();
        }

        const wrapper = new THREE.Group();
        wrapper.position.set(0, 0.02, 0);
        wrapper.add(model);

        // Attach crisp glowing eyeball pupils flush on WALL-E's two binocular lenses
        // ONLY these two pupils follow the mouse pointer direction!
        model.updateMatrixWorld(true);
        let lensBox: THREE.Box3 | null = null;
        model.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const m = (child as THREE.Mesh).material;
            const matName = Array.isArray(m)
              ? m.map((x) => x.name).join(' ').toLowerCase()
              : (m?.name || '').toLowerCase();
            if (matName.includes('lens')) {
              const b = new THREE.Box3().setFromObject(child);
              lensBox = lensBox ? lensBox.union(b) : b;
            }
          }
        });

        const makePupilGroup = () => {
          const g = new THREE.Group();
          const iris = new THREE.Mesh(
            new THREE.CircleGeometry(0.068, 24),
            new THREE.MeshBasicMaterial({ color: '#0284c7' }),
          );
          const pupil = new THREE.Mesh(
            new THREE.CircleGeometry(0.044, 24),
            new THREE.MeshBasicMaterial({ color: '#020617' }),
          );
          pupil.position.z = 0.002;
          const shine = new THREE.Mesh(
            new THREE.CircleGeometry(0.016, 16),
            new THREE.MeshBasicMaterial({ color: '#ffffff' }),
          );
          shine.position.set(-0.019, 0.021, 0.004);
          g.add(iris, pupil, shine);
          return g;
        };

        if (lensBox) {
          const lb = lensBox as THREE.Box3;
          const c = new THREE.Vector3();
          const sz = new THREE.Vector3();
          lb.getCenter(c);
          lb.getSize(sz);
          const eyeSpread = Math.max(0.14, sz.x * 0.28);
          wallePupilBaseL = new THREE.Vector3(c.x - eyeSpread, c.y, lb.max.z + 0.025);
          wallePupilBaseR = new THREE.Vector3(c.x + eyeSpread, c.y, lb.max.z + 0.025);
        }

        wallePupilLeft = makePupilGroup();
        wallePupilRight = makePupilGroup();
        wallePupilLeft.position.copy(wallePupilBaseL);
        wallePupilRight.position.copy(wallePupilBaseR);
        wrapper.add(wallePupilLeft, wallePupilRight);

        scene.add(wrapper);

        customBotRoot = wrapper;
        bot.root.visible = false;
      },
      undefined,
      () => {
        // Fallback: keep procedural tracked robot if /models/wall-e.glb fails to load
      },
    );

    // 4 FEATURE OBJECTS arranged around the central bot (revealed strictly one by one on scroll!)
    const featurePositions: Array<[number, number, number]> = [
      [-4.1, 2.05, -0.7], // Feature 1: Connect Website (left)
      [-2.35, 3.0, -3.2], // Feature 2: Knowledge Base (back-left)
      [2.35, 3.0, -3.2],  // Feature 3: 3D Bot Studio (back-right)
      [4.1, 2.05, -0.7],  // Feature 4: One-Line Embed (right)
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

    // 4 thin glowing lavender neon lines connecting the central bot to each feature object
    // Drawn progressively as each scroll stage completes!
    const lineMat = new THREE.MeshPhysicalMaterial({
      color: '#f3e8ff',
      emissive: '#c084fc',
      emissiveIntensity: 2.35,
      roughness: 0.08,
      clearcoat: 1.0,
    });
    const lineGlowMat = new THREE.MeshBasicMaterial({
      color: '#a855f7',
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const connectorMeshes: THREE.Mesh[] = [];
    const connectorGlowMeshes: THREE.Mesh[] = [];
    const totalIndicesList: number[] = [];
    const totalGlowIndicesList: number[] = [];

    featurePositions.forEach(([fx, fy, fz]) => {
      // Keep every control point cleanly ABOVE the floor (y >= 0.16) so lines never clip underground!
      const start = new THREE.Vector3(fx * 0.12, 0.18, fz * 0.12 + 0.1);
      const mid1 = new THREE.Vector3(fx * 0.44, 0.16, fz * 0.36);
      const mid2 = new THREE.Vector3(fx * 0.86, 0.28, fz * 0.84);
      const end = new THREE.Vector3(fx, fy - 1.12, fz);
      const curve = new THREE.CatmullRomCurve3([start, mid1, mid2, end]);

      const geo = new THREE.TubeGeometry(curve, 64, 0.022, 10, false);
      const mesh = new THREE.Mesh(geo, lineMat);
      const count = geo.index ? geo.index.count : geo.attributes.position.count;
      totalIndicesList.push(count);
      geo.setDrawRange(0, 0);
      scene.add(mesh);
      connectorMeshes.push(mesh);

      const glowGeo = new THREE.TubeGeometry(curve, 64, 0.056, 10, false);
      const glowMesh = new THREE.Mesh(glowGeo, lineGlowMat);
      const glowCount = glowGeo.index ? glowGeo.index.count : glowGeo.attributes.position.count;
      totalGlowIndicesList.push(glowCount);
      glowGeo.setDrawRange(0, 0);
      scene.add(glowMesh);
      connectorGlowMeshes.push(glowMesh);
    });

    // 3D Cinema Wind / Speed Streaks (rush past camera during fast zoom into the bot's eyes!)
    const streakCount = 96;
    const streakPositions = new Float32Array(streakCount * 6);
    const streakMeta: Array<{ x: number; y: number; z: number; len: number; speed: number }> = [];
    for (let i = 0; i < streakCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.45 + Math.random() * 5.2;
      const x = Math.cos(angle) * radius;
      const y = 2.6 + Math.sin(angle) * radius * 0.62;
      const z = -2 + Math.random() * 18;
      const len = 0.8 + Math.random() * 1.9;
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
      color: '#e0f2fe',
      transparent: true,
      opacity: 0,
    });
    const windStreaks = new THREE.LineSegments(streakGeo, streakMat);
    scene.add(windStreaks);

    // Subtle soft iris light flare right at the bot's binocular eyes for the portal pass-through
    const eyeFlare = new THREE.Mesh(
      new THREE.CircleGeometry(1.1, 32),
      new THREE.MeshBasicMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0,
        depthTest: false,
      }),
    );
    eyeFlare.position.set(0, 3.16, 0.72);
    scene.add(eyeFlare);

    // Mouse parallax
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
    // Start FAR & WIDE showing the serene landscape & lonely tracked bot centered on its pedestal
    const curPos = new THREE.Vector3(0, 4.6, 17.8);
    const curLook = new THREE.Vector3(0, 1.85, 0);
    let curFov = 42;
    let curRoll = 0;
    const targetPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();

    // Cinema-grade spline camera tracks: FAR establishing shot -> sweeping DOLLY-IN -> orbits -> grand pullback
    const camCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.0, 4.6, 17.8),   // 0: Hero FAR wide establishing shot
        new THREE.Vector3(-5.8, 2.3, 6.4),   // 1: Connect Website — dramatic dolly-in left 3/4 orbit
        new THREE.Vector3(-4.9, 3.8, 2.9),   // 2: Knowledge Base — elevated over-the-shoulder dolly
        new THREE.Vector3(0.0, 4.5, 5.2),    // (mid-arc sky bridge over central bot)
        new THREE.Vector3(5.3, 3.55, 3.5),   // 3: 3D Bot Studio — graceful right orbit
        new THREE.Vector3(6.0, 2.1, 6.8),    // 4: One-Line Embed — dynamic low right angle
        new THREE.Vector3(0.0, 4.35, 13.0),  // 5: Grand symmetrical pullback (all 4 features connected)
      ],
      false,
      'centripetal',
      0.5,
    );

    const lookCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.0, 1.85, 0.0),    // 0: Bot's eyes
        new THREE.Vector3(-2.4, 2.0, -0.45),  // 1: Bot pointing arm -> Infinity Loop
        new THREE.Vector3(-1.6, 2.5, -2.5),   // 2: Knowledge Base Network Hub
        new THREE.Vector3(0.0, 1.9, -1.6),    // (mid-arc bridge)
        new THREE.Vector3(1.8, 2.55, -2.5),   // 3: Waving Studio Bot
        new THREE.Vector3(2.55, 1.95, -0.45), // 4: One-Line Embed < / > node
        new THREE.Vector3(0.0, 1.85, -1.2),   // 5: Full constellation center
      ],
      false,
      'centripetal',
      0.5,
    );

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.elapsedTime;
      const p = clamp(progressRef.current, 0, 1);

      if (botMixer && !prefersReduced) {
        botMixer.update(dt);
      }

      // Reveal windows for the 4 features (each appears smoothly on its scroll)
      // 0.00..0.12 = Hero (Bot ONLY, no features, no lines)
      // 0.12..0.32 = Scroll 1: Connect Website + line 1
      // 0.32..0.52 = Scroll 2: Knowledge Base + line 2
      // 0.52..0.72 = Scroll 3: 3D Bot Studio + line 3
      // 0.72..0.92 = Scroll 4: One-Line Embed + line 4 (all 4 arranged around central bot!)
      // 0.92..1.00 = Scroll 5: Login / Register frosted popup
      const reveals = [
        smoothstep(0.11, 0.21, p),
        smoothstep(0.31, 0.41, p),
        smoothstep(0.51, 0.61, p),
        smoothstep(0.71, 0.81, p),
      ];
      const lineDraws = [
        smoothstep(0.17, 0.3, p),
        smoothstep(0.37, 0.5, p),
        smoothstep(0.57, 0.7, p),
        smoothstep(0.77, 0.89, p),
      ];

      // When Login/Auth mode is active, hide all 4 feature nodes & connector lines cleanly
      // so ONLY the serene luminous backdrop sits behind the Login card.
      if (authModeRef.current) {
        for (let i = 0; i < 4; i++) {
          featureGroups[i].visible = false;
          (connectorMeshes[i].geometry as THREE.BufferGeometry).setDrawRange(0, 0);
          (connectorGlowMeshes[i].geometry as THREE.BufferGeometry).setDrawRange(0, 0);
        }
        bot.root.visible = false;
        if (customBotRoot) customBotRoot.visible = false;
      } else {
        bot.root.visible = !customBotRoot;
        if (customBotRoot) customBotRoot.visible = true;
        // Update each feature object visibility, scale, gentle hover, and progressive neon line draw
        for (let i = 0; i < 4; i++) {
          const rv = reveals[i];
          const g = featureGroups[i];
          g.visible = rv > 0.01;
          const s = 0.2 + rv * 0.78;
          g.scale.setScalar(s);
          g.position.y = featurePositions[i][1] + (prefersReduced ? 0 : Math.sin(t * 1.4 + i * 1.5) * 0.1);
          g.lookAt(camera.position.x, g.position.y, camera.position.z);

          const drawCount = Math.floor(totalIndicesList[i] * lineDraws[i]);
          const glowDrawCount = Math.floor(totalGlowIndicesList[i] * lineDraws[i]);
          (connectorMeshes[i].geometry as THREE.BufferGeometry).setDrawRange(0, drawCount);
          (connectorGlowMeshes[i].geometry as THREE.BufferGeometry).setDrawRange(0, glowDrawCount);
        }
      }

      // Feature-specific internal animations
      if (!prefersReduced) {
        const u = (t * 0.32) % 1;
        f1.comet.position.copy(f1.curve.getPointAt(u));
        f2.globe.rotation.y = t * 0.45;
        f3.waveArm.rotation.z = Math.sin(t * 4.2) * 0.38;
        f4.bolt.rotation.z = Math.sin(t * 1.6) * 0.08;
      }

      // Central Bot gentle breathing + turning & POINTING arm toward the currently revealing feature!
      if (!prefersReduced) {
        bot.root.position.y = 0.02 + Math.sin(t * 1.8) * 0.025;
        if (customBotRoot) {
          customBotRoot.position.y = 0.02 + Math.sin(t * 1.8) * 0.025;
        }
      }

      let targetBotYaw = 0;
      let targetLeftArmZ = 0;
      let targetLeftArmX = 0;
      let targetRightArmZ = 0;
      let targetRightArmX = 0;
      let targetEyeX = pointerX * 0.055;
      let targetEyeY = -pointerY * 0.04;

      if (authModeRef.current || p >= 0.88) {
        // Final panoramic & login pose: proud welcoming front pose, eyes look at viewer
        targetBotYaw = Math.sin(t * 0.6) * 0.08;
        targetLeftArmX = -0.35;
        targetRightArmX = -0.35;
        targetEyeX = pointerX * 0.045;
        targetEyeY = -pointerY * 0.03;
      } else if (p >= 0.72) {
        // Point & look right at Feature 4 (One-Line Embed)
        targetBotYaw = 0.52;
        targetRightArmZ = 1.15;
        targetRightArmX = -0.35;
        targetEyeX = 0.085;
        targetEyeY = 0.015;
      } else if (p >= 0.52) {
        // Point & look back-right at Feature 3 (3D Bot Studio)
        targetBotYaw = 0.36;
        targetRightArmZ = 1.45;
        targetRightArmX = -0.65;
        targetEyeX = 0.075;
        targetEyeY = 0.05;
      } else if (p >= 0.32) {
        // Point & look back-left at Feature 2 (Knowledge Base)
        targetBotYaw = -0.36;
        targetLeftArmZ = -1.45;
        targetLeftArmX = -0.65;
        targetEyeX = -0.075;
        targetEyeY = 0.05;
      } else if (p >= 0.12) {
        // Point & look left at Feature 1 (Connect Website)
        targetBotYaw = -0.52;
        targetLeftArmZ = -1.15;
        targetLeftArmX = -0.35;
        targetEyeX = -0.085;
        targetEyeY = 0.015;
      }

      bot.root.rotation.y += (targetBotYaw - bot.root.rotation.y) * 0.08;
      if (customBotRoot) {
        // Calm, grounded upright stance — ZERO mouse sensitivity on body, neck, or arms!
        const featureYaw = authModeRef.current || p >= 0.88 || p < 0.12 ? 0 : targetBotYaw * 0.55;
        smoothAim += (featureYaw - smoothAim) * 0.07;
        customBotRoot.rotation.set(0, smoothAim, 0);
        customBotRoot.position.x = 0;

        // Point ONLY the matching hand toward the revealing feature; keep the other hand neutral!
        // Viewer's left features (p: 0.12..0.52) -> bone_066 (-X arm).
        // Viewer's right features (p: 0.52..0.88) -> bone_052 (+X arm).
        const isLeftFeature = !authModeRef.current && p >= 0.12 && p < 0.52;
        const isRightFeature = !authModeRef.current && p >= 0.52 && p < 0.88;
        const targetPL = isLeftFeature ? 1.0 : 0.0;
        const targetPR = isRightFeature ? 1.0 : 0.0;
        smoothPointL += (targetPL - smoothPointL) * 0.08;
        smoothPointR += (targetPR - smoothPointR) * 0.08;

        // Reset untracked bones if needed (all 4 are tracked by WALE_Idle, so mixer resets them each frame)
        if (walleRightArmBone && !walleIdleTracked.has(walleRightArmBone.name)) {
          const r = walleRestQuat.get(walleRightArmBone.name);
          if (r) walleRightArmBone.quaternion.copy(r);
        }
        if (walleLeftArmBone && !walleIdleTracked.has(walleLeftArmBone.name)) {
          const r = walleRestQuat.get(walleLeftArmBone.name);
          if (r) walleLeftArmBone.quaternion.copy(r);
        }

        // Smoothly aim the matching arm straight toward the active feature's 3D world coordinates
        if (p >= 0.12 && p < 0.32) {
          smoothTargetL.lerp(featureGroups[0].position, 0.12);
        } else if (p >= 0.32 && p < 0.52) {
          smoothTargetL.lerp(featureGroups[1].position, 0.12);
        }
        if (p >= 0.52 && p < 0.72) {
          smoothTargetR.lerp(featureGroups[2].position, 0.12);
        } else if (p >= 0.72 && p < 0.88) {
          smoothTargetR.lerp(featureGroups[3].position, 0.12);
        }

        // bone_066 (-X) points at viewer-left features; bone_052 (+X) points at viewer-right features
        aimArmAtWorldTarget(walleRightArmBone, walleRightHandBone, smoothTargetL, smoothPointL);
        aimArmAtWorldTarget(walleLeftArmBone, walleLeftHandBone, smoothTargetR, smoothPointR);

        // ONLY the two eyeball pupils smoothly track the mouse pointer direction!
        smoothPupilX += (pointerX * 0.036 - smoothPupilX) * 0.16;
        smoothPupilY += (-pointerY * 0.028 - smoothPupilY) * 0.16;
        if (wallePupilLeft) {
          wallePupilLeft.position.set(
            wallePupilBaseL.x + smoothPupilX,
            wallePupilBaseL.y + smoothPupilY,
            wallePupilBaseL.z,
          );
        }
        if (wallePupilRight) {
          wallePupilRight.position.set(
            wallePupilBaseR.x + smoothPupilX,
            wallePupilBaseR.y + smoothPupilY,
            wallePupilBaseR.z,
          );
        }
      }
      bot.head.rotation.y += (targetEyeX * 2.2 - bot.head.rotation.y) * 0.08;
      bot.head.rotation.x += (-targetEyeY * 1.4 - bot.head.rotation.x) * 0.08;
      for (const pupil of bot.eyePupils) {
        pupil.position.x += (targetEyeX - pupil.position.x) * 0.14;
        pupil.position.y += (targetEyeY - pupil.position.y) * 0.14;
      }
      bot.leftArm.rotation.z += (targetLeftArmZ - bot.leftArm.rotation.z) * 0.09;
      bot.leftArm.rotation.x += (targetLeftArmX - bot.leftArm.rotation.x) * 0.09;
      bot.rightArm.rotation.z += (targetRightArmZ - bot.rightArm.rotation.z) * 0.09;
      bot.rightArm.rotation.x += (targetRightArmX - bot.rightArm.rotation.x) * 0.09;

      // Cinematic spline camera movement + subtle FOV breathing + banking roll + FAST EYE-DIVE PORTAL
      let targetFov = 40;
      let targetRoll = 0;

      // Eye-dive progress (0 before p=0.85, silky ease 0 -> 1 across p=0.85..0.99)
      const diveT = authModeRef.current ? 0 : smoothstep(0.85, 0.99, p);
      const windIntensity = authModeRef.current
        ? 0
        : Math.sin(diveT * Math.PI); // peaks smoothly in the middle of the rush!

      if (authModeRef.current) {
        // Serene slow cinema orbit behind the frosted login popup
        const driftX = prefersReduced ? 0 : Math.sin(t * 0.22) * 1.35;
        const driftY = prefersReduced ? 0 : Math.cos(t * 0.18) * 0.22;
        targetPos.set(driftX + pointerX * 0.45, 3.55 + driftY - pointerY * 0.18, 13.6);
        targetLook.set(0, 1.9, -1.2);
        targetFov = 42;
        targetRoll = prefersReduced ? 0 : Math.sin(t * 0.2) * 0.012;
      } else if (p > 0.85) {
        // Ultra-smooth cinematic optical glide straight into the bot's glowing blue eyes (y = 2.32 when bot stands on ground)
        const accel = diveT * diveT * diveT * (diveT * (diveT * 6 - 15) + 10); // smootherstep quintic curve!
        targetPos.set(
          lerp(0, 0.0, accel),
          lerp(4.35, 2.32, accel),
          lerp(13.0, 1.55, accel),
        );
        targetLook.set(0, lerp(1.55, 2.32, accel), 0.12);
        // Gentle optical lens zoom
        targetFov = 42 + windIntensity * 11;
        targetRoll = prefersReduced ? 0 : windIntensity * 0.018;
        // Center bot's head straight at viewer gracefully
        bot.root.rotation.y += (0 - bot.root.rotation.y) * 0.14;
        bot.head.rotation.y += (0 - bot.head.rotation.y) * 0.14;
        bot.head.rotation.x += (0 - bot.head.rotation.x) * 0.14;
      } else {
        const splineU = clamp(p / 0.85, 0, 1);
        camCurve.getPointAt(splineU, targetPos);
        lookCurve.getPointAt(splineU, targetLook);

        // Tactile micro-breathing & pointer parallax
        if (!prefersReduced) {
          targetPos.x += Math.sin(t * 0.45) * 0.16 + pointerX * 0.55;
          targetPos.y += Math.cos(t * 0.38) * 0.1 - pointerY * 0.24;
        }

        // Dynamic dolly-FOV breathing across angles (wide establishing -> tight dolly-in -> constellation pullback)
        targetFov = splineU < 0.2 ? 42 - splineU * 20 : 38 + Math.sin(splineU * Math.PI) * 3.5 + (splineU > 0.78 ? (splineU - 0.78) * 16 : 0);

        // Subtle banking roll into left/right sweeping orbits
        if (splineU > 0.08 && splineU < 0.46) {
          targetRoll = -0.028 * Math.sin(((splineU - 0.08) / 0.38) * Math.PI);
        } else if (splineU >= 0.5 && splineU < 0.88) {
          targetRoll = 0.028 * Math.sin(((splineU - 0.5) / 0.38) * Math.PI);
        }
      }

      // Animate gentle rushing wind/speed streaks during the eye-dive
      streakMat.opacity = prefersReduced ? 0 : windIntensity * 0.36;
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

      // Luminous flash bloom right as camera passes through the bot's eyes
      const flareMat = eyeFlare.material as THREE.MeshBasicMaterial;
      flareMat.opacity = authModeRef.current ? 0 : clamp((diveT - 0.74) / 0.26, 0, 1) * 0.88;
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
      if (botMixer) botMixer.stopAllAction();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      hillGeo.dispose();
      streakGeo.dispose();
      streakMat.dispose();
      for (const tex of bot.textures) {
        tex.dispose();
      }
      envTarget.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none"
      style={{
        background: 'linear-gradient(180deg, #dde4fb 0%, #cfd9f8 65%, #9caee8 100%)',
      }}
    />
  );
}
