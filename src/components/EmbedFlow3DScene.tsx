import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

interface EmbedFlow3DSceneProps {
  /** 0..1 continuous scroll progress through the showcase */
  scrollProgress: number;
  /** True when the login/register frosted popup is open */
  authMode?: boolean;
}

const PALETTE = {
  yassQueen: '#ff1d58',
  sisterSister: '#f75990',
  crownYellow: '#fff685',
  blueLight: '#00DDFF',
  brutalBlue: '#0049B7',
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

/** Vertical 5-stop gradient backdrop matching the exact reference palette image */
function createPaletteSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, PALETTE.yassQueen);
  grad.addColorStop(0.28, PALETTE.sisterSister);
  grad.addColorStop(0.5, PALETTE.crownYellow);
  grad.addColorStop(0.68, PALETTE.blueLight);
  grad.addColorStop(1.0, PALETTE.brutalBlue);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** High-resolution EmbedFlow chest plate matching the 1st reference image */
function createEmbedFlowChestTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Smooth warm yellow satin chest plate with subtle Crown Yellow top highlight
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, PALETTE.crownYellow);
  grad.addColorStop(0.28, '#f8d85c');
  grad.addColorStop(1, '#ecc03b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle recessed border line & clean corner rivets
  ctx.strokeStyle = 'rgba(24, 24, 40, 0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.fillStyle = 'rgba(24, 24, 40, 0.22)';
  for (const [rx, ry] of [
    [34, 34],
    [w - 34, 34],
    [34, h - 34],
    [w - 34, h - 34],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Centered purple-blue shield with crisp white checkmark
  const cx = w / 2;
  const sy = 96;
  const shGrad = ctx.createLinearGradient(cx - 38, sy, cx + 38, sy + 92);
  shGrad.addColorStop(0, PALETTE.brutalBlue);
  shGrad.addColorStop(1, '#5b21b6');
  ctx.fillStyle = shGrad;
  ctx.beginPath();
  ctx.moveTo(cx, sy);
  ctx.lineTo(cx + 42, sy + 14);
  ctx.lineTo(cx + 38, sy + 52);
  ctx.quadraticCurveTo(cx + 30, sy + 82, cx, sy + 96);
  ctx.quadraticCurveTo(cx - 30, sy + 82, cx - 38, sy + 52);
  ctx.lineTo(cx - 42, sy + 14);
  ctx.closePath();
  ctx.fill();

  // Inner white shield outline & checkmark
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 16, sy + 48);
  ctx.lineTo(cx - 4, sy + 60);
  ctx.lineTo(cx + 19, sy + 35);
  ctx.stroke();

  // Crisp bold "EmbedFlow" wordmark directly under the shield
  ctx.fillStyle = '#181828';
  ctx.font = '700 62px Inter, system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('EmbedFlow', cx, sy + 114);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Upper chest louver vent texture (left panel in 1st image) */
function createUpperVentTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#c8cdd6';
  ctx.fillRect(0, 0, 256, 192);
  ctx.fillStyle = '#252936';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(28, 34 + i * 48, 128, 22);
  }
  // Small vertical switch lever detail on right side
  ctx.fillStyle = '#252936';
  ctx.fillRect(190, 44, 24, 106);
  ctx.fillStyle = '#dfe3eb';
  ctx.fillRect(196, 60, 12, 56);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Upper chest 9-bar glowing yellow battery display (right panel in 1st image) */
function createBatteryScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1e222e';
  ctx.fillRect(0, 0, 192, 256);

  // Subtle dark border
  ctx.strokeStyle = '#3a4052';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 176, 240);

  // 9 crisp glowing Crown Yellow horizontal bars
  for (let i = 0; i < 9; i++) {
    const y = 26 + i * 23;
    ctx.fillStyle = i < 2 ? '#e5c13e' : PALETTE.crownYellow;
    ctx.fillRect(72, y, 92, 15);
  }
  // Subtle left gauge divider ticks
  ctx.fillStyle = '#475068';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(28, 34 + i * 44, 26, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Realistic deep glossy black optical camera lens texture matching the 1st image */
function createOpticalCameraLensTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.fillStyle = '#06070d';
  ctx.fillRect(0, 0, size, size);

  // Outer lens barrel bevel rings
  const ringGrad = ctx.createRadialGradient(c, c, size * 0.12, c, c, size * 0.48);
  ringGrad.addColorStop(0.0, '#020308');
  ringGrad.addColorStop(0.28, '#0c1020');
  ringGrad.addColorStop(0.36, '#23293f');
  ringGrad.addColorStop(0.42, '#070912');
  ringGrad.addColorStop(0.64, '#1b2236');
  ringGrad.addColorStop(0.7, '#060810');
  ringGrad.addColorStop(0.84, '#2f354a');
  ringGrad.addColorStop(0.92, '#0a0d16');
  ringGrad.addColorStop(1.0, '#181c28');
  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.arc(c, c, size * 0.48, 0, Math.PI * 2);
  ctx.fill();

  // Deep dark aperture core
  ctx.fillStyle = '#010205';
  ctx.beginPath();
  ctx.arc(c, c, size * 0.18, 0, Math.PI * 2);
  ctx.fill();

  // Realistic soft subtle blue-cyan lens coating sheen
  ctx.strokeStyle = 'rgba(0, 221, 255, 0.24)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(c, c, size * 0.34, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp studio window catchlights (matching the 1st reference photo)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.beginPath();
  ctx.ellipse(c - size * 0.12, c - size * 0.14, size * 0.085, size * 0.048, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.beginPath();
  ctx.arc(c + size * 0.14, c + size * 0.12, size * 0.036, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Faithful, clean, high-precision 3D replica of the 1st attached bot image */
function createCentralBot(): {
  root: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  eyelids: THREE.Mesh[];
  textures: THREE.Texture[];
} {
  const root = new THREE.Group();

  const chestTex = createEmbedFlowChestTexture();
  const ventTex = createUpperVentTexture();
  const batteryTex = createBatteryScreenTexture();
  const lensTex = createOpticalCameraLensTexture();

  const yellowMat = new THREE.MeshPhysicalMaterial({
    color: '#f6d04d',
    roughness: 0.24,
    metalness: 0.18,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
  const ivoryMat = new THREE.MeshPhysicalMaterial({
    color: '#f2f3f8',
    roughness: 0.18,
    metalness: 0.16,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
  });
  const silverMat = new THREE.MeshPhysicalMaterial({
    color: '#c9ced8',
    roughness: 0.24,
    metalness: 0.68,
    clearcoat: 0.65,
  });
  const charcoalMat = new THREE.MeshPhysicalMaterial({
    color: '#2b2f3a',
    roughness: 0.42,
    metalness: 0.48,
    clearcoat: 0.35,
  });
  const deepDarkMat = new THREE.MeshPhysicalMaterial({
    color: '#171922',
    roughness: 0.28,
    metalness: 0.55,
  });
  const eyeGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#060812',
    roughness: 0.02,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
  });

  // 1. Chunky Articulated Triangular Tank Treads with Individual Raised Cleats + 3 Inner Rollers
  const treadShape = new THREE.Shape();
  treadShape.moveTo(-0.56, 0.0);
  treadShape.lineTo(0.62, 0.0);
  treadShape.quadraticCurveTo(0.76, 0.02, 0.72, 0.2);
  treadShape.lineTo(0.32, 0.76);
  treadShape.quadraticCurveTo(0.18, 0.9, 0.0, 0.82);
  treadShape.lineTo(-0.52, 0.36);
  treadShape.quadraticCurveTo(-0.68, 0.2, -0.56, 0.0);

  const treadGeo = new THREE.ExtrudeGeometry(treadShape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });

  const cleatGeo = new THREE.BoxGeometry(0.46, 0.055, 0.095);
  for (const side of [-1, 1]) {
    const xBase = side * 0.86;
    const tread = new THREE.Mesh(treadGeo, charcoalMat);
    tread.position.set(xBase - 0.21, 0.04, -0.08);
    tread.rotation.y = Math.PI / 2;
    root.add(tread);

    // Individual chunky raised track cleats along bottom, front slope & back slope
    for (let c = 0; c < 8; c++) {
      const botCleat = new THREE.Mesh(cleatGeo, deepDarkMat);
      botCleat.position.set(xBase, 0.035, -0.5 + c * 0.145);
      root.add(botCleat);
    }
    for (let c = 0; c < 6; c++) {
      const frontCleat = new THREE.Mesh(cleatGeo, deepDarkMat);
      frontCleat.position.set(xBase, 0.18 + c * 0.125, 0.56 - c * 0.085);
      frontCleat.rotation.x = 0.72;
      root.add(frontCleat);
    }
    for (let c = 0; c < 6; c++) {
      const backCleat = new THREE.Mesh(cleatGeo, deepDarkMat);
      backCleat.position.set(xBase, 0.16 + c * 0.12, -0.56 + c * 0.095);
      backCleat.rotation.x = -0.68;
      root.add(backCleat);
    }

    // Silver-grey inner wheel frame & 3 circular lower roller hubs + top drive sprocket
    for (const [wy, wz, wr] of [
      [0.24, -0.34, 0.16],
      [0.24, 0.0, 0.13],
      [0.24, 0.34, 0.16],
      [0.6, 0.04, 0.15],
    ] as Array<[number, number, number]>) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, 0.48, 22), silverMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(xBase, wy, wz);
      root.add(wheel);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(wr * 0.48, wr * 0.48, 0.52, 16), charcoalMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(xBase, wy, wz);
      root.add(hub);
    }

    // Warm yellow lower axle strut linking body to inner track hub
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.38, 14), yellowMat);
    strut.rotation.z = Math.PI / 2;
    strut.position.set(side * 0.58, 0.34, 0.04);
    root.add(strut);
  }

  // 2. Clean Boxy Yellow Torso + Silver Vertical Corner Bumpers + EmbedFlow Chest Branding
  const torso = new THREE.Mesh(new RoundedBoxGeometry(1.16, 1.06, 0.98, 4, 0.08), yellowMat);
  torso.position.set(0, 0.96, 0);
  root.add(torso);

  // Silver vertical rounded corner bumpers flanking the front yellow plate
  for (const side of [-1, 1]) {
    const bumper = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.98, 0.16, 3, 0.04), silverMat);
    bumper.position.set(side * 0.56, 0.92, 0.44);
    root.add(bumper);
  }

  // Upper deck silver bezel trim
  const upperDeck = new THREE.Mesh(new RoundedBoxGeometry(1.22, 0.08, 1.04, 3, 0.025), silverMat);
  upperDeck.position.set(0, 1.48, 0);
  root.add(upperDeck);

  // Front lower yellow chest plate featuring EmbedFlow shield + wordmark!
  const chestPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.96, 0.66),
    new THREE.MeshPhysicalMaterial({
      map: chestTex,
      roughness: 0.22,
      metalness: 0.12,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
    }),
  );
  chestPlate.position.set(0, 0.82, 0.495);
  root.add(chestPlate);

  // Upper chest recessed control deck (left silver louver vent + right 9-bar yellow battery meter)
  const upperBand = new THREE.Mesh(new RoundedBoxGeometry(1.02, 0.34, 0.08, 3, 0.02), silverMat);
  upperBand.position.set(0, 1.31, 0.46);
  root.add(upperBand);

  const ventPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.26),
    new THREE.MeshStandardMaterial({ map: ventTex, roughness: 0.3, metalness: 0.5 }),
  );
  ventPlate.position.set(-0.24, 1.31, 0.505);
  root.add(ventPlate);

  const batteryPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.26, 0.28),
    new THREE.MeshStandardMaterial({
      map: batteryTex,
      emissive: PALETTE.crownYellow,
      emissiveMap: batteryTex,
      emissiveIntensity: 0.55,
      roughness: 0.18,
    }),
  );
  batteryPlate.position.set(0.2, 1.31, 0.505);
  root.add(batteryPlate);

  // 3. Articulated Yellow Shoulders + Curved Ivory-White Forearms + 3-Fingered Dark Hands
  const makeArm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.68, 1.24, 0.06);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 16), charcoalMat);
    drum.rotation.z = Math.PI / 2;
    shoulder.add(drum);

    const upperArm = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.34, 0.2, 4, 0.06), yellowMat);
    upperArm.position.set(side * 0.12, -0.14, 0.06);
    upperArm.rotation.z = side * 0.28;
    upperArm.rotation.x = -0.22;
    shoulder.add(upperArm);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 14), charcoalMat);
    elbow.position.set(side * 0.18, -0.28, 0.12);
    shoulder.add(elbow);

    // Clean ivory-white curved forearm housing (signature look from 1st image!)
    const forearm = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.38, 0.2, 4, 0.065), ivoryMat);
    forearm.position.set(side * 0.22, -0.46, 0.2);
    forearm.rotation.z = side * 0.14;
    forearm.rotation.x = -0.26;
    shoulder.add(forearm);

    // 3 articulated dark charcoal fingers pointing downward at rest
    for (const fi of [-1, 0, 1]) {
      const finger = new THREE.Mesh(new RoundedBoxGeometry(0.046, 0.17, 0.065, 2, 0.015), charcoalMat);
      finger.position.set(side * 0.22 + fi * 0.056, -0.68, 0.25 + (fi === 0 ? 0.025 : 0));
      finger.rotation.x = -0.18;
      finger.rotation.z = fi * 0.14;
      shoulder.add(finger);
    }

    return shoulder;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  root.add(leftArm);
  root.add(rightArm);

  // 4. Slender Yellow Segmented Neck + Oversized Rounded Ivory/Silver Binocular Camera-Lens Eyes
  const head = new THREE.Group();
  head.position.set(0, 1.5, 0);
  root.add(head);

  const neckBase = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.1, 18), charcoalMat);
  neckBase.position.y = 0.04;
  head.add(neckBase);

  const neck = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.44, 0.16, 3, 0.04), yellowMat);
  neck.position.set(0, 0.28, 0.04);
  neck.rotation.x = 0.12;
  head.add(neck);

  const neckJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 16), charcoalMat);
  neckJoint.rotation.z = Math.PI / 2;
  neckJoint.position.set(0, 0.5, 0.07);
  head.add(neckJoint);

  // Bridge joining the two binocular housings
  const bridge = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.24, 0.28, 3, 0.05), charcoalMat);
  bridge.position.set(0, 0.78, 0.08);
  head.add(bridge);

  const eyelids: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const podGroup = new THREE.Group();
    podGroup.position.set(side * 0.36, 0.78, 0.08);
    podGroup.rotation.z = -side * 0.12; // friendly soulful inward tilt

    // Rounded ivory-white/silver outer binocular shell
    const housing = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.58, 0.54, 5, 0.19), ivoryMat);
    podGroup.add(housing);

    // Outer metallic dark bevel trim ring
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.028, 14, 32), charcoalMat);
    bezel.position.z = 0.26;
    podGroup.add(bezel);

    // Tiny corner sensor screw matching the 1st reference image
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 12), charcoalMat);
    screw.rotation.x = Math.PI / 2;
    screw.position.set(side * 0.23, 0.19, 0.27);
    podGroup.add(screw);

    // Deep glossy black optical camera lens dome + crisp aperture texture
    const lensDome = new THREE.Mesh(new THREE.SphereGeometry(0.205, 28, 28), eyeGlassMat);
    lensDome.scale.set(1, 1, 0.45);
    lensDome.position.z = 0.21;
    podGroup.add(lensDome);

    const lensFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.202, 32),
      new THREE.MeshBasicMaterial({ map: lensTex }),
    );
    lensFace.position.z = 0.295;
    podGroup.add(lensFace);

    // Smooth upper blinking shutter
    const eyelid = new THREE.Mesh(
      new THREE.SphereGeometry(0.218, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
      ivoryMat,
    );
    eyelid.position.set(0, 0.02, 0.23);
    eyelid.scale.set(1, 0.02, 0.42);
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
    eyelids,
    textures: [chestTex, ventTex, batteryTex, lensTex],
  };
}

/** Feature 1 (Connect Website): Glowing 3D Infinity Loop in Blue Light & Crown Yellow */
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
    new THREE.MeshBasicMaterial({ color: PALETTE.brutalBlue, transparent: true, opacity: 0.82, side: THREE.DoubleSide }),
  );
  haloDisc.position.z = -0.2;
  group.add(haloDisc);

  const ringBorder = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.038, 16, 48),
    new THREE.MeshBasicMaterial({ color: PALETTE.blueLight }),
  );
  ringBorder.position.z = -0.18;
  group.add(ringBorder);

  const loop = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 80, 0.08, 12, true),
    new THREE.MeshPhysicalMaterial({
      color: PALETTE.crownYellow,
      emissive: PALETTE.blueLight,
      emissiveIntensity: 1.15,
      roughness: 0.08,
      metalness: 0.2,
    }),
  );
  group.add(loop);

  const comet = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 16, 16),
    new THREE.MeshBasicMaterial({ color: PALETTE.yassQueen }),
  );
  group.add(comet);

  return { group, comet, curve };
}

/** Feature 2 (Knowledge Base): Glowing 3D Network Hub in Yass Queen & Blue Light */
function createKnowledgeHubNode(): { group: THREE.Group; globe: THREE.Mesh } {
  const group = new THREE.Group();

  const back = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 36),
    new THREE.MeshBasicMaterial({ color: PALETTE.brutalBlue, transparent: true, opacity: 0.84, side: THREE.DoubleSide }),
  );
  back.position.z = -0.22;
  group.add(back);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.038, 16, 48),
    new THREE.MeshBasicMaterial({ color: PALETTE.sisterSister }),
  );
  rim.position.z = -0.2;
  group.add(rim);

  const neonMat = new THREE.MeshStandardMaterial({
    color: PALETTE.crownYellow,
    emissive: PALETTE.blueLight,
    emissiveIntensity: 0.9,
    roughness: 0.14,
  });

  const hub = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.3, 0.14), neonMat);
  hub.position.set(0, -0.02, 0.04);
  group.add(hub);

  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 10),
    new THREE.MeshBasicMaterial({ color: PALETTE.blueLight, wireframe: true }),
  );
  globe.position.set(0.46, 0.44, 0.06);
  group.add(globe);

  const laptop = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.06), neonMat);
  laptop.position.set(-0.46, 0.44, 0.06);
  group.add(laptop);

  const db = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.38, 18), neonMat);
  db.position.set(-0.46, -0.44, 0.06);
  group.add(db);

  const mon = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.06), neonMat);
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
    group.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: PALETTE.crownYellow })));
  }

  return { group, globe };
}

/** Feature 3 (3D Bot Studio): Waving Bot Node in Sister Sister, Crown Yellow & Blue Light */
function createWavingStudioBotNode(): { group: THREE.Group; waveArm: THREE.Group } {
  const group = new THREE.Group();

  const yellowMat = new THREE.MeshPhysicalMaterial({
    color: PALETTE.crownYellow,
    roughness: 0.18,
    metalness: 0.08,
    clearcoat: 1,
  });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: PALETTE.blueLight,
    emissive: PALETTE.blueLight,
    emissiveIntensity: 0.9,
    roughness: 0.15,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: PALETTE.brutalBlue,
    roughness: 0.1,
    clearcoat: 1,
  });

  const back = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 36),
    new THREE.MeshBasicMaterial({ color: PALETTE.brutalBlue, transparent: true, opacity: 0.84, side: THREE.DoubleSide }),
  );
  back.position.z = -0.22;
  group.add(back);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.038, 16, 48),
    new THREE.MeshBasicMaterial({ color: PALETTE.crownYellow }),
  );
  rim.position.z = -0.2;
  group.add(rim);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 24), yellowMat);
  body.position.set(0, -0.34, 0);
  group.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 28, 24), yellowMat);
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
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 20), new THREE.MeshBasicMaterial({ color: PALETTE.yassQueen }));
    ear.rotation.z = Math.PI / 2;
    ear.position.set(s * 0.6, 0.26, 0);
    group.add(ear);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 8), yellowMat);
    ant.position.set(s * 0.56, 0.56, 0);
    group.add(ant);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), cyanMat);
    tip.position.set(s * 0.56, 0.72, 0);
    group.add(tip);
  }

  const waveArm = new THREE.Group();
  waveArm.position.set(-0.34, -0.22, 0.05);
  const wUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.3, 10, 14), yellowMat);
  wUpper.position.set(-0.18, 0.18, 0);
  wUpper.rotation.z = 0.7;
  waveArm.add(wUpper);
  const wHand = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 14), new THREE.MeshBasicMaterial({ color: PALETTE.sisterSister }));
  wHand.position.set(-0.34, 0.38, 0);
  waveArm.add(wHand);
  group.add(waveArm);

  const rArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 10, 14), yellowMat);
  rArm.position.set(0.42, -0.36, 0.05);
  rArm.rotation.z = -0.35;
  group.add(rArm);

  return { group, waveArm };
}

/** Feature 4 (One-Line Embed): Glowing `< / >` node in Yass Queen, Crown Yellow & Brutal Blue */
function createEmbedNode(): { group: THREE.Group; bolt: THREE.Group } {
  const group = new THREE.Group();

  const back = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 36),
    new THREE.MeshBasicMaterial({ color: PALETTE.brutalBlue, transparent: true, opacity: 0.86, side: THREE.DoubleSide }),
  );
  back.position.z = -0.22;
  group.add(back);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.04, 16, 48),
    new THREE.MeshBasicMaterial({ color: PALETTE.yassQueen }),
  );
  rim.position.z = -0.2;
  group.add(rim);

  const bracketMat = new THREE.MeshStandardMaterial({
    color: PALETTE.crownYellow,
    emissive: PALETTE.crownYellow,
    emissiveIntensity: 0.35,
    roughness: 0.2,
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
    new THREE.MeshBasicMaterial({ color: PALETTE.blueLight }),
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
    renderer.toneMappingExposure = 1.22;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const skyTex = createPaletteSkyTexture();
    scene.background = skyTex;
    scene.fog = new THREE.FogExp2(PALETTE.brutalBlue, 0.011);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 140);
    // Start FAR & WIDE at initial load; camera dollies NEAR as scrolling begins
    camera.position.set(0, 4.4, 17.6);

    // Lighting built strictly from the 5-color palette
    scene.add(new THREE.HemisphereLight(PALETTE.crownYellow, PALETTE.brutalBlue, 1.45));
    const keyLight = new THREE.DirectionalLight('#fffef5', 2.2);
    keyLight.position.set(6, 12, 10);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(PALETTE.blueLight, 1.55);
    rimLight.position.set(-10, 7, -8);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(PALETTE.sisterSister, 0.85);
    fillLight.position.set(-6, 4, 12);
    scene.add(fillLight);

    // Smooth Brutal Blue horizon hills catching Blue Light & Sister Sister rim light
    const hillGeo = new THREE.PlaneGeometry(120, 62, 84, 48);
    hillGeo.rotateX(-Math.PI / 2);
    const posAttr = hillGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const valley = Math.min(1, Math.pow(Math.abs(x) / 24, 1.55));
      const backRise = Math.max(0, (-z - 6) / 28);
      const wave = Math.sin(x * 0.13 + z * 0.06) * 2.1 + Math.cos(x * 0.07 - z * 0.1) * 3.0;
      posAttr.setY(i, Math.max(0, (wave + 4.2) * (0.28 + valley * 0.92) * (0.25 + backRise * 1.15)));
    }
    hillGeo.computeVertexNormals();
    const hills = new THREE.Mesh(
      hillGeo,
      new THREE.MeshStandardMaterial({ color: PALETTE.brutalBlue, roughness: 0.48, metalness: 0.14 }),
    );
    hills.position.set(0, -0.35, -24);
    scene.add(hills);

    // Sleek Brutal Blue reflective floor with razor-thin Blue Light grid
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140).rotateX(-Math.PI / 2),
      new THREE.MeshPhysicalMaterial({
        color: PALETTE.brutalBlue,
        roughness: 0.16,
        metalness: 0.18,
        clearcoat: 1.0,
        clearcoatRoughness: 0.12,
      }),
    );
    scene.add(floor);

    const grid = new THREE.GridHelper(90, 36, PALETTE.blueLight, PALETTE.sisterSister);
    grid.position.y = 0.015;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.22;
    scene.add(grid);

    // CENTRAL BOT: Faithful 3D replica of the 1st image bot (zero floating bubbles/rings/objects!)
    const bot = createCentralBot();
    bot.root.position.set(0, 0.02, 0);
    scene.add(bot.root);

    // 4 Feature Nodes arranged around the bot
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

    // Thin glowing Blue Light / Sister Sister neon connector lines
    const lineMat = new THREE.MeshPhysicalMaterial({
      color: PALETTE.crownYellow,
      emissive: PALETTE.blueLight,
      emissiveIntensity: 2.2,
      roughness: 0.08,
      clearcoat: 1.0,
    });
    const lineGlowMat = new THREE.MeshBasicMaterial({
      color: PALETTE.blueLight,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const connectorMeshes: THREE.Mesh[] = [];
    const connectorGlowMeshes: THREE.Mesh[] = [];
    const totalIndicesList: number[] = [];
    const totalGlowIndicesList: number[] = [];

    featurePositions.forEach(([fx, fy, fz]) => {
      const start = new THREE.Vector3(fx * 0.12, 0.18, fz * 0.12 + 0.1);
      const mid1 = new THREE.Vector3(fx * 0.44, 0.16, fz * 0.36);
      const mid2 = new THREE.Vector3(fx * 0.86, 0.28, fz * 0.84);
      const end = new THREE.Vector3(fx, fy - 1.12, fz);
      const curve = new THREE.CatmullRomCurve3([start, mid1, mid2, end]);

      const geo = new THREE.TubeGeometry(curve, 64, 0.024, 10, false);
      const mesh = new THREE.Mesh(geo, lineMat);
      totalIndicesList.push(geo.index ? geo.index.count : geo.attributes.position.count);
      geo.setDrawRange(0, 0);
      scene.add(mesh);
      connectorMeshes.push(mesh);

      const glowGeo = new THREE.TubeGeometry(curve, 64, 0.058, 10, false);
      const glowMesh = new THREE.Mesh(glowGeo, lineGlowMat);
      totalGlowIndicesList.push(glowGeo.index ? glowGeo.index.count : glowGeo.attributes.position.count);
      glowGeo.setDrawRange(0, 0);
      scene.add(glowMesh);
      connectorGlowMeshes.push(glowMesh);
    });

    // Wind/speed streaks ONLY during the final eye-dive into Login
    const streakCount = 96;
    const streakPositions = new Float32Array(streakCount * 6);
    const streakMeta: Array<{ x: number; y: number; z: number; len: number; speed: number }> = [];
    for (let i = 0; i < streakCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.5 + Math.random() * 5.0;
      const x = Math.cos(angle) * radius;
      const y = 2.3 + Math.sin(angle) * radius * 0.6;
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
      color: PALETTE.crownYellow,
      transparent: true,
      opacity: 0,
    });
    const windStreaks = new THREE.LineSegments(streakGeo, streakMat);
    scene.add(windStreaks);

    const eyeFlare = new THREE.Mesh(
      new THREE.CircleGeometry(1.1, 32),
      new THREE.MeshBasicMaterial({
        color: PALETTE.blueLight,
        transparent: true,
        opacity: 0,
        depthTest: false,
      }),
    );
    eyeFlare.position.set(0, 2.28, 0.55);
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
    const curLook = new THREE.Vector3(0.0, 1.5, 0.0);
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
        new THREE.Vector3(0.0, 5.1, 16.5),   // 5: Grand wide pullback (both hands neutral)
      ],
      false,
      'centripetal',
      0.5,
    );

    const lookCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.0, 1.5, 0.0),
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
        bot.root.visible = false;
      } else {
        bot.root.visible = true;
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

        // Gentle idle breathing + occasional natural blinking
        bot.root.position.y = 0.02 + Math.sin(t * 1.8) * 0.022;
        const blinkCycle = t % 4.0;
        const isBlinking = blinkCycle > 3.82 && blinkCycle < 3.98;
        const blinkAmount = isBlinking ? Math.sin(((blinkCycle - 3.82) / 0.16) * Math.PI) : 0;
        for (const lid of bot.eyelids) {
          lid.visible = blinkAmount > 0.04;
          lid.scale.y = 0.02 + blinkAmount * 0.96;
        }
      }

      // Strict one-hand pointing (left for left features, right for right features, both neutral on hero/pullback)
      let targetBotYaw = 0;
      let targetLeftArmZ = 0;
      let targetLeftArmX = 0;
      let targetRightArmZ = 0;
      let targetRightArmX = 0;
      let targetHeadY = 0;
      let targetHeadX = 0;

      if (authModeRef.current || p >= 0.78 || p < 0.11) {
        targetBotYaw = 0;
        targetLeftArmZ = 0;
        targetLeftArmX = 0;
        targetRightArmZ = 0;
        targetRightArmX = 0;
        targetHeadY = 0;
        targetHeadX = 0;
      } else if (p >= 0.62) {
        targetBotYaw = 0.38;
        targetRightArmZ = 1.08;
        targetRightArmX = -0.35;
        targetHeadY = 0.28;
        targetHeadX = -0.04;
      } else if (p >= 0.45) {
        targetBotYaw = 0.26;
        targetRightArmZ = 1.25;
        targetRightArmX = -0.52;
        targetHeadY = 0.22;
        targetHeadX = -0.08;
      } else if (p >= 0.28) {
        targetBotYaw = -0.26;
        targetLeftArmZ = -1.25;
        targetLeftArmX = -0.52;
        targetHeadY = -0.22;
        targetHeadX = -0.08;
      } else {
        targetBotYaw = -0.38;
        targetLeftArmZ = -1.08;
        targetLeftArmX = -0.35;
        targetHeadY = -0.28;
        targetHeadX = -0.04;
      }

      bot.root.rotation.y += (targetBotYaw - bot.root.rotation.y) * 0.08;
      bot.head.rotation.y += (targetHeadY - bot.head.rotation.y) * 0.08;
      bot.head.rotation.x += (targetHeadX - bot.head.rotation.x) * 0.08;
      bot.leftArm.rotation.z += (targetLeftArmZ - bot.leftArm.rotation.z) * 0.09;
      bot.leftArm.rotation.x += (targetLeftArmX - bot.leftArm.rotation.x) * 0.09;
      bot.rightArm.rotation.z += (targetRightArmZ - bot.rightArm.rotation.z) * 0.09;
      bot.rightArm.rotation.x += (targetRightArmX - bot.rightArm.rotation.x) * 0.09;

      // Camera spline + slow silky un-rushed optical eye-dive (0.87..0.99)
      let targetFov = 40;
      let targetRoll = 0;
      const diveT = authModeRef.current ? 0 : smoothstep(0.87, 0.99, p);
      const windIntensity = authModeRef.current ? 0 : Math.sin(diveT * Math.PI);

      if (authModeRef.current) {
        const driftX = prefersReduced ? 0 : Math.sin(t * 0.22) * 1.35;
        const driftY = prefersReduced ? 0 : Math.cos(t * 0.18) * 0.22;
        targetPos.set(driftX + pointerX * 0.45, 3.55 + driftY - pointerY * 0.18, 13.6);
        targetLook.set(0, 1.9, -1.2);
        targetFov = 42;
        targetRoll = prefersReduced ? 0 : Math.sin(t * 0.2) * 0.012;
      } else if (p > 0.87) {
        const accel = diveT * diveT * diveT * (diveT * (diveT * 6 - 15) + 10);
        targetPos.set(0, lerp(5.1, 2.28, accel), lerp(16.5, 1.4, accel));
        targetLook.set(0, lerp(1.75, 2.28, accel), 0.15);
        targetFov = 42 + windIntensity * 14;
        targetRoll = prefersReduced ? 0 : windIntensity * 0.018;
      } else {
        const splineU = clamp(p / 0.87, 0, 1);
        camCurve.getPointAt(splineU, targetPos);
        lookCurve.getPointAt(splineU, targetLook);
        if (!prefersReduced) {
          targetPos.x += Math.sin(t * 0.45) * 0.12 + pointerX * 0.38;
          targetPos.y += Math.cos(t * 0.38) * 0.08 - pointerY * 0.16;
        }
        targetFov = splineU < 0.2 ? 42 : 38 + Math.sin(splineU * Math.PI) * 3.5 + (splineU > 0.82 ? (splineU - 0.82) * 20 : 0);
        if (splineU > 0.08 && splineU < 0.46) {
          targetRoll = -0.024 * Math.sin(((splineU - 0.08) / 0.38) * Math.PI);
        } else if (splineU >= 0.5 && splineU < 0.88) {
          targetRoll = 0.024 * Math.sin(((splineU - 0.5) / 0.38) * Math.PI);
        }
      }

      streakMat.opacity = prefersReduced ? 0 : windIntensity * 0.58;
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
      flareMat.opacity = authModeRef.current ? 0 : clamp((diveT - 0.74) / 0.26, 0, 1) * 0.9;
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
      skyTex.dispose();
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
        background:
          'linear-gradient(180deg, #ff1d58 0%, #f75990 28%, #fff685 50%, #00DDFF 68%, #0049B7 100%)',
      }}
    />
  );
}
