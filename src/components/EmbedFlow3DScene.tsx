import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface EmbedFlow3DSceneProps {
  /** 0..1 continuous scroll progress through the landing showcase */
  scrollProgress: number;
  /** When true, the camera glides into a serene angle behind the frosted login card */
  authMode?: boolean;
}

interface CameraWaypoint {
  pos: [number, number, number];
  look: [number, number, number];
}

const WAYPOINTS: CameraWaypoint[] = [
  // Stage 0: Studio Hero — straight-on centered establishing shot of glass ring & pedestal
  { pos: [0, 2.35, 10.6], look: [0, 1.35, 0] },
  // Stage 1: Connect Website — glide slightly right/angled toward glass cube 1
  { pos: [-4.4, 2.9, 8.8], look: [-2.2, 1.15, -1.8] },
  // Stage 2: Knowledge Base — sweep over glowing cobalt conduits into central cube cluster
  { pos: [0.6, 3.6, 7.6], look: [0.4, 1.0, -3.2] },
  // Stage 3: 3D Bot Studio — graceful orbit showing right frosted glass cube array
  { pos: [5.4, 2.6, 8.4], look: [2.4, 1.2, -1.6] },
  // Stage 4: One-Line Embed — elevated serene overview
  { pos: [0, 4.1, 11.4], look: [0, 1.1, -1.5] },
];

const AUTH_WAYPOINT: CameraWaypoint = {
  pos: [2.6, 2.9, 10.8],
  look: [-0.8, 1.4, -0.8],
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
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
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#dfe6fc');
    scene.fog = new THREE.FogExp2('#d3dcf9', 0.023);

    const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 140);
    camera.position.set(...WAYPOINTS[0].pos);
    const lookTarget = new THREE.Vector3(...WAYPOINTS[0].look);
    camera.lookAt(lookTarget);

    // Dreamy soft studio lighting matching the frosted periwinkle reference
    const hemi = new THREE.HemisphereLight('#ffffff', '#7e93e2', 1.45);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#ffffff', 1.75);
    keyLight.position.set(8, 14, 10);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#8ea8ff', 1.35);
    rimLight.position.set(-10, 7, -8);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight('#e0e7ff', 0.85);
    fillLight.position.set(0, 4, 12);
    scene.add(fillLight);

    // 1. Undulating Satin Periwinkle Mountains in Background
    const hillGeo = new THREE.PlaneGeometry(120, 62, 92, 52);
    hillGeo.rotateX(-Math.PI / 2);
    const posAttr = hillGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      // Carve a serene central valley so the sculpture stands cleanly against bright mist
      const valley = Math.min(1, Math.pow(Math.abs(x) / 26, 1.55));
      const backRise = Math.max(0, (-z - 6) / 28);
      const wave =
        Math.sin(x * 0.13 + z * 0.06) * 2.2 +
        Math.cos(x * 0.07 - z * 0.1) * 3.1 +
        Math.sin(x * 0.22 + 1.2) * 0.7;
      const height = Math.max(0, (wave + 4.4) * (0.28 + valley * 0.92) * (0.25 + backRise * 1.15));
      posAttr.setY(i, height);
    }
    hillGeo.computeVertexNormals();

    const hillMat = new THREE.MeshStandardMaterial({
      color: '#b9c8f5',
      roughness: 0.62,
      metalness: 0.08,
    });
    const hills = new THREE.Mesh(hillGeo, hillMat);
    hills.position.set(0, -0.35, -24);
    scene.add(hills);

    // Crisp subtle white contour line over the ridge
    const contourMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.16,
      wireframe: true,
    });
    const hillWire = new THREE.Mesh(hillGeo, contourMat);
    hillWire.position.set(0, -0.3, -24);
    scene.add(hillWire);

    // 2. Reflective Frosted Floor & Subtle Grid Lines
    const floorGeo = new THREE.PlaneGeometry(140, 140);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#ced9f8',
      roughness: 0.34,
      metalness: 0.14,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = 0;
    scene.add(floor);

    const grid = new THREE.GridHelper(90, 36, '#7f93de', '#a4b5ec');
    grid.position.y = 0.015;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.32;
    scene.add(grid);

    // Shared sleek frosted glass material
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#eef3ff',
      roughness: 0.16,
      metalness: 0.06,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      iridescence: 0.7,
      iridescenceIOR: 1.35,
      transparent: true,
      opacity: 0.84,
      reflectivity: 0.9,
    });

    const pedestalMat = new THREE.MeshPhysicalMaterial({
      color: '#e6ecfc',
      roughness: 0.28,
      metalness: 0.06,
      clearcoat: 0.65,
      clearcoatRoughness: 0.22,
    });

    const wireMat = new THREE.LineBasicMaterial({
      color: '#637be0',
      transparent: true,
      opacity: 0.42,
    });

    const conduitMat = new THREE.MeshPhysicalMaterial({
      color: '#4f6ef7',
      emissive: '#3b5bdb',
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.3,
      clearcoat: 1,
    });

    // 3. Central Rounded Pedestal & Hovering Sculptural Crystal Ring (Hero centerpiece)
    const shape = new THREE.Shape();
    const pw = 2.6;
    const pd = 1.9;
    const pr = 0.38;
    shape.moveTo(-pw / 2 + pr, -pd / 2);
    shape.lineTo(pw / 2 - pr, -pd / 2);
    shape.quadraticCurveTo(pw / 2, -pd / 2, pw / 2, -pd / 2 + pr);
    shape.lineTo(pw / 2, pd / 2 - pr);
    shape.quadraticCurveTo(pw / 2, pd / 2, pw / 2 - pr, pd / 2);
    shape.lineTo(-pw / 2 + pr, pd / 2);
    shape.quadraticCurveTo(-pw / 2, pd / 2, -pw / 2, pd / 2 - pr);
    shape.lineTo(-pw / 2, -pd / 2 + pr);
    shape.quadraticCurveTo(-pw / 2, -pd / 2, -pw / 2 + pr, -pd / 2);

    const pedGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.48,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.12,
      bevelSegments: 4,
    });
    pedGeo.rotateX(Math.PI / 2);
    const pedestal = new THREE.Mesh(pedGeo, pedestalMat);
    pedestal.position.set(0, 0.62, 0);
    scene.add(pedestal);

    // Floating multi-segment glass sculpture above pedestal (reminiscent of reference center emblem)
    const sculptureGroup = new THREE.Group();
    sculptureGroup.position.set(0, 2.25, 0);
    scene.add(sculptureGroup);

    const segCount = 4;
    for (let i = 0; i < segCount; i++) {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(1.12, 0.24, 24, 48, Math.PI * 0.39),
        glassMat,
      );
      arc.rotation.z = (i * Math.PI * 2) / segCount + 0.16;
      sculptureGroup.add(arc);

      const node = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 24), conduitMat);
      const a = (i * Math.PI * 2) / segCount + 0.55;
      node.position.set(Math.cos(a) * 1.12, Math.sin(a) * 1.12, 0);
      sculptureGroup.add(node);
    }

    const innerHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.04, 16, 48),
      new THREE.MeshBasicMaterial({ color: '#6366f1', transparent: true, opacity: 0.5 }),
    );
    sculptureGroup.add(innerHalo);

    // 4. Frosted Wireframe Glass Cubes arranged across the floor (Stages 1–4)
    const cubeSpecs: Array<{ x: number; z: number; size: number }> = [
      { x: -4.2, z: -2.2, size: 1.55 },
      { x: 0.3, z: -4.6, size: 1.85 },
      { x: 4.5, z: -2.0, size: 1.5 },
      { x: -2.8, z: 2.2, size: 0.72 },
      { x: 3.1, z: 2.0, size: 0.85 },
    ];

    const floatingCubes: Array<{ group: THREE.Group; baseY: number; phase: number }> = [];
    for (let i = 0; i < cubeSpecs.length; i++) {
      const spec = cubeSpecs[i];
      const g = new THREE.Group();
      const baseY = spec.size / 2 + 0.28;
      g.position.set(spec.x, baseY, spec.z);

      const inner = new THREE.Mesh(
        new THREE.BoxGeometry(spec.size * 0.76, spec.size * 0.76, spec.size * 0.76),
        glassMat,
      );
      g.add(inner);

      const cage = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(spec.size, spec.size, spec.size)),
        wireMat,
      );
      g.add(cage);

      // Small base disc beneath each cube
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(spec.size * 0.42, spec.size * 0.48, 0.1, 24),
        pedestalMat,
      );
      disc.position.set(spec.x, 0.05, spec.z);
      scene.add(disc);

      scene.add(g);
      floatingCubes.push({ group: g, baseY, phase: i * 1.15 });
    }

    // 5. Smooth 3D Glowing Glass Conduit Tubes connecting pedestal to cubes
    const pipePaths: Array<Array<[number, number, number]>> = [
      [
        [-1.1, 0.08, 0],
        [-2.5, 0.08, 0],
        [-3.2, 0.08, -1.2],
        [-4.2, 0.08, -2.2],
      ],
      [
        [1.1, 0.08, 0],
        [2.6, 0.08, 0],
        [3.4, 0.08, -1.1],
        [4.5, 0.08, -2.0],
      ],
      [
        [-4.2, 0.08, -2.2],
        [-2.6, 0.08, -3.8],
        [-1.1, 0.08, -4.6],
        [0.3, 0.08, -4.6],
      ],
      [
        [4.5, 0.08, -2.0],
        [2.8, 0.08, -3.7],
        [1.4, 0.08, -4.6],
        [0.3, 0.08, -4.6],
      ],
      [
        [0, 0.08, 0.9],
        [-1.4, 0.08, 1.8],
        [-2.8, 0.08, 2.2],
      ],
      [
        [0, 0.08, 0.9],
        [1.6, 0.08, 1.7],
        [3.1, 0.08, 2.0],
      ],
    ];

    const pulseNodes: Array<{ mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; offset: number }> = [];
    const pulseGeo = new THREE.SphereGeometry(0.11, 14, 14);
    const pulseMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

    pipePaths.forEach((pts, idx) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
      const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.045, 10, false);
      const tube = new THREE.Mesh(tubeGeo, conduitMat);
      scene.add(tube);

      const pulse = new THREE.Mesh(pulseGeo, pulseMat);
      scene.add(pulse);
      pulseNodes.push({ mesh: pulse, curve, offset: idx * 0.17 });
    });

    // Subtle pointer parallax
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
    const curPos = new THREE.Vector3(...WAYPOINTS[0].pos);
    const curLook = new THREE.Vector3(...WAYPOINTS[0].look);
    const targetPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      // Animate centerpiece sculpture
      if (!prefersReduced) {
        sculptureGroup.position.y = 2.25 + Math.sin(t * 1.15) * 0.14;
        sculptureGroup.rotation.y = t * 0.32;
        sculptureGroup.rotation.x = Math.sin(t * 0.55) * 0.08;
        innerHalo.rotation.x = t * 0.45;

        for (const fc of floatingCubes) {
          fc.group.position.y = fc.baseY + Math.sin(t * 1.1 + fc.phase) * 0.12;
          fc.group.rotation.y = t * 0.18 + fc.phase;
        }

        for (const pn of pulseNodes) {
          const u = (t * 0.22 + pn.offset) % 1;
          const pt = pn.curve.getPointAt(u);
          pn.mesh.position.set(pt.x, pt.y + 0.02, pt.z);
        }
      }

      // Compute interpolated camera target from scrollProgress or authMode
      if (authModeRef.current) {
        targetPos.set(
          AUTH_WAYPOINT.pos[0] + pointerX * 0.45,
          AUTH_WAYPOINT.pos[1] - pointerY * 0.22,
          AUTH_WAYPOINT.pos[2],
        );
        targetLook.set(...AUTH_WAYPOINT.look);
      } else {
        const p = Math.max(0, Math.min(1, progressRef.current));
        const maxIdx = WAYPOINTS.length - 1;
        const scaled = p * maxIdx;
        const i0 = Math.floor(scaled);
        const i1 = Math.min(maxIdx, i0 + 1);
        const localT = scaled - i0;
        const smoothT = localT * localT * (3 - 2 * localT);
        const a = WAYPOINTS[i0];
        const b = WAYPOINTS[i1];

        targetPos.set(
          lerp(a.pos[0], b.pos[0], smoothT) + pointerX * 0.55,
          lerp(a.pos[1], b.pos[1], smoothT) - pointerY * 0.28,
          lerp(a.pos[2], b.pos[2], smoothT),
        );
        targetLook.set(
          lerp(a.look[0], b.look[0], smoothT),
          lerp(a.look[1], b.look[1], smoothT),
          lerp(a.look[2], b.look[2], smoothT),
        );
      }

      const ease = prefersReduced ? 1 : 0.065;
      curPos.lerp(targetPos, ease);
      curLook.lerp(targetLook, ease);
      camera.position.copy(curPos);
      camera.lookAt(curLook);

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      hillGeo.dispose();
      hillMat.dispose();
      contourMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      glassMat.dispose();
      pedestalMat.dispose();
      wireMat.dispose();
      conduitMat.dispose();
      pedGeo.dispose();
      pulseGeo.dispose();
      pulseMat.dispose();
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
