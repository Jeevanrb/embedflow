import type { NextFunction, Request, Response } from 'express';

export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction): void {
  res.removeHeader('X-Powered-By');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');

  // Prevent search engine indexing of all API routes, auth/admin paths, and widget APIs
  if (
    req.path.startsWith('/api/') ||
    req.path === '/widget.js' ||
    req.path === '/test-site' ||
    req.path.startsWith('/admin') ||
    req.path.startsWith('/auth')
  ) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }

  next();
}

const BLOCKED_EXACT_PATHS = new Set([
  '/package.json',
  '/package-lock.json',
  '/tsconfig.json',
  '/vite.config.ts',
  '/netlify.toml',
  '/render.yaml',
  '/server.ts',
  '/docker-compose.yml',
  '/dockerfile',
]);

const BLOCKED_DEV_PREFIXES = ['/server/', '/data/', '/supabase/', '/tests/', '/scripts/', '/.git', '/.env', '/.netlify'];
const BLOCKED_PROD_PREFIXES = [...BLOCKED_DEV_PREFIXES, '/node_modules/'];
const BLOCKED_EXTENSION_RE = /\.(env|sql|bak|old|orig|swp|log|db|sqlite|sqlite3|key|pem|crt|pfx|p12|ini|yml|yaml|toml|ts|tsx)$/i;

/**
 * Blocks direct HTTP access to dotfiles, backups, database files, logs, and manifests
 * BEFORE any static middleware or SPA catch-all can serve them.
 * Allows Vite's internal `/node_modules/.vite/` pre-bundled deps in non-production dev mode.
 */
export function blockSensitivePathsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const lowerPath = req.path.toLowerCase();
  const isProd = process.env.NODE_ENV === 'production';

  // In Vite dev mode, allow Vite's internal pre-bundled dependency cache (/node_modules/.vite/...)
  if (!isProd && lowerPath.startsWith('/node_modules/.vite/')) {
    next();
    return;
  }

  const segments = lowerPath.split('/').filter(Boolean);
  const isDotSegment = segments.some((seg) => seg.startsWith('.') && seg !== '.well-known');
  const blockedPrefixes = isProd ? BLOCKED_PROD_PREFIXES : BLOCKED_DEV_PREFIXES;
  const isBlockedPrefix = blockedPrefixes.some((p) => lowerPath === p || lowerPath.startsWith(p));
  const isBlockedExact = BLOCKED_EXACT_PATHS.has(lowerPath);
  const isBlockedExt = isProd
    ? BLOCKED_EXTENSION_RE.test(lowerPath)
    : /\.(env|sql|bak|old|orig|swp|log|db|sqlite|sqlite3|key|pem|crt|pfx|p12)$/i.test(lowerPath);

  if (isDotSegment || isBlockedPrefix || isBlockedExact || isBlockedExt) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.status(404).json({ error: 'Not found' });
    return;
  }

  next();
}
