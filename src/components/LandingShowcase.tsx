import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUpRight, ShieldCheck } from 'lucide-react';

export interface FeatureScreenAnchor {
  x: number;
  y: number;
  radius: number;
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
  const finaleRafRef = useRef<number>(0);
  const finaleActiveRef = useRef(false);
  const finaleStartedAtRef = useRef(0);
  const onProgressChangeRef = useRef(onProgressChange);
  const onEnterAuthRef = useRef(onEnterAuth);
  onProgressChangeRef.current = onProgressChange;
  onEnterAuthRef.current = onEnterAuth;
  const [activeIndex, setActiveIndex] = useState(0);
  const [progress, setProgress] = useState(0);

  const cancelFinale = () => {
    if (finaleRafRef.current) {
      cancelAnimationFrame(finaleRafRef.current);
      finaleRafRef.current = 0;
    }
    finaleActiveRef.current = false;
  };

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

      const activeAnchor = featureAnchorsRef?.current?.[activeIndex - 1];
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      // Fallback screen anchors if WebGL hasn't projected yet
      const fallbackByIdx: Record<number, { x: number; y: number; r: number }> = {
        2: { x: vw * 0.22, y: vh * 0.44, r: Math.min(220, vw * 0.16) },
        3: { x: vw * 0.24, y: vh * 0.44, r: Math.min(220, vw * 0.16) },
        4: { x: vw * 0.28, y: vh * 0.46, r: Math.min(220, vw * 0.16) },
      };
      const sx = activeAnchor?.visible ? activeAnchor.x : (fallbackByIdx[activeIndex]?.x ?? vw * 0.24);
      const sy = activeAnchor?.visible ? activeAnchor.y : (fallbackByIdx[activeIndex]?.y ?? vh * 0.44);
      const radiusPx = activeAnchor?.visible ? activeAnchor.radius : (fallbackByIdx[activeIndex]?.r ?? 210);

      // Place cleanly PAST the actual outer rim of the 3D circular symbol with generous breathing space
      const edgeGap = 54;
      const px = Math.max(28, sx + radiusPx + edgeGap);
      // Utilize the full open space available to the right of the symbol with generous clearance before the scroll dots
      const availW = Math.max(240, vw - px - 92);
      const panelW = Math.min(460, availW);
      el.style.maxWidth = `${Math.round(panelW)}px`;
      el.style.width = `${Math.round(panelW)}px`;

      const panelH = el.offsetHeight || 190;
      const py = Math.max(108, Math.min(vh - panelH - 72, sy - panelH * 0.5));

      el.style.bottom = 'auto';
      el.style.right = 'auto';
      el.style.left = `${Math.round(px)}px`;
      el.style.top = `${Math.round(py)}px`;

      if (lineEl) {
        const startX = sx + radiusPx + 10;
        const endX = px - 14;
        const dist = endX - startX;
        if (dist > 14 && dist < 240) {
          lineEl.style.opacity = '0.85';
          lineEl.style.left = `${Math.round(startX)}px`;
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
      onProgressChangeRef.current(p);

      // Map scroll progress cleanly to stages 0..4; at 5th scroll (p >= 0.77) hide ALL feature info (-1)
      if (p < 0.11) {
        setActiveIndex(0);
      } else if (p < 0.28) {
        setActiveIndex(1);
      } else if (p < 0.45) {
        setActiveIndex(2);
      } else if (p < 0.62) {
        setActiveIndex(3);
      } else if (p < 0.77) {
        setActiveIndex(4);
      } else {
        setActiveIndex(-1);
      }

      if (p >= 0.985 && !triggeredLoginRef.current) {
        triggeredLoginRef.current = true;
        onEnterAuthRef.current('client');
      }
    };

    const onWheelCancel = (e: WheelEvent) => {
      if (!finaleActiveRef.current) return;
      // Ignore tiny trackpad micro-jitter or events within 250ms of clicking the 6th dot
      if (Math.abs(e.deltaY) < 6 || performance.now() - finaleStartedAtRef.current < 250) return;
      cancelFinale();
    };
    const onTouchCancel = () => {
      if (!finaleActiveRef.current) return;
      if (performance.now() - finaleStartedAtRef.current < 250) return;
      cancelFinale();
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    window.addEventListener('wheel', onWheelCancel, { passive: true });
    window.addEventListener('touchstart', onTouchCancel, { passive: true });
    return () => {
      cancelFinale();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('wheel', onWheelCancel);
      window.removeEventListener('touchstart', onTouchCancel);
    };
  }, []);

  const jumpToProgress = (targetP: number) => {
    cancelFinale();
    const el = scrollContainerRef.current;
    if (!el) return;
    const total = el.scrollHeight - window.innerHeight;
    window.scrollTo({ top: targetP * total, behavior: 'smooth' });
  };

  /** 6th dot click: smoothly pull back to far camera overview (0.85), hold briefly, then glide through EVE's eyes with wind & flash into Login */
  const runFinaleSequence = () => {
    cancelFinale();
    const el = scrollContainerRef.current;
    if (!el) return;
    const total = el.scrollHeight - window.innerHeight;
    if (total <= 0) {
      onEnterAuth('client');
      return;
    }

    const startP = Math.max(0, Math.min(1, window.scrollY / total));
    const overviewP = 0.85;
    const endP = 0.992;

    const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const easeInOutQuad = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

    const pullbackDist = Math.abs(overviewP - startP);
    const pullbackMs = Math.max(850, Math.min(1400, pullbackDist * 2200));
    const holdMs = 750;
    const diveMs = 2100;
    const startTime = performance.now();
    finaleStartedAtRef.current = startTime;
    finaleActiveRef.current = true;
    // Immediately clear feature info so the overview & finale are unobstructed
    setActiveIndex(-1);

    const step = (now: number) => {
      if (!finaleActiveRef.current) return;
      const elapsed = now - startTime;
      let nextP = startP;

      if (elapsed < pullbackMs) {
        const k = easeInOutCubic(elapsed / pullbackMs);
        nextP = startP + (overviewP - startP) * k;
      } else if (elapsed < pullbackMs + holdMs) {
        nextP = overviewP;
      } else if (elapsed < pullbackMs + holdMs + diveMs) {
        const k = easeInOutQuad((elapsed - pullbackMs - holdMs) / diveMs);
        nextP = overviewP + (endP - overviewP) * k;
      } else {
        window.scrollTo({ top: endP * total, behavior: 'instant' as ScrollBehavior });
        setProgress(endP);
        onProgressChangeRef.current(endP);
        finaleActiveRef.current = false;
        finaleRafRef.current = 0;
        if (!triggeredLoginRef.current) {
          triggeredLoginRef.current = true;
          onEnterAuthRef.current('client');
        }
        return;
      }

      window.scrollTo({ top: nextP * total, behavior: 'instant' as ScrollBehavior });
      setProgress(nextP);
      onProgressChangeRef.current(nextP);
      finaleRafRef.current = requestAnimationFrame(step);
    };

    finaleRafRef.current = requestAnimationFrame(step);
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

      {/* RIGHT-EDGE MINIMAL SCROLL DOTS (Hero + 4 Features + 5th Scroll Overview/Login) */}
      <aside className="fixed right-5 sm:right-8 top-1/2 -translate-y-1/2 z-40 hidden sm:flex flex-col items-center gap-3">
        {[
          { targetP: 0, label: 'Hero' },
          { targetP: 0.19, label: FEATURES[1].title },
          { targetP: 0.36, label: FEATURES[2].title },
          { targetP: 0.53, label: FEATURES[3].title },
          { targetP: 0.72, label: FEATURES[4].title },
          { targetP: 0.82, label: 'Overview & Login' },
        ].map(({ targetP, label }, idx) => {
          const active = idx === 5 ? activeIndex === -1 : idx === activeIndex;
          return (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (idx === 5) {
                  runFinaleSequence();
                } else {
                  jumpToProgress(targetP);
                }
              }}
              aria-label={`Jump to ${label}`}
              title={label}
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
      {activeIndex >= 2 && (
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
      )}

      {/* STAGE 0 (HERO): Top-center architectural SVG line-stroke reveal (matching Recording 1) */}
      {activeIndex === 0 && (
        <div
          key="hero-top-center"
          className="fixed top-[88px] sm:top-[96px] inset-x-0 z-20 flex flex-col items-center text-center px-6 pointer-events-none"
        >
          <p className="ef-eyebrow-in text-[10px] sm:text-[11px] font-medium tracking-[0.28em] uppercase text-[#525866]">
            EmbedFlow Studio &nbsp;/&nbsp; AI Chatbot Platform
          </p>

          <svg
            viewBox="0 0 920 112"
            className="w-full max-w-[780px] h-auto mt-1 overflow-visible"
            role="img"
            aria-label="Meet Your AI Assistant"
          >
            <text
              x="50%"
              y="82"
              textAnchor="middle"
              className="ef-stroke-word"
              style={{
                fontFamily: "'Inter Tight', 'Helvetica Neue', Helvetica, Arial, sans-serif",
                fontSize: '82px',
                fontWeight: 300,
                letterSpacing: '0.02em',
              }}
            >
              Meet Your AI Assistant
            </text>
          </svg>

          <p className="ef-copy-in mt-1 text-xs sm:text-[14px] text-[#3a4256] font-normal max-w-md leading-relaxed ef-open-text-shadow">
            {FEATURES[0].description}
          </p>

          <button
            type="button"
            onClick={() => jumpToProgress(0.19)}
            className="ef-cta-in mt-3 pointer-events-auto inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.22em] uppercase text-[#161925] border-b border-[#161925]/55 hover:border-[#51e2f5] hover:text-[#0891b2] pb-1 transition-colors cursor-pointer"
          >
            Scroll to explore
            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* STAGES 1..4: Cinematic left-to-right blur-to-focus reveal (matching Recording 2); HIDDEN at 5th scroll (activeIndex === -1) */}
      {activeIndex >= 1 && (
        <div
          ref={infoPanelRef}
          key={activeFeature.id}
          className={`fixed bottom-16 left-6 sm:left-10 lg:left-14 z-20 pointer-events-none ef-open-text-shadow ${
            activeIndex >= 2 ? 'max-w-[480px]' : 'max-w-lg'
          }`}
        >
          <p className="ef-eyebrow-in text-[10.5px] font-semibold tracking-[0.22em] uppercase text-[#525866] mb-2">
            {activeFeature.eyebrow}
          </p>

          <h2 className="text-3xl sm:text-5xl font-semibold tracking-[-0.025em] leading-[1.08] text-[#161925]">
            {activeFeature.title.split(' ').map((word, idx) => (
              <span
                key={`${word}-${idx}`}
                className="ef-blur-word mr-[0.24em]"
                style={{ animationDelay: `${0.06 + idx * 0.085}s` }}
              >
                {word}
              </span>
            ))}
          </h2>

          <p className="ef-copy-in mt-3 text-sm sm:text-[15.5px] text-[#283044] font-medium leading-relaxed max-w-md">
            {activeFeature.description}
          </p>
        </div>
      )}

      {/* Clean bottom hairline scroll indicator */}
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
            {activeIndex >= 0 && activeIndex < 4 ? 'Scroll to explore' : 'Scroll once more to login'}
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
