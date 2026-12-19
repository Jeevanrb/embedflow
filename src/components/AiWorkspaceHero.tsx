import React, { useEffect, useRef } from 'react';
import { ArrowRight } from 'lucide-react';

interface AiWorkspaceHeroProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  primaryCtaLabel?: string;
  onPrimaryCta?: () => void;
  secondaryCtaLabel?: string;
  onSecondaryCta?: () => void;
}

interface Node3D {
  x: number;
  y: number;
  z: number;
  phase: number;
}

export function AiWorkspaceHero({
  eyebrow,
  title,
  subtitle,
  primaryCtaLabel,
  onPrimaryCta,
  secondaryCtaLabel,
  onSecondaryCta,
}: AiWorkspaceHeroProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const scrollBoostRef = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      scrollBoostRef.current = Math.min(window.scrollY * 0.0025, 4);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Fibonacci sphere of 38 AI neural nodes (no donut, pure 3D neural lattice)
    const count = 38;
    const nodes: Node3D[] = Array.from({ length: count }, (_, i) => {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const r = 74 + (i % 3) * 14;
      return {
        x: r * Math.sin(phi) * Math.cos(theta),
        y: r * Math.sin(phi) * Math.sin(theta),
        z: r * Math.cos(phi),
        phase: i * 0.35,
      };
    });

    const start = performance.now();

    const render = (now: number) => {
      const elapsed = (now - start) * 0.001;
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      const cx = w * 0.5;
      const cy = h * 0.5;

      ctx.clearRect(0, 0, w, h);

      // Subtle radial ambiance
      const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, Math.max(w, h) * 0.55);
      glow.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      glow.addColorStop(0.5, 'rgba(59, 130, 246, 0.08)');
      glow.addColorStop(1, 'rgba(10, 9, 8, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      const rotY = elapsed * 0.35 + scrollBoostRef.current + pointerRef.current.x * 0.6;
      const rotX = Math.sin(elapsed * 0.25) * 0.25 + pointerRef.current.y * 0.45;

      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      const projected = nodes.map((n) => {
        const x1 = n.x * cosY - n.z * sinY;
        const z1 = n.z * cosY + n.x * sinY;
        const y2 = n.y * cosX - z1 * sinX;
        const z2 = z1 * cosX + n.y * sinX;
        const perspective = 260 / (260 + z2);
        return {
          px: cx + x1 * perspective,
          py: cy + y2 * perspective,
          z: z2,
          scale: perspective,
          pulse: 0.5 + 0.5 * Math.sin(elapsed * 2.2 + n.phase),
        };
      });

      // Draw synaptic edges
      for (let i = 0; i < projected.length; i++) {
        for (let j = i + 1; j < projected.length; j++) {
          const a = projected[i];
          const b = projected[j];
          const dist = Math.hypot(a.px - b.px, a.py - b.py);
          if (dist < 66) {
            const alpha = (1 - dist / 66) * 0.42;
            ctx.strokeStyle = `rgba(125, 211, 252, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.px, a.py);
            ctx.lineTo(b.px, b.py);
            ctx.stroke();
          }
        }
      }

      // Draw neural nodes sorted back-to-front
      projected
        .slice()
        .sort((a, b) => b.z - a.z)
        .forEach((p) => {
          const r = (1.8 + p.pulse * 1.4) * p.scale;
          ctx.fillStyle = p.pulse > 0.72 ? '#FFFFFF' : '#60A5FA';
          ctx.globalAlpha = Math.min(1, 0.45 + p.scale * 0.55);
          ctx.beginPath();
          ctx.arc(p.px, p.py, r, 0, Math.PI * 2);
          ctx.fill();
        });
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <section
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerRef.current = {
          x: ((e.clientX - rect.left) / rect.width - 0.5) * 2,
          y: ((e.clientY - rect.top) / rect.height - 0.5) * 2,
        };
      }}
      onMouseLeave={() => {
        pointerRef.current = { x: 0, y: 0 };
      }}
      className="relative overflow-hidden rounded-2xl bg-[#0A0908] text-white border border-black/15 shadow-sm"
    >
      {/* Subtle film grain */}
      <div className="absolute inset-0 editorial-grain opacity-[0.14]" aria-hidden="true" />

      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-center">
        <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10">
          <div className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.12em] text-sky-300/90">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
            {eyebrow}
          </div>

          <h2 className="mt-3 text-2xl sm:text-3xl lg:text-4xl font-normal tracking-[-0.03em] leading-[1.05] text-white headline-balance">
            {title}
          </h2>

          <p className="mt-3 text-sm text-slate-300/90 leading-relaxed max-w-xl">
            {subtitle}
          </p>

          {(primaryCtaLabel || secondaryCtaLabel) && (
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {primaryCtaLabel && onPrimaryCta && (
                <button
                  type="button"
                  onClick={onPrimaryCta}
                  className="h-10 px-5 rounded-full bg-white text-[#0A0908] hover:bg-slate-100 text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-transform duration-300 hover:-translate-y-0.5 whitespace-nowrap"
                >
                  {primaryCtaLabel}
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              {secondaryCtaLabel && onSecondaryCta && (
                <button
                  type="button"
                  onClick={onSecondaryCta}
                  className="h-10 px-5 rounded-full border border-white/20 bg-white/[0.05] hover:bg-white/[0.12] text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
                >
                  {secondaryCtaLabel}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right: Interactive 3D AI Neural Lattice Canvas */}
        <div className="lg:col-span-5 h-52 sm:h-60 lg:h-72 relative border-t lg:border-t-0 lg:border-l border-white/10 bg-gradient-to-br from-slate-900/50 to-black/40">
          <canvas ref={canvasRef} className="w-full h-full block" />
          <div className="absolute bottom-3 right-4 text-[10px] font-mono uppercase tracking-widest text-slate-400/80 pointer-events-none">
            Neural Core · Interactive
          </div>
        </div>
      </div>
    </section>
  );
}
