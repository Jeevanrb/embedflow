import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, ShieldCheck } from 'lucide-react';
import { BOT_AVATARS } from '../lib/botAvatars';

interface LandingShowcaseProps {
  onProgressChange: (progress: number) => void;
  onEnterAuth: (mode?: 'client' | 'admin') => void;
}

interface Stage {
  id: string;
  eyebrow: string;
  navLabel: string;
  title: string;
  description: string;
  ctaLabel: string;
}

const STAGES: Stage[] = [
  {
    id: 'suite',
    eyebrow: 'DESIGN, CONFIGURE AND DEPLOY ANY AI CHATBOT YOU NEED.',
    navLabel: 'Studio',
    title: 'The Complete Suite',
    description:
      'Build, brand, and launch a prompt-hardened AI assistant tailored to your website — with complete creative and security control.',
    ctaLabel: 'Try For Free',
  },
  {
    id: 'connect',
    eyebrow: 'EMBEDFLOW WORKSPACE',
    navLabel: 'Connect',
    title: 'Connect Website',
    description:
      'Register your domain with explicit owner permission. Every generated embed snippet is strictly origin-locked to run only on your authorized website.',
    ctaLabel: 'Next feature',
  },
  {
    id: 'knowledge',
    eyebrow: 'VERIFIED RAG ENGINE',
    navLabel: 'Knowledge',
    title: 'Knowledge Base',
    description:
      'Train your chatbot with manual notes, uploaded PDF/TXT/CSV files, or direct website crawls. Every answer stays grounded strictly in verified sources.',
    ctaLabel: 'Next feature',
  },
  {
    id: 'avatars',
    eyebrow: 'IDENTITY & 3D AVATARS',
    navLabel: 'Avatars',
    title: '3D Bot Studio',
    description:
      'Customize your bot name, welcome message, brand colors, instructions, and choose from 6 glossy 3D animated avatars that appear live on your website.',
    ctaLabel: 'Next feature',
  },
  {
    id: 'deploy',
    eyebrow: 'ADMIN-VERIFIED DELIVERY',
    navLabel: 'Deploy',
    title: 'One-Line Embed',
    description:
      'Inspect conversations and threats in real time. Receive your unique, isolated JavaScript snippet directly in your registered email inbox.',
    ctaLabel: 'Enter Login',
  },
];

export function LandingShowcase({ onProgressChange, onEnterAuth }: LandingShowcaseProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [progress, setProgress] = useState(0);

  const stageCount = STAGES.length;
  const activeStage = STAGES[activeIndex] ?? STAGES[0];

  useEffect(() => {
    const onScroll = () => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const total = el.scrollHeight - window.innerHeight;
      const p = total > 0 ? Math.max(0, Math.min(1, window.scrollY / total)) : 0;
      setProgress(p);
      onProgressChange(p);
      const idx = Math.min(stageCount - 1, Math.floor(p * stageCount * 0.9999));
      setActiveIndex(idx);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [stageCount, onProgressChange]);

  const jumpToStage = (index: number) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const total = el.scrollHeight - window.innerHeight;
    const target = (index / (stageCount - 1 || 1)) * total;
    window.scrollTo({ top: target, behavior: 'smooth' });
  };

  return (
    /* NOTE: No CSS transform on this wrapper so fixed children remain locked to the viewport */
    <div ref={scrollContainerRef} className="relative z-10 min-h-[420vh] text-[#111936]">
      {/* FIXED MINIMAL HEADER */}
      <header className="fixed top-0 inset-x-0 z-40 h-20 px-6 sm:px-10 lg:px-14 flex items-center justify-between">
        <button
          type="button"
          onClick={() => jumpToStage(0)}
          className="inline-flex items-center gap-2.5 cursor-pointer focus:outline-none group"
        >
          <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#4338ca] to-[#60a5fa] text-white inline-flex items-center justify-center shadow-md shadow-indigo-500/25 transition-transform group-hover:scale-105">
            <ShieldCheck className="w-4.5 h-4.5" aria-hidden="true" />
          </span>
          <span className="text-[19px] font-semibold tracking-tight text-[#111936]">EmbedFlow</span>
        </button>

        <nav className="hidden md:flex items-center gap-4 text-[13px] font-medium text-[#3b4776]" aria-label="Showcase navigation">
          {STAGES.map((stage, idx) => (
            <React.Fragment key={stage.id}>
              {idx > 0 && <span className="w-1 h-1 rounded-full bg-[#3b4776]/30" aria-hidden="true" />}
              <button
                type="button"
                onClick={() => jumpToStage(idx)}
                className={`cursor-pointer transition-colors ${
                  activeIndex === idx ? 'text-[#4338ca] font-semibold' : 'hover:text-[#111936]'
                }`}
              >
                {stage.navLabel}
              </button>
            </React.Fragment>
          ))}
        </nav>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onEnterAuth('admin')}
            className="hidden sm:inline-flex items-center h-9 px-4 rounded-full text-xs font-semibold text-[#1e2952] bg-white/55 hover:bg-white/85 border border-white/80 backdrop-blur-md transition-colors cursor-pointer"
          >
            Admin
          </button>
          <button
            type="button"
            onClick={() => onEnterAuth('client')}
            className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-[#4338ca] hover:bg-[#3730a3] text-white text-xs sm:text-sm font-semibold shadow-lg shadow-indigo-600/30 transition-all hover:-translate-y-0.5 cursor-pointer"
          >
            Sign In
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* RIGHT-SIDE VERTICAL STAGE DOTS */}
      <aside className="fixed right-5 sm:right-8 top-1/2 -translate-y-1/2 z-40 hidden sm:flex flex-col items-center gap-3.5">
        {STAGES.map((stage, idx) => {
          const active = idx === activeIndex;
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => jumpToStage(idx)}
              aria-label={`Jump to ${stage.title}`}
              className="w-6 h-6 flex items-center justify-center cursor-pointer"
            >
              <span
                className={`block rounded-full transition-all duration-300 ${
                  active
                    ? 'w-3 h-3 bg-white ring-4 ring-white/40 shadow-md'
                    : 'w-1.5 h-1.5 bg-white/65 hover:bg-white'
                }`}
              />
            </button>
          );
        })}
      </aside>

      {/* STAGE 0: HERO LAYOUT (Exact spatial balance from reference screenshot #1) */}
      {activeIndex === 0 ? (
        <div
          key="stage-hero"
          className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between px-6 sm:px-10 lg:px-14 pt-24 pb-16 tab-panel-enter"
        >
          <div className="max-w-[200px] text-[10px] font-semibold tracking-[0.12em] uppercase text-[#405089]/85 leading-relaxed">
            {activeStage.eyebrow}
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
            <div className="max-w-2xl pointer-events-auto">
              <h1 className="text-4xl sm:text-6xl xl:text-[66px] font-normal tracking-[-0.03em] leading-[1.03] text-white drop-shadow-[0_4px_24px_rgba(30,41,82,0.28)]">
                The Complete Suite
                <span className="mt-2 flex flex-wrap items-center gap-3">
                  <ArrowRight className="w-9 h-9 text-white/90 shrink-0" aria-hidden="true" />
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/25 border border-white/60 backdrop-blur-md">
                    <span className="flex -space-x-2">
                      {BOT_AVATARS.slice(0, 3).map((av) => (
                        <span
                          key={av.id}
                          className="w-8 h-8 rounded-full bg-white p-0.5 shadow-sm inline-flex items-center justify-center"
                          dangerouslySetInnerHTML={{ __html: av.svg }}
                        />
                      ))}
                    </span>
                    <button
                      type="button"
                      onClick={() => jumpToStage(3)}
                      aria-label="Preview 3D avatars"
                      className="ml-1.5 w-8 h-8 rounded-full bg-white text-[#1e1b4b] inline-flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
                    >
                      <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </span>
                  <span className="italic font-light">AI Chatbots.</span>
                </span>
              </h1>
            </div>

            <div className="max-w-sm pointer-events-auto lg:text-left">
              <p className="text-sm sm:text-[15px] text-white/95 font-medium leading-relaxed drop-shadow-[0_2px_12px_rgba(30,41,82,0.3)]">
                {activeStage.description}
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onEnterAuth('client')}
                  className="inline-flex items-center h-11 px-6 rounded-full bg-white hover:bg-indigo-50 text-[#111936] text-xs sm:text-sm font-semibold shadow-xl shadow-indigo-950/15 transition-all hover:-translate-y-0.5 cursor-pointer"
                >
                  Try For Free
                </button>
                <button
                  type="button"
                  onClick={() => jumpToStage(1)}
                  aria-label="Explore features"
                  className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-white hover:bg-indigo-50 text-[#111936] shadow-xl shadow-indigo-950/15 transition-all hover:-translate-y-0.5 cursor-pointer"
                >
                  <ArrowUpRight className="w-4.5 h-4.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpToStage(1)}
                  className="inline-flex items-center h-11 px-5 rounded-full bg-white/15 hover:bg-white/25 border border-white/60 text-white text-xs sm:text-sm font-medium backdrop-blur-md transition-colors cursor-pointer"
                >
                  Explore Studio
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* STAGES 1–4: Clean minimal left editorial panel leaving 3D glass world unobstructed */
        <div
          key={activeStage.id}
          className="fixed inset-0 z-20 pointer-events-none flex items-center px-6 sm:px-10 lg:px-16 pt-16 pb-16 tab-panel-enter"
        >
          <div className="max-w-md pointer-events-auto">
            <div className="flex items-center gap-2.5 text-[11px] font-semibold tracking-[0.14em] uppercase text-white/95 drop-shadow-[0_1px_8px_rgba(30,41,82,0.28)] mb-3">
              <span className="w-6 h-[1.5px] bg-white/90 inline-block" aria-hidden="true" />
              {activeStage.eyebrow}
            </div>

            <h2 className="text-4xl sm:text-5xl xl:text-[56px] font-normal tracking-[-0.03em] leading-[1.04] text-white drop-shadow-[0_4px_24px_rgba(30,41,82,0.3)]">
              {activeStage.title}
            </h2>

            <p className="mt-4 text-sm sm:text-[15px] text-white/95 font-medium leading-relaxed drop-shadow-[0_2px_12px_rgba(30,41,82,0.28)]">
              {activeStage.description}
            </p>

            {/* On Stage 3 (Avatars), show the 6 floating 3D avatars strip */}
            {activeIndex === 3 && (
              <div className="mt-5 inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-white/45 border border-white/75 backdrop-blur-md shadow-lg">
                {BOT_AVATARS.map((av) => (
                  <span
                    key={av.id}
                    title={av.name}
                    className="w-10 h-10 rounded-xl bg-white/90 p-1 shadow-sm inline-flex items-center justify-center hover:scale-110 transition-transform"
                    dangerouslySetInnerHTML={{ __html: av.svg }}
                  />
                ))}
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-3">
              {activeIndex < stageCount - 1 ? (
                <button
                  type="button"
                  onClick={() => jumpToStage(activeIndex + 1)}
                  className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-white hover:bg-indigo-50 text-[#111936] text-sm font-semibold shadow-xl shadow-indigo-950/15 transition-all hover:-translate-y-0.5 cursor-pointer"
                >
                  Get started
                  <ArrowUpRight className="w-4 h-4 text-[#4338ca]" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onEnterAuth('client')}
                  className="inline-flex items-center gap-2 h-11 px-7 rounded-full bg-[#4338ca] hover:bg-[#3730a3] text-white text-sm font-semibold shadow-xl shadow-indigo-900/30 transition-all hover:-translate-y-0.5 cursor-pointer"
                >
                  Sign In to Build
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onEnterAuth('client')}
                className="inline-flex items-center gap-1.5 h-11 px-5 rounded-full bg-white/25 hover:bg-white/40 border border-white/65 text-white text-sm font-medium backdrop-blur-md transition-colors cursor-pointer"
              >
                Skip to Login
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FIXED BOTTOM HAIRLINE PROGRESS BAR */}
      <footer className="fixed bottom-0 inset-x-0 z-40 h-12 px-6 sm:px-10 lg:px-14 flex items-center justify-between border-t border-white/30">
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-semibold tracking-[0.16em] uppercase text-white/95 drop-shadow-[0_1px_6px_rgba(30,41,82,0.3)]">
            {activeIndex < stageCount - 1 ? 'Scroll to explore' : 'Scroll complete'}
          </span>
          <span className="w-24 sm:w-32 h-[2px] bg-white/35 rounded-full overflow-hidden">
            <span
              className="block h-full bg-white transition-all duration-150"
              style={{ width: `${Math.max(10, Math.round(progress * 100))}%` }}
            />
          </span>
        </div>

        <button
          type="button"
          onClick={() => onEnterAuth('client')}
          className="text-[10px] sm:text-[11px] font-semibold tracking-[0.14em] uppercase text-white/95 hover:text-white drop-shadow-[0_1px_6px_rgba(30,41,82,0.3)] transition-colors cursor-pointer"
        >
          Login →
        </button>
      </footer>
    </div>
  );
}
