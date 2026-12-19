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

export function extractReadableContentFromHtml(html: string, fallbackUrl: string): { title: string; content: string } {
  const $ = cheerio.load(html);
  $('script, style, noscript, iframe, svg, nav, footer, header, form, button').remove();

  const title =
    $('title').first().text().trim() ||
    $('h1').first().text().trim() ||
    new URL(fallbackUrl).hostname;

  const mainContainer = $('main, article, [role="main"]').first();
  const root = mainContainer.length > 0 ? mainContainer : $('body');

  const blocks: string[] = [];
  root.find('h1, h2, h3, h4, p, li, td, th').each((_, el) => {
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (text.length >= 20) {
      blocks.push(text);
    }
  });

  const combined =
    blocks.length > 0
      ? Array.from(new Set(blocks)).join('\n\n')
      : root.text().replace(/\s+/g, ' ').trim();

  return {
    title: title.slice(0, 140),
    content: combined.slice(0, 60_000),
  };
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

      const { title, content } = extractReadableContentFromHtml(rawBody, currentUrl.toString());
      if (content.length < 30) {
        throw new Error('Could not extract sufficient readable text from this page.');
      }

      return {
        url: currentUrl.toString(),
        title,
        content,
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
