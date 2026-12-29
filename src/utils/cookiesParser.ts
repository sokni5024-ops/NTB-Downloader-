export interface ParsedCookieEntry {
  domain: string;
  includeSubdomains: boolean;
  path: string;
  secure: boolean;
  expires: number; // unix seconds (0 = session)
  name: string;
  value: string;
}

export interface CookieDomainSummary {
  domain: string;
  count: number;
  expiredCount: number;
  sessionCount: number;
}

export interface ParsedCookiesResult {
  format: 'netscape' | 'header' | 'empty';
  entries: ParsedCookieEntry[];
  domains: CookieDomainSummary[];
  totalValid: number;
  totalExpired: number;
}

const MAX_COOKIE_INPUT_LENGTH = 128 * 1024; // 128 KB safety bound

function normalizeDomain(raw: string): string {
  return raw.trim().toLowerCase().replace(/^\./, '');
}

/**
 * Parses Netscape cookies.txt (from "Get cookies.txt LOCALLY" Chrome/Edge extension)
 * supporting multi-site entries, #HttpOnly_ prefixes, and comment lines.
 * Also falls back gracefully to a raw "name=value; name2=value2" Cookie header.
 */
export function parseCookiesText(rawInput: string): ParsedCookiesResult {
  if (!rawInput || typeof rawInput !== 'string') {
    return { format: 'empty', entries: [], domains: [], totalValid: 0, totalExpired: 0 };
  }

  const bounded = rawInput.slice(0, MAX_COOKIE_INPUT_LENGTH);
  const lines = bounded.split(/\r?\n/);
  const entries: ParsedCookieEntry[] = [];
  const nowSec = Math.floor(Date.now() / 1000);
  let sawNetscapeLine = false;
  let totalExpired = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    let line = trimmed;
    if (line.startsWith('#HttpOnly_')) {
      line = line.slice('#HttpOnly_'.length);
    } else if (line.startsWith('#')) {
      continue;
    }

    const parts = line.split('\t');
    if (parts.length >= 7) {
      sawNetscapeLine = true;
      const rawDomain = parts[0].trim();
      const includeSubdomains = parts[1].trim().toUpperCase() === 'TRUE';
      const cookiePath = parts[2].trim() || '/';
      const secure = parts[3].trim().toUpperCase() === 'TRUE';
      const expiresNum = Number(parts[4].trim());
      const expires = Number.isFinite(expiresNum) && expiresNum > 0 ? Math.floor(expiresNum) : 0;
      const name = parts[5].trim();
      const value = parts.slice(6).join('\t').trim();

      if (!rawDomain || !name || /[\r\n;]/.test(name) || /[\r\n]/.test(value)) {
        continue;
      }

      if (expires > 0 && expires < nowSec) {
        totalExpired++;
        continue;
      }

      entries.push({
        domain: normalizeDomain(rawDomain),
        includeSubdomains: includeSubdomains || rawDomain.startsWith('.'),
        path: cookiePath,
        secure,
        expires,
        name,
        value,
      });
    }
  }

  if (sawNetscapeLine) {
    const domainMap = new Map<string, CookieDomainSummary>();
    for (const entry of entries) {
      const existing = domainMap.get(entry.domain) || {
        domain: entry.domain,
        count: 0,
        expiredCount: 0,
        sessionCount: 0,
      };
      existing.count += 1;
      if (entry.expires === 0) existing.sessionCount += 1;
      domainMap.set(entry.domain, existing);
    }

    const domains = Array.from(domainMap.values()).sort((a, b) => b.count - a.count);
    return {
      format: 'netscape',
      entries,
      domains,
      totalValid: entries.length,
      totalExpired,
    };
  }

  // Fallback: single-line "Cookie: a=b; c=d" or "a=b; c=d" header text
  const headerClean = bounded.trim().replace(/^cookie\s*:\s*/i, '');
  const pairs = headerClean.split(';');
  const headerEntries: ParsedCookieEntry[] = [];
  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = pair.slice(0, eqIdx).trim();
    const value = pair.slice(eqIdx + 1).trim();
    if (!name || /[\r\n\t\s]/.test(name) || /[\r\n]/.test(value)) continue;
    headerEntries.push({
      domain: '*',
      includeSubdomains: true,
      path: '/',
      secure: false,
      expires: 0,
      name,
      value,
    });
  }

  if (headerEntries.length === 0) {
    return { format: 'empty', entries: [], domains: [], totalValid: 0, totalExpired: 0 };
  }

  return {
    format: 'header',
    entries: headerEntries,
    domains: [
      {
        domain: 'custom (single link)',
        count: headerEntries.length,
        expiredCount: 0,
        sessionCount: headerEntries.length,
      },
    ],
    totalValid: headerEntries.length,
    totalExpired: 0,
  };
}

export function getMatchingCookieCountForUrl(rawCookiesText: string, targetUrl: string): number {
  const parsed = parseCookiesText(rawCookiesText);
  if (parsed.entries.length === 0) return 0;
  try {
    const url = new URL(targetUrl);
    const host = url.hostname.toLowerCase();
    const path = url.pathname || '/';
    const isHttps = url.protocol === 'https:';

    return parsed.entries.filter((c) => {
      if (c.domain === '*') return true;
      const domainMatch =
        host === c.domain || (c.includeSubdomains && host.endsWith(`.${c.domain}`));
      if (!domainMatch) return false;
      if (c.secure && !isHttps) return false;
      if (c.path && !path.startsWith(c.path)) return false;
      return true;
    }).length;
  } catch {
    return 0;
  }
}

export function summarizeCookieBadge(rawCookiesText: string, fileName?: string): string {
  const parsed = parseCookiesText(rawCookiesText);
  if (parsed.totalValid === 0) return '';
  if (fileName) {
    const shortName = fileName.length > 20 ? `${fileName.slice(0, 17)}...` : fileName;
    return `${shortName} (${parsed.totalValid})`;
  }
  if (parsed.format === 'netscape') {
    return `${parsed.domains.length} sites · ${parsed.totalValid} cookies`;
  }
  return `${parsed.totalValid} cookies`;
}
