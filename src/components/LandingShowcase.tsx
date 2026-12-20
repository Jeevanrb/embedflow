import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUpRight, ShieldCheck, Sparkles } from 'lucide-react';

export interface FeatureScreenAnchor {
  x: number;
  y: number;
  visible: boolean;
}

interface LandingShowcaseProps {
  onProgressChange: (progress: number) => void;
  onEnterAuth: (mode?: 'client' | 'admin') => void;
  featureAnchorsRef?: React.MutableRefObject<FeatureScreenAnchor[]>;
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

export function LandingShowcase({
  onProgressChange,
  onEnterAuth,
  featureAnchorsRef,
}: LandingShowcaseProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const infoPanelRef = useRef<HTMLDivElement | null>(null);
  const connectorLineRef = useRef<HTMLDivElement | null>(null);
  const triggeredLoginRef = useRef(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [progress, setProgress] = useState(0);

  const activeFeature = FEATURES[activeIndex] ?? FEATURES[0];

  // Smoothly position Features 2, 3, and 4 info right beside their 3D symbols (zero React re-renders per frame)
  useEffect(() => {
    let rafId = 0;

    const placePanel = () => {
      rafId = requestAnimationFrame(placePanel);
      const el = infoPanelRef.current;
      const lineEl = connectorLineRef.current;
      if (!el) return;

      const isDesktop = window.innerWidth >= 768;
      // Hero (0) and Feature 1 (1) sit cleanly at bottom-left; Features 2, 3, 4 anchor beside their 3D symbols
      if (!isDesktop || activeIndex < 2) {
        el.style.left = '';
        el.style.top = '';
        el.style.right = '';
        el.style.bottom = '';
        el.style.transform = '';
        if (lineEl) lineEl.style.opacity = '0';
        return;
      }

      const anchor = featureAnchorsRef?.current?.[activeIndex - 1];
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const panelW = Math.min(360, vw * 0.34);
      const panelH = el.offsetHeight || 190;
      const gap = 112;

      // Fallback screen anchors if WebGL hasn't projected yet
      const fallbackByIdx: Record<number, { x: number; y: number }> = {
        2: { x: vw * 0.34, y: vh * 0.42 },
        3: { x: vw * 0.46, y: vh * 0.40 },
        4: { x: vw * 0.68, y: vh * 0.44 },
      };
      const sx = anchor?.visible ? anchor.x : (fallbackByIdx[activeIndex]?.x ?? vw * 0.5);
      const sy = anchor?.visible ? anchor.y : (fallbackByIdx[activeIndex]?.y ?? vh * 0.44);

      // Feature 2 & 3 display to the RIGHT of their symbol; Feature 4 displays beside its symbol (LEFT when near right edge)
      const preferLeft = activeIndex === 4 && sx > vw * 0.52;
      let px = preferLeft ? sx - panelW - gap : sx + gap;
      let py = sy - panelH * 0.5;

      // Clamp cleanly inside safe viewport margins (avoiding header, footer, and right scroll dots)
      px = Math.max(28, Math.min(vw - panelW - 56, px));
      py = Math.max(108, Math.min(vh - panelH - 72, py));

      el.style.bottom = 'auto';
      el.style.right = 'auto';
      el.style.left = `${Math.round(px)}px`;
      el.style.top = `${Math.round(py)}px`;

      if (lineEl) {
        const startX = preferLeft ? px + panelW + 8 : px - 8;
        const endX = preferLeft ? sx - 68 : sx + 68;
        const dist = Math.abs(endX - startX);
        if (dist > 14 && dist < 240) {
          lineEl.style.opacity = '0.85';
          lineEl.style.left = `${Math.min(startX, endX)}px`;
          lineEl.style.top = `${Math.round(sy)}px`;
          lineEl.style.width = `${Math.round(dist)}px`;
        } else {
          lineEl.style.opacity = '0';
        }
      }
    };

    placePanel();
    return () => cancelAnimationFrame(rafId);
  }, [activeIndex, featureAnchorsRef]);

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
    <div ref={scrollContainerRef} className="relative z-10 min-h-[780vh] text-[#161925]">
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

      {/* Delicate connecting line between Features 2/3/4 info and their 3D symbol */}
      <div
        ref={connectorLineRef}
        aria-hidden="true"
        className="hidden md:block fixed z-10 h-[1.5px] pointer-events-none transition-opacity duration-500"
        style={{
          opacity: 0,
          background:
            activeIndex % 2 === 1
              ? 'linear-gradient(90deg, rgba(255,168,182,0.85), rgba(81,226,245,0.85))'
              : 'linear-gradient(90deg, rgba(81,226,245,0.85), rgba(157,249,239,0.85))',
        }}
      />

      {/* BOX-LESS STAGGERED EDITORIAL FEATURE COPY — ANCHORS BESIDE SYMBOL FOR FEATURES 2, 3 & 4 */}
      <div
        ref={infoPanelRef}
        key={activeFeature.id}
        className={`fixed bottom-16 left-6 sm:left-10 lg:left-14 z-20 pointer-events-none ef-open-text-shadow ${
          activeIndex >= 2 ? 'max-w-[360px]' : 'max-w-lg'
        }`}
      >
        <div
          className="ef-eyebrow-in inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[10px] font-semibold tracking-[0.16em] uppercase text-[#161925] mb-3.5 backdrop-blur-md"
          style={{
            background:
              activeIndex % 3 === 0
                ? 'rgba(157, 249, 239, 0.72)'
                : activeIndex % 3 === 1
                  ? 'rgba(255, 168, 182, 0.66)'
                  : 'rgba(237, 247, 86, 0.66)',
            border: '1px solid rgba(255, 255, 255, 0.9)',
            boxShadow: '0 6px 20px rgba(22, 25, 37, 0.08)',
          }}
        >
          <Sparkles className="w-3 h-3 text-[#161925]" aria-hidden="true" />
          {activeFeature.eyebrow}
        </div>
        {activeIndex === 0 ? (
          <>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.035em] leading-[1.04] text-[#161925]">
              {['Meet', 'Your', 'AI'].map((word, idx) => (
                <span key={word} className="inline-block overflow-hidden align-bottom mr-[0.22em] pb-1">
                  <span
                    className="ef-word-in"
                    style={{ animationDelay: `${0.06 + idx * 0.065}s` }}
                  >
                    {word}
                  </span>
                </span>
              ))}
              <span className="relative inline-block overflow-hidden align-bottom pb-2">
                <span
                  className="ef-word-in"
                  style={{ animationDelay: '0.26s' }}
                >
                  Assistant
                </span>
                <span
                  aria-hidden="true"
                  className="ef-rule-sweep block absolute left-0 right-0 bottom-0.5 h-[4px] rounded-full"
                  style={{ background: 'linear-gradient(90deg, #51e2f5 0%, #9df9ef 70%, #ffa8b6 100%)' }}
                />
              </span>
            </h1>
            <p className="ef-copy-in mt-3.5 text-sm sm:text-[15.5px] text-[#283044] font-medium leading-relaxed max-w-md">
              {activeFeature.description}
            </p>
            <div className="ef-cta-in mt-5 pointer-events-auto">
              <button
                type="button"
                onClick={() => jumpToProgress(0.19)}
                className="inline-flex items-center gap-2 h-10 px-6 rounded-full text-[#161925] text-sm font-semibold transition-all hover:-translate-y-0.5 cursor-pointer"
                style={{
                  background: 'linear-gradient(90deg, #51e2f5 0%, #9df9ef 100%)',
                  boxShadow: '0 10px 26px rgba(81, 226, 245, 0.36)',
                }}
              >
                Scroll to explore
                <ArrowDown className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </>
        ) : (
          <>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.06] text-[#161925]">
              {activeFeature.title.split(' ').map((word, idx) => (
                <span key={`${word}-${idx}`} className="inline-block overflow-hidden align-bottom mr-[0.22em] pb-1">
                  <span
                    className="ef-word-in"
                    style={{ animationDelay: `${0.05 + idx * 0.07}s` }}
                  >
                    {word}
                  </span>
                </span>
              ))}
            </h1>
            <span
              aria-hidden="true"
              className="ef-rule-sweep block w-20 h-[3px] rounded-full mt-1.5"
              style={{
                background:
                  activeIndex % 2 === 1
                    ? 'linear-gradient(90deg, #ffa8b6 0%, #51e2f5 100%)'
                    : 'linear-gradient(90deg, #51e2f5 0%, #edf756 100%)',
              }}
            />
            <p className="ef-copy-in mt-3 text-sm sm:text-[15.5px] text-[#283044] font-medium leading-relaxed max-w-md">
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
