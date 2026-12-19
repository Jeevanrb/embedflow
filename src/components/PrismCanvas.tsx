import React, { useEffect, useRef } from 'react';

interface PrismCanvasProps {
  direction?: 'down' | 'up';
}

export function PrismCanvas({ direction = 'down' }: PrismCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ tx: 0, ty: 0, cx: 0, cy: 0 });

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
    let isVisible = true;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries[0]?.isIntersecting ?? true;
            },
            { threshold: 0 },
          )
        : null;
    observer?.observe(canvas);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const onPointerMove = (e: PointerEvent) => {
      pointerRef.current.tx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      pointerRef.current.ty = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const start = performance.now();

    const render = (now: number) => {
      if (!isVisible || document.hidden) {
        rafId = requestAnimationFrame(render);
        return;
      }
      const t = prefersReduced ? 0 : (now - start) * 0.001;
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;

      const p = pointerRef.current;
      p.cx += (p.tx - p.cx) * 0.08;
      p.cy += (p.ty - p.cy) * 0.08;

      ctx.clearRect(0, 0, w, h);

      // Origin apex of the volumetric prism fan
      const apexX = w * 0.5 + p.cx * 48;
      const apexY = direction === 'down' ? -h * 0.08 + p.cy * 16 : h * 1.08 + p.cy * 16;

      // Render 17 pleated volumetric light blades with wide color spread (indigo -> violet -> rose -> amber/gold)
      const blades = 17;
      const spread = Math.PI * 0.94;
      const baseAngle = direction === 'down' ? Math.PI * 0.5 : -Math.PI * 0.5;
      const radius = Math.hypot(w, h) * 1.15;

      for (let i = 0; i < blades; i++) {
        const frac = i / (blades - 1);
        const sway = Math.sin(t * 0.55 + i * 0.45) * 0.02;
        const a1 = baseAngle - spread * 0.5 + frac * spread + sway;
        const a2 = a1 + (spread / blades) * 1.22;

        const x1 = apexX + Math.cos(a1) * radius;
        const y1 = apexY + Math.sin(a1) * radius;
        const x2 = apexX + Math.cos(a2) * radius;
        const y2 = apexY + Math.sin(a2) * radius;

        const grad = ctx.createLinearGradient(apexX, apexY, (x1 + x2) * 0.5, (y1 + y2) * 0.5);

        let r: number;
        let g: number;
        let b: number;
        if (frac < 0.35) {
          const u = frac / 0.35;
          r = Math.round(79 + (168 - 79) * u);
          g = Math.round(70 + (85 - 70) * u);
          b = Math.round(229 + (247 - 229) * u);
        } else if (frac < 0.68) {
          const u = (frac - 0.35) / 0.33;
          r = Math.round(168 + (236 - 168) * u);
          g = Math.round(85 + (72 - 85) * u);
          b = Math.round(247 + (153 - 247) * u);
        } else {
          const u = (frac - 0.68) / 0.32;
          r = Math.round(236 + (245 - 236) * u);
          g = Math.round(72 + (158 - 72) * u);
          b = Math.round(153 + (11 - 153) * u);
        }

        const pulse = 0.28 + 0.14 * Math.sin(t * 0.9 + i * 0.7);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(pulse * 1.45).toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${(pulse * 0.95).toFixed(3)})`);
        grad.addColorStop(0.82, `rgba(${r}, ${g}, ${b}, ${(pulse * 0.45).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(7, 6, 15, 0)');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(apexX, apexY);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.closePath();
        ctx.fill();

        // Crisp specular ridge on each prism facet
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.04 + 0.03 * Math.sin(t + i)).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(apexX, apexY);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [direction]);

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true" />;
}
