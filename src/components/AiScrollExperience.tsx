import React, { useEffect, useRef } from 'react';
import { ArrowDown, ArrowRight } from 'lucide-react';

export interface ScrollChapter {
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel?: string;
  onCta?: () => void;
}

interface AiScrollExperienceProps {
  chapters: ScrollChapter[];
  workspaceTargetId?: string;
}

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function ramp(p: number, a: number, b: number): number {
  if (b <= a) return p >= b ? 1 : 0;
  return smoothstep(clamp((p - a) / (b - a), 0, 1));
}

export function AiScrollExperience({ chapters, workspaceTargetId = 'workspace-metrics' }: AiScrollExperienceProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const meterRef = useRef<HTMLDivElement | null>(null);
  const chapterRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;

    const cues: [number, number, number, number][] = [
      [0.0, 0.0, 0.24, 0.36],
      [0.28, 0.4, 0.6, 0.72],
      [0.64, 0.76, 1.05, 1.15],
    ];

    let targetProgress = 0;
    let currentProgress = 0;

    const readScroll = () => {
      const rect = track.getBoundingClientRect();
      const scrollable = Math.max(1, rect.height - window.innerHeight * 0.78);
      targetProgress = clamp(-rect.top / scrollable, 0, 1);
    };

    window.addEventListener('scroll', readScroll, { passive: true });
    window.addEventListener('resize', readScroll);
    readScroll();

    const render = () => {
      currentProgress += (targetProgress - currentProgress) * (prefersReduced ? 1 : 0.115);

      if (meterRef.current) {
        meterRef.current.style.transform = `scaleX(${currentProgress})`;
      }

      chapters.forEach((_, idx) => {
        const el = chapterRefs.current[idx];
        if (!el) return;
        const c = cues[idx] ?? cues[cues.length - 1];
        const enter = ramp(currentProgress, c[0], c[1]);
        const leave = ramp(currentProgress, c[2], c[3]);
        const opacity = enter * (1 - leave);
        const y = (1 - enter) * 24 - leave * 24;
        const blur = (1 - opacity) * 7;

        el.style.opacity = opacity.toFixed(3);
        el.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
        el.style.filter = blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : 'none';
        el.style.pointerEvents = opacity > 0.55 ? 'auto' : 'none';
      });

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', readScroll);
      window.removeEventListener('resize', readScroll);
    };
  }, [chapters]);

  const scrollToWorkspace = () => {
    const el = document.getElementById(workspaceTargetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      ref={trackRef}
      className="relative -mx-4 lg:-mx-8 -mt-4 lg:-mt-8 text-white"
      style={{ height: '185vh', minHeight: '1080px' }}
    >
      {/* Transparent sticky viewport over the travelling 3D AI Sentinel Core */}
      <div className="sticky top-16 h-[calc(100vh-4rem)] min-h-[480px] overflow-hidden flex flex-col justify-between">
        {/* Scroll progress hairline */}
        <div
          ref={meterRef}
          className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-sky-400 via-violet-400 to-white origin-left z-30"
          style={{ transform: 'scaleX(0)' }}
        />

        {/* Cross-fading & blur-transitioning text chapters */}
        <div className="relative z-10 flex-1 flex items-center justify-center px-6 sm:px-10">
          {chapters.map((chapter, idx) => (
            <div
              key={chapter.eyebrow}
              ref={(el) => {
                chapterRefs.current[idx] = el;
              }}
              style={{ opacity: idx === 0 ? 1 : 0 }}
              className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 sm:px-12 will-change-[opacity,transform,filter]"
            >
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.06] border border-white/15 text-[11px] font-medium uppercase tracking-[0.14em] text-sky-200/95 mb-5 backdrop-blur-md">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
                {chapter.eyebrow}
              </span>

              <h2 className="text-3xl sm:text-5xl lg:text-6xl font-normal tracking-[-0.035em] leading-[1.02] text-white max-w-[16ch] headline-balance drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)]">
                {chapter.title}
              </h2>

              <p className="mt-4 sm:mt-5 text-sm sm:text-base text-slate-200/90 max-w-lg leading-relaxed drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
                {chapter.subtitle}
              </p>

              {chapter.ctaLabel && chapter.onCta && (
                <div className="mt-7">
                  <button
                    type="button"
                    onClick={chapter.onCta}
                    className="editorial-pill h-11 px-6 text-xs sm:text-sm font-medium inline-flex items-center gap-2"
                  >
                    {chapter.ctaLabel}
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Bottom scroll bar */}
        <div className="relative z-20 px-6 lg:px-10 py-3.5 flex items-center justify-between text-xs text-slate-400 border-t border-white/[0.06] bg-[#05060A]/45 backdrop-blur-md">
          <span className="inline-flex items-center gap-2">
            <ArrowDown className="w-3.5 h-3.5 animate-bounce text-sky-300" aria-hidden="true" />
            Scroll to continue
          </span>
          <button
            type="button"
            onClick={scrollToWorkspace}
            className="px-3 py-1 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-white text-xs font-medium transition-colors"
          >
            Jump to Metrics
          </button>
        </div>
      </div>
    </div>
  );
}
