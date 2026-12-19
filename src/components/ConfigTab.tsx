import React, { useEffect, useState } from 'react';
import { Check, Save } from 'lucide-react';
import { api } from '../api';
import { BOT_AVATARS, DEFAULT_BOT_AVATAR, getBotAvatar, type BotAvatarId } from '../lib/botAvatars';
import { getCachedConfig, setCachedConfig } from '../lib/tabCache';
import { RibbonWaveCanvas } from './RibbonWaveCanvas';
import { ScrollReveal } from './ScrollReveal';
import { TabStageHeader } from './TabStageHeader';
import type { ChatbotConfig, WebsiteItem } from '../types';

interface ConfigTabProps {
  website: WebsiteItem;
  onSaved: () => void;
}

export function ConfigTab({ website, onSaved }: ConfigTabProps) {
  const initialCached = getCachedConfig(website.id) ?? null;
  const [config, setConfig] = useState<ChatbotConfig | null>(initialCached);
  const [loading, setLoading] = useState(!initialCached);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [botName, setBotName] = useState(initialCached?.botName ?? '');
  const [welcomeMessage, setWelcomeMessage] = useState(initialCached?.welcomeMessage ?? '');
  const [brandColor, setBrandColor] = useState(initialCached?.brandColor ?? '#2563EB');
  const [avatarId, setAvatarId] = useState<BotAvatarId>(getBotAvatar(initialCached?.avatarId).id);
  const [systemInstructions, setSystemInstructions] = useState(initialCached?.systemInstructions ?? '');

  const hydrate = (cfg: ChatbotConfig) => {
    setCachedConfig(website.id, cfg);
    setConfig(cfg);
    setBotName(cfg.botName);
    setWelcomeMessage(cfg.welcomeMessage);
    setBrandColor(cfg.brandColor);
    setAvatarId(getBotAvatar(cfg.avatarId).id);
    setSystemInstructions(cfg.systemInstructions);
  };

  useEffect(() => {
    let active = true;
    const cached = getCachedConfig(website.id);
    if (cached) {
      hydrate(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    setSuccess(null);
    api
      .getConfig(website.id)
      .then((res) => {
        if (active) hydrate(res.config);
      })
      .catch((err) => {
        if (active && !cached) {
          setError(err instanceof Error ? err.message : 'Failed to load configuration.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [website.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const res = await api.updateConfig(website.id, {
        botName,
        welcomeMessage,
        brandColor,
        avatarId,
        systemInstructions,
      });
      hydrate(res.config);
      setSuccess('Details submitted successfully.');
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit details.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !config) {
    return <div className="max-w-2xl mx-auto h-80 bg-white border border-slate-200 rounded-2xl animate-pulse" />;
  }

  return (
    <div>
      <TabStageHeader
        eyebrow={`Chatbot Config · ${website.name}`}
        title="Customize identity and"
        highlight="brand voice."
      />
      <ScrollReveal>
        <form onSubmit={handleSubmit} className="max-w-2xl mx-auto space-y-6 pb-8 -mt-44 relative z-30">
        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}
        {success && (
          <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {success}
          </div>
        )}

        <section className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm space-y-5">
          <h2 className="text-base font-semibold text-slate-900">Assistant Identity &amp; Branding</h2>

          <div>
            <label htmlFor="cfg-bot-name" className="block text-xs font-medium text-slate-700 mb-1.5">
              Bot Name
            </label>
            <input
              id="cfg-bot-name"
              type="text"
              required
              value={botName}
              onChange={(e) => setBotName(e.target.value)}
              placeholder="Assistant name"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label htmlFor="cfg-welcome" className="block text-xs font-medium text-slate-700 mb-1.5">
              Welcome Message
            </label>
            <textarea
              id="cfg-welcome"
              required
              rows={3}
              value={welcomeMessage}
              onChange={(e) => setWelcomeMessage(e.target.value)}
              placeholder="Greeting shown when visitors open the chat"
              className="w-full p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="min-w-0 max-w-xs">
            <label htmlFor="cfg-brand-color" className="block text-xs font-medium text-slate-700 mb-1.5">
              Widget Brand Color
            </label>
            <div className="flex items-center gap-2.5 min-w-0">
              <input
                id="cfg-brand-color-picker"
                type="color"
                aria-label="Pick widget brand color"
                value={brandColor}
                onChange={(e) => setBrandColor(e.target.value)}
                className="h-11 w-12 shrink-0 rounded-xl border border-slate-200 p-1 bg-white cursor-pointer"
              />
              <input
                id="cfg-brand-color"
                type="text"
                value={brandColor}
                onChange={(e) => setBrandColor(e.target.value)}
                pattern="^#[0-9a-fA-F]{6}$"
                className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cfg-system-instructions" className="block text-xs font-medium text-slate-700 mb-1.5">
              System Instructions
            </label>
            <textarea
              id="cfg-system-instructions"
              rows={4}
              value={systemInstructions}
              onChange={(e) => setSystemInstructions(e.target.value)}
              placeholder="Tone, response style, and escalation contact"
              className="w-full p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </section>

        {/* 3D Chatbot Avatar Selector */}
        <section className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">3D Chatbot Avatar</h2>
              <p className="mt-1 text-xs text-slate-500">
                Choose the 3D avatar displayed on your embedded website launcher and chat header.
              </p>
            </div>
            {/* Live floating preview pill */}
            <div
              className="inline-flex items-center gap-2.5 pl-2 pr-4 py-1.5 rounded-full text-white shadow-md shrink-0 self-start sm:self-auto"
              style={{ backgroundColor: /^#[0-9a-fA-F]{6}$/.test(brandColor) ? brandColor : '#2563EB' }}
            >
              <span
                className="w-9 h-9 rounded-full bg-white/20 p-1 inline-flex items-center justify-center avatar-float"
                aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: getBotAvatar(avatarId).svg }}
              />
              <span className="text-xs font-semibold truncate max-w-[140px]">
                {botName.trim() || `${website.name} Assistant`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Select 3D chatbot avatar">
            {BOT_AVATARS.map((avatar) => {
              const selected = avatarId === avatar.id;
              return (
                <button
                  key={avatar.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setAvatarId(avatar.id)}
                  className={`group relative rounded-2xl border p-4 text-left transition-all duration-200 flex flex-col items-center text-center ${
                    selected
                      ? 'border-indigo-500 bg-indigo-50/60 ring-2 ring-indigo-500/25 shadow-sm'
                      : 'border-slate-200 bg-slate-50/60 hover:bg-white hover:border-slate-300 hover:-translate-y-0.5 hover:shadow-sm'
                  }`}
                >
                  {selected && (
                    <span className="absolute top-2.5 right-2.5 w-5 h-5 rounded-full bg-indigo-600 text-white inline-flex items-center justify-center shadow-sm">
                      <Check className="w-3 h-3" aria-hidden="true" />
                    </span>
                  )}
                  <div
                    className={`w-16 h-16 rounded-2xl flex items-center justify-center p-1.5 transition-transform duration-300 group-hover:scale-110 ${
                      selected ? 'avatar-float' : ''
                    }`}
                    style={{
                      filter: `drop-shadow(0 10px 14px ${avatar.accent}35)`,
                    }}
                    aria-hidden="true"
                    dangerouslySetInnerHTML={{ __html: avatar.svg }}
                  />
                  <span className="mt-2.5 text-sm font-semibold text-slate-900">{avatar.name}</span>
                  <span className="text-[11px] text-slate-500">{avatar.tagline}</span>
                </button>
              );
            })}
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="prism-btn h-11 px-6 rounded-xl text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            {saving ? 'Submitting...' : 'Submit Details'}
          </button>
        </div>
      </form>
    </ScrollReveal>
      <div className="h-32 w-full mt-4 -mx-4 lg:-mx-8">
        <RibbonWaveCanvas />
      </div>
    </div>
  );
}
