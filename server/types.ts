export type AIProvider = 'knowledge_only';

export type SecurityStrictness = 'relaxed' | 'balanced' | 'strict';

export type SecurityDecision = 'allow' | 'flag' | 'block';

export interface OwnerRecord {
  id: string;
  email: string;
  name: string;
  contact_details?: string | null;
  password_hash: string;
  created_at: string;
}

export interface WebsiteRecord {
  id: string;
  owner_id: string;
  name: string;
  url: string;
  widget_id: string;
  owner_api_key_hash: string;
  owner_api_key_prefix: string;
  allowed_origins: string; // JSON string array
  access_permission_granted?: number;
  permission_granted_at?: string | null;
  service_status?: 'active' | 'paused';
  created_at: string;
  updated_at: string;
}

export interface ChatbotConfigRecord {
  website_id: string;
  bot_name: string;
  welcome_message: string;
  brand_color: string;
  avatar_id?: string;
  custom_avatar_url?: string | null;
  fallback_reply?: string | null;
  ai_provider: AIProvider;
  model: string;
  encrypted_api_key: string | null;
  api_key_hint: string | null;
  temperature: number;
  security_strictness: SecurityStrictness;
  flag_threshold: number;
  block_threshold: number;
  system_instructions: string;
  updated_at: string;
}

export interface KnowledgeDocumentRecord {
  id: string;
  website_id: string;
  title: string;
  source_type: 'manual' | 'file' | 'crawl';
  source_ref: string;
  content: string;
  chunk_count: number;
  char_count: number;
  created_at: string;
}

export interface KnowledgeChunkRecord {
  id: string;
  document_id: string;
  website_id: string;
  chunk_index: number;
  content: string;
  embedding_json: string;
  created_at: string;
}

export interface ConversationRecord {
  id: string;
  website_id: string;
  session_id: string;
  visitor_origin: string;
  started_at: string;
  last_message_at: string;
}

export interface MessageRecord {
  id: string;
  conversation_id: string;
  website_id: string;
  role: 'user' | 'assistant';
  content: string;
  security_decision: SecurityDecision | null;
  risk_score: number | null;
  sources_json: string | null;
  created_at: string;
}

export interface SecurityEventRecord {
  id: string;
  website_id: string;
  conversation_id: string | null;
  prompt_text: string;
  normalized_prompt: string;
  decision: SecurityDecision;
  risk_score: number;
  rule_score: number;
  semantic_score: number;
  ml_score: number;
  matched_rules_json: string;
  matched_pattern: string | null;
  ml_label: string;
  reasons_json: string;
  output_redacted: number;
  client_ip: string | null;
  visitor_origin: string | null;
  created_at: string;
}
