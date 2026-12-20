import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUpRight, ShieldCheck, Sparkles } from 'lucide-react';
import { FloatingGlassCards } from './hero/FloatingGlassCards';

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
    <div ref={scrollContainerRef} className="cc-theme-content relative z-10 min-h-[780vh] text-[#161925]">
      {/* MINIMAL FROSTED GLASS HEADER */}
      <header
        className="fixed top-0 inset-x-0 z-40 h-20 px-6 sm:px-10 lg:px-14 flex items-center justify-between"
        style={{
          background: 'rgba(255, 255, 255, 0.68)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.88)',
          boxShadow: '0 8px 28px rgba(162, 128, 137, 0.10)',
        }}
      >
        <button
          type="button"
          onClick={() => jumpToProgress(0)}
          className="inline-flex items-center gap-2.5 cursor-pointer focus:outline-none group"
        >
          <span
            className="w-8 h-8 rounded-full text-[#161925] inline-flex items-center justify-center shadow-sm transition-transform group-hover:scale-105"
            style={{ background: 'linear-gradient(135deg, #51e2f5 0%, #9df9ef 60%, #ffa8B6 100%)' }}
          >
            <ShieldCheck className="w-4.5 h-4.5" aria-hidden="true" />
          </span>
          <span className="text-[19px] font-semibold tracking-tight text-[#161925]">EmbedFlow</span>
        </button>

        <button
          type="button"
          onClick={() => onEnterAuth('client')}
          className="inline-flex items-center gap-1.5 h-10 px-6 rounded-full text-[#161925] text-sm font-semibold shadow-md transition-all hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
          style={{
            background: 'linear-gradient(90deg, #51e2f5 0%, #9df9ef 100%)',
            boxShadow: '0 8px 24px rgba(81, 226, 245, 0.32)',
          }}
        >
          Login
          <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </header>

      {/* 3 GENTLY BOBBING FROSTED-GLASS UI BADGES (Chat, Analytics, AI) */}
      <FloatingGlassCards visible={activeIndex === 0} />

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
                    ? 'w-2.5 h-2.5 bg-[#51e2f5] ring-4 ring-[#9df9ef]/60 shadow-sm'
                    : 'w-1.5 h-1.5 bg-[#a28089]/55 hover:bg-[#51e2f5]'
                }`}
              />
            </button>
          );
        })}
      </aside>

      {/* FROSTED GLASS BOTTOM-LEFT EDITORIAL CARD */}
      <div
        key={activeFeature.id}
        className="fixed bottom-16 left-6 sm:left-10 lg:left-14 z-20 max-w-md pointer-events-none tab-panel-enter glass-card rounded-3xl p-6 sm:p-7"
      >
        <div
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[10px] font-semibold tracking-[0.14em] uppercase text-[#161925] mb-3"
          style={{
            background:
              activeIndex % 3 === 0
                ? 'rgba(157, 249, 239, 0.65)'
                : activeIndex % 3 === 1
                  ? 'rgba(255, 168, 182, 0.55)'
                  : 'rgba(237, 247, 86, 0.55)',
            border: '1px solid rgba(255, 255, 255, 0.85)',
          }}
        >
          <Sparkles className="w-3 h-3 text-[#161925]" aria-hidden="true" />
          {activeFeature.eyebrow}
        </div>
        {activeIndex === 0 ? (
          <>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.06] text-[#161925]">
              Meet Your AI{' '}
              <span className="text-[#161925] underline decoration-[#51e2f5] decoration-4 underline-offset-4">
                Assistant
              </span>
            </h1>
            <p className="mt-3 text-sm sm:text-[15px] text-[#525866] font-medium leading-relaxed">
              {activeFeature.description}
            </p>
            <div className="mt-5 pointer-events-auto">
              <button
                type="button"
                onClick={() => jumpToProgress(0.19)}
                className="inline-flex items-center gap-2 h-10 px-6 rounded-full text-[#161925] text-sm font-semibold transition-all hover:-translate-y-0.5 cursor-pointer"
                style={{
                  background: 'linear-gradient(90deg, #51e2f5 0%, #9df9ef 100%)',
                  boxShadow: '0 8px 22px rgba(81, 226, 245, 0.30)',
                }}
              >
                Scroll to explore
                <ArrowDown className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </>
        ) : (
          <>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.08] text-[#161925]">
              {activeFeature.title}
            </h1>
            <p className="mt-2.5 text-sm sm:text-[15px] text-[#525866] font-medium leading-relaxed">
              {activeFeature.description}
            </p>
          </>
        )}
      </div>

      {/* CLEAN BOTTOM HAIRLINE SCROLL INDICATOR */}
      <footer
        className="fixed bottom-0 inset-x-0 z-40 h-11 px-6 sm:px-10 lg:px-14 flex items-center justify-between"
        style={{
          background: 'rgba(255, 255, 255, 0.62)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          borderTop: '1px solid rgba(255, 255, 255, 0.85)',
        }}
      >
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-semibold tracking-[0.16em] uppercase text-[#a28089]">
            {activeIndex < 4 ? 'Scroll to explore' : 'Scroll once more to login'}
          </span>
          <span className="w-24 sm:w-32 h-[4px] bg-[#a28089]/20 rounded-full overflow-hidden">
            <span
              className="block h-full transition-all duration-150"
              style={{
                background: 'linear-gradient(90deg, #9df9ef 0%, #51e2f5 38%, #ffa8B6 74%, #edf756 100%)',
                width: `${Math.max(8, Math.round(progress * 100))}%`,
              }}
            />
          </span>
        </div>
      </footer>
    </div>
  );
}
