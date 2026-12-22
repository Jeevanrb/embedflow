export type AIProvider = 'knowledge_only';
export type SecurityStrictness = 'relaxed' | 'balanced' | 'strict';
export type SecurityDecision = 'allow' | 'flag' | 'block';

export type PortalMode = 'client' | 'admin';

export type DashboardTab =
  | 'overview'
  | 'websites'
  | 'knowledge'
  | 'config'
  | 'conversations';

export type AdminTab = 'overview' | 'widget';

export interface OwnerProfile {
  id: string;
  email: string;
  name: string;
  contactDetails?: string | null;
  createdAt: string;
}

export interface AdminProfile {
  id: string;
  email: string;
  name: string;
}

export interface AdminThreatEvent {
  id: string;
  websiteId: string;
  websiteName: string;
  clientEmail: string;
  promptText: string;
  decision: SecurityDecision;
  riskScore: number;
  mlLabel: string;
  reasons: string[];
  outputRedacted: boolean;
  createdAt: string;
}

export interface AdminClientRecord {
  website: {
    id: string;
    name: string;
    url: string;
    widgetId: string;
    accessPermissionGranted: boolean;
    permissionGrantedAt: string | null;
    serviceStatus?: 'active' | 'paused';
    createdAt: string;
  };
  owner: {
    id: string;
    name: string;
    email: string;
    contactDetails: string | null;
    createdAt: string;
  };
  config: {
    botName: string;
    welcomeMessage: string;
    brandColor: string;
    avatarId?: string;
    customAvatarUrl?: string | null;
    fallbackReply?: string | null;
    aiProvider: string;
    model: string;
    securityStrictness: SecurityStrictness;
    flagThreshold: number;
    blockThreshold: number;
    systemInstructions: string;
    updatedAt: string;
  } | null;
  knowledge: {
    totalDocuments: number;
    totalChunks: number;
    manualCount: number;
    fileCount: number;
    crawlCount: number;
    documents: {
      id: string;
      title: string;
      sourceType: string;
      sourceRef: string;
      chunkCount: number;
      createdAt: string;
    }[];
  };
  security: {
    totalInspected: number;
    allowedCount: number;
    flaggedCount: number;
    blockedCount: number;
    threats: AdminThreatEvent[];
  };
  conversationCount: number;
}

export interface AdminRegisteredAccount {
  id: string;
  name: string;
  email: string;
  contactDetails: string | null;
  status: 'no_website' | 'awaiting_verification';
  createdAt: string;
  source: 'owner' | 'supabase_profile';
}

export interface AdminOverviewResponse {
  totals: {
    totalClients: number;
    totalWebsites: number;
    totalKnowledgeDocuments: number;
    totalThreats: number;
  };
  clients: AdminClientRecord[];
  registeredAccounts?: AdminRegisteredAccount[];
  recentThreats: AdminThreatEvent[];
}

export interface WebsiteItem {
  id: string;
  name: string;
  url: string;
  widgetId: string;
  ownerApiKeyPrefix: string;
  allowedOrigins: string[];
  accessPermissionGranted?: boolean;
  permissionGrantedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatbotConfig {
  websiteId: string;
  botName: string;
  welcomeMessage: string;
  brandColor: string;
  avatarId?: string;
  customAvatarUrl?: string | null;
  fallbackReply?: string | null;
  aiProvider: AIProvider;
  model: string;
  hasApiKey: boolean;
  apiKeyHint: string | null;
  temperature: number;
  securityStrictness: SecurityStrictness;
  flagThreshold: number;
  blockThreshold: number;
  systemInstructions: string;
  allowedOrigins: string[];
  updatedAt: string;
}

export interface KnowledgeDoc {
  id: string;
  title: string;
  sourceType: 'manual' | 'file' | 'crawl';
  sourceRef: string;
  preview: string;
  chunkCount: number;
  charCount: number;
  createdAt: string;
}

export interface RetrievedSearchChunk {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  content: string;
  score: number;
  semanticScore: number;
  lexicalScore: number;
  strippedInjectionLines: number;
}

export interface ConversationSummary {
  id: string;
  sessionId: string;
  visitorOrigin: string;
  startedAt: string;
  lastMessageAt: string;
  messageCount: number;
  maxRisk: number;
  blockedCount: number;
  flaggedCount: number;
  preview: string;
}

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  securityDecision: SecurityDecision | null;
  riskScore: number | null;
  sources: string[];
  createdAt: string;
}

export interface MatchedRule {
  id: string;
  category: string;
  weight: number;
  reason: string;
}

export interface SecurityEventItem {
  id: string;
  conversationId: string | null;
  promptText: string;
  normalizedPrompt: string;
  decision: SecurityDecision;
  riskScore: number;
  ruleScore: number;
  semanticScore: number;
  mlScore: number;
  matchedRules: MatchedRule[];
  matchedPattern: string | null;
  mlLabel: string;
  reasons: string[];
  outputRedacted: boolean;
  visitorOrigin: string | null;
  createdAt: string;
}

export interface ModelMetrics {
  algorithm: string;
  datasetSize: number;
  trainSize: number;
  validationSize: number;
  epochs: number;
  learningRate: number;
  l2Regularization: number;
  validationAccuracy: number;
  validationPrecision: number;
  validationRecall: number;
  validationF1: number;
  trainedAt: string;
}

export interface OverviewResponse {
  metrics: {
    totalConversations: number;
    totalMessages: number;
    allowedPrompts: number;
    flaggedPrompts: number;
    blockedPrompts: number;
    knowledgeDocuments: number;
    knowledgeChunks: number;
  };
  trend: {
    label: string;
    allowed: number;
    flagged: number;
    blocked: number;
    avgRisk: number;
  }[];
  recentSecurityEvents: SecurityEventItem[];
  modelMetrics: ModelMetrics;
}

export interface SandboxEvaluation {
  normalizedPrompt: string;
  decision: SecurityDecision;
  riskScore: number;
  ruleScore: number;
  semanticScore: number;
  mlScore: number;
  matchedRules: MatchedRule[];
  matchedPattern: string | null;
  matchedPatternSimilarity: number;
  mlClassification: {
    maliciousProbability: number;
    score: number;
    predictedLabel: string;
    categoryProbabilities: Record<string, number>;
  };
  reasons: string[];
  thresholds: {
    flag: number;
    block: number;
  };
}
