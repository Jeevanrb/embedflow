import React from 'react';
import {
  Activity,
  BookOpen,
  Globe,
  LogOut,
  MessageSquare,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { DashboardTab, OwnerProfile, WebsiteItem } from '../types';

interface SidebarProps {
  owner: OwnerProfile;
  websites: WebsiteItem[];
  activeWebsiteId: string | null;
  onSelectWebsite: (websiteId: string) => void;
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: DashboardTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'websites', label: 'Websites', icon: Globe },
  { id: 'knowledge', label: 'Knowledge Base', icon: BookOpen },
  { id: 'config', label: 'Chatbot Config', icon: SlidersHorizontal },
  { id: 'conversations', label: 'Conversations', icon: MessageSquare },
];

export function Sidebar({
  owner,
  websites,
  activeWebsiteId,
  onSelectWebsite,
  activeTab,
  onSelectTab,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#07090F]/95 backdrop-blur-xl text-slate-200 w-64 border-r border-white/[0.08] select-none">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/[0.08] shrink-0">
        <div className="flex items-center gap-2.5 text-white">
          <div className="w-7 h-7 rounded-lg bg-white text-[#05060A] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          </div>
          <span className="text-base font-semibold tracking-tight whitespace-nowrap">EmbedFlow</span>
          <span className="text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/[0.08] text-sky-300 border border-white/10">
            Client
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Tenant Website Switcher */}
      <div className="px-4 py-4 border-b border-white/[0.08]">
        <label htmlFor="tenant-switcher" className="block text-[11px] font-medium uppercase tracking-wider text-slate-400 mb-2">
          Active Website
        </label>
        {websites.length > 0 ? (
          <select
            id="tenant-switcher"
            value={activeWebsiteId ?? ''}
            onChange={(e) => onSelectWebsite(e.target.value)}
            className="w-full h-9 px-3 rounded-xl bg-white/[0.04] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400/60 focus:ring-2 focus:ring-sky-400/20"
          >
            {websites.map((site) => (
              <option key={site.id} value={site.id} className="bg-[#0B1120] text-white">
                {site.name}
              </option>
            ))}
          </select>
        ) : (
          <div className="text-xs text-slate-400 py-1.5">No websites registered yet</div>
        )}
      </div>

      {/* Navigation */}
      <nav aria-label="Dashboard navigation" className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 whitespace-nowrap ${
                isActive
                  ? 'bg-white/[0.09] text-white border border-white/15 shadow-[0_0_24px_rgba(139,92,246,0.14)]'
                  : 'text-slate-400 hover:bg-white/[0.04] hover:text-white border border-transparent'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-sky-300' : 'text-slate-400'}`} aria-hidden="true" />
                <span>{item.label}</span>
              </span>
              {isActive && <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.9)]" />}
            </button>
          );
        })}
      </nav>

      {/* Owner Footer */}
      <div className="p-4 border-t border-white/[0.08] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-medium text-white truncate">{owner.name}</div>
            <div className="text-xs text-slate-400 truncate">{owner.email}</div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            title="Sign out"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">{sidebarContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={onCloseMobile} aria-hidden="true" />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
