import nodemailer from 'nodemailer';

export interface SendMailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface SendMailResult {
  provider: 'smtp' | 'resend';
  providerId: string | null;
}

export class EmailDeliveryError extends Error {
  status: number;
  constructor(message: string, status = 503) {
    super(message);
    this.status = status;
  }
}

export function getMailTransportInfo(): {
  configured: boolean;
  provider: 'smtp' | 'resend' | null;
  sender: string | null;
} {
  const smtpUser = process.env.SMTP_USER?.trim() ?? '';
  const smtpPass = (process.env.SMTP_PASS ?? '').replace(/\s+/g, '');
  if (smtpUser && smtpPass) {
    const from = process.env.SMTP_FROM?.trim() || `EmbedFlow <${smtpUser}>`;
    return { configured: true, provider: 'smtp', sender: from };
  }

  const resendApiKey = process.env.RESEND_API_KEY?.trim() ?? '';
  const resendFrom = process.env.RESEND_FROM_EMAIL?.trim() ?? '';
  if (resendApiKey && resendFrom) {
    return { configured: true, provider: 'resend', sender: resendFrom };
  }

  return { configured: false, provider: null, sender: null };
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendEmail(input: SendMailInput): Promise<SendMailResult> {
  const smtpUser = process.env.SMTP_USER?.trim() ?? '';
  const smtpPass = (process.env.SMTP_PASS ?? '').replace(/\s+/g, '');

  // 1) Prefer SMTP (e.g. Gmail App Password — free, sends to ANY email address on Earth with zero domain required)
  if (smtpUser && smtpPass) {
    const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
    const port = Number(process.env.SMTP_PORT?.trim() || '465');
    const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465;
    const from = process.env.SMTP_FROM?.trim() || `EmbedFlow <${smtpUser}>`;

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    try {
      const info = await transporter.sendMail({
        from,
        to: input.to,
        subject: input.subject,
        text: input.text,
        html: input.html,
      });
      return { provider: 'smtp', providerId: info.messageId ?? null };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SMTP delivery failed.';
      throw new EmailDeliveryError(
        `SMTP email delivery failed (${msg}). Verify SMTP_USER and your 16-character App Password in .env.`,
        502,
      );
    }
  }

  // 2) Fall back to Resend API (delivers to ANY email once a custom domain is verified at https://resend.com/domains)
  const resendApiKey = process.env.RESEND_API_KEY?.trim() ?? '';
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim() ?? '';
  if (!resendApiKey || !fromEmail) {
    throw new EmailDeliveryError(
      'Email delivery is not configured for external recipients. Add SMTP_USER + SMTP_PASS (free Gmail App Password) in .env, OR set RESEND_API_KEY + a verified domain RESEND_FROM_EMAIL.',
      503,
    );
  }

  const resendRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
    }),
  });

  const resendData = (await resendRes.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resendRes.ok) {
    const rawMsg = typeof resendData.message === 'string' ? resendData.message : 'Resend rejected the email request.';
    if (/only send testing emails to your own email/i.test(rawMsg)) {
      throw new EmailDeliveryError(
        `Cannot send to "${input.to}" yet because RESEND_FROM_EMAIL (${fromEmail}) is a sandbox sender. To email ANY address on Earth: add SMTP_USER + SMTP_PASS (free Gmail App Password) to .env, OR verify a custom domain at https://resend.com/domains and update RESEND_FROM_EMAIL.`,
        503,
      );
    }
    throw new EmailDeliveryError(rawMsg, resendRes.status);
  }

  return { provider: 'resend', providerId: typeof resendData.id === 'string' ? resendData.id : null };
}

export function buildOtpEmail(params: { name: string; code: string; email: string }): {
  subject: string;
  html: string;
  text: string;
} {
  const subject = `${params.code} is your EmbedFlow verification code`;
  const text = `Hello ${params.name},\n\nYour EmbedFlow 6-digit verification code is: ${params.code}\n\nThis code expires in 10 minutes. If you did not request this, you can safely ignore this email.`;
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
    <tr><td align="center">
      <table width="520" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
        <tr><td style="background:#0f172a;padding:24px 28px;color:#ffffff;">
          <strong style="font-size:18px;">EmbedFlow</strong>
          <span style="display:block;font-size:12px;color:#94a3b8;margin-top:4px;">Email Verification</span>
        </td></tr>
        <tr><td style="padding:28px;text-align:left;">
          <p style="margin:0 0 12px;font-size:15px;">Hello ${escapeHtml(params.name)},</p>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">Enter the 6-digit verification code below to confirm <strong>${escapeHtml(params.email)}</strong> and activate your EmbedFlow workspace:</p>
          <div style="margin:0 0 20px;padding:18px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:12px;text-align:center;">
            <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:10px;color:#0f172a;">${escapeHtml(params.code)}</span>
          </div>
          <p style="margin:0;font-size:12px;color:#64748b;">This code expires in 10 minutes. If you didn&apos;t create an EmbedFlow account, you can ignore this email.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return { subject, html, text };
}
