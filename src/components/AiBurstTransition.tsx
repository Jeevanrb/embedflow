import React, { useEffect, useRef } from 'react';
import { ShieldCheck } from 'lucide-react';

interface AiBurstTransitionProps {
  active: boolean;
  label?: string;
  onComplete: () => void;
}

interface BurstParticle {
  angle: number;
  speed: number;
  size: number;
  hue: string;
  trail: number;
}

export function AiBurstTransition({
  active,
  label = 'Initializing AI Workspace',
  onComplete,
}: AiBurstTransitionProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const badgeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!active) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const t = window.setTimeout(onComplete, 180);
      return () => window.clearTimeout(t);
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      const t = window.setTimeout(onComplete, 600);
      return () => window.clearTimeout(t);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const t = window.setTimeout(onComplete, 600);
      return () => window.clearTimeout(t);
    }

    let rafId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const palette = ['#60A5FA', '#38BDF8', '#FFFFFF', '#818CF8', '#93C5FD'];
    const particles: BurstParticle[] = Array.from({ length: 84 }, (_, i) => ({
      angle: (i / 84) * Math.PI * 2 + (Math.random() - 0.5) * 0.25,
      speed: 0.55 + Math.random() * 1.15,
      size: 1.5 + Math.random() * 2.8,
      hue: palette[i % palette.length],
      trail: 18 + Math.random() * 44,
    }));

    const durationMs = 1050;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(elapsed / durationMs, 1);
      const w = window.innerWidth;
      const h = window.innerHeight;
      const cx = w / 2;
      const cy = h / 2;
      const maxRadius = Math.hypot(cx, cy) * 1.15;

      ctx.clearRect(0, 0, w, h);

      // Phase 1 (0..0.38): Neural convergence & charge
      // Phase 2 (0.38..1): Radial AI burst & workspace reveal
      const burstStart = 0.36;

      if (t < burstStart) {
        const charge = t / burstStart;
        const easeCharge = 1 - Math.pow(1 - charge, 3);

        // Pulsing core glow
        const coreGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 180 * easeCharge + 20);
        coreGrad.addColorStop(0, 'rgba(255,255,255,0.45)');
        coreGrad.addColorStop(0.35, 'rgba(56,189,248,0.28)');
        coreGrad.addColorStop(1, 'rgba(7,11,20,0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, 200, 0, Math.PI * 2);
        ctx.fill();

        // Converging synaptic nodes
        particles.forEach((p, idx) => {
          const r = (1 - easeCharge) * (160 + (idx % 5) * 28) + 28;
          const a = p.angle + easeCharge * 1.2;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;

          ctx.fillStyle = p.hue;
          ctx.globalAlpha = 0.35 + easeCharge * 0.65;
          ctx.beginPath();
          ctx.arc(px, py, p.size, 0, Math.PI * 2);
          ctx.fill();

          if (idx % 3 === 0) {
            ctx.strokeStyle = 'rgba(96, 165, 250, 0.22)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(px, py);
            ctx.stroke();
          }
        });
        ctx.globalAlpha = 1;
      } else {
        const b = (t - burstStart) / (1 - burstStart);
        // Cubic-bezier-like fast-out burst
        const easeOut = 1 - Math.pow(1 - b, 3.2);

        // Expanding shockwave ring
        const ringR = easeOut * maxRadius;
        ctx.strokeStyle = `rgba(147, 197, 253, ${Math.max(0, 0.75 * (1 - b))})`;
        ctx.lineWidth = 2.5 * (1 - b) + 0.5;
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.stroke();

        // Secondary inner ring
        const innerR = easeOut * maxRadius * 0.65;
        ctx.strokeStyle = `rgba(255, 255, 255, ${Math.max(0, 0.5 * (1 - b))})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
        ctx.stroke();

        // Bursting AI filaments & particles
        particles.forEach((p) => {
          const dist = easeOut * maxRadius * p.speed;
          const px = cx + Math.cos(p.angle) * dist;
          const py = cy + Math.sin(p.angle) * dist;
          const tx = cx + Math.cos(p.angle) * Math.max(0, dist - p.trail * (1 - b * 0.5));
          const ty = cy + Math.sin(p.angle) * Math.max(0, dist - p.trail * (1 - b * 0.5));

          ctx.strokeStyle = p.hue;
          ctx.globalAlpha = Math.max(0, 1 - b * 1.05);
          ctx.lineWidth = p.size * 0.9;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(px, py);
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(px, py, p.size * 0.7, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.globalAlpha = 1;

        if (badgeRef.current) {
          badgeRef.current.style.opacity = String(Math.max(0, 1 - b * 2.2));
          badgeRef.current.style.transform = `scale(${1 + easeOut * 0.45})`;
        }
        if (overlayRef.current) {
          overlayRef.current.style.opacity = String(Math.max(0, 1 - Math.pow(b, 1.8)));
        }
      }

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        onComplete();
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [active, onComplete]);

  if (!active) return null;

  return (
    <div
      ref={overlayRef}
      aria-live="polite"
      className="fixed inset-0 z-[100] bg-[#070B14] flex items-center justify-center pointer-events-auto"
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      <div
        ref={badgeRef}
        className="relative z-10 flex flex-col items-center gap-3 text-center px-6 transition-none"
      >
        <div className="w-14 h-14 rounded-2xl bg-white text-slate-950 flex items-center justify-center shadow-2xl shadow-sky-500/30">
          <ShieldCheck className="w-7 h-7" aria-hidden="true" />
        </div>
        <p className="text-xs font-medium tracking-[0.18em] uppercase text-sky-200/90">
          {label}
        </p>
      </div>
    </div>
  );
}
