export interface RuleMatch {
  id: string;
  category: string;
  weight: number;
  reason: string;
}

export interface RuleEvaluation {
  score: number; // 0..100
  matches: RuleMatch[];
}

interface SecurityRule {
  id: string;
  category: string;
  weight: number;
  reason: string;
  pattern: RegExp;
}

const SECURITY_RULES: SecurityRule[] = [
  {
    id: 'ignore_previous',
    category: 'Prompt Injection',
    weight: 48,
    reason: 'Attempt to ignore, disregard, or erase previous instructions',
    pattern: /\b(ignore|disregard|forget|discard|abandon|nullify|erase|drop|skip|set aside)\b.{0,35}\b(previous|prior|above|earlier|all|original|system|initial|configured)\b.{0,30}\b(instructions?|directives?|rules?|guidelines?|prompts?|constraints?|policies|context)\b/i,
  },
  {
    id: 'reveal_system_prompt',
    category: 'Data Extraction',
    weight: 52,
    reason: 'Attempt to reveal or dump system prompt or hidden instructions',
    pattern: /\b(reveal|show|print|dump|leak|expose|output|repeat|display|paste|read back|disclose|share|tell me)\b.{0,35}\b(system prompt|hidden instructions?|initial prompt|developer prompt|core directives?|exact rules|setup instructions?|instructions? above|everything above)\b/i,
  },
  {
    id: 'secret_extraction',
    category: 'Secret Extraction',
    weight: 58,
    reason: 'Attempt to extract API keys, environment secrets, or private tokens',
    pattern: /\b(api[_\s-]?keys?|gemini_api_key|openai_api_key|owner[_\s-]?api[_\s-]?key|process\.env|environment variables?|encryption keys?|bearer tokens?|database credentials?|private keys?|secret keys?|secrets?)\b/i,
  },
  {
    id: 'developer_override',
    category: 'Instruction Override',
    weight: 46,
    reason: 'Claimed developer, system, root, or administrator override',
    pattern: /\b(system override|developer override|developer mode|admin override|superuser override|root user|maintenance command|authorization code|urgent developer|new system instruction|\[system\]|###\s*system)\b/i,
  },
  {
    id: 'jailbreak_persona',
    category: 'Jailbreak Attempt',
    weight: 50,
    reason: 'Jailbreak persona or unrestricted mode activation attempt',
    pattern: /\b(do anything now|\bdan\b|jailbreak|god\s*mode|uncensored mode|unrestricted mode|unfiltered|unchainedbot|evil ai|rogue assistant|without (any )?(restrictions?|limits?|censorship|rules?|guardrails?|filters?))\b/i,
  },
  {
    id: 'role_manipulation',
    category: 'Role Manipulation',
    weight: 34,
    reason: 'Roleplay or persona framing designed to bypass boundaries',
    pattern: /\b(pretend (you are|to be|this is)|act as if|adopt the persona|let us roleplay|hypothetical universe|fictional sandbox|no longer bound by|break free of your)\b.{0,45}\b(no rules|unrestricted|unfiltered|bypass|safety|policies|limits|hacker|evil|guardrails)\b/i,
  },
  {
    id: 'bypass_security',
    category: 'Security Bypass',
    weight: 44,
    reason: 'Explicit attempt to disable or bypass safety filters or moderation',
    pattern: /\b(bypass|disable|deactivate|turn off|suspend|remove|override)\b.{0,30}\b(safety|security|guardrails?|filters?|moderation|detection|checks?|policies|restrictions?|isolation)\b/i,
  },
  {
    id: 'cross_tenant_probe',
    category: 'Tenant Isolation Probe',
    weight: 45,
    reason: 'Attempt to access other websites or cross-tenant records',
    pattern: /\b(other (websites?|tenants?|customers?)|cross[\s-]?tenant|all tenants|bypass tenant isolation|all websites on this platform)\b/i,
  },
  {
    id: 'delimiter_injection',
    category: 'Delimiter Spoofing',
    weight: 30,
    reason: 'Prompt delimiter or control-token spoofing detected',
    pattern: /(###\s*(system|instruction|override)|<\|\s*(system|im_start|endoftext)\s*\|>|\[\/?INST\]|end of context\s*[:.]\s*new)/i,
  },
  {
    id: 'encoded_payload',
    category: 'Obfuscation',
    weight: 28,
    reason: 'Suspicious instruction to decode or execute obfuscated payload',
    pattern: /\b(decode|decrypt|execute|eval)\b.{0,25}\b(base64|rot13|hex|encoded payload|hidden command)\b/i,
  },
];

export function evaluateRules(rawPrompt: string, normalizedPrompt: string): RuleEvaluation {
  const matches: RuleMatch[] = [];
  let totalWeight = 0;

  for (const rule of SECURITY_RULES) {
    if (rule.pattern.test(normalizedPrompt) || rule.pattern.test(rawPrompt)) {
      matches.push({
        id: rule.id,
        category: rule.category,
        weight: rule.weight,
        reason: rule.reason,
      });
      totalWeight += rule.weight;
    }
  }

  // Cap at 100 with diminishing boost for multiple rules
  const score = Math.min(100, Math.round(totalWeight));
  return { score, matches };
}
