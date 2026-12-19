import React from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Globe, MessageSquare, SlidersHorizontal } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PrismCanvas } from './PrismCanvas';
import { RibbonWaveCanvas } from './RibbonWaveCanvas';
import { ScrollReveal } from './ScrollReveal';
import type { DashboardTab, OverviewResponse, WebsiteItem } from '../types';

interface OverviewTabProps {
  website: WebsiteItem;
  overview: OverviewResponse | null;
  loading: boolean;
  onNavigate: (tab: DashboardTab) => void;
}

export function OverviewTab({ website, overview, loading, onNavigate }: OverviewTabProps) {
  if (loading && !overview) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 py-12 space-y-6">
        <div className="h-72 rounded-3xl bg-white/10 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white/10 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const m = overview?.metrics ?? {
    totalConversations: 0,
    totalMessages: 0,
    allowedPrompts: 0,
    flaggedPrompts: 0,
    blockedPrompts: 0,
    knowledgeDocuments: 0,
    knowledgeChunks: 0,
  };

  const pillars: {
    id: DashboardTab;
    badge: string;
    title: string;
    points: string[];
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'websites',
      badge: '01 · Connect',
      title: 'Authorize your website URL.',
      points: ['Verified domain ownership', 'Instant tenant isolation'],
      icon: Globe,
    },
    {
      id: 'knowledge',
      badge: '02 · Knowledge',
      title: 'Train on your real content.',
      points: ['Manual FAQs & policies', 'File uploads & URL crawl'],
      icon: BookOpen,
    },
    {
      id: 'config',
      badge: '03 · Branding',
      title: 'Match your brand identity.',
      points: ['Custom name & greeting', 'Color & system tone'],
      icon: SlidersHorizontal,
    },
    {
      id: 'conversations',
      badge: '04 · Live Chat',
      title: 'Review every visitor session.',
      points: ['Full message history', 'Grounded response tracking'],
      icon: MessageSquare,
    },
  ];

  return (
    <div className="-mx-4 lg:-mx-8 -mt-4 lg:-mt-8">
      {/* SECTION 1: Dark Volumetric Prism Hero */}
      <section className="relative min-h-[76vh] bg-[#07060F] text-white overflow-hidden flex flex-col items-center justify-center text-center px-6 pt-12 pb-20">
        <PrismCanvas direction="up" />

        <div className="relative z-10 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 text-xs font-medium tracking-wide gradient-text-prism mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" aria-hidden="true" />
            AI Chatbot Studio · {website.name}
          </div>

          <h1 className="text-4xl sm:text-6xl font-medium tracking-[-0.03em] leading-[1.04] text-white headline-balance">
            Deploy and scale your AI assistant with clarity.
          </h1>

          <p className="mt-5 text-sm sm:text-base text-slate-300 max-w-xl mx-auto leading-relaxed">
            Grounded strictly in your website knowledge, styled to your brand, and ready for every visitor.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('knowledge')}
              className="prism-btn h-11 px-6 rounded-xl text-sm font-medium inline-flex items-center gap-2"
            >
              Add Knowledge
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                document.getElementById('client-live-workspace')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="h-11 px-6 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-sm font-medium transition-colors"
            >
              Live Workspace
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 2: Dark 4-Card Interactive Grid with Travelling Central Light Beam */}
      <section className="relative bg-[#07060F] text-white px-4 sm:px-8 pt-10 pb-28 overflow-hidden">
        {/* Central vertical light beam */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-[420px] opacity-80"
          style={{
            background:
              'radial-gradient(ellipse 55% 65% at 50% 62%, rgba(251, 191, 36, 0.36) 0%, rgba(168, 85, 247, 0.24) 42%, rgba(7, 6, 15, 0) 75%)',
          }}
        />

        <div className="relative z-10 max-w-[1200px] mx-auto">
          <ScrollReveal>
            <div className="text-center max-w-2xl mx-auto mb-14">
              <h2 className="text-3xl sm:text-5xl font-medium tracking-[-0.03em] leading-[1.08] text-white">
                Built for your website
                <br />
                <span className="gradient-text-prism">from URL to live chat.</span>
              </h2>
            </div>
          </ScrollReveal>

          <ScrollReveal delayMs={80}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {pillars.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.id}
                    onClick={() => onNavigate(pillar.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') onNavigate(pillar.id);
                    }}
                    className="group relative rounded-2xl bg-[#0D0B18]/90 backdrop-blur-xl border border-white/10 hover:border-amber-300/45 p-6 min-h-[290px] flex flex-col justify-between cursor-pointer transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_20px_50px_rgba(168,85,247,0.22)]"
                  >
                    <div>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-medium text-slate-300">
                        <Icon className="w-3 h-3 text-indigo-400" aria-hidden="true" />
                        {pillar.badge}
                      </span>
                    </div>

                    <div className="mt-8 space-y-4">
                      <h3 className="text-lg font-medium text-white leading-snug">{pillar.title}</h3>
                      <ul className="space-y-1.5 text-xs text-slate-400">
                        {pillar.points.map((pt) => (
                          <li key={pt} className="flex items-center gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" aria-hidden="true" />
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="pt-2 opacity-80 group-hover:opacity-100 transition-opacity">
                        <span className="prism-btn w-full h-9 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5">
                          Open
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </ScrollReveal>
        </div>

        {/* Luminous flare bridge into lavender smoke canvas */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent via-purple-200/40 to-transparent"
        />
      </section>

      {/* SECTION 3: Transparent over Live Lavender Smoke with Central Iridescent AI Core & Live Metrics */}
      <section id="client-live-workspace" className="scroll-mt-24 bg-transparent text-slate-900 px-4 sm:px-8 pt-16 pb-10">
        <div className="max-w-[1200px] mx-auto">
          <ScrollReveal>
            <div className="text-center max-w-2xl mx-auto">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-600 mb-3">
                Live Telemetry
              </span>
              <h2 className="text-3xl sm:text-5xl font-medium tracking-[-0.03em] leading-[1.08] text-slate-900">
                Everything connected.
                <br />
                <span className="gradient-text-prism">Run with confidence.</span>
              </h2>
            </div>
          </ScrollReveal>

          {/* Central Iridescent Ring flanked by Live KPIs */}
          <ScrollReveal delayMs={80}>
            <div className="mt-14 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              {/* Left KPIs */}
              <div className="lg:col-span-4 space-y-4">
                <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-5 shadow-sm hover:border-indigo-300 transition-colors">
                  <div className="text-xs font-medium text-slate-500">Total Conversations</div>
                  <div className="mt-1.5 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
                    {m.totalConversations}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 tabular-nums">{m.totalMessages} messages</div>
                </div>

                <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-5 shadow-sm hover:border-indigo-300 transition-colors">
                  <div className="text-xs font-medium text-slate-500">Knowledge Added</div>
                  <div className="mt-1.5 text-3xl font-semibold text-indigo-600 font-mono tabular-nums">
                    {m.knowledgeDocuments}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 tabular-nums">{m.knowledgeChunks} sections</div>
                </div>
              </div>

              {/* Center Aurora AI Pulse Core (stationary upright badge, smooth breathing glow) */}
              <div className="lg:col-span-4 flex items-center justify-center py-6">
                <div className="relative w-56 h-52 flex items-center justify-center">
                  <div
                    className="absolute inset-2 rounded-3xl blur-2xl opacity-45 animate-pulse"
                    style={{
                      background:
                        'linear-gradient(135deg, #6366f1 0%, #a855f7 50%, #f59e0b 100%)',
                    }}
                  />
                  <div
                    className="relative w-full rounded-2xl p-[2px] shadow-lg"
                    style={{
                      background:
                        'linear-gradient(135deg, #6366f1 0%, #c084fc 50%, #f59e0b 100%)',
                    }}
                  >
                    <div className="w-full rounded-[14px] bg-white px-6 py-7 flex flex-col items-center justify-center text-center">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-[11px] font-semibold uppercase tracking-widest text-indigo-700">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                        Active
                      </span>
                      <span className="mt-2.5 text-lg font-semibold text-slate-900 truncate max-w-[180px]">
                        {website.name}
                      </span>
                      <span className="mt-1.5 inline-flex items-center gap-1 text-xs text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Access Permitted
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Summary */}
              <div className="lg:col-span-4 space-y-4">
                <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-5 shadow-sm hover:border-indigo-300 transition-colors">
                  <div className="text-xs font-medium text-slate-500">Website URL</div>
                  <div className="mt-1.5 text-sm font-medium text-slate-900 truncate">{website.url}</div>
                  <div className="mt-1 text-xs text-emerald-700 font-medium">Access Permission Granted</div>
                </div>

                <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-5 shadow-sm flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-500">Branding &amp; Tone</div>
                    <div className="mt-1 text-sm font-medium text-slate-900">Ready to customize</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('config')}
                    className="h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                  >
                    Configure
                  </button>
                </div>
              </div>
            </div>
          </ScrollReveal>

          {/* Visitor Chat Activity Chart */}
          <ScrollReveal delayMs={100}>
            <div className="mt-10 rounded-2xl bg-white border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <h3 className="text-base font-semibold text-slate-900">Visitor Chat Activity</h3>
                <button
                  type="button"
                  onClick={() => onNavigate('conversations')}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  View Conversations →
                </button>
              </div>
              <div className="mt-5 h-60 w-full">
                {overview && overview.trend.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview.trend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #E2E8F0',
                          borderRadius: '10px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="allowed" name="Answered" fill="#6366F1" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-sm text-slate-500">
                    No visitor conversations recorded yet.
                  </div>
                )}
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* SECTION 4: Flowing 3D Ribbon Wave & Staggered Pipeline */}
      <section className="relative bg-transparent text-slate-900 pt-12 pb-20 overflow-hidden">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-8 relative z-10">
          <ScrollReveal>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 items-start">
              {[
                { step: 'Connect', items: ['Website URL', 'Access Permission'] },
                { step: 'Train', items: ['Manual Text', 'Files & URLs'] },
                { step: 'Brand', items: ['Bot Name', 'Welcome & Color'] },
                { step: 'Monitor', items: ['Visitor Sessions', 'Chat History'] },
              ].map((col, idx) => (
                <div
                  key={col.step}
                  style={{ marginTop: `${idx * 24}px` }}
                  className="border-l border-amber-400/50 pl-4"
                >
                  <div className="text-xs font-semibold text-slate-900">{col.step}</div>
                  <ul className="mt-3 space-y-1.5 text-xs text-slate-500">
                    {col.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </ScrollReveal>
        </div>

        <div className="h-44 w-full mt-2">
          <RibbonWaveCanvas />
        </div>
      </section>
    </div>
  );
}
