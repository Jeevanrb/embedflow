import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUpRight, Cpu, Lock, ShieldCheck, Sparkles, Zap } from 'lucide-react';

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
    <div ref={scrollContainerRef} className="relative z-10 min-h-[680vh] text-[#17152F]">
      {/* MINIMAL HEADER: Logo left + SINGLE Login pill button top right */}
      <header className="fixed top-0 inset-x-0 z-40 h-20 px-6 sm:px-10 lg:px-14 flex items-center justify-between bg-[#F1ECFF]/65 backdrop-blur-md border-b border-[#A78BFA]/25">
        <button
          type="button"
          onClick={() => jumpToProgress(0)}
          className="inline-flex items-center gap-2.5 cursor-pointer focus:outline-none group"
        >
          <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#7040E8] via-[#8B5CF6] to-[#A855F7] text-white inline-flex items-center justify-center shadow-md shadow-[#7040E8]/30 transition-transform group-hover:scale-105">
            <ShieldCheck className="w-4.5 h-4.5" aria-hidden="true" />
          </span>
          <span className="text-[19px] font-semibold tracking-tight text-[#17152F]">EmbedFlow</span>
        </button>

        <button
          type="button"
          onClick={() => onEnterAuth('client')}
          className="inline-flex items-center gap-1.5 h-10 px-6 rounded-full bg-gradient-to-r from-[#7040E8] via-[#8B5CF6] to-[#A855F7] hover:from-[#5B21B6] hover:to-[#9333EA] text-white text-sm font-semibold shadow-lg shadow-[#7040E8]/35 transition-all hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
        >
          Login
          <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </header>

      {/* RIGHT-EDGE HIGH-CONTRAST SCROLL DOTS */}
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
                    ? 'w-2.5 h-2.5 bg-[#7040E8] ring-4 ring-[#A855F7]/35 shadow-md shadow-[#7040E8]/35'
                    : 'w-1.5 h-1.5 bg-[#7040E8]/45 hover:bg-[#7040E8]'
                }`}
              />
            </button>
          );
        })}
      </aside>

      {/* HERO COPY (Left editorial layout + floating AI capability cards) vs FEATURE TEXT OVERLAY */}
      {activeIndex === 0 ? (
        <div
          key="hero"
          className="fixed top-1/2 -translate-y-1/2 left-6 sm:left-10 lg:left-16 z-20 max-w-xl pointer-events-none tab-panel-enter"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#F1ECFF]/95 border border-[#A78BFA]/60 backdrop-blur-md text-[11px] font-semibold tracking-[0.14em] uppercase text-[#39216F] mb-4 shadow-sm shadow-[#7040E8]/15">
            <Sparkles className="w-3.5 h-3.5 text-[#7040E8]" aria-hidden="true" />
            {activeFeature.eyebrow}
          </div>
          <h1 className="text-4xl sm:text-6xl font-bold tracking-[-0.035em] leading-[1.03] text-[#17152F]">
            Meet Your AI
            <br />
            <span className="bg-gradient-to-r from-[#7040E8] via-[#8B5CF6] to-[#A855F7] bg-clip-text text-transparent">
              Assistant
            </span>
          </h1>
          <p className="mt-4 text-sm sm:text-base text-[#484365] font-medium leading-relaxed max-w-md">
            {activeFeature.description}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3 pointer-events-auto">
            <button
              type="button"
              onClick={() => jumpToProgress(0.19)}
              className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-gradient-to-r from-[#7040E8] via-[#8B5CF6] to-[#A855F7] hover:from-[#5B21B6] hover:to-[#9333EA] text-white text-sm font-semibold shadow-lg shadow-[#7040E8]/35 transition-all hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
            >
              Scroll to explore
              <ArrowDown className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Tasteful floating AI glass capability badges */}
          <div className="mt-7 hidden sm:flex flex-wrap items-center gap-2.5">
            {[
              { icon: Lock, label: 'Origin-Locked' },
              { icon: Cpu, label: 'Verified RAG' },
              { icon: Zap, label: '1-Line Embed' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <span
                  key={item.label}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F1ECFF]/88 border border-[#A78BFA]/45 backdrop-blur-md text-xs font-semibold text-[#39216F] shadow-sm shadow-[#7040E8]/10"
                >
                  <Icon className="w-3.5 h-3.5 text-[#7040E8]" aria-hidden="true" />
                  {item.label}
                </span>
              );
            })}
          </div>
        </div>
      ) : (
        <div
          key={activeFeature.id}
          className="fixed bottom-16 left-6 sm:left-10 lg:left-14 z-20 max-w-md pointer-events-none tab-panel-enter"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F1ECFF]/90 border border-[#A78BFA]/60 backdrop-blur-md text-[10px] font-semibold tracking-[0.14em] uppercase text-[#39216F] mb-2.5 shadow-sm">
            {activeFeature.eyebrow}
          </div>
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.06] text-[#17152F] drop-shadow-[0_2px_18px_rgba(241,236,255,0.9)]">
            {activeFeature.title}
          </h1>
          <p className="mt-2.5 text-sm sm:text-[15px] text-[#484365] font-medium leading-relaxed drop-shadow-[0_1px_12px_rgba(241,236,255,0.95)]">
            {activeFeature.description}
          </p>
        </div>
      )}

      {/* CLEAN BOTTOM HAIRLINE SCROLL INDICATOR */}
      <footer className="fixed bottom-0 inset-x-0 z-40 h-11 px-6 sm:px-10 lg:px-14 flex items-center justify-between border-t border-[#A78BFA]/30 bg-[#F1ECFF]/45 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-semibold tracking-[0.16em] uppercase text-[#39216F]">
            {activeIndex < 4 ? 'Scroll to explore' : 'Scroll once more to login'}
          </span>
          <span className="w-24 sm:w-32 h-[3px] bg-[#D5C5FF] rounded-full overflow-hidden">
            <span
              className="block h-full bg-gradient-to-r from-[#7040E8] to-[#A855F7] transition-all duration-150"
              style={{ width: `${Math.max(8, Math.round(progress * 100))}%` }}
            />
          </span>
        </div>
      </footer>
    </div>
  );
}
