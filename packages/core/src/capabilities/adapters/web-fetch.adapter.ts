import type { CapabilityAdapter } from '../adapter-interface';
import type { CapabilityId } from '@victor/shared';

const BLOCKED_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1', '[::1]']);

function isPrivateOrBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().trim();
  if (BLOCKED_HOSTS.has(lower)) return true;
  if (lower.endsWith('.local') || lower.endsWith('.internal') || lower.endsWith('.localhost')) {
    return true;
  }
  if (/^10\.\d+\.\d+\.\d+$/.test(lower)) return true;
  if (/^192\.168\.\d+\.\d+$/.test(lower)) return true;
  if (/^169\.254\.\d+\.\d+$/.test(lower)) return true;
  const match172 = /^172\.(\d+)\.\d+\.\d+$/.exec(lower);
  if (match172) {
    const second = Number.parseInt(match172[1], 10);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export function validatePublicHttpUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported URL protocol '${parsed.protocol}'. Only http/https allowed.`);
  }
  if (!parsed.hostname || isPrivateOrBlockedHostname(parsed.hostname)) {
    throw new Error(`Access to private or loopback host '${parsed.hostname}' is blocked.`);
  }
  return parsed;
}

export function extractReadableTextFromHtml(html: string, maxChars: number = 10000): {
  title?: string;
  text: string;
} {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch?.[1]?.replace(/\s+/g, ' ').trim();

  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();

  const text = stripped.length > maxChars ? `${stripped.slice(0, maxChars - 3).trimEnd()}...` : stripped;
  return { title, text };
}

export const webFetchAdapter: CapabilityAdapter = {
  capabilityId: 'vic.web.fetch' as CapabilityId,
  version: '1.0.0',
  execute: async (params, context) => {
    const rawUrl = String(params.url ?? '').trim();
    if (!rawUrl) {
      throw new Error('url parameter is required.');
    }
    const target = validatePublicHttpUrl(rawUrl);

    const controller = new AbortController();
    const timeoutMs = context?.timeoutMs ?? 12000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(target.toString(), {
        method: 'GET',
        headers: {
          'User-Agent': 'VictorNoctis-ResearchBot/1.0',
          Accept: 'text/html, text/plain, application/json',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} fetching ${target.hostname}`);
      }

      const contentType = response.headers.get('content-type') || 'text/plain';
      const rawBody = await response.text();
      const extracted = contentType.includes('html')
        ? extractReadableTextFromHtml(rawBody)
        : {
            title: target.hostname,
            text: rawBody.length > 10000 ? `${rawBody.slice(0, 9997)}...` : rawBody,
          };

      return {
        data: {
          url: target.toString(),
          title: extracted.title ?? target.hostname,
          contentType,
          text: extracted.text,
          length: extracted.text.length,
        },
        evidence: {
          verified: true,
          verificationLevel: 'external_receipt',
          verifier: `http_fetch:${target.hostname}`,
        },
      };
    } finally {
      clearTimeout(timer);
    }
  },
  checkHealth: async () => ({ status: 'healthy', latencyMs: 10 }),
};
