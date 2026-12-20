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

/** Generate a detailed radial sapphire-violet glass eye iris texture */
function createIrisTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.fillStyle = '#070616';
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(c, c, size * 0.14, c, c, size * 0.44);
  grad.addColorStop(0, '#070616');
  grad.addColorStop(0.24, '#4c1d95');
  grad.addColorStop(0.52, '#7040e8');
  grad.addColorStop(0.76, '#38bdf8');
  grad.addColorStop(0.92, '#8b5cf6');
  grad.addColorStop(1, '#070616');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, size * 0.44, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(221,214,254,0.45)' : 'rgba(57,33,111,0.45)';
    ctx.lineWidth = i % 4 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * size * 0.17, c + Math.sin(a) * size * 0.17);
    ctx.lineTo(c + Math.cos(a) * size * 0.41, c + Math.sin(a) * size * 0.41);
    ctx.stroke();
  }

  ctx.fillStyle = '#050412';
  ctx.beginPath();
  ctx.arc(c, c, size * 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Crisp studio catchlights
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.beginPath();
  ctx.ellipse(c - size * 0.11, c - size * 0.12, size * 0.08, size * 0.055, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(230,222,255,0.8)';
  ctx.beginPath();
  ctx.arc(c + size * 0.12, c + size * 0.11, size * 0.032, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Generate a clean, smooth, brand-new satin finish texture (zero rust, zero dirt, zero scratches) */
function createCleanStudioPanelTexture(baseHex: string, highlightHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, highlightHex);
  grad.addColorStop(0.55, baseHex);
  grad.addColorStop(1, baseHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle precision inset bezel line
  ctx.strokeStyle = 'rgba(112, 64, 232, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Build the brand-new, clean, cute EmbedFlow Tracked AI Assistant Mascot */
function createCentralBot(): {
  root: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  chestCore: THREE.Mesh;
  eyePupils: THREE.Group[];
  eyelids: THREE.Mesh[];
  textures: THREE.Texture[];
} {
  const root = new THREE.Group();

  const ivoryTex = createCleanStudioPanelTexture('#faf7ff', '#ffffff');
  const goldenTex = createCleanStudioPanelTexture('#fbbf24', '#fde68a');
  const irisTex = createIrisTexture();

  const ivoryMat = new THREE.MeshPhysicalMaterial({
    map: ivoryTex,
    roughness: 0.14,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const goldenMat = new THREE.MeshPhysicalMaterial({
    map: goldenTex,
    roughness: 0.18,
    metalness: 0.24,
    clearcoat: 0.96,
    clearcoatRoughness: 0.08,
  });
  const violetAccentMat = new THREE.MeshPhysicalMaterial({
    color: '#7040e8',
    emissive: '#5b21b6',
    emissiveIntensity: 0.45,
    roughness: 0.16,
    metalness: 0.3,
    clearcoat: 0.9,
  });
  const lavenderGlowMat = new THREE.MeshStandardMaterial({
    color: '#c4b5fd',
    emissive: '#8b5cf6',
    emissiveIntensity: 1.25,
    roughness: 0.15,
  });
  const treadMat = new THREE.MeshPhysicalMaterial({
    color: '#2a2444',
    roughness: 0.34,
    metalness: 0.42,
    clearcoat: 0.45,
  });
  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: '#cbd5e1',
    roughness: 0.2,
    metalness: 0.72,
    clearcoat: 0.7,
  });
  const darkSlateMat = new THREE.MeshPhysicalMaterial({
    color: '#17152f',
    roughness: 0.22,
    metalness: 0.55,
    clearcoat: 0.75,
  });
  const eyeGlass = new THREE.MeshPhysicalMaterial({
    color: '#070616',
    emissive: '#7040e8',
    emissiveIntensity: 0.28,
    roughness: 0.03,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
  });
  const eyeGlint = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  // 1. Sleek Beveled Tank Treads (clean dark violet-slate + titanium hubs + lavender glow rings)
  const treadShape = new THREE.Shape();
  treadShape.moveTo(-0.5, 0.0);
  treadShape.lineTo(0.54, 0.0);
  treadShape.quadraticCurveTo(0.7, 0.0, 0.64, 0.18);
  treadShape.lineTo(0.28, 0.68);
  treadShape.quadraticCurveTo(0.16, 0.82, 0.0, 0.74);
  treadShape.lineTo(-0.44, 0.34);
  treadShape.quadraticCurveTo(-0.6, 0.2, -0.5, 0.0);

  const treadGeo = new THREE.ExtrudeGeometry(treadShape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 3,
  });

  for (const side of [-1, 1]) {
    const tread = new THREE.Mesh(treadGeo, treadMat);
    tread.position.set(side * 0.74 - 0.18, 0.02, -0.1);
    tread.rotation.y = Math.PI / 2;
    root.add(tread);

    // Clean titanium wheel hubs + subtle glowing lavender hub rings
    for (const [wy, wz, wr] of [
      [0.2, -0.3, 0.135],
      [0.2, 0.26, 0.135],
      [0.54, 0.02, 0.115],
    ] as Array<[number, number, number]>) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, 0.42, 20), titaniumMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 0.74, wy, wz);
      root.add(wheel);

      const hubRing = new THREE.Mesh(
        new THREE.TorusGeometry(wr * 0.68, 0.015, 10, 24),
        lavenderGlowMat,
      );
      hubRing.rotation.y = Math.PI / 2;
      hubRing.position.set(side * 0.96, wy, wz);
      root.add(hubRing);
    }

    // Smooth golden-yellow track fender arch
    const fender = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.6, 0.56, 4, 0.04), goldenMat);
    fender.position.set(side * 0.56, 0.72, -0.02);
    fender.rotation.x = 0.2;
    root.add(fender);
  }

  // 2. Smooth Ivory-White & Soft Golden-Yellow Torso
  const torso = new THREE.Mesh(new RoundedBoxGeometry(1.12, 0.98, 0.94, 5, 0.12), ivoryMat);
  torso.position.set(0, 0.92, 0);
  root.add(torso);

  // Warm golden-yellow chest armor insert
  const goldenChest = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.46, 0.1, 4, 0.05), goldenMat);
  goldenChest.position.set(0, 0.76, 0.45);
  root.add(goldenChest);

  // Top collar trim in soft violet accent
  const topTrim = new THREE.Mesh(new RoundedBoxGeometry(1.14, 0.08, 0.96, 4, 0.03), violetAccentMat);
  topTrim.position.set(0, 1.4, 0);
  root.add(topTrim);

  // Sleek dark-navy glass chest display panel
  const panel = new THREE.Mesh(new RoundedBoxGeometry(0.88, 0.26, 0.08, 4, 0.035), darkSlateMat);
  panel.position.set(0, 1.2, 0.45);
  root.add(panel);

  // Left chest optical ring
  const lensRing = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.02, 12, 24), titaniumMat);
  lensRing.position.set(-0.28, 1.2, 0.495);
  root.add(lensRing);

  // Glowing violet AI status core on chest
  const chestCore = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 16), lavenderGlowMat);
  chestCore.position.set(0.25, 1.2, 0.495);
  root.add(chestCore);

  // 3 luminous lavender charge bars
  for (let b = 0; b < 3; b++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.095, 0.03), lavenderGlowMat);
    bar.position.set(-0.04 + b * 0.068, 1.2, 0.495);
    root.add(bar);
  }

  // 3. Clean Articulated Ivory & Golden Arms with Rounded Futuristic Hands
  const makeArm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.65, 1.1, 0.06);

    const mount = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 16), titaniumMat);
    shoulder.add(mount);

    const upperArm = new THREE.Mesh(new RoundedBoxGeometry(0.19, 0.52, 0.21, 4, 0.06), ivoryMat);
    upperArm.position.set(side * 0.14, -0.25, 0.12);
    upperArm.rotation.z = side * 0.22;
    upperArm.rotation.x = -0.2;
    shoulder.add(upperArm);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.1, 16), goldenMat);
    cuff.position.set(side * 0.21, -0.5, 0.19);
    shoulder.add(cuff);

    const handPalm = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.16, 0.18, 4, 0.05), ivoryMat);
    handPalm.position.set(side * 0.22, -0.62, 0.23);
    shoulder.add(handPalm);

    // Cute soft violet LED fingertip accent
    const handDot = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 12), lavenderGlowMat);
    handDot.position.set(side * 0.22, -0.62, 0.32);
    shoulder.add(handDot);

    return shoulder;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  root.add(leftArm);
  root.add(rightArm);

  // 4. Clean Titanium Neck + Adorable Binocular Camera Eyes with Blinking Eyelids
  const head = new THREE.Group();
  head.position.set(0, 1.44, 0);
  root.add(head);

  const neckBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.12, 20), titaniumMat);
  neckBase.position.y = 0.05;
  head.add(neckBase);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.52, 20), goldenMat);
  neck.position.y = 0.34;
  head.add(neck);

  const neckJoint = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 16), titaniumMat);
  neckJoint.position.y = 0.62;
  head.add(neckJoint);

  // Clean violet-accented binocular eye bridge
  const bridge = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.24, 0.32, 4, 0.06), titaniumMat);
  bridge.position.set(0, 0.88, 0.04);
  head.add(bridge);

  // Tiny cute violet antenna crest on top of bridge
  const antStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.18, 10), titaniumMat);
  antStem.position.set(0, 1.08, 0.02);
  head.add(antStem);
  const antOrb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 14), lavenderGlowMat);
  antOrb.position.set(0, 1.19, 0.02);
  head.add(antOrb);

  const eyePupils: THREE.Group[] = [];
  const eyelids: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const podGroup = new THREE.Group();
    podGroup.position.set(side * 0.35, 0.88, 0.04);
    podGroup.rotation.z = -side * 0.12; // friendly expressive tilt

    // Smooth polished ivory-white outer binocular housing
    const outerPod = new THREE.Mesh(new THREE.SphereGeometry(0.39, 32, 28), ivoryMat);
    outerPod.scale.set(1.08, 0.96, 0.88);
    podGroup.add(outerPod);

    // Subtle violet bezel ring around each camera eye
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.022, 14, 32), violetAccentMat);
    bezel.position.z = 0.31;
    podGroup.add(bezel);

    // Movable iris/pupil assembly
    const pupilGroup = new THREE.Group();
    pupilGroup.position.set(0, 0, 0.22);

    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.23, 28, 28), eyeGlass);
    pupilGroup.add(lens);

    const irisDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.195, 32),
      new THREE.MeshBasicMaterial({ map: irisTex }),
    );
    irisDisc.position.set(0, 0, 0.212);
    pupilGroup.add(irisDisc);

    const irisRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.175, 0.015, 12, 28),
      new THREE.MeshBasicMaterial({ color: '#a78bfa' }),
    );
    irisRim.position.set(0, 0, 0.215);
    pupilGroup.add(irisRim);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 12), eyeGlint);
    glint.position.set(-0.068, 0.075, 0.222);
    pupilGroup.add(glint);

    podGroup.add(pupilGroup);
    eyePupils.push(pupilGroup);

    // Upper blinking eyelid shutter (scales Y during occasional natural blinks)
    const eyelid = new THREE.Mesh(
      new THREE.SphereGeometry(0.25, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
      ivoryMat,
    );
    eyelid.position.set(0, 0.04, 0.23);
    eyelid.scale.set(1, 0.02, 0.85);
    eyelid.visible = false;
    podGroup.add(eyelid);
    eyelids.push(eyelid);

    head.add(podGroup);
  }

  return {
    root,
    head,
    leftArm,
    rightArm,
    chestCore,
    eyePupils,
    eyelids,
    textures: [ivoryTex, goldenTex, irisTex],
  };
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
    scene.background = new THREE.Color('#E6DEFF');
    scene.fog = new THREE.FogExp2('#D5C5FF', 0.014);

    // Real studio environment reflections so all metals, clearcoat panels & glass eyes genuinely SHINE
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 140);
    camera.position.set(-1.45, 2.35, 8.8);

    // Rich studio lighting for clean ivory-white & golden-yellow mascot + lavender depth
    scene.add(new THREE.HemisphereLight('#ffffff', '#9F85F7', 2.05));
    const keyLight = new THREE.DirectionalLight('#fffef8', 2.45);
    keyLight.position.set(6, 12, 10);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#A855F7', 1.9);
    rimLight.position.set(-10, 7, -8);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight('#E6DEFF', 1.15);
    fillLight.position.set(-6, 4, 12);
    scene.add(fillLight);

    const heroAccent = new THREE.PointLight('#fff9e6', 2.4, 10.5);
    heroAccent.position.set(1.2, 3.2, 3.8);
    scene.add(heroAccent);

    // Undulating Satin Deep-Lavender Hills (clear contrast against #E6DEFF sky)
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
      new THREE.MeshStandardMaterial({ color: '#B7A2F5', roughness: 0.52, metalness: 0.08 }),
    );
    hills.position.set(0, -0.35, -24);
    scene.add(hills);

    // Reflective Lavender Studio Floor & Clearly Visible Violet Grid
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140).rotateX(-Math.PI / 2),
      new THREE.MeshPhysicalMaterial({
        color: '#DCD0FF',
        roughness: 0.16,
        metalness: 0.1,
        clearcoat: 1.0,
        clearcoatRoughness: 0.12,
      }),
    );
    scene.add(floor);

    const grid = new THREE.GridHelper(90, 36, '#7040E8', '#A78BFA');
    grid.position.y = 0.015;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.34;
    scene.add(grid);

    // Subtle Glowing Lavender Platform beneath the Mascot
    const platformDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1.75, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: '#8B5CF6',
        transparent: true,
        opacity: 0.22,
      }),
    );
    platformDisc.position.set(0, 0.022, 0);
    scene.add(platformDisc);

    const floorRing = new THREE.Mesh(
      new THREE.RingGeometry(1.74, 1.84, 72).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: '#7040E8',
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      }),
    );
    floorRing.position.set(0, 0.028, 0);
    scene.add(floorRing);

    const floorOuterRing = new THREE.Mesh(
      new THREE.RingGeometry(2.15, 2.2, 72).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: '#A855F7',
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
      }),
    );
    floorOuterRing.position.set(0, 0.026, 0);
    scene.add(floorOuterRing);

    // Clearly Visible Dual Orbital Rings around the Robot
    const orbitRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.65, 0.024, 16, 96),
      new THREE.MeshBasicMaterial({
        color: '#8B5CF6',
        transparent: true,
        opacity: 0.74,
      }),
    );
    orbitRing.position.set(0, 1.45, -0.15);
    orbitRing.rotation.set(Math.PI * 0.44, 0.18, -0.12);
    scene.add(orbitRing);

    const orbitRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(3.05, 0.016, 14, 96),
      new THREE.MeshBasicMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.66,
      }),
    );
    orbitRing2.position.set(0, 1.5, -0.15);
    orbitRing2.rotation.set(Math.PI * 0.58, -0.24, 0.18);
    scene.add(orbitRing2);

    // Floating Translucent Lavender Glass Orbs
    const ambientOrbs: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];
    const orbCoords: Array<[number, number, number, number]> = [
      [-2.8, 3.2, -2.1, 0.17],
      [2.9, 3.4, -1.8, 0.16],
      [3.4, 1.15, 0.5, 0.14],
      [-3.2, 1.3, 0.4, 0.13],
      [0.6, 4.1, -3.2, 0.15],
    ];
    orbCoords.forEach(([ox, oy, oz, r], idx) => {
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(r, 24, 24),
        new THREE.MeshPhysicalMaterial({
          color: '#A78BFA',
          emissive: '#7040E8',
          emissiveIntensity: 0.48,
          roughness: 0.1,
          metalness: 0.12,
          clearcoat: 1.0,
        }),
      );
      orb.position.set(ox, oy, oz);
      scene.add(orb);
      ambientOrbs.push({ mesh: orb, baseY: oy, phase: idx * 1.4 });
    });

    // 64 Soft Glowing Lavender Floating Particles
    const particleCount = 64;
    const particlePos = new Float32Array(particleCount * 3);
    const particleSeeds: Array<{ baseX: number; baseY: number; speed: number; phase: number }> = [];
    for (let i = 0; i < particleCount; i++) {
      const px = (Math.random() - 0.5) * 18;
      const py = 0.4 + Math.random() * 5.8;
      const pz = -8 + Math.random() * 14;
      particlePos[i * 3] = px;
      particlePos[i * 3 + 1] = py;
      particlePos[i * 3 + 2] = pz;
      particleSeeds.push({
        baseX: px,
        baseY: py,
        speed: 0.4 + Math.random() * 0.7,
        phase: Math.random() * Math.PI * 2,
      });
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePos, 3));
    const particleMat = new THREE.PointsMaterial({
      color: '#7040E8',
      size: 0.095,
      transparent: true,
      opacity: 0.58,
    });
    const floatingParticles = new THREE.Points(particleGeo, particleMat);
    scene.add(floatingParticles);

    // CENTRAL BOT: Load /models/wall-e.glb and pixel-clean all rust, dust & dullness
    const bot = createCentralBot();
    bot.root.position.set(0, 0.02, 0);
    scene.add(bot.root);

    let customBotRoot: THREE.Object3D | null = null;
    let botMixer: THREE.AnimationMixer | null = null;
    let walleLeftArmBone: THREE.Object3D | null = null;
    let walleLeftHandBone: THREE.Object3D | null = null;
    let walleRightArmBone: THREE.Object3D | null = null;
    let walleRightHandBone: THREE.Object3D | null = null;
    const walleIdleTracked = new Set<string>();
    const walleRestQuat = new Map<string, THREE.Quaternion>();
    let smoothAim = 0;
    let smoothPointL = 0;
    let smoothPointR = 0;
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

    // Pixel-level de-rusting & brightening: strips brown rust, dirt, dust & dullness cleanly
    const deRustAndBrightenTexture = (tex: THREE.Texture | null, mode: 'body' | 'extrem') => {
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
        ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;

        const hslToRgb = (hh: number, ss: number, ll: number): [number, number, number] => {
          const q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss;
          const p = 2 * ll - q;
          const hue2rgb = (t: number) => {
            if (t < 0) t += 1;
            if (t > 1) t -= 1;
            if (t < 1 / 6) return p + (q - p) * 6 * t;
            if (t < 1 / 2) return q;
            if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
            return p;
          };
          return [
            Math.round(hue2rgb(hh + 1 / 3) * 255),
            Math.round(hue2rgb(hh) * 255),
            Math.round(hue2rgb(hh - 1 / 3) * 255),
          ];
        };

        for (let i = 0; i < d.length; i += 4) {
          const r = d[i] / 255;
          const g = d[i + 1] / 255;
          const b = d[i + 2] / 255;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const l = (max + min) / 2;
          let hHue = 0;
          let s = 0;
          if (max !== min) {
            const diff = max - min;
            s = l > 0.5 ? diff / (2 - max - min) : diff / (max + min);
            if (max === r) hHue = (g - b) / diff + (g < b ? 6 : 0);
            else if (max === g) hHue = (b - r) / diff + 2;
            else hHue = (r - g) / diff + 4;
            hHue /= 6;
          }

          if (mode === 'body') {
            if (l < 0.16) {
              // Crisp dark navy-slate panel seams/buttons
              const [nr, ng, nb] = hslToRgb(0.68, 0.25, Math.max(0.08, l));
              d[i] = nr;
              d[i + 1] = ng;
              d[i + 2] = nb;
            } else if (s < 0.14 && l > 0.62) {
              // Clean bright ivory-white accents
              const [nr, ng, nb] = hslToRgb(0.72, 0.05, Math.min(0.97, l + 0.14));
              d[i] = nr;
              d[i + 1] = ng;
              d[i + 2] = nb;
            } else {
              // Replace all rusty/brown/dull yellow with clean, bright golden-amber yellow
              const cleanL = Math.min(0.78, Math.max(0.58, l * 1.18 + 0.14));
              const [nr, ng, nb] = hslToRgb(0.122, 0.94, cleanL);
              d[i] = nr;
              d[i + 1] = ng;
              d[i + 2] = nb;
            }
          } else {
            if (l > 0.34) {
              // Clean dusty tan/grime off eye pods & arms -> crisp bright ivory-white / silver
              const cleanL = Math.min(0.96, Math.max(0.76, l * 1.16 + 0.18));
              const [nr, ng, nb] = hslToRgb(0.72, 0.06, cleanL);
              d[i] = nr;
              d[i + 1] = ng;
              d[i + 2] = nb;
            } else {
              // Clean treads/joints -> deep uniform titanium-violet slate
              const cleanL = Math.max(0.14, Math.min(0.32, l * 1.15));
              const [nr, ng, nb] = hslToRgb(0.7, 0.22, cleanL);
              d[i] = nr;
              d[i + 1] = ng;
              d[i + 2] = nb;
            }
          }
        }
        ctx.putImageData(imgData, 0, 0);
        tex.image = canvas;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
      } catch {
        // Fallback if canvas pixel read fails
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

        const scaledBox = new THREE.Box3().setFromObject(model);
        const scaledCenter = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);
        model.position.x -= scaledCenter.x;
        model.position.z -= scaledCenter.z;
        model.position.y -= scaledBox.min.y;

        walleLeftArmBone = model.getObjectByName('bone_052') ?? null;
        walleLeftHandBone = model.getObjectByName('bone_055') ?? model.getObjectByName('bone_054') ?? null;
        walleRightArmBone = model.getObjectByName('bone_066') ?? null;
        walleRightHandBone = model.getObjectByName('bone_069') ?? model.getObjectByName('bone_068') ?? null;
        [walleLeftArmBone, walleRightArmBone].forEach((b) => {
          if (b) walleRestQuat.set(b.name, b.quaternion.clone());
        });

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
                mat.color.set('#E0F4FF');
                mat.roughness = 0.02;
                mat.metalness = 0.95;
                mat.envMapIntensity = 2.8;
                mat.emissive = new THREE.Color('#38BDF8');
                mat.emissiveIntensity = 0.28;
                mat.normalMap = null;
              } else if (name.includes('body')) {
                if (mat.map && !processedMaps.has(mat.map)) {
                  processedMaps.add(mat.map);
                  deRustAndBrightenTexture(mat.map, 'body');
                }
                // Remove pitted rust normal map so body looks brand-new & smooth
                mat.normalMap = null;
                mat.roughness = 0.22;
                mat.metalness = 0.26;
                mat.envMapIntensity = 1.95;
              } else {
                if (mat.map && !processedMaps.has(mat.map)) {
                  processedMaps.add(mat.map);
                  deRustAndBrightenTexture(mat.map, 'extrem');
                }
                mat.normalMap = null;
                mat.roughness = 0.2;
                mat.metalness = 0.52;
                mat.envMapIntensity = 2.0;
              }
              mat.needsUpdate = true;
            });
          }
        });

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
        scene.add(wrapper);

        customBotRoot = wrapper;
        bot.root.visible = false;
      },
      undefined,
      () => {
        // Fallback: keep clean procedural mascot if /models/wall-e.glb fails to load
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
    // Start framing WALL-E cleanly on the right like a studio showcase hero
    const curPos = new THREE.Vector3(-1.45, 2.35, 8.8);
    const curLook = new THREE.Vector3(-1.15, 1.35, 0);
    let curFov = 40;
    let curRoll = 0;
    const targetPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();

    // Cinema-grade spline camera tracks: Hero -> sweeping DOLLY-IN -> orbits -> WIDE pullback
    const camCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-1.45, 2.35, 8.8),  // 0: Hero studio framing (WALL-E right, text left)
        new THREE.Vector3(-5.8, 2.3, 6.4),    // 1: Connect Website — dolly-in left 3/4 orbit
        new THREE.Vector3(-4.9, 3.8, 2.9),    // 2: Knowledge Base — elevated over-the-shoulder dolly
        new THREE.Vector3(0.0, 4.5, 5.2),     // (mid-arc sky bridge over central bot)
        new THREE.Vector3(5.3, 3.55, 3.5),    // 3: 3D Bot Studio — graceful right orbit
        new THREE.Vector3(6.0, 2.1, 6.8),     // 4: One-Line Embed — dynamic low right angle
        new THREE.Vector3(0.0, 5.1, 16.5),    // 5: Grand WIDE pullback (all 4 features + neutral bot)
      ],
      false,
      'centripetal',
      0.5,
    );

    const lookCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-1.15, 1.35, 0.0),  // 0: Hero framing (places WALL-E cleanly on right)
        new THREE.Vector3(-2.4, 2.0, -0.45),  // 1: Bot pointing arm -> Infinity Loop
        new THREE.Vector3(-1.6, 2.5, -2.5),   // 2: Knowledge Base Network Hub
        new THREE.Vector3(0.0, 1.9, -1.6),    // (mid-arc bridge)
        new THREE.Vector3(1.8, 2.55, -2.5),   // 3: Waving Studio Bot
        new THREE.Vector3(2.55, 1.95, -0.45), // 4: One-Line Embed < / > node
        new THREE.Vector3(0.0, 1.75, -1.3),   // 5: Full constellation center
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

      // Reveal windows for the 4 features + wide pullback (0.78..0.87) + slow eye-dive (0.87..0.99)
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

      // Subtle floating studio orbs, glowing orbital rings & drifting lavender particles
      if (!prefersReduced) {
        orbitRing.rotation.z = t * 0.22;
        orbitRing2.rotation.z = -t * 0.16;
        ambientOrbs.forEach((o) => {
          o.mesh.position.y = o.baseY + Math.sin(t * 1.1 + o.phase) * 0.15;
        });
        const pArr = particleGeo.attributes.position.array as Float32Array;
        for (let i = 0; i < particleCount; i++) {
          const s = particleSeeds[i];
          pArr[i * 3] = s.baseX + Math.sin(t * s.speed + s.phase) * 0.35;
          pArr[i * 3 + 1] = s.baseY + Math.cos(t * s.speed * 0.8 + s.phase) * 0.28;
        }
        particleGeo.attributes.position.needsUpdate = true;
      }
      const showStudioAccents = !authModeRef.current && p < 0.88;
      platformDisc.visible = showStudioAccents;
      floorRing.visible = showStudioAccents;
      floorOuterRing.visible = showStudioAccents;
      orbitRing.visible = showStudioAccents;
      orbitRing2.visible = showStudioAccents;
      floatingParticles.visible = !authModeRef.current;
      ambientOrbs.forEach((o) => {
        o.mesh.visible = showStudioAccents;
      });

      // When Login/Auth mode is active, hide all 4 feature nodes & connector lines cleanly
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

      // Gentle idle breathing + occasional natural blinking
      if (!prefersReduced) {
        bot.root.position.y = 0.02 + Math.sin(t * 1.8) * 0.025;
        if (customBotRoot) {
          customBotRoot.position.y = 0.02 + Math.sin(t * 1.8) * 0.025;
        }
        const blinkCycle = t % 3.8;
        const isBlinking = blinkCycle > 3.62 && blinkCycle < 3.78;
        const blinkAmount = isBlinking ? Math.sin(((blinkCycle - 3.62) / 0.16) * Math.PI) : 0;
        for (const lid of bot.eyelids) {
          lid.visible = blinkAmount > 0.04;
          lid.scale.y = 0.02 + blinkAmount * 0.96;
        }
      }

      // Strict one-hand pointing + welcoming wave on load + neutral pullback
      let targetBotYaw = 0;
      let targetLeftArmZ = 0;
      let targetLeftArmX = 0;
      let targetRightArmZ = 0;
      let targetRightArmX = 0;
      let targetEyeX = 0;
      let targetEyeY = 0;

      if (authModeRef.current || p >= 0.78) {
        // Wide pullback & eye-dive: BOTH hands return cleanly to neutral original position
        targetBotYaw = 0;
        targetLeftArmZ = 0;
        targetLeftArmX = 0;
        targetRightArmZ = 0;
        targetRightArmX = 0;
      } else if (p >= 0.62) {
        // Right-side Feature 4: ONLY right arm points; left stays neutral
        targetBotYaw = 0.42;
        targetRightArmZ = 1.12;
        targetRightArmX = -0.38;
        targetEyeX = 0.06;
        targetEyeY = 0.015;
      } else if (p >= 0.45) {
        // Right-side Feature 3: ONLY right arm points; left stays neutral
        targetBotYaw = 0.3;
        targetRightArmZ = 1.32;
        targetRightArmX = -0.58;
        targetEyeX = 0.05;
        targetEyeY = 0.04;
      } else if (p >= 0.28) {
        // Left-side Feature 2: ONLY left arm points; right stays neutral
        targetBotYaw = -0.3;
        targetLeftArmZ = -1.32;
        targetLeftArmX = -0.58;
        targetEyeX = -0.05;
        targetEyeY = 0.04;
      } else if (p >= 0.11) {
        // Left-side Feature 1: ONLY left arm points; right stays neutral
        targetBotYaw = -0.42;
        targetLeftArmZ = -1.12;
        targetLeftArmX = -0.38;
        targetEyeX = -0.06;
        targetEyeY = 0.015;
      } else {
        // Hero: subtle welcoming wave during first 2.6s, then calm neutral stance
        targetBotYaw = 0;
        targetEyeX = pointerX * 0.035;
        targetEyeY = -pointerY * 0.025;
        if (!prefersReduced && t < 2.6) {
          const waveFade = smoothstep(2.6, 2.0, t);
          targetRightArmZ = (1.1 + Math.sin(t * 7.5) * 0.28) * waveFade;
          targetRightArmX = -0.35 * waveFade;
        }
      }

      bot.root.rotation.y += (targetBotYaw - bot.root.rotation.y) * 0.08;
      if (customBotRoot) {
        const featureYaw = authModeRef.current || p >= 0.78 || p < 0.11 ? 0 : targetBotYaw * 0.52;
        smoothAim += (featureYaw - smoothAim) * 0.07;
        customBotRoot.rotation.set(0, smoothAim, 0);
        customBotRoot.position.x = 0;

        // STRICT one-hand pointing:
        const isLeftFeature = !authModeRef.current && p >= 0.11 && p < 0.45;
        const isRightFeature = !authModeRef.current && p >= 0.45 && p < 0.78;
        smoothPointL += ((isLeftFeature ? 1.0 : 0.0) - smoothPointL) * 0.085;
        smoothPointR += ((isRightFeature ? 1.0 : 0.0) - smoothPointR) * 0.085;

        if (walleRightArmBone && !walleIdleTracked.has(walleRightArmBone.name)) {
          const r = walleRestQuat.get(walleRightArmBone.name);
          if (r) walleRightArmBone.quaternion.copy(r);
        }
        if (walleLeftArmBone && !walleIdleTracked.has(walleLeftArmBone.name)) {
          const r = walleRestQuat.get(walleLeftArmBone.name);
          if (r) walleLeftArmBone.quaternion.copy(r);
        }

        if (p >= 0.11 && p < 0.28) {
          smoothTargetL.lerp(featureGroups[0].position, 0.12);
        } else if (p >= 0.28 && p < 0.45) {
          smoothTargetL.lerp(featureGroups[1].position, 0.12);
        }
        if (p >= 0.45 && p < 0.62) {
          smoothTargetR.lerp(featureGroups[2].position, 0.12);
        } else if (p >= 0.62 && p < 0.78) {
          smoothTargetR.lerp(featureGroups[3].position, 0.12);
        }

        aimArmAtWorldTarget(walleRightArmBone, walleRightHandBone, smoothTargetL, smoothPointL);
        aimArmAtWorldTarget(walleLeftArmBone, walleLeftHandBone, smoothTargetR, smoothPointR);
      }
      bot.head.rotation.y += (targetEyeX * 2.0 - bot.head.rotation.y) * 0.08;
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

      // Slow, un-rushed Eye-Dive progress across p=0.87..0.99
      const diveT = authModeRef.current ? 0 : smoothstep(0.87, 0.99, p);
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
      } else if (p > 0.87) {
        // Slow, silky, un-rushed cinematic optical glide straight into WALL-E's glass lenses (y = 2.24)
        const accel = diveT * diveT * diveT * (diveT * (diveT * 6 - 15) + 10);
        targetPos.set(
          lerp(0, 0.0, accel),
          lerp(5.1, 2.24, accel),
          lerp(16.5, 1.45, accel),
        );
        targetLook.set(0, lerp(1.75, 2.24, accel), 0.15);
        // Gentle optical lens zoom + wind force sensation
        targetFov = 42 + windIntensity * 14;
        targetRoll = prefersReduced ? 0 : windIntensity * 0.018;
        bot.root.rotation.y += (0 - bot.root.rotation.y) * 0.14;
        bot.head.rotation.y += (0 - bot.head.rotation.y) * 0.14;
        bot.head.rotation.x += (0 - bot.head.rotation.x) * 0.14;
      } else {
        const splineU = clamp(p / 0.87, 0, 1);
        camCurve.getPointAt(splineU, targetPos);
        lookCurve.getPointAt(splineU, targetLook);

        // Tactile micro-breathing & pointer parallax
        if (!prefersReduced) {
          targetPos.x += Math.sin(t * 0.45) * 0.14 + pointerX * 0.42;
          targetPos.y += Math.cos(t * 0.38) * 0.09 - pointerY * 0.18;
        }

        // Dynamic dolly-FOV breathing across angles (hero -> dolly-in -> wide pullback)
        targetFov = splineU < 0.2 ? 40 : 38 + Math.sin(splineU * Math.PI) * 3.5 + (splineU > 0.82 ? (splineU - 0.82) * 22 : 0);

        // Subtle banking roll into left/right sweeping orbits
        if (splineU > 0.08 && splineU < 0.46) {
          targetRoll = -0.025 * Math.sin(((splineU - 0.08) / 0.38) * Math.PI);
        } else if (splineU >= 0.5 && splineU < 0.88) {
          targetRoll = 0.025 * Math.sin(((splineU - 0.5) / 0.38) * Math.PI);
        }
      }

      // Animate rushing wind & force streaks during the eye-dive
      streakMat.opacity = prefersReduced ? 0 : windIntensity * 0.56;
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
      particleGeo.dispose();
      particleMat.dispose();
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
        background: 'linear-gradient(180deg, #E6DEFF 0%, #D5C5FF 65%, #A78BFA 100%)',
      }}
    />
  );
}
