import React from 'react';
import { PrismCanvas } from './PrismCanvas';

interface TabStageHeaderProps {
  eyebrow: string;
  title: string;
  highlight: string;
}

export function TabStageHeader({ eyebrow, title, highlight }: TabStageHeaderProps) {
  return (
    <section className="relative z-0 bg-[#07060F] text-white overflow-hidden px-4 sm:px-8 pt-14 pb-64 -mx-4 lg:-mx-8 -mt-4 lg:-mt-8">
      <PrismCanvas direction="down" />

      <div className="relative z-10 max-w-[1200px] mx-auto text-center">
        <div className="inline-flex items-center gap-2 text-xs font-medium tracking-wide gradient-text-prism mb-3">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" aria-hidden="true" />
          {eyebrow}
        </div>
        <h1 className="text-3xl sm:text-5xl font-medium tracking-[-0.03em] leading-[1.06] text-white">
          {title} <span className="gradient-text-prism">{highlight}</span>
        </h1>
      </div>

      {/* Long gradual dissolve so the prism rays blend into the live lavender smoke background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-64 z-10"
        style={{
          background:
            'linear-gradient(180deg, rgba(7,6,15,0) 0%, rgba(235,225,254,0.22) 45%, rgba(243,236,255,0.58) 78%, rgba(243,236,255,0) 100%)',
        }}
      />
    </section>
  );
}
