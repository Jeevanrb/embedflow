// Supabase Edge Function: send-embed-email
// Sends the client's chatbot embed code via Resend API (server-side only).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Simple in-memory rate limit per user ID (per Edge Function isolate)
const rateMap = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = rateMap.get(key);
  if (!entry || entry.resetAt <= now) {
    rateMap.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 20) return false;
  entry.count += 1;
  return true;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized: missing bearer token.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const resendApiKey = Deno.env.get('RESEND_API_KEY') ?? '';
    const fromEmail = Deno.env.get('RESEND_FROM_EMAIL') ?? '';

    if (!supabaseUrl || !supabaseAnonKey) {
      return new Response(JSON.stringify({ error: 'Supabase environment not configured.' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!resendApiKey || !fromEmail) {
      return new Response(
        JSON.stringify({ error: 'RESEND_API_KEY or RESEND_FROM_EMAIL secret is not configured.' }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    // Verify caller identity using Supabase Auth
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid or expired session.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!checkRateLimit(user.id)) {
      return new Response(JSON.stringify({ error: 'Rate limit exceeded. Please wait a minute.' }), {
        status: 429,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const recipientEmail = String(body.recipientEmail ?? '').trim();
    const subject = String(body.subject ?? '').trim();
    const message = String(body.message ?? '').trim();
    const embedSnippet = String(body.embedSnippet ?? '').trim();
    const clientName = String(body.clientName ?? '').trim();
    const websiteName = String(body.websiteName ?? '').trim();

    if (!recipientEmail || !isValidEmail(recipientEmail)) {
      return new Response(JSON.stringify({ error: 'Please provide a valid recipient email address.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!subject || subject.length < 3) {
      return new Response(JSON.stringify({ error: 'Email subject is required.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!message || message.length < 5) {
      return new Response(JSON.stringify({ error: 'Email message is required.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!embedSnippet) {
      return new Response(JSON.stringify({ error: 'Generated embed snippet is required.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const safeGreeting = clientName ? `Hello ${escapeHtml(clientName)},` : 'Hello,';
    const safeSite = websiteName ? escapeHtml(websiteName) : 'your website';
    const safeMessage = escapeHtml(message).replace(/\n/g, '<br />');
    const safeSnippet = escapeHtml(embedSnippet);

    const html = `<!doctype html>
<html lang="en">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background:#0f172a;padding:24px 28px;color:#ffffff;">
              <strong style="font-size:18px;letter-spacing:-0.02em;">SecureBot</strong>
              <span style="display:block;font-size:12px;color:#94a3b8;margin-top:4px;">Website Chatbot Integration</span>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;">${safeGreeting}</p>
              <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
                Your AI chatbot integration for <strong>${safeSite}</strong> is ready.
              </p>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">${safeMessage}</p>
              <div style="margin:0 0 18px;">
                <div style="font-size:12px;font-weight:600;color:#475569;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.04em;">
                  Embed Code Snippet
                </div>
                <pre style="margin:0;padding:16px;background:#0f172a;color:#6ee7b7;border-radius:10px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.5;overflow-x:auto;white-space:pre-wrap;word-break:break-all;"><code>${safeSnippet}</code></pre>
              </div>
              <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#475569;">
                <strong>Installation:</strong> Paste the script above right before the closing <code>&lt;/body&gt;</code> tag of your website HTML.
              </p>
              <p style="margin:20px 0 0;font-size:13px;color:#64748b;">
                Best regards,<br />SecureBot Team
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const text = `${clientName ? `Hello ${clientName},` : 'Hello,'}\n\nYour AI chatbot integration for ${websiteName || 'your website'} is ready.\n\n${message}\n\nEmbed Code Snippet:\n${embedSnippet}\n\nInstallation: Paste the script above right before the closing </body> tag of your website.\n\nBest regards,\nSecureBot Team`;

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [recipientEmail],
        subject,
        html,
        text,
      }),
    });

    const resendData = (await resendRes.json().catch(() => ({}))) as Record<string, unknown>;
    if (!resendRes.ok) {
      return new Response(
        JSON.stringify({
          error: typeof resendData.message === 'string' ? resendData.message : 'Resend rejected the email request.',
        }),
        {
          status: resendRes.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    return new Response(
      JSON.stringify({
        sent: true,
        provider: 'resend',
        id: resendData.id ?? null,
        recipientEmail,
        sentAt: new Date().toISOString(),
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected email delivery error.' }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  }
});
