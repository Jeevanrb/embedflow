import React from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  BookOpen,
  Code2,
  Globe,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import type { AdminProfile, AdminTab, DashboardTab, OwnerProfile, WebsiteItem } from '../types';

export interface TopNavTabItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CLIENT_TABS: TopNavTabItem[] = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'websites', label: 'Websites', icon: Globe },
  { id: 'knowledge', label: 'Knowledge Base', icon: BookOpen },
  { id: 'config', label: 'Chatbot Config', icon: SlidersHorizontal },
  { id: 'conversations', label: 'Conversations', icon: MessageSquare },
];

const ADMIN_TABS: TopNavTabItem[] = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'widget', label: 'Widget & Embed', icon: Code2 },
];

interface TopNavProps {
  mode: 'client' | 'admin';
  user: OwnerProfile | AdminProfile;
  activeTab: DashboardTab | AdminTab;
  onSelectTab: (tab: string) => void;
  onSignOut: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  websites?: WebsiteItem[];
  activeWebsiteId?: string | null;
  onSelectWebsite?: (id: string) => void;
  onNewWebsite?: () => void;
}

export function TopNav({
  mode,
  user,
  activeTab,
  onSelectTab,
  onSignOut,
  onRefresh,
  refreshing,
  websites = [],
  activeWebsiteId = null,
  onSelectWebsite,
  onNewWebsite,
}: TopNavProps) {
  const tabs = mode === 'admin' ? ADMIN_TABS : CLIENT_TABS;

  return (
    <header className="sticky top-0 z-50 px-3 sm:px-6 pt-3 sm:pt-4 pointer-events-none">
      <div className="pointer-events-auto max-w-[1360px] mx-auto rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-200/80 shadow-[0_14px_42px_rgba(7,6,20,0.18)] px-3.5 sm:px-5 h-14 flex items-center justify-between gap-4 overflow-hidden">
        {/* Left: Brand Ring + Wordmark + Website Switcher */}
        <div className="flex items-center gap-2.5 min-w-0 shrink">
          <div className="flex items-center gap-2 shrink-0">
            <span
              aria-hidden="true"
              className="w-6 h-6 rounded-full border-2 border-indigo-600 flex items-center justify-center shrink-0"
              style={{
                boxShadow: '0 0 12px rgba(99, 102, 241, 0.35)',
              }}
            >
              <span className="w-2 h-2 rounded-full bg-gradient-to-tr from-indigo-600 via-purple-500 to-amber-400" />
            </span>
            <span className="text-sm sm:text-base font-semibold tracking-tight text-slate-900 whitespace-nowrap">
              EmbedFlow
            </span>
            <span
              className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0 ${
                mode === 'admin'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-indigo-50 text-indigo-700'
              }`}
            >
              {mode}
            </span>
          </div>

          {mode === 'client' && websites.length > 0 && onSelectWebsite && (
            <div className="hidden 2xl:flex items-center pl-2.5 border-l border-slate-200 min-w-0">
              <select
                aria-label="Active Website"
                value={activeWebsiteId ?? ''}
                onChange={(e) => onSelectWebsite(e.target.value)}
                className="h-8 max-w-[160px] truncate px-2 rounded-lg bg-slate-100/80 border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              >
                {websites.map((site) => (
                  <option key={site.id} value={site.id}>
                    {site.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Center: Clean Horizontal Navigation Tabs (Desktop) */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1 shrink-0">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-200 whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'text-indigo-700 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId={`ef-topnav-pill-${mode}`}
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-xl bg-indigo-50 shadow-sm"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className={`relative z-10 w-3.5 h-3.5 shrink-0 ${isActive ? 'text-indigo-600' : 'text-slate-400'}`}
                  aria-hidden="true"
                />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Actions & Account */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Refresh"
            title="Refresh"
            className="h-8 w-8 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center justify-center transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>

          {mode === 'client' && onNewWebsite && websites.length === 0 && (
            <button
              type="button"
              onClick={onNewWebsite}
              className="h-9 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shadow-sm shadow-indigo-600/25 transition-all hover:-translate-y-0.5"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Register Website</span>
            </button>
          )}

          <div className="hidden sm:flex items-center pl-2 border-l border-slate-200">
            <span className="text-xs font-medium text-slate-700 max-w-[100px] truncate">{user.name}</span>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            title="Sign out"
            className="h-8 w-8 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Mobile Scrollable Tab Bar */}
      <div className="pointer-events-auto lg:hidden max-w-[1200px] mx-auto mt-2 rounded-xl bg-white/95 backdrop-blur-xl border border-slate-200/80 shadow-md px-3 py-1.5 flex items-center gap-1 overflow-x-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                isActive
                  ? 'text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId={`ef-topnav-mobile-pill-${mode}`}
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-0 rounded-lg bg-indigo-600 shadow-sm"
                  aria-hidden="true"
                />
              )}
              <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </header>
  );
}
