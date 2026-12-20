import * as THREE from 'three';

export interface CottonCandySkyHandle {
  group: THREE.Group;
  update: (elapsedTime: number) => void;
  dispose: () => void;
}

function createSoftCloudTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Layered soft overlapping radial puffs for dreamy cotton-candy cloud edges
    const puffs: Array<[number, number, number, number]> = [
      [128, 134, 108, 0.55],
      [88, 146, 76, 0.42],
      [168, 148, 78, 0.42],
      [112, 104, 68, 0.36],
      [152, 110, 64, 0.32],
    ];
    for (const [cx, cy, r, a] of puffs) {
      const grad = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
      grad.addColorStop(0, `rgba(255, 255, 255, ${a})`);
      grad.addColorStop(0.52, `rgba(255, 255, 255, ${a * 0.42})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createBokehTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.72)');
    grad.addColorStop(0.68, 'rgba(255, 255, 255, 0.16)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createCottonCandySky(scene: THREE.Scene): CottonCandySkyHandle {
  const group = new THREE.Group();

  // Seamless horizon fog so water melts softly into the pastel sky
  scene.fog = new THREE.Fog('#f4f7f9', 16, 48);

  // Soft pastel hemisphere & warm horizon sun lighting + crisp key light for pearl-white EVE
  const hemi = new THREE.HemisphereLight('#9df9ef', '#ffa8B6', 1.45);
  group.add(hemi);

  const sunBack = new THREE.DirectionalLight('#fff7df', 1.55);
  sunBack.position.set(0, 7, -14);
  group.add(sunBack);

  const keyLight = new THREE.DirectionalLight('#ffffff', 2.0);
  keyLight.position.set(6, 12, 10);
  group.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#51e2f5', 1.25);
  rimLight.position.set(-10, 7, -8);
  group.add(rimLight);

  // Drifting wispy cotton-candy clouds in the upper sky
  const cloudTex = createSoftCloudTexture();
  const cloudsGroup = new THREE.Group();
  cloudsGroup.position.set(0, 5.2, -16);

  const cloudMats: THREE.SpriteMaterial[] = [];
  const cloudSprites: Array<{ sprite: THREE.Sprite; baseX: number; baseY: number; speed: number; phase: number }> = [];

  const spawnCluster = (cx: number, cy: number, cz: number, color: string, opacity: number, spreadX: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: cloudTex,
        color,
        transparent: true,
        opacity: opacity * (0.68 + ((i * 37) % 10) / 30),
        depthWrite: false,
      });
      cloudMats.push(mat);
      const sprite = new THREE.Sprite(mat);
      const ox = (Math.random() - 0.5) * spreadX;
      const oy = (Math.random() - 0.5) * 2.1;
      const oz = (Math.random() - 0.5) * 3.0;
      const sx = 8.5 + Math.random() * 6.5;
      const sy = 3.2 + Math.random() * 2.2;
      sprite.position.set(cx + ox, cy + oy, cz + oz);
      sprite.scale.set(sx, sy, 1);
      cloudsGroup.add(sprite);
      cloudSprites.push({
        sprite,
        baseX: cx + ox,
        baseY: cy + oy,
        speed: 0.05 + Math.random() * 0.04,
        phase: Math.random() * Math.PI * 2,
      });
    }
  };

  // Left pink sand cloud bank, right blue-green mint bank, center dusty-white warm glow bank
  spawnCluster(-9.5, 1.4, -2.0, '#ffa8B6', 0.42, 11, 7);
  spawnCluster(-7.0, 2.2, -1.0, '#ffe3ea', 0.52, 10, 6);
  spawnCluster(9.5, 1.8, -4.0, '#9df9ef', 0.38, 12, 7);
  spawnCluster(7.5, 2.3, -2.5, '#e5fbf8', 0.50, 10, 6);
  spawnCluster(0.0, 2.8, -6.5, '#fffbe6', 0.46, 12, 7);
  spawnCluster(0.0, -0.6, -12.0, '#edf756', 0.16, 16, 4);
  group.add(cloudsGroup);

  // Delicate glowing pastel bokeh sparkles floating above the water
  const bokehTex = createBokehTexture();
  const buildSparkles = (
    count: number,
    scale: [number, number, number],
    offset: [number, number, number],
    color: string,
    size: number,
    opacity: number,
  ) => {
    const pos = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const x = offset[0] + (Math.random() - 0.5) * scale[0];
      const y = offset[1] + (Math.random() - 0.5) * scale[1];
      const z = offset[2] + (Math.random() - 0.5) * scale[2];
      pos[i * 3 + 0] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      base[i * 3 + 0] = x;
      base[i * 3 + 1] = y;
      base[i * 3 + 2] = z;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      map: bokehTex,
      color,
      size,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    group.add(pts);
    return { geo, mat, base, phases, count };
  };

  const blueSparkles = buildSparkles(45, [16, 5.2, 9], [0, 2.4, -1.2], '#51e2f5', 0.48, 0.72);
  const pinkSparkles = buildSparkles(30, [14, 4.8, 9], [0, 2.7, -2.0], '#ffa8B6', 0.42, 0.62);

  scene.add(group);

  const update = (elapsedTime: number) => {
    cloudsGroup.position.x = Math.sin(elapsedTime * 0.04) * 2.2;
    for (let i = 0; i < cloudSprites.length; i++) {
      const c = cloudSprites[i];
      c.sprite.position.x = c.baseX + Math.sin(elapsedTime * c.speed + c.phase) * 0.85;
      c.sprite.position.y = c.baseY + Math.cos(elapsedTime * c.speed * 0.7 + c.phase) * 0.16;
    }

    const animatePoints = (s: typeof blueSparkles, speed: number) => {
      const arr = s.geo.attributes.position.array as Float32Array;
      for (let i = 0; i < s.count; i++) {
        const ph = s.phases[i];
        arr[i * 3 + 0] = s.base[i * 3 + 0] + Math.sin(elapsedTime * speed + ph) * 0.28;
        arr[i * 3 + 1] = s.base[i * 3 + 1] + Math.sin(elapsedTime * (speed * 1.25) + ph * 1.3) * 0.32;
      }
      s.geo.attributes.position.needsUpdate = true;
    };
    animatePoints(blueSparkles, 0.25);
    animatePoints(pinkSparkles, 0.2);
  };

  const dispose = () => {
    cloudTex.dispose();
    bokehTex.dispose();
    cloudMats.forEach((m) => m.dispose());
    blueSparkles.geo.dispose();
    blueSparkles.mat.dispose();
    pinkSparkles.geo.dispose();
    pinkSparkles.mat.dispose();
    scene.remove(group);
  };

  return { group, update, dispose };
}
