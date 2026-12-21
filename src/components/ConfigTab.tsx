import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, ImagePlus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { api } from '../api';
import { BOT_AVATARS, DEFAULT_BOT_AVATAR, getBotAvatar, type BotAvatarId } from '../lib/botAvatars';
import { getCachedConfig, setCachedConfig } from '../lib/tabCache';
import { RibbonWaveCanvas } from './RibbonWaveCanvas';
import { ScrollReveal } from './ScrollReveal';
import { TabStageHeader } from './TabStageHeader';
import type { ChatbotConfig, WebsiteItem } from '../types';

interface ConfigTabProps {
  website: WebsiteItem;
  ownerEmail: string;
  onSaved: () => void;
  onGoToConversations?: () => void;
}

export function ConfigTab({ website, ownerEmail, onSaved, onGoToConversations }: ConfigTabProps) {
  const initialCached = getCachedConfig(website.id) ?? null;
  const [config, setConfig] = useState<ChatbotConfig | null>(initialCached);
  const [loading, setLoading] = useState(!initialCached);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const successBannerRef = useRef<HTMLDivElement | null>(null);

  const [botName, setBotName] = useState(initialCached?.botName ?? '');
  const [welcomeMessage, setWelcomeMessage] = useState(initialCached?.welcomeMessage ?? '');
  const [brandColor, setBrandColor] = useState(initialCached?.brandColor ?? '#2563EB');
  const [avatarId, setAvatarId] = useState<BotAvatarId>(getBotAvatar(initialCached?.avatarId).id);
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string | null>(initialCached?.customAvatarUrl ?? null);
  const [uploadedLogoMeta, setUploadedLogoMeta] = useState<{ name: string; sizeLabel: string } | null>(null);
  const [fallbackReply, setFallbackReply] = useState(initialCached?.fallbackReply ?? '');
  const [systemInstructions, setSystemInstructions] = useState(initialCached?.systemInstructions ?? '');

  const hydrate = (cfg: ChatbotConfig) => {
    setCachedConfig(website.id, cfg);
    setConfig(cfg);
    setBotName(cfg.botName);
    setWelcomeMessage(cfg.welcomeMessage);
    setBrandColor(cfg.brandColor);
    setAvatarId(getBotAvatar(cfg.avatarId).id);
    setCustomAvatarUrl(cfg.customAvatarUrl ?? null);
    setFallbackReply(cfg.fallbackReply ?? '');
    setSystemInstructions(cfg.systemInstructions);
  };

  const loadConfig = useCallback(async (isActiveRef?: { current: boolean }) => {
    const cached = getCachedConfig(website.id);
    if (cached) {
      hydrate(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await api.getConfig(website.id);
      if (!isActiveRef || isActiveRef.current) hydrate(res.config);
    } catch (err) {
      if ((!isActiveRef || isActiveRef.current) && !cached) {
        setError(err instanceof Error ? err.message : 'Failed to load configuration.');
      }
    } finally {
      if (!isActiveRef || isActiveRef.current) setLoading(false);
    }
  }, [website.id]);

  useEffect(() => {
    const isActiveRef = { current: true };
    setSuccess(null);
    setSubmitted(false);
    setDirty(false);
    void loadConfig(isActiveRef);
    return () => {
      isActiveRef.current = false;
    };
  }, [loadConfig]);

  const markDirty = () => {
    setDirty(true);
    setSubmitted(false);
    setSuccess(null);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please upload a valid image file (PNG, JPG, WebP, SVG, GIF).');
      return;
    }
    const MAX_LOGO_BYTES = 10 * 1024 * 1024; // 10 MB max
    if (file.size > MAX_LOGO_BYTES) {
      setError(`Image file is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Maximum allowed size is 10 MB.`);
      return;
    }
    const sizeLabel =
      file.size >= 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
        : `${Math.max(1, Math.round(file.size / 1024))} KB`;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (result) {
        setCustomAvatarUrl(result);
        setUploadedLogoMeta({ name: file.name, sizeLabel });
        setError(null);
        markDirty();
      }
    };
    reader.onerror = () => {
      setError('Could not read the selected image file. Please try another image.');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || (submitted && !dirty)) return;
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const res = await api.updateConfig(website.id, {
        botName,
        welcomeMessage,
        brandColor,
        avatarId,
        customAvatarUrl,
        fallbackReply: fallbackReply.trim() || null,
        systemInstructions,
      });
      hydrate(res.config);
      setSubmitted(true);
      setDirty(false);
      setSuccess(`Details submitted successfully! The admin will contact you through ${ownerEmail} shortly.`);
      window.setTimeout(() => {
        if (successBannerRef.current) {
          successBannerRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }, 60);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit details.');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !config) {
    return (
      <div>
        <TabStageHeader
          eyebrow={`Chatbot Config · ${website.name}`}
          title="Customize identity and"
          highlight="brand voice."
        />
        <div className="max-w-2xl mx-auto -mt-44 relative z-30 pb-12">
          <div className="rounded-2xl bg-white border border-slate-200 p-10 shadow-sm flex flex-col items-center justify-center gap-3 text-center">
            <RefreshCw className="w-6 h-6 text-indigo-500 animate-spin" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-700">Loading chatbot configuration...</p>
            <p className="text-xs text-slate-500">Fetching your bot identity, colors, and avatar settings.</p>
          </div>
        </div>
      </div>
    );
  }

  if (!config) {
    return (
      <div>
        <TabStageHeader
          eyebrow={`Chatbot Config · ${website.name}`}
          title="Customize identity and"
          highlight="brand voice."
        />
        <div className="max-w-2xl mx-auto -mt-44 relative z-30 pb-12">
          <div role="alert" className="rounded-2xl bg-white border border-rose-200 p-8 shadow-sm text-center space-y-4">
            <p className="text-sm font-semibold text-rose-700">
              {error || 'Unable to load chatbot configuration right now.'}
            </p>
            <button
              type="button"
              onClick={() => void loadConfig()}
              className="prism-btn h-10 px-5 rounded-xl text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Retry Loading
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isSubmitDisabled = saving || (submitted && !dirty);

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
            <div
              ref={successBannerRef}
              role="status"
              className="scroll-mt-28 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm text-emerald-800 flex items-start gap-2.5 shadow-sm"
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{success}</span>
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
                onChange={(e) => {
                  setBotName(e.target.value);
                  markDirty();
                }}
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
                onChange={(e) => {
                  setWelcomeMessage(e.target.value);
                  markDirty();
                }}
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
                  onChange={(e) => {
                    setBrandColor(e.target.value);
                    markDirty();
                  }}
                  className="h-11 w-12 shrink-0 rounded-xl border border-slate-200 p-1 bg-white cursor-pointer"
                />
                <input
                  id="cfg-brand-color"
                  type="text"
                  value={brandColor}
                  onChange={(e) => {
                    setBrandColor(e.target.value);
                    markDirty();
                  }}
                  pattern="^#[0-9a-fA-F]{6}$"
                  className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cfg-fallback-reply" className="block text-xs font-medium text-slate-700 mb-1.5">
                Default Reply for Unrelated / Unknown Questions
              </label>
              <textarea
                id="cfg-fallback-reply"
                rows={3}
                value={fallbackReply}
                onChange={(e) => {
                  setFallbackReply(e.target.value);
                  markDirty();
                }}
                placeholder="e.g. I'm sorry, I can only help with questions about our products and services. Please reach out to support@yourcompany.com for anything else!"
                className="w-full p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label htmlFor="cfg-system-instructions" className="block text-xs font-medium text-slate-700 mb-1.5">
                System Instructions
              </label>
              <textarea
                id="cfg-system-instructions"
                rows={3}
                value={systemInstructions}
                onChange={(e) => {
                  setSystemInstructions(e.target.value);
                  markDirty();
                }}
                placeholder="Tone, response style, and escalation contact"
                className="w-full p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </section>

          {/* 3D Chatbot Avatar & Custom Logo Upload */}
          <section className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">3D Chatbot Avatar &amp; Custom Logo</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Choose a 3D avatar or import your own logo image for the embedded widget.
                </p>
              </div>
              <div
                className="inline-flex items-center gap-2.5 pl-2 pr-4 py-1.5 rounded-full text-white shadow-md shrink-0 self-start sm:self-auto"
                style={{ backgroundColor: /^#[0-9a-fA-F]{6}$/.test(brandColor) ? brandColor : '#2563EB' }}
              >
                {customAvatarUrl ? (
                  <img
                    src={customAvatarUrl}
                    alt="Uploaded bot logo preview"
                    className="w-9 h-9 rounded-full object-cover bg-white/20 p-0.5 avatar-float"
                  />
                ) : (
                  <span
                    className="w-9 h-9 rounded-full bg-white/20 p-1 inline-flex items-center justify-center avatar-float"
                    aria-hidden="true"
                    dangerouslySetInnerHTML={{ __html: getBotAvatar(avatarId).svg }}
                  />
                )}
                <span className="text-xs font-semibold truncate max-w-[140px]">
                  {botName.trim() || `${website.name} Assistant`}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Select 3D chatbot avatar">
              {BOT_AVATARS.map((avatar) => {
                const selected = !customAvatarUrl && avatarId === avatar.id;
                return (
                  <button
                    key={avatar.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      setCustomAvatarUrl(null);
                      setAvatarId(avatar.id);
                      markDirty();
                    }}
                    className={`group relative rounded-2xl border p-4 text-left transition-all duration-200 flex flex-col items-center text-center cursor-pointer ${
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

            {/* Custom Logo Image Import */}
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-slate-900">Or Import Custom Bot Logo (Any Image Format)</div>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Quality depends on the quality of the image uploaded. Max 10 MB.
                    {uploadedLogoMeta && customAvatarUrl ? ` · ${uploadedLogoMeta.name} (${uploadedLogoMeta.sizeLabel})` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <label className="h-9 px-3.5 rounded-xl bg-white hover:bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-sm">
                    <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{customAvatarUrl ? 'Change Logo' : 'Upload Logo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="sr-only"
                    />
                  </label>
                  {customAvatarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomAvatarUrl(null);
                        setUploadedLogoMeta(null);
                        markDirty();
                      }}
                      className="h-9 px-3 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-600 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  )}
                </div>
              </div>

              {customAvatarUrl && (
                <div className="pt-4 border-t border-indigo-200/70">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
                      Uploaded Logo Live Preview
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-emerald-700">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                      Active on widget
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Original Full Logo */}
                    <div className="rounded-xl bg-white border border-slate-200 p-3 flex flex-col items-center justify-center gap-2 text-center">
                      <div
                        className="w-20 h-20 rounded-xl border border-slate-200 flex items-center justify-center overflow-hidden p-1"
                        style={{
                          backgroundImage:
                            'linear-gradient(45deg, #f1f5f9 25%, transparent 25%), linear-gradient(-45deg, #f1f5f9 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f1f5f9 75%), linear-gradient(-45deg, transparent 75%, #f1f5f9 75%)',
                          backgroundSize: '12px 12px',
                          backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
                        }}
                      >
                        <img
                          src={customAvatarUrl}
                          alt="Uploaded custom chatbot logo full preview"
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <span className="text-[11px] font-medium text-slate-600">Original Logo</span>
                    </div>

                    {/* Floating Launcher Bubble Preview */}
                    <div className="rounded-xl bg-white border border-slate-200 p-3 flex flex-col items-center justify-center gap-2 text-center">
                      <div
                        className="w-14 h-14 rounded-full p-1 shadow-lg flex items-center justify-center ring-4 ring-slate-100"
                        style={{ backgroundColor: /^#[0-9a-fA-F]{6}$/.test(brandColor) ? brandColor : '#2563EB' }}
                      >
                        <img
                          src={customAvatarUrl}
                          alt="Launcher bubble logo preview"
                          className="w-full h-full rounded-full object-cover bg-white"
                        />
                      </div>
                      <span className="text-[11px] font-medium text-slate-600">Launcher Bubble</span>
                    </div>

                    {/* Chat Header Preview */}
                    <div className="rounded-xl bg-white border border-slate-200 p-3 flex flex-col justify-center gap-2">
                      <div
                        className="rounded-xl px-3 py-2 flex items-center gap-2 text-white shadow-sm"
                        style={{ backgroundColor: /^#[0-9a-fA-F]{6}$/.test(brandColor) ? brandColor : '#2563EB' }}
                      >
                        <img
                          src={customAvatarUrl}
                          alt="Chat header logo preview"
                          className="w-8 h-8 rounded-full object-cover bg-white shrink-0 border border-white/40"
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold truncate">
                            {botName.trim() || `${website.name} Assistant`}
                          </div>
                          <div className="text-[9px] text-white/80 truncate">Online · Ready to help</div>
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-slate-600 text-center">Chat Header</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSubmitDisabled}
              className={`prism-btn h-11 px-6 rounded-xl text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap transition-opacity ${
                isSubmitDisabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
              }`}
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              {saving ? 'Submitting...' : submitted && !dirty ? 'Details Submitted' : 'Submit Details'}
            </button>
          </div>

          {submitted && onGoToConversations && (
            <div className="rounded-2xl bg-gradient-to-r from-indigo-50 via-white to-amber-50/70 border border-indigo-200/80 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Ready for Monitoring</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Next step: monitor live visitor sessions in Conversations.
                </p>
              </div>
              <button
                type="button"
                onClick={onGoToConversations}
                className="prism-btn h-10 px-5 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                View Conversations
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </form>
      </ScrollReveal>
      <div className="h-32 w-full mt-4 -mx-4 lg:-mx-8">
        <RibbonWaveCanvas />
      </div>
    </div>
  );
}
