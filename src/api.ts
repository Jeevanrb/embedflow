import type {
  AdminOverviewResponse,
  AdminProfile,
  ChatbotConfig,
  ConversationMessage,
  ConversationSummary,
  KnowledgeDoc,
  ModelMetrics,
  OverviewResponse,
  OwnerProfile,
  RetrievedSearchChunk,
  SandboxEvaluation,
  SecurityEventItem,
  WebsiteItem,
} from './types';

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').trim().replace(/\/$/, '');

// Keep session token strictly in memory (never localStorage or sessionStorage)
let inMemoryToken: string | null = null;
const inFlightGets = new Map<string, Promise<unknown>>();
const REQUEST_TIMEOUT_MS = 20000;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
  if (!token) inFlightGets.clear();
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || 'GET').toUpperCase();
  const targetUrl = /^https?:\/\//i.test(url) ? url : `${API_BASE}${url}`;
  const dedupeKey = method === 'GET' ? `${inMemoryToken ? 'auth' : 'anon'}:${targetUrl}` : null;

  if (dedupeKey && inFlightGets.has(dedupeKey)) {
    return inFlightGets.get(dedupeKey) as Promise<T>;
  }

  const execute = async (): Promise<T> => {
    const headers = new Headers(init.headers);
    if (inMemoryToken) {
      headers.set('Authorization', `Bearer ${inMemoryToken}`);
    }
    if (!(init.body instanceof FormData) && !headers.has('Content-Type') && init.body) {
      headers.set('Content-Type', 'application/json');
    }

    const timeoutMs = method === 'GET' ? REQUEST_TIMEOUT_MS : 60000;
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(targetUrl, {
        ...init,
        headers,
        signal: init.signal ?? controller.signal,
      });

      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : `Request failed (${res.status})`);
      }
      return data as T;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('Request timed out. Please check your connection and try again.');
      }
      throw err;
    } finally {
      globalThis.clearTimeout(timer);
    }
  };

  const promise = execute();
  if (dedupeKey) {
    inFlightGets.set(dedupeKey, promise);
    promise.finally(() => inFlightGets.delete(dedupeKey)).catch(() => {});
  }
  return promise;
}

export const api = {
  // Auth
  requestOtp(payload: { name: string; email: string; contactDetails?: string; password: string }) {
    return apiFetch<{ sent: boolean; email: string; provider: 'smtp' | 'resend'; expiresInSeconds: number }>(
      '/api/auth/request-otp',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },
  resendOtp(payload: { email: string }) {
    return apiFetch<{ sent: boolean; email: string; provider: 'smtp' | 'resend'; expiresInSeconds: number }>(
      '/api/auth/resend-otp',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },
  verifyOtp(payload: { email: string; code: string }) {
    return apiFetch<{ token: string; owner: OwnerProfile; managedGeminiAvailable: boolean }>('/api/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  forgotPassword(payload: { email: string }) {
    return apiFetch<{ sent: boolean }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  resetPassword(payload: { email: string; code: string; newPassword: string }) {
    return apiFetch<{ updated: boolean }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  register(payload: { name: string; email: string; contactDetails?: string; password: string }) {
    return apiFetch<{ token: string; owner: OwnerProfile; managedGeminiAvailable: boolean }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  // Admin
  adminLogin(payload: { email: string; password: string }) {
    return apiFetch<{ token: string; admin: AdminProfile }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getAdminOverview() {
    return apiFetch<AdminOverviewResponse>('/api/admin/overview');
  },
  sendAdminEmbedEmail(
    websiteId: string,
    payload: { recipientEmail?: string; subject?: string; message?: string; embedSnippet?: string; origin?: string },
  ) {
    return apiFetch<{
      sent: boolean;
      id?: string;
      provider?: string;
      providerId?: string | null;
      recipientEmail: string;
      subject: string;
      embedSnippet: string;
      sentAt: string;
    }>(`/api/admin/websites/${websiteId}/send-embed-email`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  setAdminClientServiceStatus(websiteId: string, serviceStatus: 'active' | 'paused') {
    return apiFetch<{ ok: boolean; websiteId: string; serviceStatus: 'active' | 'paused' }>(
      `/api/admin/websites/${websiteId}/service`,
      {
        method: 'PATCH',
        body: JSON.stringify({ serviceStatus }),
      },
    );
  },
  deleteAdminClient(websiteId: string) {
    return apiFetch<{ deleted: boolean; websiteId: string }>(`/api/admin/websites/${websiteId}`, {
      method: 'DELETE',
    });
  },
  login(payload: { email: string; password: string }) {
    return apiFetch<{ token: string; owner: OwnerProfile; managedGeminiAvailable: boolean }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  loginDemo() {
    return apiFetch<{ token: string; owner: OwnerProfile; managedGeminiAvailable: boolean }>('/api/auth/demo', {
      method: 'POST',
    });
  },
  exchangeSupabaseSession(payload: { accessToken: string; contactDetails?: string }) {
    return apiFetch<{ token: string; owner: OwnerProfile; managedGeminiAvailable: boolean }>(
      '/api/auth/supabase-exchange',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  // Websites
  listWebsites() {
    return apiFetch<{ websites: WebsiteItem[] }>('/api/websites');
  },
  createWebsite(payload: { name: string; url: string; allowedOrigins?: string[]; accessPermissionGranted?: boolean }) {
    return apiFetch<{ website: WebsiteItem; ownerApiKey: string }>('/api/websites', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateWebsite(websiteId: string, payload: { name?: string; url?: string; allowedOrigins?: string[] }) {
    return apiFetch<{ website: WebsiteItem }>(`/api/websites/${websiteId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  rotateWebsiteKey(websiteId: string) {
    return apiFetch<{ website: WebsiteItem; ownerApiKey: string }>(`/api/websites/${websiteId}/rotate-key`, {
      method: 'POST',
    });
  },
  deleteWebsite(websiteId: string) {
    return apiFetch<{ deleted: boolean; id: string }>(`/api/websites/${websiteId}`, {
      method: 'DELETE',
    });
  },

  // Overview & Security
  getOverview(websiteId: string) {
    return apiFetch<OverviewResponse>(`/api/websites/${websiteId}/security/overview`);
  },
  getSecurityEvents(websiteId: string, params?: { decision?: string; search?: string }) {
    const qs = new URLSearchParams();
    if (params?.decision && params.decision !== 'all') qs.set('decision', params.decision);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<{ events: SecurityEventItem[] }>(`/api/websites/${websiteId}/security/events${suffix}`);
  },
  evaluateSecurityPrompt(websiteId: string, prompt: string) {
    return apiFetch<{ evaluation: SandboxEvaluation }>(`/api/websites/${websiteId}/security/evaluate`, {
      method: 'POST',
      body: JSON.stringify({ prompt }),
    });
  },
  getModelMetrics() {
    return apiFetch<{ metrics: ModelMetrics }>('/api/security/model');
  },
  retrainModel() {
    return apiFetch<{ metrics: ModelMetrics }>('/api/security/model/retrain', {
      method: 'POST',
    });
  },

  // Knowledge Base
  listKnowledge(websiteId: string) {
    return apiFetch<{ documents: KnowledgeDoc[] }>(`/api/websites/${websiteId}/knowledge`);
  },
  addKnowledgeText(websiteId: string, payload: { title: string; content: string }) {
    return apiFetch<{ document: KnowledgeDoc }>(`/api/websites/${websiteId}/knowledge/text`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  uploadKnowledgeFile(websiteId: string, file: File, title?: string) {
    const fd = new FormData();
    fd.append('file', file);
    if (title) fd.append('title', title);
    return apiFetch<{ document: KnowledgeDoc }>(`/api/websites/${websiteId}/knowledge/upload`, {
      method: 'POST',
      body: fd,
    });
  },
  uploadKnowledgeFileAsync(websiteId: string, file: File, title?: string) {
    const fd = new FormData();
    fd.append('file', file);
    if (title) fd.append('title', title);
    return apiFetch<{
      job: {
        id: string;
        status: string;
        stage: string;
        progressPct: number;
        reused?: boolean;
        pages_discovered?: number;
        pages_processed?: number;
        entities_count?: number;
        facts_count?: number;
        error_message?: string | null;
        report?: { limitsReached?: string[] } | null;
      };
    }>(`/api/websites/${websiteId}/knowledge/upload-async`, {
      method: 'POST',
      body: fd,
    });
  },
  crawlKnowledgeUrl(websiteId: string, url: string) {
    return apiFetch<{ document: KnowledgeDoc }>(`/api/websites/${websiteId}/knowledge/crawl`, {
      method: 'POST',
      body: JSON.stringify({ url }),
    });
  },
  crawlKnowledgeSite(websiteId: string, url: string, maxPages = 20, maxDepth = 3) {
    return apiFetch<{
      job: {
        id: string;
        status: string;
        stage: string;
        progressPct: number;
        reused?: boolean;
        pages_discovered?: number;
        pages_processed?: number;
        entities_count?: number;
        facts_count?: number;
        error_message?: string | null;
        report?: { limitsReached?: string[] } | null;
      };
    }>(`/api/websites/${websiteId}/knowledge/crawl-site`, {
      method: 'POST',
      body: JSON.stringify({ url, maxPages, maxDepth }),
    });
  },
  getKnowledgeJob(websiteId: string, jobId: string) {
    return apiFetch<{
      job: {
        id: string;
        status: string;
        stage: string;
        progress_pct: number;
        pages_discovered: number;
        pages_processed: number;
        entities_count: number;
        facts_count: number;
        conflicts_count: number;
        warnings_json: string;
        warnings?: string[];
        report?: {
          totalPagesDiscovered: number;
          pagesProcessed: number;
          pagesSkipped: Array<{ url: string; reason: string }>;
          jsRenderedPages: number;
          staticFallbackPages: number;
          pdfPagesProcessed: number;
          ocrPagesProcessed: number;
          ocrConfidenceAvg: number | null;
          failedPages: Array<{ url: string; error: string }>;
          limitsReached: string[];
        } | null;
        error_message: string | null;
      };
    }>(`/api/websites/${websiteId}/knowledge/jobs/${jobId}`);
  },
  cancelKnowledgeJob(websiteId: string, jobId: string) {
    return apiFetch<{ ok: boolean; id: string; status: string }>(
      `/api/websites/${websiteId}/knowledge/jobs/${jobId}/cancel`,
      { method: 'POST' },
    );
  },
  getKnowledgeIntelligence(websiteId: string) {
    return apiFetch<{
      version: number;
      schemaVersion: string;
      metadata: {
        source_count: number;
        entity_count: number;
        fact_count: number;
        relationship_count: number;
        conflict_count: number;
      };
      topics: string[];
      entities: { id: string; canonical_name: string; entity_type: string; confidence: number }[];
      conflicts: {
        id: string;
        entity_name: string;
        attribute_name: string;
        value_a: string;
        value_b: string;
        source_a_ref: string;
        source_b_ref: string;
        status: string;
      }[];
      coverage: {
        totalQuestions: number;
        answeredWithEvidence: number;
        coveragePct: number;
      } | null;
      jobs?: {
        id: string;
        jobType: string;
        targetRef: string;
        status: string;
        stage: string;
        progressPct: number;
        pagesDiscovered: number;
        pagesProcessed: number;
        warnings: string[];
        report?: {
          totalPagesDiscovered: number;
          pagesProcessed: number;
          pagesSkipped: Array<{ url: string; reason: string }>;
          jsRenderedPages: number;
          staticFallbackPages: number;
          pdfPagesProcessed: number;
          ocrPagesProcessed: number;
          ocrConfidenceAvg: number | null;
          failedPages: Array<{ url: string; error: string }>;
          limitsReached: string[];
        } | null;
        errorMessage: string | null;
      }[];
    }>(`/api/websites/${websiteId}/knowledge/intelligence`);
  },
  searchKnowledge(websiteId: string, query: string) {
    return apiFetch<{ results: RetrievedSearchChunk[] }>(`/api/websites/${websiteId}/knowledge/search`, {
      method: 'POST',
      body: JSON.stringify({ query, topK: 4 }),
    });
  },
  deleteKnowledge(websiteId: string, docId: string) {
    return apiFetch<{ deleted: boolean; id: string }>(`/api/websites/${websiteId}/knowledge/${docId}`, {
      method: 'DELETE',
    });
  },

  // Chatbot Config
  getConfig(websiteId: string) {
    return apiFetch<{ config: ChatbotConfig; managedGeminiAvailable: boolean }>(`/api/websites/${websiteId}/config`);
  },
  updateConfig(
    websiteId: string,
    payload: Partial<ChatbotConfig> & { apiKey?: string; clearApiKey?: boolean },
  ) {
    return apiFetch<{ config: ChatbotConfig; managedGeminiAvailable: boolean }>(`/api/websites/${websiteId}/config`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  // Conversations
  listConversations(websiteId: string) {
    return apiFetch<{ conversations: ConversationSummary[] }>(`/api/websites/${websiteId}/conversations`);
  },
  getConversationMessages(websiteId: string, conversationId: string) {
    return apiFetch<{ messages: ConversationMessage[] }>(
      `/api/websites/${websiteId}/conversations/${conversationId}/messages`,
    );
  },
};
