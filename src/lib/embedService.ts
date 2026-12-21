import { api } from '../api';
import { isSupabaseConfigured, supabase } from './supabase';

export function getProductionWidgetOrigin(): { origin: string; isLocalhost: boolean } {
  const browserOrigin =
    typeof window !== 'undefined' ? window.location.origin.replace(/\/$/, '') : '';
  const isBrowserLocal = /localhost|127\.0\.0\.1/i.test(browserOrigin);
  if (browserOrigin) {
    // Always use the active host origin in the browser so snippets match the live deployed server
    return { origin: browserOrigin, isLocalhost: isBrowserLocal };
  }
  const configured = (import.meta.env.VITE_PRODUCTION_APP_URL as string | undefined)?.trim().replace(/\/$/, '');
  if (configured) {
    return {
      origin: configured,
      isLocalhost: /localhost|127\.0\.0\.1/i.test(configured),
    };
  }
  return {
    origin: 'https://YOUR-PRODUCTION-DOMAIN',
    isLocalhost: false,
  };
}

export function buildProductionEmbedSnippet(widgetId: string): {
  snippet: string;
  origin: string;
  isLocalhost: boolean;
} {
  const { origin, isLocalhost } = getProductionWidgetOrigin();
  const snippet = `<script\n  src="${origin}/widget.js"\n  data-widget-id="${widgetId}"\n  async\n></script>`;
  return { snippet, origin, isLocalhost };
}

export async function sendEmbedCodeEmail(params: {
  websiteId: string;
  recipientEmail: string;
  subject: string;
  message: string;
  embedSnippet: string;
  clientName?: string;
  websiteName?: string;
}): Promise<{ provider: string; providerId: string | null; recipientEmail: string; sentAt: string }> {
  // Prefer backend Express Resend endpoint first (always has live server RESEND_API_KEY & records email_outbox)
  try {
    const res = await api.sendAdminEmbedEmail(params.websiteId, {
      recipientEmail: params.recipientEmail,
      subject: params.subject,
      message: params.message,
      embedSnippet: params.embedSnippet,
    });
    return {
      provider: 'resend',
      providerId: res.providerId ?? res.id ?? null,
      recipientEmail: res.recipientEmail,
      sentAt: res.sentAt,
    };
  } catch (backendErr) {
    // Only try Supabase Edge Function fallback when configured AND signed into Supabase
    if (isSupabaseConfigured && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session?.access_token) {
        const { data, error } = await supabase.functions.invoke('send-embed-email', {
          body: {
            recipientEmail: params.recipientEmail,
            subject: params.subject,
            message: params.message,
            embedSnippet: params.embedSnippet,
            clientName: params.clientName,
            websiteName: params.websiteName,
          },
        });
        const res = data as { error?: string; id?: string; recipientEmail?: string; sentAt?: string } | null;
        if (!error && !res?.error) {
          return {
            provider: 'resend',
            providerId: res?.id ?? null,
            recipientEmail: res?.recipientEmail ?? params.recipientEmail,
            sentAt: res?.sentAt ?? new Date().toISOString(),
          };
        }
      }
    }
    throw backendErr;
  }
}
