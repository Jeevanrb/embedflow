import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api } from '../api';
import { RibbonWaveCanvas } from './RibbonWaveCanvas';
import { ScrollReveal } from './ScrollReveal';
import { TabStageHeader } from './TabStageHeader';
import type { ChatbotConfig, WebsiteItem } from '../types';

interface ConfigTabProps {
  website: WebsiteItem;
  onSaved: () => void;
}

export function ConfigTab({ website, onSaved }: ConfigTabProps) {
  const [config, setConfig] = useState<ChatbotConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [botName, setBotName] = useState('');
  const [welcomeMessage, setWelcomeMessage] = useState('');
  const [brandColor, setBrandColor] = useState('#2563EB');
  const [systemInstructions, setSystemInstructions] = useState('');

  const hydrate = (cfg: ChatbotConfig) => {
    setConfig(cfg);
    setBotName(cfg.botName);
    setWelcomeMessage(cfg.welcomeMessage);
    setBrandColor(cfg.brandColor);
    setSystemInstructions(cfg.systemInstructions);
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setSuccess(null);
    api
      .getConfig(website.id)
      .then((res) => {
        if (active) hydrate(res.config);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load configuration.');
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
