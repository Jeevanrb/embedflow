import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import * as cheerio from 'cheerio';
import { type CrawlerResourceLimits, getCrawlerLimits } from './limits';

export interface CrawlResult {
  url: string;
  title: string;
  content: string;
  renderMode?: 'playwright' | 'static_fallback';
}

export interface CrawledPage {
  url: string;
  title: string;
  content: string;
  contentHash: string;
  headings: string[];
  internalLinks: string[];
  renderMode: 'playwright' | 'static_fallback';
}

export interface SkippedPageRecord {
  url: string;
  reason: string;
}

export interface AutonomousCrawlOptions {
  maxPages?: number;
  maxDepth?: number;
  concurrency?: number;
  pageTimeoutMs?: number;
  totalDurationMs?: number;
  maxRedirects?: number;
  maxContentBytesPerPage?: number;
  retryFailedPages?: number;
  enablePlaywright?: boolean;
  respectRobots?: boolean;
  /** Optional URL validator override for isolated local HTTP test suites; defaults to strict SSRF validatePublicCrawlUrl. */
  validateUrlFn?: (rawUrl: string) => Promise<URL>;
  isCancelled?: () => Promise<boolean> | boolean;
  onProgress?: (info: {
    discovered: number;
    processed: number;
    skipped: number;
    jsRendered: number;
    staticFallback: number;
    currentUrl: string;
  }) => void;
}

export interface AutonomousCrawlResult {
  startUrl: string;
  pages: CrawledPage[];
  discoveredCount: number;
  skippedPages: SkippedPageRecord[];
  failedUrls: { url: string; reason: string }[];
  jsRenderedPages: number;
  staticFallbackPages: number;
  limitsReached: string[];
  limitsApplied: CrawlerResourceLimits;
  warnings: string[];
}

const DEFAULT_LIMITS = getCrawlerLimits();
const MAX_REDIRECTS = DEFAULT_LIMITS.maxRedirectsPerUrl;
const MAX_RESPONSE_BYTES = DEFAULT_LIMITS.maxExtractedContentBytesPerPage;
const CRAWL_TIMEOUT_MS = DEFAULT_LIMITS.pageNavigationTimeoutMs;

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
]);

export function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.trim().toLowerCase();

  // IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (cleaned.startsWith('::ffff:')) {
    const mapped = cleaned.slice(7);
    if (net.isIPv4(mapped)) {
      return isPrivateOrReservedIp(mapped);
    }
    // Hex-encoded mapped IPv4 e.g. ::ffff:7f00:1
    return true;
  }

  if (net.isIPv4(cleaned)) {
    const octets = cleaned.split('.').map(Number);
    if (octets.length !== 4 || octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = octets;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8 private
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
    if (a === 192 && b === 0 && octets[2] === 0) return true; // 192.0.0.0/24
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  if (net.isIPv6(cleaned)) {
    if (cleaned === '::' || cleaned === '::1') return true;
    if (cleaned.startsWith('fc') || cleaned.startsWith('fd')) return true; // Unique local fc00::/7
    if (cleaned.startsWith('fe8') || cleaned.startsWith('fe9') || cleaned.startsWith('fea') || cleaned.startsWith('feb')) {
      return true; // Link-local fe80::/10
    }
    if (cleaned.startsWith('ff')) return true; // Multicast
    return false;
  }

  return true;
}

export async function validatePublicCrawlUrl(
  rawUrl: string,
  lookupFn: (hostname: string) => Promise<{ address: string }[]> = (h) => dns.lookup(h, { all: true }),
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format. Please provide a valid http:// or https:// URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only public http:// and https:// URLs are allowed.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded credentials are not allowed.');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Access to localhost or internal network hostnames is blocked.');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Access to private, loopback, or metadata IP addresses is blocked.');
    }
    return parsed;
  }

  let addresses: { address: string }[];
  try {
    addresses = await lookupFn(hostname);
  } catch {
    throw new Error(`Could not resolve hostname "${hostname}".`);
  }

  if (!addresses || addresses.length === 0) {
    throw new Error(`No DNS records found for "${hostname}".`);
  }

  for (const record of addresses) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error(`Blocked SSRF attempt: "${hostname}" resolves to a private or internal IP address.`);
    }
  }

  return parsed;
}

export function extractReadableContentFromHtml(html: string, fallbackUrl: string): {
  title: string;
  content: string;
  scriptSrcs: string[];
  headings: string[];
} {
  const $ = cheerio.load(html);

  const scriptSrcs: string[] = [];
  $('script[src]').each((_, el) => {
    const src = $(el).attr('src')?.trim();
    if (src && scriptSrcs.length < 4) scriptSrcs.push(src);
  });

  // Collect structured JSON-LD & meta descriptions before removing script/meta tags
  const metaBlocks: string[] = [];
  const metaDesc =
    $('meta[name="description"]').attr('content')?.trim() ||
    $('meta[property="og:description"]').attr('content')?.trim() ||
    '';
  if (metaDesc.length >= 15) metaBlocks.push(metaDesc);

  const ogTitle = $('meta[property="og:title"]').attr('content')?.trim() || '';
  if (ogTitle.length >= 6) metaBlocks.push(ogTitle);

  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).html()?.trim();
    if (raw && raw.length < 8000) {
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const strings: string[] = [];
        const walk = (node: unknown) => {
          if (typeof node === 'string' && node.trim().length >= 12) strings.push(node.trim());
          else if (Array.isArray(node)) node.forEach(walk);
          else if (node && typeof node === 'object') Object.values(node).forEach(walk);
        };
        walk(parsed);
        if (strings.length > 0) metaBlocks.push(strings.slice(0, 30).join('. '));
      } catch {
        // ignore invalid json-ld
      }
    }
  });

  $('script, style, iframe, svg').remove();

  // Strip cookie banners, nav bars, ads, tracking widgets & boilerplate footers without touching main content
  $('nav, footer, [role="banner"], [role="navigation"], [role="contentinfo"]').remove();
  $('[class*="cookie" i], [id*="cookie" i], [class*="consent" i], [class*="advert" i], [class*="popup" i]').remove();

  const title =
    $('title').first().text().trim() ||
    $('h1').first().text().trim() ||
    new URL(fallbackUrl).hostname;

  const mainContainer = $('main, article, [role="main"]').first();
  const root = mainContainer.length > 0 ? mainContainer : $('body');

  const headings: string[] = [];
  root.find('h1, h2, h3, h4').each((_, el) => {
    const h = $(el).text().replace(/\s+/g, ' ').trim();
    if (h && headings.length < 60) headings.push(h);
  });

  const blocks: string[] = [...metaBlocks];
  root.find('h1, h2, h3, h4, p, li, td, th, noscript').each((_, el) => {
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (text.length >= 16) {
      blocks.push(text);
    }
  });

  const bodyText = root.text().replace(/\s+/g, ' ').trim();
  const combined =
    blocks.length > 0
      ? Array.from(new Set(blocks)).join('\n\n')
      : bodyText;

  return {
    title: title.slice(0, 140),
    content: combined.slice(0, 2_000_000),
    scriptSrcs,
    headings,
  };
}

const CSS_UTILITY_TOKEN_RE =
  /(?<!\S)(?:-?(?:top|right|bottom|left|inset|z|w|h|min-w|max-w|min-h|max-h|p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|space-x|space-y|text|bg|border|rounded|shadow|ring|outline|opacity|font|leading|tracking|from|via|to|animate|transition|duration|ease|scale|rotate|translate|skew|flex|grid|col|row|items|justify|content|self|place|overflow|cursor|select|pointer-events|sr-only|hover|focus|active|disabled|dark|sm|md|lg|xl|2xl)(?:-[a-z0-9[\]/.:%-]+)*)(?!\S)/gi;

function looksLikeCssOrCodeString(raw: string): boolean {
  if (/^(https?:|\/assets\/|M\d+[\s,]|rgb\(|rgba\(|hsl\(|linear-gradient|radial-gradient|cubic-bezier|translate|rotate|scale)/i.test(raw)) {
    return true;
  }
  if (/[{};=<>]|=>|function\(|import\s|export\s|className|xmlns|useState|useEffect|onClick|aria-|data-testid/.test(raw)) {
    return true;
  }
  const cssMatches = raw.match(CSS_UTILITY_TOKEN_RE);
  if (cssMatches && cssMatches.length >= 2) {
    return true;
  }
  // Reject strings made mostly of hyphenated lowercase tokens (e.g. "animate-pulse shadow-xs")
  const tokens = raw.split(/\s+/).filter(Boolean);
  const hyphenLowerTokens = tokens.filter((t) => /^-?[a-z]+-[a-z0-9[\]/.:-]+$/.test(t)).length;
  if (tokens.length >= 2 && hyphenLowerTokens / tokens.length >= 0.45) {
    return true;
  }
  return false;
}

/** Extract meaningful human-readable product/service copy from client-rendered JS SPA bundles */
function extractReadableTextFromJsBundle(jsSource: string): string {
  const strings: string[] = [];
  const seen = new Set<string>();
  const regex = /(["'`])((?:\\.|(?!\1)[^\\]){14,360})\1/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(jsSource)) !== null && strings.length < 240) {
    const raw = match[2]
      .replace(/\\n/g, ' ')
      .replace(/\\"/g, '"')
      .replace(/\\'/g, "'")
      .replace(/`/g, '')
      .replace(/:\s*([A-Z0-9])/g, ': $1')
      .replace(/\$\{[^}]*\}/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (
      raw.length < 14 ||
      raw.length > 340 ||
      !/[a-zA-Z]{3,}/.test(raw) ||
      !/\s/.test(raw) ||
      looksLikeCssOrCodeString(raw)
    ) {
      continue;
    }

    const cleanLine = /[.!?]$/.test(raw) ? raw : `${raw}.`;
    if (!seen.has(cleanLine)) {
      seen.add(cleanLine);
      strings.push(cleanLine);
    }
  }

  return strings.join('\n\n');
}

export async function crawlWebsiteSafely(
  rawUrl: string,
  options?: {
    maxRedirects?: number;
    maxBytes?: number;
    timeoutMs?: number;
    validateUrlFn?: (u: string) => Promise<URL>;
  },
): Promise<CrawlResult & { internalLinks?: string[]; headings?: string[] }> {
  const validateUrl = options?.validateUrlFn ?? validatePublicCrawlUrl;
  const maxRedirects = options?.maxRedirects ?? MAX_REDIRECTS;
  const maxBytes = options?.maxBytes ?? MAX_RESPONSE_BYTES;
  const timeoutMs = options?.timeoutMs ?? CRAWL_TIMEOUT_MS;
  let currentUrl = await validateUrl(rawUrl);

  for (let redirectCount = 0; redirectCount <= maxRedirects; redirectCount++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'SecureBotCrawler/2.0 (+https://securebot.dev)',
          Accept: 'text/html, text/plain, application/xhtml+xml;q=0.9',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('Redirect response missing Location header.');
        }
        if (redirectCount === maxRedirects) {
          throw new Error(`Too many redirects (limit ${maxRedirects}) while crawling URL.`);
        }
        const nextUrl = new URL(location, currentUrl).toString();
        // Revalidate every redirect hop against SSRF rules and DNS
        currentUrl = await validateUrl(nextUrl);
        continue;
      }

      if (!response.ok) {
        throw new Error(`Website returned HTTP ${response.status}.`);
      }

      const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
      if (
        contentType &&
        !contentType.includes('text/html') &&
        !contentType.includes('text/plain') &&
        !contentType.includes('application/xhtml')
      ) {
        throw new Error(`Unsupported content type "${contentType}". Only HTML and plain text pages can be crawled.`);
      }

      // Stream response with strict byte cap
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('Website returned an empty response body.');
      }

      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            await reader.cancel();
            throw new Error(`Response exceeded maximum allowed size of ${Math.round(maxBytes / 1024)} KB.`);
          }
          chunks.push(value);
        }
      }

      const rawBody = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
      if (!rawBody.trim()) {
        throw new Error('Crawled page contains no readable text.');
      }

      if (contentType.includes('text/plain')) {
        return {
          url: currentUrl.toString(),
          title: currentUrl.hostname + currentUrl.pathname,
          content: rawBody.trim().slice(0, maxBytes),
          renderMode: 'static_fallback',
          internalLinks: [],
          headings: [],
        };
      }

      const { title, content, scriptSrcs, headings } = extractReadableContentFromHtml(rawBody, currentUrl.toString());
      let finalContent = content;

      // Extract internal links from static HTML
      const $links = cheerio.load(rawBody);
      const internalLinks: string[] = [];
      $links('a[href]').each((_, el) => {
        const href = $links(el).attr('href')?.trim();
        if (!href) return;
        const norm = normalizeCrawlUrl(href, currentUrl);
        if (norm && !internalLinks.includes(norm) && internalLinks.length < 60) {
          internalLinks.push(norm);
        }
      });

      // If HTML had minimal text (typical React/Vite/Netlify client-rendered SPA),
      // inspect up to 2 same-origin JS bundles to extract real product/page text automatically!
      if (finalContent.length < 180 && scriptSrcs.length > 0) {
        const spaParts: string[] = finalContent ? [finalContent] : [];
        for (const relSrc of scriptSrcs.slice(0, 2)) {
          try {
            const bundleUrl = new URL(relSrc, currentUrl);
            if (bundleUrl.origin !== currentUrl.origin) continue;
            const bundleRes = await fetch(bundleUrl.toString(), {
              method: 'GET',
              signal: controller.signal,
              headers: { 'User-Agent': 'EmbedFlowCrawler/2.0' },
            });
            if (!bundleRes.ok) continue;
            const jsText = await bundleRes.text();
            if (jsText.length <= maxBytes) {
              const extracted = extractReadableTextFromJsBundle(jsText);
              if (extracted.length >= 40) {
                spaParts.push(extracted);
              }
            }
          } catch {
            // ignore individual bundle errors
          }
        }
        if (spaParts.length > 0) {
          finalContent = spaParts.join('\n\n').slice(0, maxBytes);
        }
      }

      if (finalContent.length < 24) {
        throw new Error('Could not extract sufficient readable text from this page.');
      }

      return {
        url: currentUrl.toString(),
        title,
        content: finalContent.slice(0, maxBytes),
        renderMode: 'static_fallback',
        internalLinks,
        headings,
      };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(`Website crawl timed out after ${Math.round(timeoutMs / 1000)} seconds.`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Failed to crawl website after redirects.');
}

const TRACKING_PARAMS = new Set(['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'mc_cid', 'mc_eid']);

function normalizeCrawlUrl(rawUrl: string, baseUrl: URL): string | null {
  try {
    const u = new URL(rawUrl, baseUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (u.hostname.toLowerCase() !== baseUrl.hostname.toLowerCase()) return null;
    // Skip non-HTML binary assets
    if (/\.(png|jpe?g|gif|webp|svg|ico|css|js|mjs|woff2?|ttf|eot|mp4|mp3|zip|tar|gz|exe|dmg)$/i.test(u.pathname)) {
      return null;
    }
    u.hash = '';
    for (const key of Array.from(u.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) u.searchParams.delete(key);
    }
    return u.toString().replace(/\/$/, '') || u.origin;
  } catch {
    return null;
  }
}

async function fetchRobotsRules(
  origin: string,
  validateUrl: (u: string) => Promise<URL> = validatePublicCrawlUrl,
): Promise<{ disallowed: string[]; sitemaps: string[] }> {
  const disallowed: string[] = [];
  const sitemaps: string[] = [];
  try {
    await validateUrl(`${origin}/robots.txt`);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`${origin}/robots.txt`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'EmbedFlowCrawler/2.0' },
    }).finally(() => clearTimeout(timer));
    if (!res.ok) return { disallowed, sitemaps };
    const text = await res.text();
    let appliesToAll = false;
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.split('#')[0].trim();
      if (!line) continue;
      if (/^user-agent:\s*\*/i.test(line)) {
        appliesToAll = true;
      } else if (/^user-agent:/i.test(line)) {
        appliesToAll = false;
      } else if (appliesToAll && /^disallow:\s*(.+)/i.test(line)) {
        const pathRule = line.replace(/^disallow:\s*/i, '').trim();
        if (pathRule && pathRule !== '/') disallowed.push(pathRule);
      } else if (/^sitemap:\s*(.+)/i.test(line)) {
        const sm = line.replace(/^sitemap:\s*/i, '').trim();
        if (/^https?:\/\//i.test(sm)) sitemaps.push(sm);
      }
    }
  } catch {
    // robots.txt optional
  }
  return { disallowed, sitemaps };
}

async function fetchSitemapUrls(
  sitemapUrls: string[],
  originUrl: URL,
  maxUrls = 35,
  validateUrl: (u: string) => Promise<URL> = validatePublicCrawlUrl,
): Promise<string[]> {
  const found: string[] = [];
  const visitedSitemaps = new Set<string>();
  const queue = [...sitemapUrls];

  while (queue.length > 0 && visitedSitemaps.size < 4 && found.length < maxUrls) {
    const smUrl = queue.shift()!;
    if (visitedSitemaps.has(smUrl)) continue;
    visitedSitemaps.add(smUrl);
    try {
      await validateUrl(smUrl);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(smUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'EmbedFlowCrawler/2.0' },
      }).finally(() => clearTimeout(timer));
      if (!res.ok) continue;
      const xml = await res.text();
      if (xml.length > MAX_RESPONSE_BYTES) continue;
      const locs = Array.from(xml.matchAll(/<loc[^>]*>([\s\S]*?)<\/loc>/gi)).map((m) => m[1].trim());
      for (const loc of locs) {
        if (/\.xml(\?|$)/i.test(loc) && visitedSitemaps.size + queue.length < 4) {
          queue.push(loc);
        } else {
          const norm = normalizeCrawlUrl(loc, originUrl);
          if (norm && !found.includes(norm)) {
            found.push(norm);
            if (found.length >= maxUrls) break;
          }
        }
      }
    } catch {
      // ignore unreachable sitemap
    }
  }
  return found;
}

const BLOCKED_AD_TRACKER_HOSTS = [
  'doubleclick.net',
  'googlesyndication.com',
  'google-analytics.com',
  'googletagmanager.com',
  'connect.facebook.net',
  'analytics.tiktok.com',
  'hotjar.com',
  'mixpanel.com',
  'segment.io',
];

function scoreUrlPriority(rawUrl: string, depth: number): number {
  let score = 50 - depth * 12;
  try {
    const u = new URL(rawUrl);
    const p = u.pathname.toLowerCase();
    if (p === '/' || p === '') score += 60;
    if (/\/(about|products?|services?|pricing|faq|support|contact|docs?|features?)/.test(p)) score += 35;
    if (/\/(privacy|terms|legal|cookie)/.test(p)) score += 10;
    if (u.search) score -= 18;
  } catch {
    // keep default
  }
  return score;
}

async function crawlPageWithPlaywright(
  browser: import('playwright').Browser,
  targetUrl: string,
  originUrl: URL,
  limits: CrawlerResourceLimits,
  validateUrl: (u: string) => Promise<URL>,
): Promise<CrawlResult & { internalLinks: string[]; headings: string[] }> {
  await validateUrl(targetUrl);
  const context = await browser.newContext({
    userAgent: 'EmbedFlowCrawler/2.0 (+https://embedflow.dev)',
    javaScriptEnabled: true,
    ignoreHTTPSErrors: false,
  });

  let redirectHops = 0;
  const page = await context.newPage();

  try {
    await page.route('**/*', async (route) => {
      const req = route.request();
      const resourceType = req.resourceType();
      const reqUrl = req.url();

      if (resourceType === 'image' || resourceType === 'media' || resourceType === 'font') {
        await route.abort();
        return;
      }
      if (BLOCKED_AD_TRACKER_HOSTS.some((h) => reqUrl.includes(h))) {
        await route.abort();
        return;
      }
      if (req.isNavigationRequest()) {
        try {
          await validateUrl(reqUrl);
          if (req.redirectedFrom()) {
            redirectHops += 1;
            if (redirectHops > limits.maxRedirectsPerUrl) {
              await route.abort();
              return;
            }
          }
        } catch {
          await route.abort();
          return;
        }
      }
      await route.continue();
    });

    const response = await page.goto(targetUrl, {
      waitUntil: 'domcontentloaded',
      timeout: limits.pageNavigationTimeoutMs,
    });

    if (!response) {
      throw new Error('Playwright navigation returned no response.');
    }
    if (response.status() >= 400) {
      throw new Error(`Website returned HTTP ${response.status()}.`);
    }

    const finalUrl = response.url();
    await validateUrl(finalUrl);

    // Wait briefly for SPA hydration / network idle without exceeding page timeout
    await page.waitForLoadState('networkidle', { timeout: Math.min(4_500, limits.pageNavigationTimeoutMs) }).catch(() => undefined);
    await page.waitForTimeout(350);

    const renderedHtml = await page.content();
    if (Buffer.byteLength(renderedHtml, 'utf8') > limits.maxExtractedContentBytesPerPage * 2) {
      throw new Error(`Rendered DOM exceeded size safety limit.`);
    }

    const { title, content, headings } = extractReadableContentFromHtml(renderedHtml, finalUrl);
    const trimmedContent = content.slice(0, limits.maxExtractedContentBytesPerPage);
    if (trimmedContent.length < 24) {
      throw new Error('Playwright extracted insufficient readable text.');
    }

    const $ = cheerio.load(renderedHtml);
    const internalLinks: string[] = [];
    $('a[href]').each((_, el) => {
      const href = $(el).attr('href')?.trim();
      if (!href) return;
      const norm = normalizeCrawlUrl(href, originUrl);
      if (norm && !internalLinks.includes(norm) && internalLinks.length < 60) {
        internalLinks.push(norm);
      }
    });

    return {
      url: finalUrl,
      title,
      content: trimmedContent,
      renderMode: 'playwright',
      internalLinks,
      headings,
    };
  } finally {
    await page.close().catch(() => undefined);
    await context.close().catch(() => undefined);
  }
}

/**
 * Autonomous multi-page website crawler:
 * - Enforces strict centralized resource limits (20 pages, depth 3, concurrency 2, 20s page timeout, 5m total)
 * - Uses shared Playwright Chromium instance for JS-rendered SPAs with automatic static HTML fallback
 * - Inspects robots.txt & sitemap.xml, prioritizes key pages, deduplicates URLs & content hashes, and tracks skipped/failed pages
 */
export async function crawlWebsiteAutonomously(
  rawStartUrl: string,
  options: AutonomousCrawlOptions = {},
): Promise<AutonomousCrawlResult> {
  const limits = getCrawlerLimits({
    maxPagesPerWebsite: options.maxPages,
    maxCrawlDepth: options.maxDepth,
    maxConcurrentBrowserPages: options.concurrency,
    pageNavigationTimeoutMs: options.pageTimeoutMs,
    totalCrawlDurationMs: options.totalDurationMs,
    maxRedirectsPerUrl: options.maxRedirects,
    maxExtractedContentBytesPerPage: options.maxContentBytesPerPage,
    retryFailedPages: options.retryFailedPages,
    enablePlaywright: options.enablePlaywright,
  });

  const validateUrl = options.validateUrlFn ?? validatePublicCrawlUrl;
  const respectRobots = options.respectRobots ?? true;
  const startTime = Date.now();

  const validatedStart = await validateUrl(rawStartUrl);
  const startNorm = normalizeCrawlUrl(validatedStart.toString(), validatedStart) ?? validatedStart.origin;

  const { disallowed, sitemaps } = respectRobots
    ? await fetchRobotsRules(validatedStart.origin, validateUrl)
    : { disallowed: [], sitemaps: [] };
  const sitemapList = sitemaps.length > 0 ? sitemaps : [`${validatedStart.origin}/sitemap.xml`];
  const sitemapUrls = await fetchSitemapUrls(sitemapList, validatedStart, limits.maxPagesPerWebsite * 2, validateUrl);

  const isPathAllowed = (urlStr: string) => {
    if (!respectRobots || disallowed.length === 0) return true;
    try {
      const p = new URL(urlStr).pathname;
      return !disallowed.some((rule) => p.startsWith(rule));
    } catch {
      return false;
    }
  };

  const queue: { url: string; depth: number; priority: number }[] = [
    { url: startNorm, depth: 0, priority: scoreUrlPriority(startNorm, 0) },
  ];
  const queuedSet = new Set<string>([startNorm]);
  for (const smUrl of sitemapUrls) {
    if (!queuedSet.has(smUrl)) {
      queuedSet.add(smUrl);
      queue.push({ url: smUrl, depth: 1, priority: scoreUrlPriority(smUrl, 1) });
    }
  }

  const visitedUrls = new Set<string>();
  const seenHashes = new Set<string>();
  const pages: CrawledPage[] = [];
  const skippedPages: SkippedPageRecord[] = [];
  const failedUrls: { url: string; reason: string }[] = [];
  const warnings: string[] = [];
  const limitsReached = new Set<string>();
  let jsRenderedPages = 0;
  let staticFallbackPages = 0;

  let browser: import('playwright').Browser | null = null;
  if (limits.enablePlaywright) {
    try {
      const { chromium } = await import('playwright');
      browser = await chromium.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
      });
    } catch (err) {
      warnings.push(
        `Playwright Chromium unavailable (${err instanceof Error ? err.message : 'launch failed'}); using static HTML extractor.`,
      );
      browser = null;
    }
  }

  const crawlSingleItem = async (item: { url: string; depth: number }): Promise<void> => {
    if (pages.length >= limits.maxPagesPerWebsite) {
      limitsReached.add('max_pages');
      skippedPages.push({ url: item.url, reason: `Maximum page limit (${limits.maxPagesPerWebsite}) reached` });
      return;
    }
    if (limits.totalCrawlDurationMs > 0 && Date.now() - startTime >= limits.totalCrawlDurationMs) {
      limitsReached.add('max_duration');
      skippedPages.push({ url: item.url, reason: `Maximum crawl duration (${Math.round(limits.totalCrawlDurationMs / 1000)}s) reached` });
      return;
    }
    if (options.isCancelled && (await options.isCancelled())) {
      limitsReached.add('cancelled');
      skippedPages.push({ url: item.url, reason: 'Job cancelled by user' });
      return;
    }
    if (!isPathAllowed(item.url)) {
      skippedPages.push({ url: item.url, reason: 'Blocked by robots.txt Disallow rule' });
      warnings.push(`Skipped ${item.url} due to robots.txt Disallow rule.`);
      return;
    }

    let lastErr: unknown = null;
    const totalAttempts = 1 + limits.retryFailedPages;
    let pageRes: (CrawlResult & { internalLinks?: string[]; headings?: string[] }) | null = null;

    for (let attempt = 0; attempt < totalAttempts; attempt++) {
      try {
        if (browser) {
          try {
            pageRes = await crawlPageWithPlaywright(browser, item.url, validatedStart, limits, validateUrl);
          } catch (pwErr) {
            // Automatic fallback to static HTML crawler if JS rendering fails on this page
            pageRes = await crawlWebsiteSafely(item.url, {
              maxRedirects: limits.maxRedirectsPerUrl,
              maxBytes: limits.maxExtractedContentBytesPerPage,
              timeoutMs: limits.pageNavigationTimeoutMs,
              validateUrlFn: validateUrl,
            });
            if (pwErr instanceof Error) {
              warnings.push(`Static fallback used for ${item.url}: ${pwErr.message}`);
            }
          }
        } else {
          pageRes = await crawlWebsiteSafely(item.url, {
            maxRedirects: limits.maxRedirectsPerUrl,
            maxBytes: limits.maxExtractedContentBytesPerPage,
            timeoutMs: limits.pageNavigationTimeoutMs,
            validateUrlFn: validateUrl,
          });
        }
        break;
      } catch (err) {
        lastErr = err;
        if (attempt + 1 < totalAttempts) {
          await new Promise((r) => setTimeout(r, 200));
        }
      }
    }

    if (!pageRes) {
      failedUrls.push({
        url: item.url,
        reason: lastErr instanceof Error ? lastErr.message : 'Crawl failed',
      });
      return;
    }

    const contentHash = crypto.createHash('sha256').update(pageRes.content).digest('hex');
    if (seenHashes.has(contentHash)) {
      skippedPages.push({ url: item.url, reason: 'Duplicate page content' });
      return;
    }

    if (pages.length >= limits.maxPagesPerWebsite) {
      limitsReached.add('max_pages');
      skippedPages.push({ url: item.url, reason: `Maximum page limit (${limits.maxPagesPerWebsite}) reached` });
      return;
    }

    seenHashes.add(contentHash);
    const mode = pageRes.renderMode ?? 'static_fallback';
    if (mode === 'playwright') jsRenderedPages += 1;
    else staticFallbackPages += 1;

    const internalLinks = pageRes.internalLinks ?? [];
    if (item.depth < limits.maxCrawlDepth) {
      for (const link of internalLinks) {
        if (!visitedUrls.has(link) && !queuedSet.has(link)) {
          queuedSet.add(link);
          queue.push({ url: link, depth: item.depth + 1, priority: scoreUrlPriority(link, item.depth + 1) });
        }
      }
    } else if (internalLinks.length > 0) {
      limitsReached.add('max_depth');
    }

    pages.push({
      url: pageRes.url,
      title: pageRes.title,
      content: pageRes.content.slice(0, limits.maxExtractedContentBytesPerPage),
      contentHash,
      headings: pageRes.headings ?? [],
      internalLinks,
      renderMode: mode,
    });

    options.onProgress?.({
      discovered: visitedUrls.size + queue.length,
      processed: pages.length,
      skipped: skippedPages.length,
      jsRendered: jsRenderedPages,
      staticFallback: staticFallbackPages,
      currentUrl: item.url,
    });
  };

  try {
    while (queue.length > 0 && pages.length < limits.maxPagesPerWebsite) {
      if (limits.totalCrawlDurationMs > 0 && Date.now() - startTime >= limits.totalCrawlDurationMs) {
        limitsReached.add('max_duration');
        break;
      }
      if (options.isCancelled && (await options.isCancelled())) {
        limitsReached.add('cancelled');
        break;
      }

      // Sort queue by priority descending so homepage/about/products/services/FAQ/contact go first
      queue.sort((a, b) => b.priority - a.priority);

      const batch: { url: string; depth: number }[] = [];
      const remainingSlots = Math.max(1, limits.maxPagesPerWebsite - pages.length);
      const batchSize = Math.min(limits.maxConcurrentBrowserPages, remainingSlots, queue.length);

      while (batch.length < batchSize && queue.length > 0) {
        const next = queue.shift()!;
        if (visitedUrls.has(next.url)) continue;
        visitedUrls.add(next.url);
        batch.push(next);
      }

      if (batch.length === 0) break;
      await Promise.all(batch.map((item) => crawlSingleItem(item)));
    }

    // Record any remaining queued URLs skipped due to hitting limits
    if (queue.length > 0 && (pages.length >= limits.maxPagesPerWebsite || limitsReached.has('max_duration'))) {
      if (pages.length >= limits.maxPagesPerWebsite) limitsReached.add('max_pages');
      const reason = limitsReached.has('max_duration')
        ? `Maximum crawl duration (${Math.round(limits.totalCrawlDurationMs / 1000)}s) reached`
        : `Maximum page limit (${limits.maxPagesPerWebsite}) reached`;
      for (const leftover of queue.slice(0, 30)) {
        skippedPages.push({ url: leftover.url, reason });
      }
    }
  } finally {
    if (browser) {
      await browser.close().catch(() => undefined);
    }
  }

  return {
    startUrl: startNorm,
    pages,
    discoveredCount: visitedUrls.size + queue.length,
    skippedPages,
    failedUrls,
    jsRenderedPages,
    staticFallbackPages,
    limitsReached: Array.from(limitsReached),
    limitsApplied: limits,
    warnings,
  };
}
