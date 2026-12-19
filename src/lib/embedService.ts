import { api } from '../api';
import { isSupabaseConfigured, supabase } from './supabase';

export function getProductionWidgetOrigin(): { origin: string; isLocalhost: boolean } {
  const configured = (import.meta.env.VITE_PRODUCTION_APP_URL as string | undefined)?.trim().replace(/\/$/, '');
  if (configured) {
    return {
      origin: configured,
      isLocalhost: /localhost|127\.0\.0\.1/i.test(configured),
    };
  }
  const browserOrigin =
    typeof window !== 'undefined' ? window.location.origin.replace(/\/$/, '') : 'https://YOUR-PRODUCTION-DOMAIN';
  const isLocalhost = /localhost|127\.0\.0\.1/i.test(browserOrigin);
  return {
    origin: isLocalhost ? 'https://YOUR-PRODUCTION-DOMAIN' : browserOrigin,
    isLocalhost,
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
  // Prefer Supabase Edge Function when Supabase is configured and has an active session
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
      if (error) {
        throw new Error(error.message || 'Edge Function email delivery failed.');
      }
      const res = data as { error?: string; id?: string; recipientEmail?: string; sentAt?: string };
      if (res?.error) {
        throw new Error(res.error);
      }
      return {
        provider: 'resend',
        providerId: res?.id ?? null,
        recipientEmail: res?.recipientEmail ?? params.recipientEmail,
        sentAt: res?.sentAt ?? new Date().toISOString(),
      };
    }
  }

  // Fallback to backend Express Resend endpoint (still real Resend API, never mailto or mock)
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
}
