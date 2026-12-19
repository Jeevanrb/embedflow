import React, { useEffect, useState } from 'react';
import { api } from '../api';
import {
  getCachedConversations,
  getCachedMessages,
  setCachedConversations,
  setCachedMessages,
} from '../lib/tabCache';
import { RibbonWaveCanvas } from './RibbonWaveCanvas';
import { ScrollReveal } from './ScrollReveal';
import { TabStageHeader } from './TabStageHeader';
import type { ConversationMessage, ConversationSummary, WebsiteItem } from '../types';

interface ConversationsTabProps {
  website: WebsiteItem;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function decisionLabel(decision: string | null): { text: string; cls: string } {
  if (decision === 'block') return { text: 'Blocked', cls: 'text-rose-600 font-semibold' };
  if (decision === 'flag') return { text: 'Flagged', cls: 'text-amber-600 font-semibold' };
  return { text: 'Allowed', cls: 'text-emerald-600 font-medium' };
}

export function ConversationsTab({ website }: ConversationsTabProps) {
  const initialConversations = getCachedConversations(website.id) ?? [];
  const initialSelected = initialConversations[0]?.id ?? null;
  const initialMessages = initialSelected ? getCachedMessages(website.id, initialSelected) ?? [] : [];

  const [conversations, setConversations] = useState<ConversationSummary[]>(initialConversations);
  const [selectedId, setSelectedId] = useState<string | null>(initialSelected);
  const [messages, setMessages] = useState<ConversationMessage[]>(initialMessages);
  const [loadingList, setLoadingList] = useState(!getCachedConversations(website.id));
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const cached = getCachedConversations(website.id);
    if (cached) {
      setConversations(cached);
      setSelectedId((prev) => (prev && cached.some((c) => c.id === prev) ? prev : cached[0]?.id ?? null));
      setLoadingList(false);
    } else {
      setLoadingList(true);
      setSelectedId(null);
      setMessages([]);
    }
    setError(null);
    api
      .listConversations(website.id)
      .then((res) => {
        if (!active) return;
        setCachedConversations(website.id, res.conversations);
        setConversations(res.conversations);
        setSelectedId((prev) =>
          prev && res.conversations.some((c) => c.id === prev) ? prev : res.conversations[0]?.id ?? null,
        );
      })
      .catch((err) => {
        if (active && !cached) {
          setError(err instanceof Error ? err.message : 'Failed to load conversations.');
        }
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [website.id]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    let active = true;
    const cachedMsgs = getCachedMessages(website.id, selectedId);
    if (cachedMsgs) {
      setMessages(cachedMsgs);
      setLoadingMsgs(false);
    } else {
      setLoadingMsgs(true);
    }
    api
      .getConversationMessages(website.id, selectedId)
      .then((res) => {
        if (!active) return;
        setCachedMessages(website.id, selectedId, res.messages);
        setMessages(res.messages);
      })
      .catch((err) => {
        if (active && !cachedMsgs) {
          setError(err instanceof Error ? err.message : 'Failed to load messages.');
        }
      })
      .finally(() => {
        if (active) setLoadingMsgs(false);
      });
    return () => {
      active = false;
    };
  }, [website.id, selectedId]);

  const selectedConv = conversations.find((c) => c.id === selectedId) ?? null;

  return (
    <div>
      <TabStageHeader
        eyebrow={`Conversations · ${website.name}`}
        title="Inspect every live"
        highlight="visitor session."
      />
      <ScrollReveal>
        <div className="max-w-[1200px] mx-auto space-y-4 pb-8 -mt-44 relative z-30">
        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[540px]">
          <section className="lg:col-span-4 rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/60">
              <h2 className="text-base font-semibold text-slate-900">Visitor Sessions</h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {conversations.length} {conversations.length === 1 ? 'session' : 'sessions'}
              </p>
            </div>

            {loadingList ? (
              <div className="p-5 space-y-3">
                <div className="h-14 bg-slate-100 rounded-xl animate-pulse" />
                <div className="h-14 bg-slate-100 rounded-xl animate-pulse" />
              </div>
            ) : conversations.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No conversations recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
                {conversations.map((conv) => {
                  const isActive = conv.id === selectedId;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => setSelectedId(conv.id)}
                      className={`w-full text-left px-5 py-3.5 transition-colors ${
                        isActive ? 'bg-indigo-50/70 border-l-4 border-l-indigo-600' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-medium text-slate-900 truncate">{conv.sessionId}</span>
                        <span className="font-mono text-slate-500 tabular-nums shrink-0">
                          {formatDate(conv.lastMessageAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">
                        {conv.preview || 'No messages'}
                      </p>
                      <div className="mt-2 text-[11px] text-slate-500 flex items-center gap-2 tabular-nums">
                        <span>{conv.messageCount} msgs</span>
                        {conv.blockedCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-rose-600 font-semibold">{conv.blockedCount} blocked</span>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="lg:col-span-8 rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {selectedConv ? `Session ${selectedConv.sessionId}` : 'Conversation Transcript'}
                </h2>
                {selectedConv && (
                  <p className="text-xs text-slate-500 mt-0.5 font-mono">
                    Started {formatDate(selectedConv.startedAt)}
                  </p>
                )}
              </div>
            </div>

            <div className="flex-1 p-6 overflow-y-auto space-y-4 bg-slate-50/70">
              {loadingMsgs ? (
                <div className="space-y-3">
                  <div className="h-16 bg-white rounded-xl border border-slate-200 animate-pulse" />
                  <div className="h-20 bg-white rounded-xl border border-slate-200 animate-pulse" />
                </div>
              ) : messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-slate-500">
                  Select a session to view messages.
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const dec = decisionLabel(msg.securityDecision);
                  return (
                    <div
                      key={msg.id}
                      className={`rounded-2xl border p-4 ${
                        isUser
                          ? 'bg-white border-slate-200 ml-0 mr-8'
                          : msg.securityDecision === 'block'
                            ? 'bg-rose-50 border-rose-200 ml-8 mr-0'
                            : 'bg-slate-900 text-white border-slate-800 ml-8 mr-0'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
                        <span className={`font-semibold ${isUser || msg.securityDecision === 'block' ? 'text-slate-900' : 'text-slate-200'}`}>
                          {isUser ? 'Website Visitor' : 'EmbedFlow Assistant'}
                        </span>
                        <div className={`flex items-center gap-2 font-mono tabular-nums ${isUser || msg.securityDecision === 'block' ? 'text-slate-500' : 'text-slate-400'}`}>
                          {msg.securityDecision && (
                            <span className={isUser || msg.securityDecision === 'block' ? dec.cls : 'text-slate-200'}>
                              {dec.text}
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{formatDate(msg.createdAt)}</span>
                        </div>
                      </div>
                      <p
                        className={`text-sm whitespace-pre-wrap leading-relaxed ${
                          isUser
                            ? 'text-slate-800'
                            : msg.securityDecision === 'block'
                              ? 'text-rose-900'
                              : 'text-slate-100'
                        }`}
                      >
                        {msg.content}
                      </p>
                      {!isUser && msg.sources.length > 0 && (
                        <div className="mt-2.5 pt-2 border-t border-slate-700/60 text-xs text-slate-400">
                          Sources: {msg.sources.join(', ')}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
        </div>
      </ScrollReveal>
      <div className="h-32 w-full mt-4 -mx-4 lg:-mx-8">
        <RibbonWaveCanvas />
      </div>
    </div>
  );
}
