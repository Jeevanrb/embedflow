import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUpRight, ShieldCheck, Sparkles } from 'lucide-react';

interface LandingShowcaseProps {
  onProgressChange: (progress: number) => void;
  onEnterAuth: (mode?: 'client' | 'admin') => void;
}

interface FeatureCopy {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
}

const FEATURES: FeatureCopy[] = [
  {
    id: 'hero',
    eyebrow: 'EMBEDFLOW STUDIO',
    title: 'Meet Your AI Assistant',
    description:
      'Scroll down to watch how EmbedFlow connects, trains, customizes, and launches your secure website chatbot.',
  },
  {
    id: 'connect',
    eyebrow: '01 · CONNECT WEBSITE',
    title: 'Connect Website',
    description:
      'Register your domain with explicit owner permission. Every generated embed snippet is strictly origin-locked to run only on your authorized website.',
  },
  {
    id: 'knowledge',
    eyebrow: '02 · VERIFIED RAG ENGINE',
    title: 'Knowledge Base',
    description:
      'Train your chatbot with manual notes, uploaded PDF/TXT/CSV files, or direct website crawls. Every answer stays grounded strictly in verified sources.',
  },
  {
    id: 'avatars',
    eyebrow: '03 · IDENTITY & 3D AVATARS',
    title: '3D Bot Studio',
    description:
      'Customize your bot name, welcome message, brand colors, instructions, and choose from 6 glossy 3D animated avatars that appear live on your website.',
  },
  {
    id: 'embed',
    eyebrow: '04 · ADMIN-VERIFIED DELIVERY',
    title: 'One-Line Embed',
    description:
      'Inspect conversations and threats in real time. Receive your unique, isolated JavaScript snippet directly in your registered email inbox.',
  },
];

export function LandingShowcase({ onProgressChange, onEnterAuth }: LandingShowcaseProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const triggeredLoginRef = useRef(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [progress, setProgress] = useState(0);

  const activeFeature = FEATURES[activeIndex] ?? FEATURES[0];

  useEffect(() => {
    const onScroll = () => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const total = el.scrollHeight - window.innerHeight;
      const p = total > 0 ? Math.max(0, Math.min(1, window.scrollY / total)) : 0;
      setProgress(p);
      onProgressChange(p);

      // Map scroll progress cleanly to stages 0..4, wide pull-back (0.78..0.87), slow eye-dive (0.87..0.99)
      if (p < 0.11) {
        setActiveIndex(0);
      } else if (p < 0.28) {
        setActiveIndex(1);
      } else if (p < 0.45) {
        setActiveIndex(2);
      } else if (p < 0.62) {
        setActiveIndex(3);
      } else {
        setActiveIndex(4);
      }

      if (p >= 0.985 && !triggeredLoginRef.current) {
        triggeredLoginRef.current = true;
        onEnterAuth('client');
      }
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [onProgressChange, onEnterAuth]);

  const jumpToProgress = (targetP: number) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const total = el.scrollHeight - window.innerHeight;
    window.scrollTo({ top: targetP * total, behavior: 'smooth' });
  };

  return (
    /* No CSS transform on outer wrapper so position:fixed children stay pinned accurately */
    <div ref={scrollContainerRef} className="relative z-10 min-h-[680vh] text-[#111936]">
      {/* MINIMAL HEADER: Logo left + SINGLE Login pill button top right */}
      <header className="fixed top-0 inset-x-0 z-40 h-20 px-6 sm:px-10 lg:px-14 flex items-center justify-between">
        <button
          type="button"
          onClick={() => jumpToProgress(0)}
          className="inline-flex items-center gap-2.5 cursor-pointer focus:outline-none group"
        >
          <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#4338ca] to-[#60a5fa] text-white inline-flex items-center justify-center shadow-md shadow-indigo-500/25 transition-transform group-hover:scale-105">
            <ShieldCheck className="w-4.5 h-4.5" aria-hidden="true" />
          </span>
          <span className="text-[19px] font-semibold tracking-tight text-[#111936]">EmbedFlow</span>
        </button>

        <button
          type="button"
          onClick={() => onEnterAuth('client')}
          className="inline-flex items-center gap-1.5 h-10 px-6 rounded-full bg-[#4338ca] hover:bg-[#3730a3] text-white text-sm font-semibold shadow-lg shadow-indigo-600/30 transition-all hover:-translate-y-0.5 cursor-pointer"
        >
          Login
          <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </header>

      {/* RIGHT-EDGE MINIMAL SCROLL DOTS */}
      <aside className="fixed right-5 sm:right-8 top-1/2 -translate-y-1/2 z-40 hidden sm:flex flex-col items-center gap-3">
        {[0, 0.19, 0.36, 0.53, 0.72].map((targetP, idx) => {
          const active = idx === activeIndex;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => jumpToProgress(targetP)}
              aria-label={`Jump to ${FEATURES[idx].title}`}
              className="w-5 h-5 flex items-center justify-center cursor-pointer"
            >
              <span
                className={`block rounded-full transition-all duration-300 ${
                  active
                    ? 'w-2.5 h-2.5 bg-white ring-4 ring-white/40 shadow-md'
                    : 'w-1.5 h-1.5 bg-white/60 hover:bg-white'
                }`}
              />
            </button>
          );
        })}
      </aside>

      {/* HERO COPY (Centered-left editorial layout matching studio aesthetic) vs FEATURE TEXT OVERLAY */}
      {activeIndex === 0 ? (
        <div
          key="hero"
          className="fixed top-1/2 -translate-y-1/2 left-6 sm:left-10 lg:left-16 z-20 max-w-lg pointer-events-none tab-panel-enter"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/75 border border-violet-200/80 backdrop-blur-md text-[11px] font-semibold tracking-[0.14em] uppercase text-[#4338ca] mb-4 shadow-sm">
            <Sparkles className="w-3.5 h-3.5 text-violet-600" aria-hidden="true" />
            {activeFeature.eyebrow}
          </div>
          <h1 className="text-4xl sm:text-6xl font-bold tracking-[-0.035em] leading-[1.02] text-[#0f172a] drop-shadow-[0_2px_20px_rgba(255,255,255,0.85)]">
            Meet Your AI
            <br />
            <span className="bg-gradient-to-r from-[#4338ca] via-[#7c3aed] to-[#a855f7] bg-clip-text text-transparent">
              Assistant
            </span>
          </h1>
          <p className="mt-4 text-sm sm:text-base text-[#1e2952]/90 font-medium leading-relaxed max-w-md drop-shadow-[0_1px_14px_rgba(255,255,255,0.95)]">
            {activeFeature.description}
          </p>
          <div className="mt-6 pointer-events-auto">
            <button
              type="button"
              onClick={() => jumpToProgress(0.19)}
              className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-gradient-to-r from-[#4f46e5] via-[#7c3aed] to-[#6366f1] hover:from-[#4338ca] hover:to-[#6d28d9] text-white text-sm font-semibold shadow-lg shadow-violet-600/30 transition-all hover:-translate-y-0.5 cursor-pointer"
            >
              Scroll to explore
              <ArrowDown className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
        <div
          key={activeFeature.id}
          className="fixed bottom-16 left-6 sm:left-10 lg:left-14 z-20 max-w-md pointer-events-none tab-panel-enter"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/70 border border-white/90 backdrop-blur-md text-[10px] font-semibold tracking-[0.14em] uppercase text-[#312e81] mb-2.5 shadow-sm">
            {activeFeature.eyebrow}
          </div>
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.06] text-[#111936] drop-shadow-[0_2px_18px_rgba(255,255,255,0.85)]">
            {activeFeature.title}
          </h1>
          <p className="mt-2.5 text-sm sm:text-[15px] text-[#1e2952] font-medium leading-relaxed drop-shadow-[0_1px_12px_rgba(255,255,255,0.9)]">
            {activeFeature.description}
          </p>
        </div>
      )}

      {/* CLEAN BOTTOM HAIRLINE SCROLL INDICATOR */}
      <footer className="fixed bottom-0 inset-x-0 z-40 h-11 px-6 sm:px-10 lg:px-14 flex items-center justify-between border-t border-white/35">
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-semibold tracking-[0.16em] uppercase text-[#1e2952]/85">
            {activeIndex < 4 ? 'Scroll to explore' : 'Scroll once more to login'}
          </span>
          <span className="w-24 sm:w-32 h-[2px] bg-white/50 rounded-full overflow-hidden">
            <span
              className="block h-full bg-[#4338ca] transition-all duration-150"
              style={{ width: `${Math.max(8, Math.round(progress * 100))}%` }}
            />
          </span>
        </div>
      </footer>
    </div>
  );
}
