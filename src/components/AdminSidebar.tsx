import React from 'react';
import { Activity, Code2, LogOut, ShieldCheck, X } from 'lucide-react';
import type { AdminProfile, AdminTab } from '../types';

interface AdminSidebarProps {
  admin: AdminProfile;
  activeTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const ADMIN_NAV_ITEMS: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'widget', label: 'Widget & Embed', icon: Code2 },
];

export function AdminSidebar({
  admin,
  activeTab,
  onSelectTab,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: AdminSidebarProps) {
  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#07090F]/95 backdrop-blur-xl text-slate-200 w-64 border-r border-white/[0.08] select-none">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/[0.08] shrink-0">
        <div className="flex items-center gap-2.5 text-white">
          <div className="w-7 h-7 rounded-lg bg-white text-[#05060A] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          </div>
          <span className="text-base font-semibold tracking-tight whitespace-nowrap">EmbedFlow</span>
          <span className="text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/25">
            Admin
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

      {/* Navigation (Only Overview and Widget & Embed) */}
      <nav aria-label="Admin navigation" className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
        {ADMIN_NAV_ITEMS.map((item) => {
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

      {/* Admin Footer */}
      <div className="p-4 border-t border-white/[0.08] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-medium text-white truncate">{admin.name}</div>
            <div className="text-xs text-slate-400 truncate">{admin.email}</div>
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
