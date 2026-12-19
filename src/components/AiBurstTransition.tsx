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
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!active) return;

    let finished = false;
    const finishOnce = () => {
      if (finished) return;
      finished = true;
      onCompleteRef.current();
    };

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const t = window.setTimeout(finishOnce, 160);
      return () => window.clearTimeout(t);
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      const t = window.setTimeout(finishOnce, 400);
      return () => window.clearTimeout(t);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const t = window.setTimeout(finishOnce, 400);
      return () => window.clearTimeout(t);
    }

    let rafId = 0;
    let w = window.innerWidth;
    let h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const palette = ['#60A5FA', '#38BDF8', '#FFFFFF', '#818CF8', '#93C5FD'];
    const particleCount = 64;
    const particles: BurstParticle[] = Array.from({ length: particleCount }, (_, i) => ({
      angle: (i / particleCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.22,
      speed: 0.6 + Math.random() * 1.1,
      size: 1.4 + Math.random() * 2.4,
      hue: palette[i % palette.length],
      trail: 18 + Math.random() * 40,
    }));

    if (overlayRef.current) {
      overlayRef.current.style.opacity = '1';
      overlayRef.current.style.pointerEvents = 'auto';
    }
    if (badgeRef.current) {
      badgeRef.current.style.opacity = '1';
      badgeRef.current.style.transform = 'scale(1)';
    }

    const durationMs = 880;
    const start = performance.now();

    const tick = (now: number) => {
      if (finished) return;
      const elapsed = now - start;
      const t = Math.min(elapsed / durationMs, 1);
      const cx = w / 2;
      const cy = h / 2;
      const maxRadius = Math.hypot(cx, cy) * 1.15;

      ctx.clearRect(0, 0, w, h);

      // Phase 1 (0..0.34): Smooth convergence & charge
      // Phase 2 (0.34..1): Crisp radial burst & workspace reveal
      const burstStart = 0.34;

      if (t < burstStart) {
        const charge = t / burstStart;
        const easeCharge = 1 - Math.pow(1 - charge, 3);

        const coreGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 175 * easeCharge + 24);
        coreGrad.addColorStop(0, 'rgba(255,255,255,0.45)');
        coreGrad.addColorStop(0.35, 'rgba(56,189,248,0.28)');
        coreGrad.addColorStop(1, 'rgba(7,11,20,0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, 195, 0, Math.PI * 2);
        ctx.fill();

        for (let idx = 0; idx < particles.length; idx++) {
          const p = particles[idx];
          const r = (1 - easeCharge) * (150 + (idx % 5) * 26) + 26;
          const a = p.angle + easeCharge * 1.05;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;

          ctx.fillStyle = p.hue;
          ctx.globalAlpha = 0.35 + easeCharge * 0.65;
          ctx.beginPath();
          ctx.arc(px, py, p.size, 0, Math.PI * 2);
          ctx.fill();

          if (idx % 4 === 0) {
            ctx.strokeStyle = 'rgba(96, 165, 250, 0.22)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(px, py);
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      } else {
        const b = (t - burstStart) / (1 - burstStart);
        const easeOut = 1 - Math.pow(1 - b, 3.5);

        if (overlayRef.current && b > 0.25) {
          overlayRef.current.style.pointerEvents = 'none';
        }

        // Expanding shockwave ring
        const ringR = easeOut * maxRadius;
        ctx.strokeStyle = `rgba(147, 197, 253, ${Math.max(0, 0.72 * (1 - b))})`;
        ctx.lineWidth = 2.4 * (1 - b) + 0.5;
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.stroke();

        // Secondary inner ring
        const innerR = easeOut * maxRadius * 0.65;
        ctx.strokeStyle = `rgba(255, 255, 255, ${Math.max(0, 0.45 * (1 - b))})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
        ctx.stroke();

        // Bursting AI filaments & particles
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          const dist = easeOut * maxRadius * p.speed;
          const cos = Math.cos(p.angle);
          const sin = Math.sin(p.angle);
          const px = cx + cos * dist;
          const py = cy + sin * dist;
          const trailStart = Math.max(0, dist - p.trail * (1 - b * 0.5));
          const tx = cx + cos * trailStart;
          const ty = cy + sin * trailStart;

          ctx.strokeStyle = p.hue;
          ctx.globalAlpha = Math.max(0, 1 - b * 1.05);
          ctx.lineWidth = p.size * 0.85;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(px, py);
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(px, py, p.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        if (badgeRef.current) {
          badgeRef.current.style.opacity = String(Math.max(0, 1 - b * 2.1));
          badgeRef.current.style.transform = `scale(${1 + easeOut * 0.35})`;
        }
        if (overlayRef.current) {
          overlayRef.current.style.opacity = String(Math.max(0, 1 - Math.pow(b, 1.65)));
        }
      }

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        finishOnce();
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [active]);

  if (!active) return null;

  return (
    <div
      ref={overlayRef}
      aria-live="polite"
      className="fixed inset-0 z-[100] bg-[#070B14] flex items-center justify-center pointer-events-auto will-change-[opacity]"
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      <div
        ref={badgeRef}
        className="relative z-10 flex flex-col items-center gap-3 text-center px-6 will-change-[transform,opacity]"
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
