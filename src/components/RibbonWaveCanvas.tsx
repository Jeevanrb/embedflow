import React, { useEffect, useRef } from 'react';

export function RibbonWaveCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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

    const start = performance.now();

    const render = (now: number) => {
      if (!isVisible || document.hidden) {
        rafId = requestAnimationFrame(render);
        return;
      }
      const t = prefersReduced ? 0 : (now - start) * 0.001;
      const scrollPhase = typeof window !== 'undefined' ? window.scrollY * 0.0022 : 0;

      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;

      ctx.clearRect(0, 0, w, h);

      // Horizontal gradient from indigo -> violet -> warm amber/gold
      const strokeGrad = ctx.createLinearGradient(0, 0, w, 0);
      strokeGrad.addColorStop(0, 'rgba(99, 102, 241, 0.38)');
      strokeGrad.addColorStop(0.45, 'rgba(168, 85, 247, 0.32)');
      strokeGrad.addColorStop(0.8, 'rgba(245, 158, 11, 0.42)');
      strokeGrad.addColorStop(1, 'rgba(251, 191, 36, 0.25)');

      const strands = 26;
      const steps = 64;

      for (let s = 0; s < strands; s++) {
        const strandOffset = (s / strands) * 0.85;
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const x = u * w;
          const wave1 = Math.sin(u * 4.4 + t * 0.65 + scrollPhase + strandOffset) * (h * 0.24);
          const wave2 = Math.cos(u * 2.8 - t * 0.4 + strandOffset * 1.6) * (h * 0.14);
          const tilt = (u - 0.5) * (h * 0.18);
          const y = h * 0.56 + wave1 + wave2 - tilt + (s - strands * 0.5) * 2.1;

          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = strokeGrad;
        ctx.lineWidth = 1.1;
        ctx.globalAlpha = 0.22 + (1 - Math.abs(s / strands - 0.5) * 2) * 0.55;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="w-full h-full block pointer-events-none" aria-hidden="true" />;
}
