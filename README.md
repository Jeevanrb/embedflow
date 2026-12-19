# EmbedFlow

**Live Website:** [https://embedflow-studio.netlify.app](https://embedflow-studio.netlify.app) · **Backend & Widget Host:** [https://embedflow.onrender.com](https://embedflow.onrender.com)

A multi-tenant AI chatbot production studio for registering websites, managing isolated knowledge bases, customizing assistant branding, monitoring prompt security, and deploying a lightweight embeddable chat widget.

## Features

- **Client & Admin Portals** — Separate dashboards for website owners and platform administrators.
- **Website Onboarding** — Register websites with explicit access permission and automatic tenant isolation.
- **Knowledge Base (RAG)** — Add content via manual text, file uploads (`.txt`, `.md`, `.csv`, `.pdf`), or URL crawling with SSRF protection.
- **Local Extractive RAG Engine** — Answers strictly from each website's indexed knowledge without requiring external LLM API keys.
- **Layered Prompt Security** — Combines rule matching, semantic similarity, and a local Logistic Regression classifier to detect and block prompt-injection attempts.
- **Embeddable Widget** — Shadow-DOM-isolated JavaScript widget served from `/widget.js` with CORS origin enforcement.
- **Supabase Auth & Resend Email** — Optional email/OTP authentication via Supabase and embed-code delivery via Resend / Supabase Edge Functions.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Recharts
- **Backend**: Node.js, Express, TypeScript
- **Database**: SQLite (default for local development) or PostgreSQL
- **Auth & Email**: Supabase Auth, Supabase Edge Functions, Resend API

## Getting Started

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in only the values you need:
   ```bash
   cp .env.example .env
   ```

   | Variable | Purpose |
   | --- | --- |
   | `PORT` | Server port (defaults to `3000`) |
   | `APP_URL` | Public URL of the hosted server |
   | `VITE_PRODUCTION_APP_URL` | Public HTTPS origin used in generated embed snippets |
   | `DATABASE_URL` | Optional PostgreSQL URL (uses local SQLite when omitted) |
   | `SESSION_SECRET` | Secret for signing session tokens (32+ chars in production) |
   | `VITE_SUPABASE_URL` | Supabase project URL for authentication |
   | `VITE_SUPABASE_ANON_KEY` | Supabase public anon key |
   | `RESEND_API_KEY` | Server-side Resend API key for sending embed emails |
   | `RESEND_FROM_EMAIL` | Verified sender email address |

3. **Run the development server**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Express + Vite development server |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run build` | Build the production frontend bundle into `dist/` |
| `npm test` | Run security, RAG, crawler, and API integration tests |

## Embedding the Widget

After configuring a website in EmbedFlow, paste its generated snippet before `</body>` on the target website:

```html
<script
  src="https://YOUR-PRODUCTION-DOMAIN/widget.js"
  data-widget-id="ACTUAL-WIDGET-ID"
  async
></script>
```
