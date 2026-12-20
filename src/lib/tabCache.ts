import type { ChatbotConfig, ConversationMessage, ConversationSummary, KnowledgeDoc } from '../types';

const configCache = new Map<string, ChatbotConfig>();
const knowledgeCache = new Map<string, KnowledgeDoc[]>();
const conversationsCache = new Map<string, ConversationSummary[]>();
const messagesCache = new Map<string, ConversationMessage[]>();

export function getCachedConfig(websiteId: string): ChatbotConfig | undefined {
  return configCache.get(websiteId);
}

export function setCachedConfig(websiteId: string, config: ChatbotConfig): void {
  configCache.set(websiteId, config);
}

export function getCachedKnowledge(websiteId: string): KnowledgeDoc[] | undefined {
  return knowledgeCache.get(websiteId);
}

export function setCachedKnowledge(websiteId: string, docs: KnowledgeDoc[]): void {
  knowledgeCache.set(websiteId, docs);
}

export function getCachedConversations(websiteId: string): ConversationSummary[] | undefined {
  return conversationsCache.get(websiteId);
}

export function setCachedConversations(websiteId: string, conversations: ConversationSummary[]): void {
  conversationsCache.set(websiteId, conversations);
}

export function getCachedMessages(websiteId: string, conversationId: string): ConversationMessage[] | undefined {
  return messagesCache.get(`${websiteId}:${conversationId}`);
}

export function setCachedMessages(
  websiteId: string,
  conversationId: string,
  messages: ConversationMessage[],
): void {
  messagesCache.set(`${websiteId}:${conversationId}`, messages);
}

export function clearTabCache(): void {
  configCache.clear();
  knowledgeCache.clear();
  conversationsCache.clear();
  messagesCache.clear();
}
