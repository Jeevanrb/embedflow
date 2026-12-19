import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, CheckCircle2, FileText, Globe2, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { BOT_AVATARS } from '../lib/botAvatars';

interface LandingShowcaseProps {
  onEnterAuth: (mode?: 'client' | 'admin') => void;
}

interface Stage {
  id: string;
  eyebrow: string;
  navLabel: string;
  title: string;
  description: string;
  ctaLabel: string;
  accent: string;
  cubeLabel: string;
}

const STAGES: Stage[] = [
  {
    id: 'suite',
    eyebrow: 'DESIGN, CONFIGURE AND DEPLOY ANY AI CHATBOT YOU NEED',
    navLabel: 'Studio',
    title: 'The Complete Suite',
    description:
      'Build, brand, train, and launch a prompt-hardened AI assistant tailored to your website — with total creative and security control.',
    ctaLabel: 'Get started',
    accent: '#4F46E5',
    cubeLabel: 'EmbedFlow AI',
  },
  {
    id: 'connect',
    eyebrow: 'EMBEDFLOW WORKSPACE',
    navLabel: 'Connect',
    title: 'Connect Website',
    description:
      'Register your domain with explicit owner permission. Every widget snippet generated for your site is strictly origin-locked so it only runs on your authorized URL.',
    ctaLabel: 'Connect your site',
    accent: '#2563EB',
    cubeLabel: 'Origin-Locked',
  },
  {
    id: 'knowledge',
    eyebrow: 'VERIFIED RAG ENGINE',
    navLabel: 'Knowledge',
    title: 'Knowledge Base',
    description:
      'Feed your assistant with manual notes, uploaded PDF/TXT/CSV documents, or direct website crawls. Every answer stays grounded strictly in your verified sources.',
    ctaLabel: 'Explore features',
    accent: '#6366F1',
    cubeLabel: 'Local RAG',
  },
  {
    id: 'avatars',
    eyebrow: 'IDENTITY & 3D AVATARS',
    navLabel: 'Avatars',
    title: '3D Bot Studio',
    description:
      'Customize your bot name, welcome message, brand color, tone, and choose from 6 glossy 3D animated avatars that appear live on your embedded website launcher and header.',
    ctaLabel: 'Pick your avatar',
    accent: '#7C3AED',
    cubeLabel: '6 Live 3D Avatars',
  },
  {
    id: 'deploy',
    eyebrow: 'ADMIN-VERIFIED DELIVERY',
    navLabel: 'Deploy',
    title: 'One-Line Embed',
    description:
      'Review threats and conversations in real time. Once approved, receive your unique, isolated JavaScript embed snippet directly in your registered email inbox.',
    ctaLabel: 'Enter Studio',
    accent: '#3B82F6',
    cubeLabel: '<script> Ready',
  },
];

export function LandingShowcase({ onEnterAuth }: LandingShowcaseProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [avatarCycle, setAvatarCycle] = useState(0);
  const [exiting, setExiting] = useState(false);

  const stageCount = STAGES.length;
  const activeStage = STAGES[activeIndex] ?? STAGES[0];

  useEffect(() => {
    const timer = window.setInterval(() => {
      setAvatarCycle((prev) => (prev + 1) % BOT_AVATARS.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const total = el.scrollHeight - window.innerHeight;
      if (total <= 0) return;
      const p = Math.max(0, Math.min(1, window.scrollY / total));
      setScrollProgress(p);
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
  }, [stageCount]);

  const jumpToStage = (index: number) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const total = el.scrollHeight - window.innerHeight;
    const target = (index / (stageCount - 1 || 1)) * total;
    window.scrollTo({ top: target, behavior: 'smooth' });
  };

  const handleEnter = (mode: 'client' | 'admin' = 'client') => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(() => {
      window.scrollTo({ top: 0 });
      onEnterAuth(mode);
    }, 360);
  };

  const cubeRotation = useMemo(() => {
    // Subtle sculptural tilt driven by active stage and continuous scroll
    const y = (scrollProgress * 28 - 14).toFixed(2);
    const x = (Math.sin(scrollProgress * Math.PI * 2) * 5).toFixed(2);
    return `perspective(1200px) rotateX(${x}deg) rotateY(${y}deg)`;
  }, [scrollProgress]);

  const heroAvatar = BOT_AVATARS[avatarCycle];

  return (
    <div
      ref={scrollContainerRef}
      className={`relative min-h-[460vh] text-[#141b41] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        exiting ? 'opacity-0 scale-[1.03] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* FIXED ATMOSPHERIC FROSTED HORIZON (Inspired by reference) */}
      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none" aria-hidden="true">
        {/* Sky-to-periwinkle atmospheric wash */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, #dde4fb 0%, #edf1ff 28%, #cfd9f8 58%, #8f9ee0 88%, #6d7fd1 100%)',
          }}
        />

        {/* Soft luminous sun halo */}
        <div
          className="absolute -top-24 right-[8%] w-[640px] h-[640px] rounded-full opacity-75 blur-[90px]"
          style={{
            background:
              'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(219,228,255,0.6) 45%, transparent 72%)',
          }}
        />

        {/* Smooth undulating frosted hills */}
        <svg
          viewBox="0 0 1440 520"
          preserveAspectRatio="none"
          className="absolute inset-x-0 top-[24%] w-full h-[46%] transition-transform duration-700 ease-out"
          style={{
            transform: `translate3d(${(-scrollProgress * 36).toFixed(1)}px, 0, 0)`,
          }}
        >
          <defs>
            <linearGradient id="ef-hill-1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9aaae8" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#d7e0fb" stopOpacity="0.92" />
            </linearGradient>
            <linearGradient id="ef-hill-2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#b8c6f2" stopOpacity="0.86" />
            </linearGradient>
          </defs>
          <path
            d="M0,250 C220,110 420,190 680,250 C960,315 1190,120 1440,185 L1440,520 L0,520 Z"
            fill="url(#ef-hill-1)"
          />
          <path
            d="M0,310 C260,180 510,275 780,235 C1060,195 1230,295 1440,220 L1440,520 L0,520 Z"
            fill="url(#ef-hill-2)"
          />
          <path
            d="M0,295 C260,170 510,265 780,225 C1060,185 1230,285 1440,210"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2"
            strokeOpacity="0.75"
          />
        </svg>

        {/* Perspective frosted glass floor grid */}
        <div
          className="absolute inset-x-0 bottom-0 h-[44%]"
          style={{
            background:
              'linear-gradient(180deg, rgba(226,232,255,0.72) 0%, rgba(160,176,236,0.68) 45%, rgba(108,125,209,0.78) 100%)',
          }}
        >
          <div
            className="absolute inset-0 opacity-45"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(67, 56, 202, 0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(67, 56, 202, 0.18) 1px, transparent 1px)',
              backgroundSize: '84px 56px',
              transform: 'perspective(620px) rotateX(62deg) scale(1.6)',
              transformOrigin: '50% 0%',
            }}
          />
        </div>

        {/* Glowing animated data conduit lines flowing toward the center cube */}
        <svg
          viewBox="0 0 1440 360"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-[6%] w-full h-[38%]"
        >
          <defs>
            <linearGradient id="ef-pipe" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.1" />
              <stop offset="50%" stopColor="#4f46e5" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#60a5fa" stopOpacity="0.2" />
            </linearGradient>
          </defs>
          <path
            d="M80,350 L240,220 L520,220 L580,120 L720,120"
            fill="none"
            stroke="url(#ef-pipe)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="16 10"
            className="ef-conduit-flow"
          />
          <path
            d="M1360,340 L1180,210 L920,210 L860,120 L720,120"
            fill="none"
            stroke="url(#ef-pipe)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="16 10"
            className="ef-conduit-flow"
          />
          <path
            d="M720,120 L720,360"
            fill="none"
            stroke="#4338ca"
            strokeWidth="2.5"
            strokeOpacity="0.45"
            strokeDasharray="8 8"
          />
        </svg>
      </div>

      {/* FIXED TOP NAVIGATION BAR */}
      <header className="fixed top-0 inset-x-0 z-40 h-20 px-6 sm:px-10 lg:px-14 flex items-center justify-between">
        <button
          type="button"
          onClick={() => jumpToStage(0)}
          className="inline-flex items-center gap-2.5 text-left group focus:outline-none"
        >
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-500 text-white flex items-center justify-center shadow-md shadow-indigo-500/30 transition-transform group-hover:scale-105">
            <ShieldCheck className="w-4.5 h-4.5" aria-hidden="true" />
          </span>
          <span className="text-lg font-bold tracking-tight text-[#111936]">EmbedFlow</span>
        </button>

        <nav className="hidden md:flex items-center gap-4 text-[13px] font-medium text-[#3b4776]" aria-label="Showcase sections">
          {STAGES.map((stage, idx) => (
            <React.Fragment key={stage.id}>
              {idx > 0 && <span className="w-1 h-1 rounded-full bg-[#3b4776]/35" aria-hidden="true" />}
              <button
                type="button"
                onClick={() => jumpToStage(idx)}
                className={`transition-colors cursor-pointer ${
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
            onClick={() => handleEnter('admin')}
            className="hidden sm:inline-flex items-center h-9 px-4 rounded-full text-xs font-semibold text-[#2d3866] hover:text-[#111936] bg-white/45 hover:bg-white/70 border border-white/60 backdrop-blur-md transition-colors cursor-pointer"
          >
            Admin
          </button>
          <button
            type="button"
            onClick={() => handleEnter('client')}
            className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-[#4338ca] hover:bg-[#3730a3] text-white text-xs sm:text-sm font-semibold shadow-lg shadow-indigo-600/30 transition-all hover:-translate-y-0.5 cursor-pointer"
          >
            Sign In
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* RIGHT-SIDE VERTICAL STAGE PROGRESS DOTS */}
      <aside className="fixed right-5 sm:right-8 top-1/2 -translate-y-1/2 z-40 hidden sm:flex flex-col items-center gap-3.5">
        {STAGES.map((stage, idx) => {
          const active = idx === activeIndex;
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => jumpToStage(idx)}
              aria-label={`Jump to ${stage.title}`}
              className="group relative flex items-center justify-center w-6 h-6 cursor-pointer"
            >
              <span
                className={`block rounded-full transition-all duration-300 ${
                  active
                    ? 'w-3 h-3 bg-white ring-4 ring-white/40 shadow-md'
                    : 'w-1.5 h-1.5 bg-white/60 group-hover:bg-white'
                }`}
              />
            </button>
          );
        })}
      </aside>

      {/* FIXED CENTERED STAGE CANVAS (CROSS-FADES SMOOTHLY AS USER SCROLLS) */}
      <main className="fixed inset-0 z-20 flex flex-col justify-center px-6 sm:px-12 lg:px-16 pt-20 pb-16">
        <div className="max-w-[1320px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-10">
          {/* LEFT: STAGE COPY */}
          <div className="lg:col-span-5 order-2 lg:order-1">
            <div key={activeStage.id} className="tab-panel-enter">
              <div className="flex items-center gap-2.5 text-[11px] font-semibold tracking-[0.14em] uppercase text-[#2d3866]/85 mb-3">
                <span className="w-5 h-[1.5px] bg-[#4338ca]/70 inline-block" aria-hidden="true" />
                {activeStage.eyebrow}
              </div>

              <h1 className="text-4xl sm:text-5xl xl:text-[58px] font-medium tracking-[-0.03em] leading-[1.05] text-[#0f172a] drop-shadow-[0_1px_12px_rgba(255,255,255,0.6)]">
                {activeStage.title}
              </h1>

              <p className="mt-4 text-sm sm:text-[15px] text-[#1e2952]/90 leading-relaxed max-w-md font-medium">
                {activeStage.description}
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                {activeIndex < stageCount - 1 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => jumpToStage(activeIndex + 1)}
                      className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-white hover:bg-indigo-50 text-[#1e1b4b] text-sm font-semibold shadow-lg shadow-indigo-900/12 border border-white/80 transition-all hover:-translate-y-0.5 cursor-pointer"
                    >
                      {activeStage.ctaLabel}
                      <ArrowDownRight className="w-4 h-4 text-[#4338ca]" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEnter('client')}
                      className="inline-flex items-center gap-1.5 h-11 px-5 rounded-full bg-white/45 hover:bg-white/75 text-[#1e1b4b] text-sm font-semibold border border-white/70 backdrop-blur-md transition-colors cursor-pointer"
                    >
                      Login
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleEnter('client')}
                    className="inline-flex items-center gap-2 h-12 px-7 rounded-full bg-[#4338ca] hover:bg-[#3730a3] text-white text-sm font-semibold shadow-xl shadow-indigo-700/35 transition-all hover:-translate-y-0.5 cursor-pointer"
                  >
                    Reveal Login &amp; Start Building
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Hero quick avatar preview strip */}
              {activeIndex === 0 && (
                <div className="mt-7 flex items-center gap-3">
                  <div className="flex -space-x-2.5">
                    {BOT_AVATARS.slice(0, 4).map((av) => (
                      <span
                        key={av.id}
                        className="w-9 h-9 rounded-full bg-white/85 ring-2 ring-white shadow-md p-1 inline-flex items-center justify-center"
                        aria-hidden="true"
                        dangerouslySetInnerHTML={{ __html: av.svg }}
                      />
                    ))}
                  </div>
                  <span className="text-xs font-semibold text-[#2d3866]">
                    6 animated 3D bot avatars included
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* CENTER/RIGHT: FLOATING 3D FROSTED GLASS WIREFRAME CUBE */}
          <div className="lg:col-span-7 order-1 lg:order-2 flex items-center justify-center">
            <div className="relative w-[260px] h-[260px] sm:w-[340px] sm:h-[340px] lg:w-[390px] lg:h-[390px] flex items-center justify-center">
              {/* Ground reflection shadow */}
              <div
                aria-hidden="true"
                className="absolute -bottom-6 w-[78%] h-10 rounded-full blur-2xl opacity-55"
                style={{
                  background: `radial-gradient(ellipse, ${activeStage.accent}88 0%, transparent 72%)`,
                }}
              />

              {/* Outer wireframe glass cube frame */}
              <div
                className="relative w-full h-full flex items-center justify-center transition-transform duration-500 ease-out"
                style={{ transform: cubeRotation }}
              >
                <div className="absolute inset-0 rounded-[28px] border border-white/75 bg-gradient-to-br from-white/55 via-white/20 to-indigo-200/25 backdrop-blur-xl shadow-[0_30px_90px_rgba(67,56,202,0.22),inset_0_1px_0_rgba(255,255,255,0.9)]" />
                <div className="absolute -inset-4 rounded-[36px] border border-[#4338ca]/18 pointer-events-none" />
                <div className="absolute top-4 right-4 px-2.5 py-1 rounded-full bg-white/75 border border-white text-[10px] font-mono font-semibold text-[#3730a3] shadow-sm">
                  {activeStage.cubeLabel}
                </div>

                {/* Inner morphing 3D showcase content per stage */}
                <div key={`cube-${activeStage.id}`} className="relative z-10 w-[78%] h-[78%] flex flex-col items-center justify-center tab-panel-enter">
                  {activeIndex === 0 && (
                    <div className="flex flex-col items-center gap-4">
                      <div
                        className="w-32 h-32 sm:w-40 sm:h-40 avatar-float"
                        style={{ filter: `drop-shadow(0 18px 28px ${heroAvatar.accent}55)` }}
                        dangerouslySetInnerHTML={{ __html: heroAvatar.svg }}
                      />
                      <div className="px-4 py-1.5 rounded-full bg-white/80 border border-white text-xs font-semibold text-[#1e1b4b] shadow-sm flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                        {heroAvatar.name} · Live Preview
                      </div>
                    </div>
                  )}

                  {activeIndex === 1 && (
                    <div className="w-full space-y-3 text-left">
                      <div className="rounded-2xl bg-white/85 border border-white p-4 shadow-md flex items-center gap-3">
                        <span className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                          <Globe2 className="w-5 h-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Authorized URL</div>
                          <div className="text-sm font-mono font-semibold text-slate-900 truncate">https://yourwebsite.com</div>
                        </div>
                      </div>
                      <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200/80 p-3.5 shadow-sm flex items-center gap-2.5 text-xs font-semibold text-emerald-800">
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
                        Owner permission granted · Domain locked
                      </div>
                      <div className="rounded-2xl bg-rose-50/85 border border-rose-200/80 p-3.5 shadow-sm flex items-center gap-2.5 text-xs font-semibold text-rose-700">
                        <Lock className="w-4 h-4 shrink-0 text-rose-500" aria-hidden="true" />
                        Blocked (403) on any unauthorized website
                      </div>
                    </div>
                  )}

                  {activeIndex === 2 && (
                    <div className="w-full space-y-2.5 text-left">
                      {[
                        { label: 'Manual Notes', sub: 'Policies, FAQs & pricing', badge: 'Indexed' },
                        { label: 'File Upload', sub: 'TXT, PDF, MD & CSV docs', badge: 'Chunked' },
                        { label: 'Website Crawl', sub: 'Sync your live pages', badge: 'Verified' },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="rounded-2xl bg-white/85 border border-white p-3.5 shadow-sm flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900">{item.label}</div>
                              <div className="text-[11px] text-slate-500 truncate">{item.sub}</div>
                            </div>
                          </div>
                          <span className="text-[10px] font-mono font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full shrink-0">
                            {item.badge}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeIndex === 3 && (
                    <div className="grid grid-cols-3 gap-3 w-full">
                      {BOT_AVATARS.map((av, idx) => (
                        <div
                          key={av.id}
                          className={`rounded-2xl p-2.5 bg-white/85 border border-white shadow-sm flex flex-col items-center gap-1.5 transition-transform duration-300 ${
                            idx === avatarCycle ? 'scale-105 ring-2 ring-indigo-500/40' : ''
                          }`}
                        >
                          <div
                            className="w-12 h-12 sm:w-14 sm:h-14"
                            style={{ filter: `drop-shadow(0 6px 10px ${av.accent}45)` }}
                            dangerouslySetInnerHTML={{ __html: av.svg }}
                          />
                          <span className="text-[10px] font-semibold text-slate-800 whitespace-nowrap">{av.name}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeIndex === 4 && (
                    <div className="w-full space-y-3 text-left">
                      <div className="rounded-2xl bg-[#0f172a] border border-white/20 p-4 shadow-xl text-left">
                        <div className="text-[10px] font-mono text-sky-300 mb-2">Embed Snippet · Unique to Client</div>
                        <pre className="text-[10px] sm:text-[11px] font-mono text-slate-100 leading-relaxed whitespace-pre-wrap break-all">
{`<script
  src="https://embedflow-nine.vercel.app/widget.js"
  data-widget-id="pub_your_unique_id"
  async
></script>`}
                        </pre>
                      </div>
                      <div className="rounded-2xl bg-white/85 border border-white p-3 shadow-sm flex items-center justify-between text-xs font-semibold text-[#1e1b4b]">
                        <span>Delivered straight to client email</span>
                        <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* BOTTOM SCROLL PROGRESS & CTA BAR */}
      <footer className="fixed bottom-0 inset-x-0 z-40 h-14 px-6 sm:px-10 lg:px-14 flex items-center justify-between border-t border-white/30 bg-white/10 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <span className="text-[10px] sm:text-[11px] font-semibold tracking-[0.16em] uppercase text-[#1e1b4b]/80">
            {activeIndex < stageCount - 1 ? 'Scroll to explore' : 'Ready to launch'}
          </span>
          <span className="w-20 sm:w-28 h-[2px] bg-white/40 rounded-full overflow-hidden">
            <span
              className="block h-full bg-[#4338ca] transition-all duration-150"
              style={{ width: `${Math.max(12, Math.round(scrollProgress * 100))}%` }}
            />
          </span>
        </div>

        <button
          type="button"
          onClick={() => handleEnter('client')}
          className="text-[11px] font-semibold tracking-[0.12em] uppercase text-[#1e1b4b] hover:text-[#4338ca] transition-colors cursor-pointer"
        >
          Skip to Login →
        </button>
      </footer>
    </div>
  );
}
