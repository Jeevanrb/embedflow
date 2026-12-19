import dns from 'node:dns/promises';
import net from 'node:net';
import * as cheerio from 'cheerio';

export interface CrawlResult {
  url: string;
  title: string;
  content: string;
}

const MAX_REDIRECTS = 3;
const MAX_RESPONSE_BYTES = 1_500_000; // 1.5 MB
const CRAWL_TIMEOUT_MS = 8_000;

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

  const title =
    $('title').first().text().trim() ||
    $('h1').first().text().trim() ||
    new URL(fallbackUrl).hostname;

  const mainContainer = $('main, article, [role="main"]').first();
  const root = mainContainer.length > 0 ? mainContainer : $('body');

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
    content: combined.slice(0, 60_000),
    scriptSrcs,
  };
}

/** Extract meaningful human-readable product/service copy from client-rendered JS SPA bundles */
function extractReadableTextFromJsBundle(jsSource: string): string {
  const strings: string[] = [];
  const seen = new Set<string>();
  const regex = /(["'`])((?:\\.|(?!\1)[^\\]){18,320})\1/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(jsSource)) !== null && strings.length < 180) {
    const raw = match[2]
      .replace(/\\n/g, ' ')
      .replace(/\\"/g, '"')
      .replace(/\\'/g, "'")
      .replace(/\s+/g, ' ')
      .trim();

    // Must look like natural human text (multiple words, letters, not code/CSS/URLs/SVG paths)
    if (
      raw.length < 18 ||
      raw.length > 300 ||
      !/[a-zA-Z]{3,}/.test(raw) ||
      !/\s/.test(raw) ||
      /^(https?:|\/assets\/|M\d+[\s,]|rgb\(|rgba\(|linear-gradient|translate|rotate|scale|cubic-bezier|flex |grid |bg-|text-|border-|rounded-)/i.test(raw) ||
      /[{};=<>]|=>|function\(|import\s|export\s|className|xmlns/.test(raw)
    ) {
      continue;
    }

    if (!seen.has(raw)) {
      seen.add(raw);
      strings.push(raw);
    }
  }

  return strings.join('\n');
}

export async function crawlWebsiteSafely(rawUrl: string): Promise<CrawlResult> {
  let currentUrl = await validatePublicCrawlUrl(rawUrl);

  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CRAWL_TIMEOUT_MS);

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
        if (redirectCount === MAX_REDIRECTS) {
          throw new Error('Too many redirects while crawling URL.');
        }
        const nextUrl = new URL(location, currentUrl).toString();
        // Revalidate every redirect hop against SSRF rules and DNS
        currentUrl = await validatePublicCrawlUrl(nextUrl);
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
          if (totalBytes > MAX_RESPONSE_BYTES) {
            await reader.cancel();
            throw new Error('Response exceeded maximum allowed size of 1.5 MB.');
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
          content: rawBody.trim().slice(0, 60_000),
        };
      }

      const { title, content, scriptSrcs } = extractReadableContentFromHtml(rawBody, currentUrl.toString());
      let finalContent = content;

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
            if (jsText.length <= MAX_RESPONSE_BYTES) {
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
          finalContent = spaParts.join('\n\n').slice(0, 60_000);
        }
      }

      if (finalContent.length < 24) {
        throw new Error('Could not extract sufficient readable text from this page.');
      }

      return {
        url: currentUrl.toString(),
        title,
        content: finalContent,
      };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('Website crawl timed out after 8 seconds.');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Failed to crawl website after redirects.');
}
