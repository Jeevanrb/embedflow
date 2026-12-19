import React, { useEffect, useRef } from 'react';

interface AiTravellingCoreProps {
  activeKey: string;
}

interface Pose {
  x: number; // -1..1 (half-viewport units, +x right)
  y: number; // -1..1 (half-viewport units, +y up)
  s: number; // scale relative to viewport height
  yaw: number;
  pitch: number;
  roll: number;
}

interface Vertex3D {
  x: number;
  y: number;
  z: number;
  phase: number;
}

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// Tab-specific base poses so the AI object glides smoothly when switching tabs
const TAB_POSES: Record<string, Pose> = {
  overview: { x: 0.42, y: 0.08, s: 0.48, yaw: 0.35, pitch: -0.22, roll: 0.06 },
  websites: { x: 0.58, y: -0.18, s: 0.36, yaw: -0.45, pitch: 0.18, roll: -0.08 },
  knowledge: { x: 0.56, y: 0.12, s: 0.38, yaw: 0.72, pitch: -0.14, roll: 0.1 },
  config: { x: 0.6, y: -0.05, s: 0.36, yaw: -0.8, pitch: 0.24, roll: -0.05 },
  conversations: { x: -0.52, y: -0.28, s: 0.34, yaw: 0.9, pitch: 0.12, roll: 0.08 },
  widget: { x: 0.55, y: -0.12, s: 0.38, yaw: -0.55, pitch: 0.2, roll: -0.06 },
};

// Scroll choreography waypoints for Overview (0..1 scroll progress)
const SCROLL_POSES: { at: number; pose: Pose }[] = [
  { at: 0.0, pose: { x: 0.04, y: 0.12, s: 0.56, yaw: 0.2, pitch: -0.25, roll: 0.05 } },
  { at: 0.28, pose: { x: -0.52, y: -0.15, s: 0.4, yaw: 0.85, pitch: 0.18, roll: -0.1 } },
  { at: 0.55, pose: { x: 0.5, y: -0.18, s: 0.44, yaw: -0.5, pitch: 0.28, roll: 0.1 } },
  { at: 0.82, pose: { x: -0.44, y: -0.26, s: 0.38, yaw: 1.4, pitch: -0.1, roll: -0.06 } },
  { at: 1.0, pose: { x: 0.46, y: 0.22, s: 0.36, yaw: 0.35, pitch: -0.16, roll: 0.05 } },
];

export function AiTravellingCore({ activeKey }: AiTravellingCoreProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeKeyRef = useRef(activeKey);

  useEffect(() => {
    activeKeyRef.current = activeKey;
  }, [activeKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // 48-node crystal geodesic AI core + 120 ambient orbital particles
    const coreCount = 48;
    const coreNodes: Vertex3D[] = Array.from({ length: coreCount }, (_, i) => {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / coreCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      return {
        x: Math.sin(phi) * Math.cos(theta),
        y: Math.sin(phi) * Math.sin(theta),
        z: Math.cos(phi),
        phase: i * 0.4,
      };
    });

    const haloCount = 140;
    const haloColors = ['#C4B5FD', '#93C5FD', '#F0ABFC', '#FFFFFF', '#7DD3FC'];
    const haloNodes = Array.from({ length: haloCount }, (_, i) => {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / haloCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i * 1.7;
      const r = 1.12 + (i % 5) * 0.14;
      return {
        x: r * Math.sin(phi) * Math.cos(theta),
        y: r * Math.sin(phi) * Math.sin(theta),
        z: r * Math.cos(phi),
        phase: i * 0.23,
        color: haloColors[i % haloColors.length],
        size: 1.0 + (i % 3) * 0.55,
      };
    });

    const pointer = { tx: 0, ty: 0, cx: 0, cy: 0 };
    const onPointerMove = (e: PointerEvent) => {
      pointer.tx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      pointer.ty = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    };
    const onPointerLeave = () => {
      pointer.tx = 0;
      pointer.ty = 0;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onPointerLeave);

    let lastScrollY = window.scrollY;
    let scrollVel = 0;
    let simTime = 0;
    let lastNow = performance.now();

    const currentPose: Pose = { ...SCROLL_POSES[0].pose };

    const getTargetPose = (): Pose => {
      const key = activeKeyRef.current;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const scrollP = clamp(window.scrollY / maxScroll, 0, 1);

      if (key !== 'overview') {
        const base = TAB_POSES[key] ?? TAB_POSES.overview;
        return {
          ...base,
          y: base.y - scrollP * 0.25,
          yaw: base.yaw + scrollP * 0.8,
        };
      }

      // Interpolate between SCROLL_POSES on overview
      for (let i = 0; i < SCROLL_POSES.length - 1; i++) {
        const a = SCROLL_POSES[i];
        const b = SCROLL_POSES[i + 1];
        if (scrollP >= a.at && scrollP <= b.at) {
          const localT = easeInOutCubic((scrollP - a.at) / Math.max(0.0001, b.at - a.at));
          return {
            x: a.pose.x + (b.pose.x - a.pose.x) * localT,
            y: a.pose.y + (b.pose.y - a.pose.y) * localT,
            s: a.pose.s + (b.pose.s - a.pose.s) * localT,
            yaw: a.pose.yaw + (b.pose.yaw - a.pose.yaw) * localT,
            pitch: a.pose.pitch + (b.pose.pitch - a.pose.pitch) * localT,
            roll: a.pose.roll + (b.pose.roll - a.pose.roll) * localT,
          };
        }
      }
      return SCROLL_POSES[SCROLL_POSES.length - 1].pose;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      // Scroll velocity boosts AI core energy & rotation speed
      const curScrollY = window.scrollY;
      const instantVel = (curScrollY - lastScrollY) / dt;
      lastScrollY = curScrollY;
      scrollVel += (instantVel - scrollVel) * 0.1;
      const speedUp = prefersReduced ? 0 : Math.min(Math.abs(scrollVel) / 1800, 1.4);

      if (!prefersReduced) {
        simTime += dt * (1 + speedUp);
      }

      const target = getTargetPose();
      const k = prefersReduced ? 1 : 1 - Math.exp(-3.4 * dt);
      currentPose.x += (target.x - currentPose.x) * k;
      currentPose.y += (target.y - currentPose.y) * k;
      currentPose.s += (target.s - currentPose.s) * k;
      currentPose.yaw += (target.yaw - currentPose.yaw) * k;
      currentPose.pitch += (target.pitch - currentPose.pitch) * k;
      currentPose.roll += (target.roll - currentPose.roll) * k;

      const pk = prefersReduced ? 1 : 1 - Math.exp(-dt / 0.12);
      pointer.cx += (pointer.tx - pointer.cx) * pk;
      pointer.cy += (pointer.ty - pointer.cy) * pk;

      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      const idleBob = prefersReduced ? 0 : Math.sin(simTime * 0.9) * 0.018;
      const isMobile = w <= 820;
      const scaleFactor = (isMobile ? currentPose.s * 0.72 : currentPose.s) * h * 0.42;

      const cx = w * 0.5 + currentPose.x * (w * 0.46) - pointer.cx * 14;
      const cy = h * 0.5 - (currentPose.y + idleBob) * (h * 0.42) - pointer.cy * 10;

      // Soft ambient aura around the travelling AI core
      const aura = ctx.createRadialGradient(cx, cy, scaleFactor * 0.15, cx, cy, scaleFactor * 2.1);
      aura.addColorStop(0, 'rgba(139, 92, 246, 0.22)');
      aura.addColorStop(0.45, 'rgba(56, 189, 248, 0.10)');
      aura.addColorStop(1, 'rgba(5, 6, 10, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, scaleFactor * 2.1, 0, Math.PI * 2);
      ctx.fill();

      const rotY = currentPose.yaw + simTime * 0.28 + pointer.cx * 0.25;
      const rotX = currentPose.pitch + Math.sin(simTime * 0.4) * 0.08 + pointer.cy * 0.2;
      const rotZ = currentPose.roll + Math.sin(simTime * 0.32) * 0.05;

      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);
      const cosZ = Math.cos(rotZ);
      const sinZ = Math.sin(rotZ);

      const project = (vx: number, vy: number, vz: number) => {
        const x1 = vx * cosY - vz * sinY;
        const z1 = vz * cosY + vx * sinY;
        const y2 = vy * cosX - z1 * sinX;
        const z2 = z1 * cosX + vy * sinX;
        const x3 = x1 * cosZ - y2 * sinZ;
        const y3 = y2 * cosZ + x1 * sinZ;
        const p = 3.2 / (3.2 + z2);
        return {
          px: cx + x3 * scaleFactor * p,
          py: cy + y3 * scaleFactor * p,
          z: z2,
          scale: p,
        };
      };

      // Project crystal geodesic core
      const projectedCore = coreNodes.map((n) => {
        const pulse = 1 + (prefersReduced ? 0 : Math.sin(simTime * 2.1 + n.phase) * 0.045);
        return {
          ...project(n.x * pulse, n.y * pulse, n.z * pulse),
          twinkle: 0.6 + 0.4 * Math.sin(simTime * 2.4 + n.phase),
        };
      });

      const edgeThresh = scaleFactor * 0.72;
      for (let i = 0; i < projectedCore.length; i++) {
        for (let j = i + 1; j < projectedCore.length; j++) {
          const a = projectedCore[i];
          const b = projectedCore[j];
          const d = Math.hypot(a.px - b.px, a.py - b.py);
          if (d < edgeThresh) {
            const alpha = (1 - d / edgeThresh) * 0.34;
            ctx.strokeStyle = `rgba(167, 139, 250, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.px, a.py);
            ctx.lineTo(b.px, b.py);
            ctx.stroke();
          }
        }
      }

      // Draw twin orbital rings around the core
      for (let ring = 0; ring < 2; ring++) {
        ctx.beginPath();
        const tilt = ring === 0 ? 0.55 : -0.7;
        for (let step = 0; step <= 48; step++) {
          const a = (step / 48) * Math.PI * 2;
          const rx = Math.cos(a) * 1.28;
          const ry = Math.sin(a) * Math.cos(tilt) * 1.28;
          const rz = Math.sin(a) * Math.sin(tilt) * 1.28;
          const pt = project(rx, ry, rz);
          if (step === 0) ctx.moveTo(pt.px, pt.py);
          else ctx.lineTo(pt.px, pt.py);
        }
        ctx.strokeStyle = ring === 0 ? 'rgba(125, 211, 252, 0.24)' : 'rgba(240, 171, 252, 0.2)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }

      // Draw halo particles & core vertices
      haloNodes.forEach((hn) => {
        const pt = project(hn.x, hn.y, hn.z);
        const tw = 0.45 + 0.55 * Math.sin(simTime * 2.0 + hn.phase);
        ctx.globalAlpha = clamp((0.25 + pt.scale * 0.55) * tw, 0.1, 0.95);
        ctx.fillStyle = hn.color;
        ctx.beginPath();
        ctx.arc(pt.px, pt.py, hn.size * pt.scale, 0, Math.PI * 2);
        ctx.fill();
      });

      projectedCore.forEach((pc) => {
        ctx.globalAlpha = clamp(0.45 + pc.scale * 0.55, 0.25, 1);
        ctx.fillStyle = pc.twinkle > 0.8 ? '#FFFFFF' : '#93C5FD';
        ctx.beginPath();
        ctx.arc(pc.px, pc.py, 2.1 * pc.scale, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.documentElement.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden="true">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
