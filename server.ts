import express, { type Request, type Response } from 'express';
import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const DOUYIN_HOSTS = new Set([
  'douyin.com',
  'www.douyin.com',
  'v.douyin.com',
  'm.douyin.com',
  'iesdouyin.com',
  'www.iesdouyin.com',
]);

const KUAISHOU_HOSTS = new Set([
  'kuaishou.com',
  'www.kuaishou.com',
  'v.kuaishou.com',
  'm.kuaishou.com',
  'live.kuaishou.com',
  'chenzhongtech.com',
  'v.m.chenzhongtech.com',
  'm.chenzhongtech.com',
  'gifshow.com',
  'm.gifshow.com',
  'kwai.com',
  'www.kwai.com',
  'm.kwai.com',
]);

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'music.youtube.com',
]);

const TIKTOK_HOSTS = new Set([
  'tiktok.com',
  'www.tiktok.com',
  'm.tiktok.com',
  'vm.tiktok.com',
  'vt.tiktok.com',
  'tiktokv.com',
]);

const HONGGUO_HOSTS = new Set([
  'hongguoduanju.com',
  'www.hongguoduanju.com',
  'm.hongguoduanju.com',
  'hongguo.com',
  'www.hongguo.com',
  'novelquickapp.com',
  'www.novelquickapp.com',
  'fanqienovel.com',
  'www.fanqienovel.com',
  'changdunovel.com',
  'www.changdunovel.com',
  'fqnovel.com',
  'www.fqnovel.com',
]);

const TIKTOK_CDN_SUFFIXES = [
  '.tiktokcdn.com',
  '.tiktokcdn-us.com',
  '.tiktokcdn-eu.com',
  '.tiktokv.com',
  '.muscdn.com',
  '.byteoversea.com',
  '.ibytedtos.com',
  '.ttwstatic.com',
];

const HONGGUO_CDN_SUFFIXES = [
  '.fqnovelvod.com',
  '.novelfm.com',
  '.byteimg.com',
  '.zjcdn.com',
  '.douyinvod.com',
  '.pstatp.com',
  '.snssdk.com',
  '.bytedance.com',
  '.amemv.com',
  '.fqnovel.com',
  '.hongguoduanju.com',
];

const MEDIA_CDN_SUFFIXES = [
  '.douyinpic.com',
  '.byteimg.com',
  '.snssdk.com',
  '.amemv.com',
  '.pstatp.com',
  '.zjcdn.com',
  '.douyinvod.com',
  '.bytedance.com',
  '.kwaicdn.com',
  '.yximgs.com',
  '.kwimgs.com',
  '.kwcdn.com',
  '.kspkg.com',
  '.ytimg.com',
  '.tiktokcdn.com',
  '.tiktokcdn-us.com',
  '.tiktokcdn-eu.com',
  '.tiktokv.com',
  '.muscdn.com',
  '.ibytedtos.com',
  '.byteoversea.com',
  '.fqnovelvod.com',
  '.novelfm.com',
];

type SupportedPlatform = 'douyin' | 'kuaishou' | 'tiktok' | 'hongguo' | 'youtube';

function isKuaishouCdnHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host.endsWith('.kwaicdn.com') ||
    host.endsWith('.yximgs.com') ||
    host.endsWith('.kwimgs.com') ||
    host.endsWith('.kwcdn.com') ||
    host.endsWith('.kspkg.com')
  );
}

function isKuaishouVideoCdnHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host.endsWith('.kwaicdn.com') ||
    host.endsWith('.kwimgs.com') ||
    host.endsWith('.kwcdn.com') ||
    host.endsWith('.kspkg.com')
  );
}

function isTikTokCdnHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return TIKTOK_CDN_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

function isHongguoCdnHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return HONGGUO_CDN_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

function isYouTubeThumbHost(hostname: string): boolean {
  return hostname.toLowerCase().endsWith('.ytimg.com');
}

function isYouTubeStreamHost(hostname: string): boolean {
  return hostname.toLowerCase().endsWith('.googlevideo.com');
}

function detectHostPlatform(hostname: string): SupportedPlatform | null {
  const host = hostname.toLowerCase();
  if (DOUYIN_HOSTS.has(host) || host.endsWith('.douyin.com') || host.endsWith('.iesdouyin.com')) {
    return 'douyin';
  }
  if (
    KUAISHOU_HOSTS.has(host) ||
    host.endsWith('.kuaishou.com') ||
    host.endsWith('.chenzhongtech.com') ||
    host.endsWith('.gifshow.com') ||
    host.endsWith('.kwai.com') ||
    isKuaishouVideoCdnHost(host)
  ) {
    return 'kuaishou';
  }
  if (TIKTOK_HOSTS.has(host) || host.endsWith('.tiktok.com') || isTikTokCdnHost(host)) {
    return 'tiktok';
  }
  if (
    HONGGUO_HOSTS.has(host) ||
    host.endsWith('.hongguoduanju.com') ||
    host.endsWith('.hongguo.com') ||
    host.endsWith('.novelquickapp.com') ||
    host.endsWith('.fanqienovel.com') ||
    host.endsWith('.changdunovel.com') ||
    host.endsWith('.fqnovel.com') ||
    host.endsWith('.fqnovelvod.com') ||
    host.endsWith('.novelfm.com')
  ) {
    return 'hongguo';
  }
  if (YOUTUBE_HOSTS.has(host)) {
    return 'youtube';
  }
  return null;
}

const MAX_COOKIE_TEXT_LENGTH = 128 * 1024;

/**
 * Parses a Netscape cookies.txt (from "Get cookies.txt LOCALLY") or raw Cookie header
 * and returns ONLY the sanitized "name=value; ..." header matching targetUrl.
 * Never logs cookie values.
 */
function resolveCookieHeaderForUrl(rawCookieInput: string, targetUrl: string): string {
  if (!rawCookieInput || typeof rawCookieInput !== 'string') return '';
  const bounded = rawCookieInput.slice(0, MAX_COOKIE_TEXT_LENGTH);

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(targetUrl);
  } catch {
    return '';
  }

  const host = parsedUrl.hostname.toLowerCase();
  const reqPath = parsedUrl.pathname || '/';
  const isHttps = parsedUrl.protocol === 'https:';
  const nowSec = Math.floor(Date.now() / 1000);

  const lines = bounded.split(/\r?\n/);
  const matchedPairs: string[] = [];
  const seenNames = new Set<string>();
  let sawNetscapeLine = false;

  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#HttpOnly_')) {
      line = line.slice('#HttpOnly_'.length);
    } else if (line.startsWith('#')) {
      continue;
    }

    const parts = line.split('\t');
    if (parts.length >= 7) {
      sawNetscapeLine = true;
      const rawDomain = parts[0].trim().toLowerCase();
      const domain = rawDomain.replace(/^\./, '');
      const includeSubdomains = parts[1].trim().toUpperCase() === 'TRUE' || rawDomain.startsWith('.');
      const cookiePath = parts[2].trim() || '/';
      const secure = parts[3].trim().toUpperCase() === 'TRUE';
      const expiresNum = Number(parts[4].trim());
      const expires = Number.isFinite(expiresNum) && expiresNum > 0 ? Math.floor(expiresNum) : 0;
      const name = parts[5].trim();
      const value = parts.slice(6).join('\t').trim();

      if (!domain || !name || /[\r\n;\x00-\x1f]/.test(name) || /[\r\n\x00-\x1f]/.test(value)) {
        continue;
      }
      if (expires > 0 && expires < nowSec) continue;
      if (secure && !isHttps) continue;

      const domainMatches =
        host === domain || (includeSubdomains && host.endsWith(`.${domain}`));
      if (!domainMatches) continue;
      if (!reqPath.startsWith(cookiePath)) continue;

      if (!seenNames.has(name)) {
        seenNames.add(name);
        matchedPairs.push(`${name}=${value}`);
      }
    }
  }

  if (sawNetscapeLine) {
    return matchedPairs.join('; ');
  }

  // Fallback for single-link raw "Cookie: a=b; c=d" input
  const cleanedHeader = bounded.trim().replace(/^cookie\s*:\s*/i, '');
  if (/[\r\n\x00-\x1f]/.test(cleanedHeader)) return '';
  for (const pair of cleanedHeader.split(';')) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = pair.slice(0, eqIdx).trim();
    const value = pair.slice(eqIdx + 1).trim();
    if (!name || /[\s;=\r\n\x00-\x1f]/.test(name) || /[\r\n\x00-\x1f]/.test(value)) continue;
    if (!seenNames.has(name)) {
      seenNames.add(name);
      matchedPairs.push(`${name}=${value}`);
    }
  }
  return matchedPairs.join('; ');
}

interface GenericDramaCachedStream {
  id: string;
  platform: 'tiktok' | 'hongguo';
  referer: string;
  qualities: Array<{
    label: string;
    height: number;
    width: number;
    bitrate: number;
    codec: string;
    size: number;
    url: string;
    cookieHeader?: string;
  }>;
  expiresAt: number;
}

const GENERIC_CACHE_MAX = 500;
const GENERIC_CACHE_TTL_MS = 15 * 60 * 1000;
const genericStreamCache = new Map<string, GenericDramaCachedStream>();

function setCachedGenericStream(entry: Omit<GenericDramaCachedStream, 'expiresAt'>): void {
  const now = Date.now();
  for (const [k, v] of genericStreamCache) {
    if (v.expiresAt <= now) genericStreamCache.delete(k);
  }
  while (genericStreamCache.size >= GENERIC_CACHE_MAX) {
    const oldestKey = genericStreamCache.keys().next().value;
    if (!oldestKey) break;
    genericStreamCache.delete(oldestKey);
  }
  genericStreamCache.set(entry.id, {
    ...entry,
    expiresAt: now + GENERIC_CACHE_TTL_MS,
  });
}

function getCachedGenericStream(id: string): GenericDramaCachedStream | null {
  const entry = genericStreamCache.get(id);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    genericStreamCache.delete(id);
    return null;
  }
  return entry;
}

function unescapeJsonUrlString(raw: string): string {
  return raw
    .replace(/\\u002F/gi, '/')
    .replace(/\\u0026/gi, '&')
    .replace(/\\u003D/gi, '=')
    .replace(/\\u003F/gi, '?')
    .replace(/\\\//g, '/')
    .replace(/&amp;/g, '&');
}

function findBestMediaUrlsInText(
  text: string,
  platform: 'tiktok' | 'hongguo'
): string[] {
  const normalized = unescapeJsonUrlString(text);
  const urlMatches = normalized.match(/https?:\/\/[^\s"'<>\\]+/gi) || [];
  const results: string[] = [];
  const seen = new Set<string>();

  for (const raw of urlMatches) {
    const cleaned = raw.replace(/[.,;!?)\]]+$/, '');
    if (seen.has(cleaned)) continue;
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      const host = parsed.hostname.toLowerCase();
      const allowed =
        platform === 'tiktok' ? isTikTokCdnHost(host) : isHongguoCdnHost(host);
      if (!allowed) continue;

      const lowerPath = (parsed.pathname + parsed.search).toLowerCase();
      const looksLikeVideo =
        lowerPath.includes('.mp4') ||
        lowerPath.includes('video/tos') ||
        lowerPath.includes('mime_type=video') ||
        lowerPath.includes('/video/') ||
        lowerPath.includes('aweme/v1/play');
      if (!looksLikeVideo) continue;

      seen.add(cleaned);
      results.push(cleaned);
      if (results.length >= 6) break;
    } catch {
      continue;
    }
  }
  return results;
}

async function fetchHtmlWithSafeRedirects(
  startUrl: string,
  referer: string,
  rawCookies: string,
  allowedHostCheck: (hostname: string) => boolean
): Promise<{ finalUrl: string; html: string; status: number }> {
  let currentUrl = startUrl;
  const maxRedirects = 5;
  const desktopUa =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const safeUrl = await assertSafeExternalUrl(currentUrl);
    if (!safeUrl || !allowedHostCheck(safeUrl.hostname)) {
      throw new Error('Blocked unsafe or unsupported redirect target.');
    }

    const cookieHeader = resolveCookieHeaderForUrl(rawCookies, safeUrl.toString());
    const headers: Record<string, string> = {
      'User-Agent': desktopUa,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9,zh-CN;q=0.8',
      Referer: referer,
    };
    if (cookieHeader) {
      headers.Cookie = cookieHeader;
    }

    const res = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers,
      signal: AbortSignal.timeout(15000),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      void res.body?.cancel().catch(() => {});
      if (!location) {
        return { finalUrl: safeUrl.toString(), html: '', status: res.status };
      }
      currentUrl = new URL(location, safeUrl.toString()).toString();
      continue;
    }

    const html = await res.text();
    return { finalUrl: safeUrl.toString(), html, status: res.status };
  }

  throw new Error('Too many redirects while fetching video page.');
}

async function probeDirectVideoUrl(
  rawUrl: string,
  referer: string,
  rawCookies: string,
  allowedCdnCheck: (hostname: string) => boolean
): Promise<{ size: number; contentType: string; cookieHeader: string }> {
  const safeUrl = await assertSafeExternalUrl(rawUrl);
  if (!safeUrl || !allowedCdnCheck(safeUrl.hostname)) {
    throw new Error('Invalid or unsupported direct CDN video URL.');
  }

  const cookieHeader = resolveCookieHeaderForUrl(rawCookies, safeUrl.toString());
  const headers: Record<string, string> = {
    Referer: referer,
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  };
  if (cookieHeader) {
    headers.Cookie = cookieHeader;
  }

  let res = await fetch(safeUrl.toString(), {
    method: 'HEAD',
    redirect: 'error',
    headers,
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok || res.status === 405 || res.status === 403) {
    void res.body?.cancel().catch(() => {});
    res = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'error',
      headers: { ...headers, Range: 'bytes=0-0' },
      signal: AbortSignal.timeout(10000),
    });
    void res.body?.cancel().catch(() => {});
  }

  if (!res.ok && res.status !== 206) {
    throw new Error(`CDN link returned HTTP ${res.status}. Please check link expiration or cookies.`);
  }

  const contentType = res.headers.get('content-type') || 'video/mp4';
  const contentRange = res.headers.get('content-range') || '';
  const totalFromRange = contentRange.match(/\/(\d+)$/)?.[1];
  const size = Number(totalFromRange || res.headers.get('content-length') || 0);

  return { size, contentType, cookieHeader };
}

function extractMetaContent(html: string, propertyName: string): string {
  const escaped = propertyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m1 = html.match(
    new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`, 'i')
  );
  if (m1?.[1]) return m1[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim();
  const m2 = html.match(
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`, 'i')
  );
  if (m2?.[1]) return m2[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim();
  return '';
}

async function parseViaTikTok(rawUrl: string, rawCookies: string) {
  const trimmed = rawUrl.trim();
  const parsed = new URL(trimmed);
  const hash = crypto.createHash('sha256').update(trimmed).digest('hex').slice(0, 12);

  // Direct TikTok CDN MP4 link
  if (isTikTokCdnHost(parsed.hostname)) {
    const probed = await probeDirectVideoUrl(
      trimmed,
      'https://www.tiktok.com/',
      rawCookies,
      isTikTokCdnHost
    );
    const id = `tt_cdn_${hash}`;
    setCachedGenericStream({
      id,
      platform: 'tiktok',
      referer: 'https://www.tiktok.com/',
      qualities: [
        {
          label: 'HD (MP4)',
          height: 0,
          width: 0,
          bitrate: 0,
          codec: 'h264',
          size: probed.size,
          url: trimmed,
          cookieHeader: probed.cookieHeader || undefined,
        },
      ],
    });
    return {
      platform: 'tiktok' as const,
      sourceUrl: trimmed,
      awemeId: id,
      title: `TikTok_Drama_${hash.slice(0, 6)}`,
      author: 'TikTok Creator',
      cover: '',
      duration: 0,
      mediaType: 'video' as const,
      images: [] as string[],
      qualities: [
        { label: 'HD (MP4)', height: 0, width: 0, bitrate: 0, codec: 'h264', size: probed.size },
      ],
      hasAudio: false,
    };
  }

  const { finalUrl, html } = await fetchHtmlWithSafeRedirects(
    trimmed,
    'https://www.tiktok.com/',
    rawCookies,
    (h) => TIKTOK_HOSTS.has(h.toLowerCase()) || h.toLowerCase().endsWith('.tiktok.com')
  );

  const videoIdMatch = finalUrl.match(/\/video\/(\d+)/) || finalUrl.match(/item_id=(\d+)/);
  const videoId = videoIdMatch?.[1] || hash;
  const cacheId = `tt_${videoId}`;

  let title = extractMetaContent(html, 'og:title') || '';
  let author = 'TikTok Creator';
  let cover = extractMetaContent(html, 'og:image') || '';
  let duration = 0;
  const foundUrls: Array<{ label: string; height: number; width: number; size: number; url: string }> = [];

  // Parse __UNIVERSAL_DATA_FOR_REHYDRATION__
  const univMatch = html.match(
    /<script[^>]+id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/i
  );
  if (univMatch?.[1]) {
    try {
      const json = JSON.parse(univMatch[1]) as Record<string, any>;
      const itemStruct =
        json?.__DEFAULT_SCOPE__?.['webapp.video-detail']?.itemInfo?.itemStruct;
      if (itemStruct) {
        if (typeof itemStruct.desc === 'string' && itemStruct.desc.trim()) {
          title = itemStruct.desc.trim().slice(0, 180);
        }
        if (itemStruct.author?.nickname || itemStruct.author?.uniqueId) {
          author = String(itemStruct.author.nickname || itemStruct.author.uniqueId).slice(0, 80);
        }
        if (itemStruct.video?.cover || itemStruct.video?.originCover) {
          cover = String(itemStruct.video.cover || itemStruct.video.originCover);
        }
        if (itemStruct.video?.duration) {
          duration = Number(itemStruct.video.duration) * 1000;
        }
        const playUrl = itemStruct.video?.playAddr || itemStruct.video?.downloadAddr;
        if (typeof playUrl === 'string' && playUrl.startsWith('http')) {
          const parsedStream = new URL(playUrl);
          if (isTikTokCdnHost(parsedStream.hostname)) {
            foundUrls.push({
              label: itemStruct.video?.height ? `${itemStruct.video.height}p (MP4)` : 'HD (MP4)',
              height: Number(itemStruct.video?.height || 0),
              width: Number(itemStruct.video?.width || 0),
              size: 0,
              url: playUrl,
            });
          }
        }
      }
    } catch {
      // Fall through to generic URL scan
    }
  }

  // Fallback: scan HTML for allowlisted TikTok video CDN URLs
  if (foundUrls.length === 0) {
    for (const candidate of findBestMediaUrlsInText(html, 'tiktok')) {
      foundUrls.push({
        label: foundUrls.length === 0 ? 'HD (MP4)' : `Stream ${foundUrls.length + 1} (MP4)`,
        height: 0,
        width: 0,
        size: 0,
        url: candidate,
      });
    }
  }

  if (foundUrls.length === 0) {
    const hasCookie = Boolean(resolveCookieHeaderForUrl(rawCookies, finalUrl));
    throw new Error(
      hasCookie
        ? 'Could not extract a playable TikTok video stream with this cookie. Please export fresh cookies.txt from the logged-in TikTok tab or paste the direct MP4 link.'
        : 'TikTok requires a valid cookies.txt for this Short Drama link. Upload cookies.txt from Get cookies.txt LOCALLY and retry.'
    );
  }

  const streamCookie = resolveCookieHeaderForUrl(rawCookies, foundUrls[0].url);
  setCachedGenericStream({
    id: cacheId,
    platform: 'tiktok',
    referer: 'https://www.tiktok.com/',
    qualities: foundUrls.map((q) => ({
      ...q,
      bitrate: 0,
      codec: 'h264',
      cookieHeader: resolveCookieHeaderForUrl(rawCookies, q.url) || streamCookie || undefined,
    })),
  });

  if (!title) {
    title = `TikTok_Drama_${videoId}`;
  }

  return {
    platform: 'tiktok' as const,
    sourceUrl: trimmed,
    awemeId: cacheId,
    title,
    author,
    cover,
    duration,
    mediaType: 'video' as const,
    images: [] as string[],
    qualities: foundUrls.map((q) => ({
      label: q.label,
      height: q.height,
      width: q.width,
      bitrate: 0,
      codec: 'h264',
      size: q.size,
    })),
    hasAudio: false,
  };
}

async function parseViaHongguo(rawUrl: string, rawCookies: string) {
  const trimmed = rawUrl.trim();
  const parsed = new URL(trimmed);
  const hash = crypto.createHash('sha256').update(trimmed).digest('hex').slice(0, 12);
  const isHongguoHost = (h: string) => {
    const lower = h.toLowerCase();
    return (
      HONGGUO_HOSTS.has(lower) ||
      lower.endsWith('.hongguoduanju.com') ||
      lower.endsWith('.hongguo.com') ||
      lower.endsWith('.novelquickapp.com') ||
      lower.endsWith('.fanqienovel.com') ||
      lower.endsWith('.changdunovel.com') ||
      lower.endsWith('.fqnovel.com') ||
      lower.endsWith('.fqnovelvod.com') ||
      lower.endsWith('.novelfm.com')
    );
  };

  // Direct Hongguo/ByteDance CDN MP4 link
  if (
    (parsed.pathname.toLowerCase().endsWith('.mp4') ||
      parsed.search.toLowerCase().includes('mime_type=video')) &&
    isHongguoCdnHost(parsed.hostname)
  ) {
    const probed = await probeDirectVideoUrl(
      trimmed,
      'https://www.hongguoduanju.com/',
      rawCookies,
      isHongguoCdnHost
    );
    const id = `hg_cdn_${hash}`;
    setCachedGenericStream({
      id,
      platform: 'hongguo',
      referer: 'https://www.hongguoduanju.com/',
      qualities: [
        {
          label: 'HD (MP4)',
          height: 0,
          width: 0,
          bitrate: 0,
          codec: 'h264',
          size: probed.size,
          url: trimmed,
          cookieHeader: probed.cookieHeader || undefined,
        },
      ],
    });
    return {
      platform: 'hongguo' as const,
      sourceUrl: trimmed,
      awemeId: id,
      title: `Hongguo_Drama_${hash.slice(0, 6)}`,
      author: 'Hongguo Short Drama',
      cover: '',
      duration: 0,
      mediaType: 'video' as const,
      images: [] as string[],
      qualities: [
        { label: 'HD (MP4)', height: 0, width: 0, bitrate: 0, codec: 'h264', size: probed.size },
      ],
      hasAudio: false,
    };
  }

  const { finalUrl, html } = await fetchHtmlWithSafeRedirects(
    trimmed,
    'https://www.hongguoduanju.com/',
    rawCookies,
    isHongguoHost
  );

  const epIdMatch =
    finalUrl.match(/(?:video_id|vid|item_id|series_id|episode_id)[=/](\d{6,24})/i) ||
    finalUrl.match(/\/(\d{10,24})/);
  const episodeId = epIdMatch?.[1] || hash;
  const cacheId = `hg_${episodeId}`;

  const title =
    extractMetaContent(html, 'og:title') ||
    html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim().slice(0, 160) ||
    `Hongguo_Drama_${episodeId}`;
  const cover = extractMetaContent(html, 'og:image') || '';

  const foundUrls = findBestMediaUrlsInText(html, 'hongguo');
  if (foundUrls.length === 0) {
    const hasCookie = Boolean(resolveCookieHeaderForUrl(rawCookies, finalUrl));
    throw new Error(
      hasCookie
        ? 'Could not extract a Hongguo video stream from this page. Please export fresh cookies.txt from the logged-in Hongguo tab or paste the direct MP4 URL.'
        : 'Hongguo Short Drama requires your cookies.txt for this link. Upload cookies.txt from Get cookies.txt LOCALLY and retry.'
    );
  }

  setCachedGenericStream({
    id: cacheId,
    platform: 'hongguo',
    referer: 'https://www.hongguoduanju.com/',
    qualities: foundUrls.map((url, idx) => ({
      label: idx === 0 ? 'HD (MP4)' : `Stream ${idx + 1} (MP4)`,
      height: 0,
      width: 0,
      bitrate: 0,
      codec: 'h264',
      size: 0,
      url,
      cookieHeader: resolveCookieHeaderForUrl(rawCookies, url) || undefined,
    })),
  });

  return {
    platform: 'hongguo' as const,
    sourceUrl: trimmed,
    awemeId: cacheId,
    title,
    author: 'Hongguo Short Drama',
    cover,
    duration: 0,
    mediaType: 'video' as const,
    images: [] as string[],
    qualities: foundUrls.map((_, idx) => ({
      label: idx === 0 ? 'HD (MP4)' : `Stream ${idx + 1} (MP4)`,
      height: 0,
      width: 0,
      bitrate: 0,
      codec: 'h264',
      size: 0,
    })),
    hasAudio: false,
  };
}

interface YouTubeCachedStream {
  videoId: string;
  qualities: Array<{
    label: string;
    height: number;
    width: number;
    bitrate: number;
    codec: string;
    size: number;
    url: string;
    mimeType: string;
  }>;
  expiresAt: number;
}

const YOUTUBE_CACHE_MAX = 300;
const YOUTUBE_CACHE_TTL_MS = 15 * 60 * 1000;
const youtubeStreamCache = new Map<string, YouTubeCachedStream>();

function setCachedYouTubeVideo(entry: Omit<YouTubeCachedStream, 'expiresAt'>): void {
  const now = Date.now();
  for (const [key, val] of youtubeStreamCache) {
    if (val.expiresAt <= now) {
      youtubeStreamCache.delete(key);
    }
  }
  while (youtubeStreamCache.size >= YOUTUBE_CACHE_MAX) {
    const oldestKey = youtubeStreamCache.keys().next().value;
    if (!oldestKey) break;
    youtubeStreamCache.delete(oldestKey);
  }
  youtubeStreamCache.set(entry.videoId, {
    ...entry,
    expiresAt: now + YOUTUBE_CACHE_TTL_MS,
  });
}

function getCachedYouTubeVideo(videoId: string): YouTubeCachedStream | null {
  const entry = youtubeStreamCache.get(videoId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    youtubeStreamCache.delete(videoId);
    return null;
  }
  return entry;
}

function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    if (!YOUTUBE_HOSTS.has(host)) return null;

    let candidate = '';
    if (host === 'youtu.be') {
      candidate = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      candidate = parsed.pathname.split('/')[2] || '';
    } else if (parsed.pathname.startsWith('/embed/') || parsed.pathname.startsWith('/live/')) {
      candidate = parsed.pathname.split('/')[2] || '';
    } else if (parsed.pathname === '/watch') {
      candidate = parsed.searchParams.get('v') || '';
    }

    return /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

async function parseViaYouTube(rawUrl: string, rawCookies = ''): Promise<{
  videoId: string;
  sourceUrl: string;
  title: string;
  author: string;
  cover: string;
  duration: number;
  qualities: Array<{
    label: string;
    height: number;
    width: number;
    bitrate: number;
    codec: string;
    size: number;
  }>;
  requiresExternalTool: boolean;
  noticeMessage?: string;
}> {
  const videoId = extractYouTubeVideoId(rawUrl);
  if (!videoId) {
    throw new Error('Could not find a valid YouTube video ID in this link.');
  }

  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  let title = `YouTube_${videoId}`;
  let author = 'YouTube Creator';
  let cover = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  let duration = 0;

  // Official YouTube oEmbed metadata lookup
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;
    const oembedRes = await fetch(oembedUrl, {
      method: 'GET',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (oembedRes.ok) {
      const data = (await oembedRes.json()) as Record<string, unknown>;
      if (typeof data.title === 'string' && data.title.trim()) {
        title = data.title.trim().slice(0, 200);
      }
      if (typeof data.author_name === 'string' && data.author_name.trim()) {
        author = data.author_name.trim().slice(0, 100);
      }
      if (typeof data.thumbnail_url === 'string' && data.thumbnail_url.startsWith('https://')) {
        try {
          const thumbHost = new URL(data.thumbnail_url).hostname;
          if (isYouTubeThumbHost(thumbHost)) {
            cover = data.thumbnail_url;
          }
        } catch {
          // Keep default thumbnail
        }
      }
    }
  } catch {
    // Keep fallback metadata
  }

  // Optional direct InnerTube extraction (uses per-link cookies.txt matched to youtube.com, or YOUTUBE_COOKIE env)
  const ytCookie =
    resolveCookieHeaderForUrl(rawCookies, 'https://www.youtube.com/youtubei/v1/player') ||
    (typeof process.env.YOUTUBE_COOKIE === 'string' ? process.env.YOUTUBE_COOKIE.trim() : '');
  const streamQualities: YouTubeCachedStream['qualities'] = [];

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent':
        'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12; en_US; Quest 3; Build/SQ3A.220605.009.A1)',
    };
    if (ytCookie) {
      headers.Cookie = ytCookie;
    }

    const playerRes = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'ANDROID_VR',
            clientVersion: '1.60.19',
            androidSdkVersion: 32,
            hl: 'en',
            gl: 'US',
          },
        },
        videoId,
        contentCheckOk: true,
        racyCheckOk: true,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (playerRes.ok) {
      const payload = (await playerRes.json()) as {
        videoDetails?: {
          title?: string;
          author?: string;
          lengthSeconds?: string;
        };
        streamingData?: {
          formats?: Array<Record<string, unknown>>;
        };
      };

      if (payload.videoDetails?.title) {
        title = String(payload.videoDetails.title).slice(0, 200);
      }
      if (payload.videoDetails?.author) {
        author = String(payload.videoDetails.author).slice(0, 100);
      }
      if (payload.videoDetails?.lengthSeconds) {
        duration = Number(payload.videoDetails.lengthSeconds) * 1000;
      }

      const muxed = Array.isArray(payload.streamingData?.formats) ? payload.streamingData.formats : [];
      for (const fmt of muxed) {
        const rawStreamUrl = typeof fmt.url === 'string' ? fmt.url : '';
        if (!rawStreamUrl) continue;
        try {
          const parsedStream = new URL(rawStreamUrl);
          if (parsedStream.protocol !== 'https:' || !isYouTubeStreamHost(parsedStream.hostname)) {
            continue;
          }
        } catch {
          continue;
        }
        const height = Number(fmt.height || 0);
        const width = Number(fmt.width || 0);
        const bitrate = Number(fmt.bitrate || 0);
        const size = Number(fmt.contentLength || 0);
        const qualityLabel = typeof fmt.qualityLabel === 'string' ? fmt.qualityLabel : height ? `${height}p` : 'MP4';
        const mimeType = typeof fmt.mimeType === 'string' ? fmt.mimeType.split(';')[0].trim() : 'video/mp4';

        streamQualities.push({
          label: `${qualityLabel} (MP4)`,
          height,
          width,
          bitrate,
          codec: 'h264',
          size,
          url: rawStreamUrl,
          mimeType,
        });
      }
    }
  } catch {
    // Fallback to metadata-only preview response below
  }

  if (streamQualities.length > 0) {
    setCachedYouTubeVideo({ videoId, qualities: streamQualities });
    return {
      videoId,
      sourceUrl: rawUrl,
      title,
      author,
      cover,
      duration,
      qualities: streamQualities.map((q) => ({
        label: q.label,
        height: q.height,
        width: q.width,
        bitrate: q.bitrate,
        codec: q.codec,
        size: q.size,
      })),
      requiresExternalTool: false,
    };
  }

  return {
    videoId,
    sourceUrl: rawUrl,
    title,
    author,
    cover,
    duration,
    qualities: [],
    requiresExternalTool: true,
    noticeMessage:
      'Metadata loaded. Direct YouTube download is blocked from this server IP without a browser cookie — use Preview or open your configured tool.',
  };
}

function extractValidSupportedUrl(rawInput: string): { url: string; platform: SupportedPlatform } | null {
  if (typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  const urlMatches = trimmed.match(/https?:\/\/[^\s"'<>]+/gi);
  const candidates = urlMatches && urlMatches.length > 0 ? urlMatches : [trimmed];

  for (const candidate of candidates) {
    const cleaned = candidate.replace(/[.,;!?)\]]+$/, '');
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        continue;
      }
      const platform = detectHostPlatform(parsed.hostname);
      if (platform) {
        return { url: parsed.toString(), platform };
      }
    } catch {
      continue;
    }
  }
  return null;
}

function isAllowedMediaCdnUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      net.isIP(host) !== 0
    ) {
      return null;
    }
    const allowed = MEDIA_CDN_SUFFIXES.some((suffix) => host.endsWith(suffix));
    return allowed ? parsed : null;
  } catch {
    return null;
  }
}

function isPrivateIpAddress(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^::ffff:/, '');
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) return true;
    if (normalized.startsWith('ff')) return true;
    return false;
  }
  return true;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL | null> {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal'
    ) {
      return null;
    }
    if (net.isIP(host)) {
      return isPrivateIpAddress(host) ? null : parsed;
    }
    const records = await dns.lookup(host, { all: true });
    if (!records || records.length === 0) return null;
    for (const rec of records) {
      if (isPrivateIpAddress(rec.address)) {
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

function detectImageMimeFromBytes(buf: Buffer): string | null {
  if (buf.length < 6) return null;
  const head6 = buf.subarray(0, 6).toString('ascii');
  if (head6 === 'GIF87a' || head6 === 'GIF89a') return 'image/gif';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  const headText = buf.subarray(0, Math.min(buf.length, 256)).toString('utf8').trimStart();
  if (headText.startsWith('<svg') || headText.startsWith('<?xml')) {
    return 'image/svg+xml';
  }
  return null;
}

function extractMetaImageFromHtml(html: string, baseUrl: string): string | null {
  const patterns = [
    /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i,
    /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image(?::src)?["']/i,
  ];
  for (const regex of patterns) {
    const match = html.match(regex);
    if (match?.[1]) {
      try {
        return new URL(match[1].replace(/&amp;/g, '&'), baseUrl).toString();
      } catch {
        continue;
      }
    }
  }
  return null;
}

async function fetchExternalImageWithRedirects(
  startUrl: string,
  allowHtmlOgFallback = true
): Promise<{ buffer: Buffer; contentType: string } | null> {
  let currentUrl = startUrl;
  const maxRedirects = 4;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const safeUrl = await assertSafeExternalUrl(currentUrl);
    if (!safeUrl) return null;

    const upstream = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers: {
        Accept: 'image/gif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        'User-Agent': DOUYINSAVER_HEADERS['User-Agent'],
      },
      signal: AbortSignal.timeout(15000),
    });

    if (upstream.status >= 300 && upstream.status < 400) {
      const location = upstream.headers.get('location');
      if (!location) return null;
      currentUrl = new URL(location, safeUrl.toString()).toString();
      continue;
    }

    if (!upstream.ok) return null;

    const contentLength = Number(upstream.headers.get('content-length') || 0);
    if (contentLength > 15 * 1024 * 1024) return null;

    const rawCt = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const arrayBuf = await upstream.arrayBuffer();
    if (arrayBuf.byteLength > 15 * 1024 * 1024) return null;
    const buffer = Buffer.from(arrayBuf);

    if (rawCt.startsWith('image/')) {
      return { buffer, contentType: rawCt };
    }

    const sniffed = detectImageMimeFromBytes(buffer);
    if (sniffed) {
      return { buffer, contentType: sniffed };
    }

    if (allowHtmlOgFallback && rawCt.includes('text/html')) {
      const htmlSnippet = buffer.subarray(0, 256 * 1024).toString('utf8');
      const ogImg = extractMetaImageFromHtml(htmlSnippet, safeUrl.toString());
      if (ogImg) {
        return fetchExternalImageWithRedirects(ogImg, false);
      }
    }

    return null;
  }

  return null;
}

// Persistent lightweight referral tracker for real working invite links
interface InviteStatRecord {
  totalJoined: number;
  visitors: string[];
  lastJoinedAt: number;
}

const INVITE_STORE_FILE = path.resolve(__dirname, '.ntb-invite-stats.json');
const inviteStore = new Map<string, InviteStatRecord>();

function loadInviteStore() {
  try {
    if (!fs.existsSync(INVITE_STORE_FILE)) return;
    const raw = fs.readFileSync(INVITE_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, InviteStatRecord>;
    for (const [code, rec] of Object.entries(parsed)) {
      if (rec && typeof rec.totalJoined === 'number' && Array.isArray(rec.visitors)) {
        inviteStore.set(code, {
          totalJoined: rec.totalJoined,
          visitors: rec.visitors.slice(-5000),
          lastJoinedAt: Number(rec.lastJoinedAt || 0),
        });
      }
    }
  } catch {
    // Ignore store load error
  }
}

let inviteSavePending = false;
function scheduleSaveInviteStore() {
  if (inviteSavePending) return;
  inviteSavePending = true;
  setTimeout(() => {
    inviteSavePending = false;
    try {
      const obj: Record<string, InviteStatRecord> = {};
      for (const [k, v] of inviteStore.entries()) {
        obj[k] = v;
      }
      fs.writeFileSync(INVITE_STORE_FILE, JSON.stringify(obj), 'utf8');
    } catch {
      // Ignore disk write error
    }
  }, 500);
}

loadInviteStore();

function sanitizeFilename(input: string, fallback: string): string {
  const cleaned = input
    .replace(/[\r\n<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 150);
  return cleaned || fallback;
}

const DOUYINSAVER_HEADERS = {
  'Content-Type': 'application/json',
  Accept: 'application/json',
  Origin: 'https://douyinsaver.com',
  Referer: 'https://douyinsaver.com/',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

interface UpstreamQuality {
  label?: string;
  height?: number;
  width?: number;
  bitrate?: number;
  codec?: string;
  url?: string;
  size?: number;
}

interface UpstreamParseResponse {
  aweme_id?: string;
  title?: string;
  author?: string;
  cover?: string;
  duration?: number;
  qualities?: UpstreamQuality[];
  audio_url?: string | null;
  media_type?: string;
  images?: string[];
  error?: string;
  message?: string;
}

async function parseViaDouyinSaver(douyinUrl: string): Promise<UpstreamParseResponse> {
  const endpoints = [
    'https://api.douyinsaver.com/api/parse',
    'https://douyinsaver.com/api/parse',
  ];

  let lastError = 'Unable to parse Douyin link';

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: DOUYINSAVER_HEADERS,
        body: JSON.stringify({ url: douyinUrl }),
        signal: AbortSignal.timeout(20000),
      });

      const text = await response.text();
      let data: UpstreamParseResponse | null = null;
      try {
        data = JSON.parse(text) as UpstreamParseResponse;
      } catch {
        data = null;
      }

      if (response.ok && data && data.aweme_id) {
        return data;
      }

      if (data?.error || data?.message) {
        lastError = data.message || data.error || lastError;
      } else {
        lastError = `Upstream responded with status ${response.status}`;
      }

      // If client error (e.g. invalid/deleted video 400/404), don't bother retrying fallback unless 429/5xx
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        break;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Network timeout while contacting DouyinSaver';
    }
  }

  throw new Error(lastError);
}

interface KuaishouQualityRecord {
  label: string;
  height: number;
  width: number;
  bitrate: number;
  codec: string;
  size: number;
  url: string;
  backupUrls: string[];
}

interface KuaishouParsedVideo {
  photoId: string;
  sourceUrl: string;
  title: string;
  author: string;
  cover: string;
  duration: number;
  mediaType: 'video' | 'images';
  images: string[];
  qualities: KuaishouQualityRecord[];
  isDirectCdn?: boolean;
}

interface KuaishouCacheEntry extends KuaishouParsedVideo {
  expiresAt: number;
}

class KuaishouParseError extends Error {
  code: string;
  constructor(message: string, code = 'KUAISHOU_PARSE_FAILED') {
    super(message);
    this.code = code;
  }
}

const KUAISHOU_CACHE_TTL_MS = 15 * 60 * 1000;
const KUAISHOU_CACHE_MAX = 500;
const kuaishouStreamCache = new Map<string, KuaishouCacheEntry>();

function cacheKuaishouVideo(video: KuaishouParsedVideo) {
  const now = Date.now();
  // Prune expired entries first if near capacity
  if (kuaishouStreamCache.size >= KUAISHOU_CACHE_MAX) {
    for (const [k, v] of kuaishouStreamCache.entries()) {
      if (v.expiresAt <= now) kuaishouStreamCache.delete(k);
    }
  }
  while (kuaishouStreamCache.size >= KUAISHOU_CACHE_MAX) {
    const oldestKey = kuaishouStreamCache.keys().next().value;
    if (!oldestKey) break;
    kuaishouStreamCache.delete(oldestKey);
  }
  kuaishouStreamCache.set(video.photoId, {
    ...video,
    expiresAt: now + KUAISHOU_CACHE_TTL_MS,
  });
}

function getCachedKuaishouVideo(photoId: string): KuaishouCacheEntry | null {
  const entry = kuaishouStreamCache.get(photoId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    kuaishouStreamCache.delete(photoId);
    return null;
  }
  return entry;
}

function getKuaishouCookieHeader(extra?: string): string {
  const envCookie = typeof process.env.KUAISHOU_COOKIE === 'string' ? process.env.KUAISHOU_COOKIE.trim() : '';
  if (envCookie) return envCookie;
  return extra || '';
}

function extractAssignedJsonObject(html: string, marker: string): Record<string, unknown> | null {
  const idx = html.indexOf(marker);
  if (idx === -1) return null;
  const start = html.indexOf('{', idx + marker.length);
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  const limit = Math.min(html.length, start + 2 * 1024 * 1024);

  for (let i = start; i < limit; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        const rawJson = html.slice(start, i + 1);
        try {
          return JSON.parse(rawJson) as Record<string, unknown>;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function extractKuaishouPhotoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const patterns = [
      /\/short-video\/([a-zA-Z0-9_-]{4,64})/,
      /\/fw\/photo\/([a-zA-Z0-9_-]{4,64})/,
      /\/photo\/([a-zA-Z0-9_-]{4,64})/,
      /\/video\/([a-zA-Z0-9_-]{4,64})/,
    ];
    for (const re of patterns) {
      const m = parsed.pathname.match(re);
      if (m?.[1]) return m[1];
    }
    const queryId = parsed.searchParams.get('photoId') || parsed.searchParams.get('fid');
    if (queryId && /^[a-zA-Z0-9_-]{4,64}$/.test(queryId)) {
      return queryId;
    }
    return null;
  } catch {
    return null;
  }
}

async function resolveKuaishouUrlSafely(startUrl: string): Promise<{ finalUrl: string; photoId: string | null }> {
  let currentUrl = startUrl;
  const maxRedirects = 5;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    let parsed: URL;
    try {
      parsed = new URL(currentUrl);
    } catch {
      break;
    }
    if (detectHostPlatform(parsed.hostname) !== 'kuaishou') {
      break;
    }
    const directId = extractKuaishouPhotoId(parsed.toString());
    if (directId && (parsed.hostname.includes('www.kuaishou.com') || parsed.hostname.includes('chenzhongtech.com'))) {
      return { finalUrl: parsed.toString(), photoId: directId };
    }

    const safeUrl = await assertSafeExternalUrl(parsed.toString());
    if (!safeUrl) break;

    const resp = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(12000),
    });

    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('location');
      if (!location) break;
      const nextUrl = new URL(location, safeUrl.toString()).toString();
      const nextHost = new URL(nextUrl).hostname;
      if (detectHostPlatform(nextHost) !== 'kuaishou') {
        break;
      }
      currentUrl = nextUrl;
      continue;
    }

    // Read body snippet only to discard/close cleanly
    void resp.body?.cancel().catch(() => {});
    return { finalUrl: safeUrl.toString(), photoId: extractKuaishouPhotoId(safeUrl.toString()) };
  }

  return { finalUrl: currentUrl, photoId: extractKuaishouPhotoId(currentUrl) };
}

function buildQualityLabel(height: number, qualityType: string, codec: string): string {
  const resText = height > 0 ? `${height}p` : qualityType ? qualityType.toUpperCase() : 'HD';
  const codecTag = codec === 'hevc' ? 'HEVC' : 'H.264';
  return `${resText} (${codecTag})`;
}

function collectSafeUrlStrings(candidate: unknown): string[] {
  if (!candidate) return [];
  if (typeof candidate === 'string') {
    const allowed = isAllowedMediaCdnUrl(candidate);
    return allowed && isKuaishouCdnHost(allowed.hostname) ? [allowed.toString()] : [];
  }
  if (Array.isArray(candidate)) {
    return candidate.flatMap(collectSafeUrlStrings);
  }
  if (typeof candidate === 'object' && candidate !== null) {
    if ('json' in candidate) {
      return collectSafeUrlStrings((candidate as { json: unknown }).json);
    }
    if ('url' in candidate) {
      return collectSafeUrlStrings((candidate as { url: unknown }).url);
    }
  }
  return [];
}

function parseKuaishouApolloState(
  state: Record<string, unknown>,
  fallbackPhotoId: string,
  sourceUrl: string
): KuaishouParsedVideo | null {
  const client = (state.defaultClient && typeof state.defaultClient === 'object'
    ? state.defaultClient
    : state) as Record<string, Record<string, unknown>>;

  const photoKey = Object.keys(client).find((k) => k.startsWith('VisionVideoDetailPhoto:'));
  if (!photoKey) return null;
  const photo = client[photoKey];
  if (!photo || typeof photo !== 'object') return null;

  const authorKey = Object.keys(client).find((k) => k.startsWith('VisionVideoDetailAuthor:'));
  const authorObj = authorKey ? client[authorKey] : null;

  const photoId =
    typeof photo.id === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(photo.id)
      ? photo.id
      : fallbackPhotoId;
  const title = typeof photo.caption === 'string' && photo.caption.trim()
    ? photo.caption.trim()
    : `Kuaishou_${photoId}`;
  const author =
    authorObj && typeof authorObj.name === 'string' && authorObj.name.trim()
      ? authorObj.name.trim()
      : 'Kuaishou Creator';
  const coverCandidates = collectSafeUrlStrings(photo.coverUrl);
  const cover = coverCandidates[0] || '';
  const duration = Number(photo.duration || 0);

  const qualities: KuaishouQualityRecord[] = [];
  const seenUrls = new Set<string>();

  const pushQuality = (q: {
    url: unknown;
    backupUrls?: unknown;
    height?: unknown;
    width?: unknown;
    avgBitrate?: unknown;
    fileSize?: unknown;
    qualityType?: unknown;
    codec: string;
  }) => {
    const safeUrls = collectSafeUrlStrings(q.url);
    const primaryUrl = safeUrls[0];
    if (!primaryUrl || seenUrls.has(primaryUrl)) return;
    seenUrls.add(primaryUrl);

    const backupUrls = collectSafeUrlStrings(q.backupUrls).filter((u) => u !== primaryUrl);
    const height = Number(q.height || 0);
    const width = Number(q.width || 0);
    const bitrate = Number(q.avgBitrate || 0);
    const size = Number(q.fileSize || 0);
    const qualityType = typeof q.qualityType === 'string' ? q.qualityType : '';
    const label = buildQualityLabel(height, qualityType, q.codec);

    qualities.push({
      label,
      height,
      width,
      bitrate,
      codec: q.codec,
      size,
      url: primaryUrl,
      backupUrls,
    });
  };

  // 1. Parse videoResource (contains both h264 & hevc with exact fileSize)
  const videoResWrapper = photo.videoResource as { json?: Record<string, unknown> } | undefined;
  const videoRes = (videoResWrapper?.json || photo.videoResource) as Record<string, unknown> | undefined;
  if (videoRes && typeof videoRes === 'object') {
    for (const codecKey of ['h264', 'hevc'] as const) {
      const bucket = videoRes[codecKey] as { adaptationSet?: Array<{ representation?: Array<Record<string, unknown>> }> } | undefined;
      if (!bucket || !Array.isArray(bucket.adaptationSet)) continue;
      for (const set of bucket.adaptationSet) {
        if (!Array.isArray(set.representation)) continue;
        for (const rep of set.representation) {
          pushQuality({
            url: rep.url,
            backupUrls: rep.backupUrl,
            height: rep.height,
            width: rep.width,
            avgBitrate: rep.avgBitrate || rep.maxBitrate,
            fileSize: rep.fileSize,
            qualityType: rep.qualityType,
            codec: codecKey,
          });
        }
      }
    }
  }

  // 2. Parse manifest / VisionVideoSetRepresentation references
  const repKeys = Object.keys(client).filter((k) => k.startsWith('VisionVideoSetRepresentation:'));
  for (const rk of repKeys) {
    const rep = client[rk];
    if (!rep) continue;
    pushQuality({
      url: rep.url,
      backupUrls: rep.backupUrl,
      height: rep.height,
      width: rep.width,
      avgBitrate: rep.avgBitrate || rep.maxBitrate,
      fileSize: rep.fileSize,
      qualityType: rep.qualityType,
      codec: 'h264',
    });
  }

  // 3. Parse manifestH265
  const h265Wrapper = photo.manifestH265 as { json?: { adaptationSet?: Array<{ representation?: Array<Record<string, unknown>> }> } } | undefined;
  const h265Obj = h265Wrapper?.json;
  if (h265Obj && Array.isArray(h265Obj.adaptationSet)) {
    for (const set of h265Obj.adaptationSet) {
      if (!Array.isArray(set.representation)) continue;
      for (const rep of set.representation) {
        pushQuality({
          url: rep.url,
          backupUrls: rep.backupUrl,
          height: rep.height,
          width: rep.width,
          avgBitrate: rep.avgBitrate || rep.maxBitrate,
          fileSize: rep.fileSize,
          qualityType: rep.qualityType,
          codec: 'hevc',
        });
      }
    }
  }

  // 4. Direct photoUrl / photoH265Url fallbacks
  pushQuality({
    url: photo.photoUrl,
    height: 720,
    qualityType: 'HD',
    codec: 'h264',
  });
  pushQuality({
    url: photo.photoH265Url,
    height: 720,
    qualityType: 'HD',
    codec: 'hevc',
  });

  if (qualities.length === 0) return null;

  // Deduplicate by label keeping the entry with fileSize or highest bitrate
  const deduped = new Map<string, KuaishouQualityRecord>();
  for (const q of qualities) {
    const existing = deduped.get(q.label);
    if (!existing || (q.size > 0 && existing.size === 0) || (q.size === existing.size && q.bitrate > existing.bitrate)) {
      deduped.set(q.label, q);
    }
  }

  return {
    photoId,
    sourceUrl,
    title,
    author,
    cover,
    duration,
    mediaType: 'video',
    images: [],
    qualities: Array.from(deduped.values()),
  };
}

function parseKuaishouMobileInitState(
  state: Record<string, unknown>,
  fallbackPhotoId: string,
  sourceUrl: string
): KuaishouParsedVideo | null {
  let foundPhoto: Record<string, unknown> | null = null;
  const search = (node: unknown, depth: number) => {
    if (foundPhoto || depth > 5 || !node || typeof node !== 'object') return;
    const obj = node as Record<string, unknown>;
    if (
      (Array.isArray(obj.mainMvUrls) && obj.mainMvUrls.length > 0) ||
      typeof obj.photoUrl === 'string' ||
      (obj.ext_params && typeof obj.ext_params === 'object')
    ) {
      foundPhoto = obj;
      return;
    }
    for (const val of Object.values(obj)) {
      if (val && typeof val === 'object') search(val, depth + 1);
    }
  };
  search(state, 0);
  if (!foundPhoto) return null;

  const photo = foundPhoto as Record<string, unknown>;
  const photoId =
    typeof photo.photoId === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(photo.photoId)
      ? photo.photoId
      : fallbackPhotoId;
  const title = typeof photo.caption === 'string' && photo.caption.trim()
    ? photo.caption.trim()
    : `Kuaishou_${photoId}`;
  const author =
    typeof photo.userName === 'string' && photo.userName.trim()
      ? photo.userName.trim()
      : 'Kuaishou Creator';

  const coverList = [
    ...collectSafeUrlStrings(photo.coverUrls),
    ...collectSafeUrlStrings(photo.headUrls),
    ...collectSafeUrlStrings(photo.coverUrl),
  ];
  const cover = coverList[0] || '';
  const duration = Number(photo.duration || 0);

  const mvUrls = Array.isArray(photo.mainMvUrls)
    ? photo.mainMvUrls
        .map((m) => (m && typeof m === 'object' ? (m as Record<string, unknown>).url : m))
        .flatMap(collectSafeUrlStrings)
    : [];
  const directUrls = collectSafeUrlStrings(photo.photoUrl);
  const allUrls = [...mvUrls, ...directUrls];

  if (allUrls.length > 0) {
    return {
      photoId,
      sourceUrl,
      title,
      author,
      cover,
      duration,
      mediaType: 'video',
      images: [],
      qualities: [
        {
          label: 'HD (H.264)',
          height: Number(photo.height || 720),
          width: Number(photo.width || 0),
          bitrate: 0,
          codec: 'h264',
          size: 0,
          url: allUrls[0],
          backupUrls: allUrls.slice(1),
        },
      ],
    };
  }

  return null;
}

async function parseDirectKuaishouCdnUrl(rawUrl: string): Promise<KuaishouParsedVideo> {
  const allowed = isAllowedMediaCdnUrl(rawUrl);
  if (!allowed || !isKuaishouVideoCdnHost(allowed.hostname)) {
    throw new KuaishouParseError('Invalid Kuaishou video link.', 'KUAISHOU_INVALID_URL');
  }
  const safeUrl = await assertSafeExternalUrl(allowed.toString());
  if (!safeUrl) {
    throw new KuaishouParseError('Invalid Kuaishou video link.', 'KUAISHOU_INVALID_URL');
  }

  let fileSize = 0;
  let contentType = 'video/mp4';
  const headers = {
    Referer: 'https://www.kuaishou.com/',
    'User-Agent': DOUYINSAVER_HEADERS['User-Agent'],
  };

  try {
    const headResp = await fetch(safeUrl.toString(), {
      method: 'HEAD',
      redirect: 'error',
      headers,
      signal: AbortSignal.timeout(12000),
    });
    if (headResp.ok) {
      contentType = (headResp.headers.get('content-type') || 'video/mp4').toLowerCase();
      fileSize = Number(headResp.headers.get('content-length') || 0);
    } else if (headResp.status === 403 || headResp.status === 404 || headResp.status === 410) {
      throw new KuaishouParseError(
        'This Kuaishou video link has expired or is unavailable. Please paste a fresh link.',
        'KUAISHOU_EXPIRED'
      );
    }
  } catch (err) {
    if (err instanceof KuaishouParseError) throw err;
    // Continue and verify via lightweight range request
    try {
      const rangeResp = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'error',
        headers: { ...headers, Range: 'bytes=0-0' },
        signal: AbortSignal.timeout(12000),
      });
      if (!rangeResp.ok && rangeResp.status !== 206) {
        void rangeResp.body?.cancel().catch(() => {});
        throw new KuaishouParseError(
          'This Kuaishou video link could not be reached or has expired.',
          'KUAISHOU_UNREACHABLE'
        );
      }
      contentType = (rangeResp.headers.get('content-type') || 'video/mp4').toLowerCase();
      const contentRange = rangeResp.headers.get('content-range') || '';
      const totalMatch = contentRange.match(/\/(\d+)$/);
      fileSize = totalMatch ? Number(totalMatch[1]) : Number(rangeResp.headers.get('content-length') || 0);
      void rangeResp.body?.cancel().catch(() => {});
    } catch (innerErr) {
      if (innerErr instanceof KuaishouParseError) throw innerErr;
      throw new KuaishouParseError(
        'Unable to verify this Kuaishou video link right now. Please try again.',
        'KUAISHOU_TIMEOUT'
      );
    }
  }

  if (
    !contentType.includes('video/') &&
    !contentType.includes('octet-stream') &&
    !safeUrl.pathname.toLowerCase().endsWith('.mp4')
  ) {
    throw new KuaishouParseError('The provided Kuaishou link is not a video file.', 'KUAISHOU_NOT_VIDEO');
  }

  // Derive stable photoId from clientCacheKey (e.g. 3x89v6et6kaxnd4_b.mp4 -> 3x89v6et6kaxnd4)
  const rawCacheKey = safeUrl.searchParams.get('clientCacheKey') || '';
  const cleanedKey = rawCacheKey
    .replace(/\.(mp4|mov|webm|m3u8)$/i, '')
    .replace(/_[a-z0-9]+$/i, '')
    .replace(/[^a-zA-Z0-9_-]/g, '');
  const shortHash = crypto.createHash('sha256').update(safeUrl.toString()).digest('hex').slice(0, 12);
  const hintShortId = /^[a-zA-Z0-9_-]{6,40}$/.test(cleanedKey) ? cleanedKey : '';
  const cachePhotoId = hintShortId ? `${hintShortId}_${shortHash.slice(0, 6)}` : `cdn_${shortHash}`;

  const video: KuaishouParsedVideo = {
    photoId: cachePhotoId,
    sourceUrl: safeUrl.toString(),
    title: hintShortId ? `Kuaishou Video ${hintShortId}` : `Kuaishou Video ${shortHash.slice(0, 8)}`,
    author: 'Kuaishou Creator',
    cover: '',
    duration: 0,
    mediaType: 'video',
    images: [],
    qualities: [
      {
        label: 'HD (MP4)',
        height: 720,
        width: 0,
        bitrate: 0,
        codec: 'h264',
        size: fileSize,
        url: safeUrl.toString(),
        backupUrls: [],
      },
    ],
    isDirectCdn: true,
  };

  // Best-effort enrichment from Kuaishou page to fetch real title/author/cover without failing direct download
  if (hintShortId) {
    try {
      const mobileResp = await fetch(`https://v.m.chenzhongtech.com/fw/photo/${hintShortId}`, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        },
        signal: AbortSignal.timeout(7000),
      });
      if (mobileResp.ok) {
        const html = await mobileResp.text();
        for (const marker of ['window.INIT_STATE', 'window.__INITIAL_STATE__']) {
          const stateObj = extractAssignedJsonObject(html, marker);
          if (!stateObj) continue;
          const enriched = parseKuaishouMobileInitState(stateObj, hintShortId, safeUrl.toString());
          if (enriched) {
            video.title = enriched.title || video.title;
            video.author = enriched.author || video.author;
            video.cover = enriched.cover || video.cover;
            video.duration = enriched.duration || video.duration;
            if (enriched.qualities[0]?.height) video.qualities[0].height = enriched.qualities[0].height;
            if (enriched.qualities[0]?.width) video.qualities[0].width = enriched.qualities[0].width;
            break;
          }
        }
      }
    } catch {
      // Direct CDN stream still succeeds cleanly even if metadata page is slow/blocked
    }
  }

  cacheKuaishouVideo(video);
  return video;
}

async function parseViaKuaishou(rawUrl: string): Promise<KuaishouParsedVideo> {
  // Handle direct Kuaishou CDN MP4 links (e.g., https://v1.kwaicdn.com/upic/...mp4?...)
  try {
    const directCheck = new URL(rawUrl.trim());
    if (isKuaishouVideoCdnHost(directCheck.hostname)) {
      return await parseDirectKuaishouCdnUrl(rawUrl);
    }
  } catch {
    // Fall through to standard page URL handling
  }

  const { finalUrl, photoId } = await resolveKuaishouUrlSafely(rawUrl);
  if (!photoId) {
    throw new KuaishouParseError(
      'Could not detect a Kuaishou video ID from this link. Please paste a valid Kuaishou video or MP4 link.',
      'KUAISHOU_INVALID_ID'
    );
  }

  const desktopUa = DOUYINSAVER_HEADERS['User-Agent'];
  const mobileUa =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

  // Preserve query parameters (authorId, streamSource, hotChannelId, area) on canonical URL
  let desktopCandidateUrl = `https://www.kuaishou.com/short-video/${photoId}`;
  try {
    const parsedFinal = new URL(finalUrl);
    if (parsedFinal.hostname.includes('kuaishou.com') && parsedFinal.pathname.includes('/short-video/')) {
      desktopCandidateUrl = parsedFinal.toString();
    } else if (parsedFinal.search) {
      desktopCandidateUrl = `https://www.kuaishou.com/short-video/${photoId}${parsedFinal.search}`;
    }
  } catch {
    // Keep canonical URL
  }

  let ssrCookieHeader = '';
  let sawCaptchaOrBlock = false;

  // Stage 1: Desktop SSR HTML (__APOLLO_STATE__)
  try {
    const headers: Record<string, string> = {
      'User-Agent': desktopUa,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      Referer: 'https://www.kuaishou.com/',
    };
    const cookie = getKuaishouCookieHeader();
    if (cookie) headers.Cookie = cookie;

    const resp = await fetch(desktopCandidateUrl, {
      method: 'GET',
      redirect: 'follow',
      headers,
      signal: AbortSignal.timeout(18000),
    });

    const setCookies =
      typeof (resp.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === 'function'
        ? (resp.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
        : [];
    if (setCookies.length > 0) {
      ssrCookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');
    }

    if (resp.ok) {
      const html = await resp.text();
      if (html.includes('captcha.zt.kuaishou.com') || html.includes('ANTICRAWL')) {
        sawCaptchaOrBlock = true;
      }
      const apolloState = extractAssignedJsonObject(html, 'window.__APOLLO_STATE__');
      if (apolloState) {
        const parsed = parseKuaishouApolloState(apolloState, photoId, desktopCandidateUrl);
        if (parsed) {
          cacheKuaishouVideo(parsed);
          return parsed;
        }
      }
    }
  } catch {
    // Proceed to Stage 2
  }

  // Stage 2: Mobile H5 SSR (INIT_STATE / __INITIAL_STATE__)
  const mobileUrls = [
    `https://v.m.chenzhongtech.com/fw/photo/${photoId}`,
    `https://m.gifshow.com/fw/photo/${photoId}`,
  ];
  for (const mUrl of mobileUrls) {
    try {
      const headers: Record<string, string> = {
        'User-Agent': mobileUa,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      };
      const cookie = getKuaishouCookieHeader();
      if (cookie) headers.Cookie = cookie;

      const resp = await fetch(mUrl, {
        method: 'GET',
        redirect: 'follow',
        headers,
        signal: AbortSignal.timeout(15000),
      });
      if (!resp.ok) continue;
      const html = await resp.text();
      for (const marker of ['window.INIT_STATE', 'window.__INITIAL_STATE__']) {
        const stateObj = extractAssignedJsonObject(html, marker);
        if (!stateObj) continue;
        const parsed = parseKuaishouMobileInitState(stateObj, photoId, desktopCandidateUrl);
        if (parsed) {
          cacheKuaishouVideo(parsed);
          return parsed;
        }
      }
    } catch {
      // Continue to next mobile endpoint
    }
  }

  // Stage 3: Desktop GraphQL fallback
  try {
    const gqlHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      Origin: 'https://www.kuaishou.com',
      Referer: desktopCandidateUrl,
      'User-Agent': desktopUa,
    };
    const cookie = getKuaishouCookieHeader(ssrCookieHeader);
    if (cookie) gqlHeaders.Cookie = cookie;

    const gqlResp = await fetch('https://www.kuaishou.com/graphql', {
      method: 'POST',
      headers: gqlHeaders,
      body: JSON.stringify({
        operationName: 'visionVideoDetail',
        variables: { photoId, page: 'detail' },
        query:
          'query visionVideoDetail($photoId: String, $type: String, $page: String, $webPageArea: String) { visionVideoDetail(photoId: $photoId, type: $type, page: $page, webPageArea: $webPageArea) { status type author { id name headerUrl } photo { id duration caption coverUrl photoUrl photoH265Url manifestH265 } } }',
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (gqlResp.ok) {
      const json = (await gqlResp.json()) as Record<string, unknown>;
      const dataObj = json.data as Record<string, unknown> | undefined;
      if (dataObj?.result === 400002 || (typeof dataObj?.url === 'string' && dataObj.url.includes('captcha'))) {
        sawCaptchaOrBlock = true;
      } else {
        const detail = dataObj?.visionVideoDetail as Record<string, unknown> | undefined;
        const photo = detail?.photo as Record<string, unknown> | undefined;
        const author = detail?.author as Record<string, unknown> | undefined;
        if (photo && typeof photo === 'object') {
          const fakeApollo: Record<string, unknown> = {
            defaultClient: {
              [`VisionVideoDetailPhoto:${photoId}`]: photo,
              ...(author ? { [`VisionVideoDetailAuthor:${photoId}`]: author } : {}),
            },
          };
          const parsed = parseKuaishouApolloState(fakeApollo, photoId, desktopCandidateUrl);
          if (parsed) {
            cacheKuaishouVideo(parsed);
            return parsed;
          }
        }
      }
    }
  } catch {
    // Throw friendly error below
  }

  if (sawCaptchaOrBlock) {
    throw new KuaishouParseError(
      'Kuaishou temporarily requested verification on the server. Please try again in a moment.',
      'KUAISHOU_CAPTCHA'
    );
  }

  throw new KuaishouParseError(
    'Unable to extract this Kuaishou video right now. Please try again shortly or paste the direct MP4 link.',
    'KUAISHOU_BLOCKED'
  );
}

async function createApp() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'NTB Downloader' });
  });

  app.get('/api/site-info', (_req: Request, res: Response) => {
    res.json({
      appUrl: typeof process.env.APP_URL === 'string' ? process.env.APP_URL.trim() : '',
    });
  });

  app.post('/api/invite/track', (req: Request, res: Response) => {
    const refCode = typeof req.body?.refCode === 'string' ? req.body.refCode.trim() : '';
    const visitorId = typeof req.body?.visitorId === 'string' ? req.body.visitorId.trim() : '';
    const myCode = typeof req.body?.myCode === 'string' ? req.body.myCode.trim() : '';

    if (!/^[a-zA-Z0-9_-]{3,40}$/.test(refCode) || !/^[a-zA-Z0-9_-]{6,64}$/.test(visitorId)) {
      res.status(400).json({ error: 'Invalid referral parameters' });
      return;
    }

    if (myCode && myCode === refCode) {
      const existing = inviteStore.get(refCode);
      res.json({
        ok: true,
        refCode,
        counted: false,
        totalJoined: existing?.totalJoined ?? 0,
      });
      return;
    }

    const record = inviteStore.get(refCode) || {
      totalJoined: 0,
      visitors: [],
      lastJoinedAt: 0,
    };

    let counted = false;
    if (!record.visitors.includes(visitorId)) {
      record.visitors.push(visitorId);
      if (record.visitors.length > 5000) {
        record.visitors = record.visitors.slice(-5000);
      }
      record.totalJoined += 1;
      record.lastJoinedAt = Date.now();
      inviteStore.set(refCode, record);
      scheduleSaveInviteStore();
      counted = true;
    }

    res.json({
      ok: true,
      refCode,
      counted,
      totalJoined: record.totalJoined,
    });
  });

  app.get('/api/invite/stats/:code', (req: Request, res: Response) => {
    const code = typeof req.params.code === 'string' ? req.params.code.trim() : '';
    if (!/^[a-zA-Z0-9_-]{3,40}$/.test(code)) {
      res.status(400).json({ error: 'Invalid referral code' });
      return;
    }
    const record = inviteStore.get(code);
    res.json({
      code,
      totalJoined: record?.totalJoined ?? 0,
      lastJoinedAt: record?.lastJoinedAt ?? 0,
    });
  });

  app.get('/api/ad-image', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2048) {
      res.status(400).end();
      return;
    }

    try {
      const result = await fetchExternalImageWithRedirects(rawUrl, true);
      if (!result) {
        res.status(404).end();
        return;
      }

      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(result.buffer);
    } catch {
      if (!res.headersSent) {
        res.status(502).end();
      }
    }
  });

  app.post('/api/parse', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const rawCookies =
      typeof req.body?.cookies === 'string'
        ? req.body.cookies.slice(0, MAX_COOKIE_TEXT_LENGTH)
        : '';
    const extracted = extractValidSupportedUrl(rawUrl);

    if (!extracted) {
      res.status(400).json({
        error:
          'Invalid video URL. Please provide a valid Douyin, Kuaishou, TikTok, Hongguo, or YouTube link.',
      });
      return;
    }

    if (extracted.platform === 'tiktok') {
      try {
        const video = await parseViaTikTok(extracted.url, rawCookies);
        res.json(video);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to extract TikTok Short Drama';
        res.status(502).json({ error: message, platform: 'tiktok' });
      }
      return;
    }

    if (extracted.platform === 'hongguo') {
      try {
        const video = await parseViaHongguo(extracted.url, rawCookies);
        res.json(video);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to extract Hongguo Short Drama';
        res.status(502).json({ error: message, platform: 'hongguo' });
      }
      return;
    }

    if (extracted.platform === 'youtube') {
      try {
        const video = await parseViaYouTube(extracted.url, rawCookies);
        res.json({
          platform: 'youtube',
          sourceUrl: video.sourceUrl,
          awemeId: `yt_${video.videoId}`,
          videoId: video.videoId,
          title: video.title,
          author: video.author,
          cover: video.cover,
          duration: video.duration,
          mediaType: 'video',
          images: [],
          qualities: video.qualities,
          hasAudio: false,
          requiresExternalTool: video.requiresExternalTool,
          noticeMessage: video.noticeMessage,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to extract YouTube info';
        res.status(502).json({
          error: message,
          platform: 'youtube',
        });
      }
      return;
    }

    if (extracted.platform === 'kuaishou') {
      try {
        const video = await parseViaKuaishou(extracted.url);
        res.json({
          platform: 'kuaishou',
          sourceUrl: video.sourceUrl,
          awemeId: `ks_${video.photoId}`,
          title: video.title,
          author: video.author,
          cover: video.cover,
          duration: video.duration,
          mediaType: video.mediaType,
          images: video.images,
          qualities: video.qualities.map((q) => ({
            label: q.label,
            height: q.height,
            width: q.width,
            bitrate: q.bitrate,
            codec: q.codec,
            size: q.size,
          })),
          hasAudio: false,
        });
      } catch (err) {
        if (err instanceof KuaishouParseError) {
          res.status(502).json({
            error: err.message,
            code: err.code,
            platform: 'kuaishou',
          });
          return;
        }
        const message = err instanceof Error ? err.message : 'Failed to extract Kuaishou video';
        res.status(502).json({
          error: message,
          platform: 'kuaishou',
        });
      }
      return;
    }

    try {
      const data = await parseViaDouyinSaver(extracted.url);
      const rawQualities = Array.isArray(data.qualities)
        ? data.qualities.map((q) => ({
            label: String(q.label || 'Standard'),
            height: Number(q.height || 0),
            width: Number(q.width || 0),
            bitrate: Number(q.bitrate || 0),
            codec: String(q.codec || 'h264'),
            size: Number(q.size || 0),
          }))
        : [];

      const uniqueQualitiesMap = new Map<string, (typeof rawQualities)[number]>();
      for (const q of rawQualities) {
        const existing = uniqueQualitiesMap.get(q.label);
        if (!existing || q.bitrate > existing.bitrate || q.size > existing.size) {
          uniqueQualitiesMap.set(q.label, q);
        }
      }
      const qualities = Array.from(uniqueQualitiesMap.values());

      res.json({
        platform: 'douyin',
        sourceUrl: extracted.url,
        awemeId: String(data.aweme_id),
        title: String(data.title || `Douyin_${data.aweme_id}`),
        author: String(data.author || 'Douyin Creator'),
        cover: typeof data.cover === 'string' ? data.cover : '',
        duration: Number(data.duration || 0),
        mediaType: data.media_type === 'images' || (Array.isArray(data.images) && data.images.length > 0)
          ? 'images'
          : 'video',
        images: Array.isArray(data.images) ? data.images.filter((img) => typeof img === 'string') : [],
        qualities,
        hasAudio: Boolean(data.audio_url) || qualities.length > 0,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch video metadata';
      res.status(502).json({ error: message, platform: 'douyin' });
    }
  });

  app.get('/api/download', async (req: Request, res: Response) => {
    const awemeId = typeof req.query.awemeId === 'string' ? req.query.awemeId.trim() : '';
    const platformParam =
      req.query.platform === 'kuaishou'
        ? 'kuaishou'
        : req.query.platform === 'youtube'
          ? 'youtube'
          : req.query.platform === 'tiktok'
            ? 'tiktok'
            : req.query.platform === 'hongguo'
              ? 'hongguo'
              : 'douyin';
    const type = req.query.type === 'audio' ? 'audio' : 'video';
    const quality = typeof req.query.quality === 'string' ? req.query.quality.trim().slice(0, 48) : '';
    const rawName = typeof req.query.filename === 'string' ? req.query.filename : '';

    // TikTok Short Drama / Hongguo streaming from server-verified cache only
    const isTikTokOrHongguo =
      platformParam === 'tiktok' ||
      platformParam === 'hongguo' ||
      awemeId.startsWith('tt_') ||
      awemeId.startsWith('hg_');
    if (isTikTokOrHongguo) {
      if (!/^(tt|hg)_[a-zA-Z0-9_-]{4,64}$/.test(awemeId)) {
        res.status(400).json({ error: 'Invalid video ID' });
        return;
      }
      const cached = getCachedGenericStream(awemeId);
      if (!cached || cached.qualities.length === 0) {
        res.status(404).json({ error: 'Download link expired. Please extract again with your cookies.txt.' });
        return;
      }
      const selectedQ = cached.qualities.find((q) => q.label === quality) || cached.qualities[0];
      const safeUrl = await assertSafeExternalUrl(selectedQ.url);
      const allowedCdn =
        cached.platform === 'tiktok'
          ? safeUrl && isTikTokCdnHost(safeUrl.hostname)
          : safeUrl && isHongguoCdnHost(safeUrl.hostname);
      if (!safeUrl || !allowedCdn) {
        res.status(400).json({ error: 'Invalid CDN host' });
        return;
      }

      try {
        const headers: Record<string, string> = {
          Referer: cached.referer,
          'User-Agent': DOUYINSAVER_HEADERS['User-Agent'],
        };
        if (selectedQ.cookieHeader) {
          headers.Cookie = selectedQ.cookieHeader;
        }
        const upstream = await fetch(safeUrl.toString(), {
          method: 'GET',
          redirect: 'error',
          headers,
          signal: AbortSignal.timeout(120000),
        });
        if (!upstream.ok || !upstream.body) {
          res.status(502).json({ error: `Failed to stream video from CDN (${upstream.status}).` });
          return;
        }
        const safeBase = sanitizeFilename(rawName, `NTB-Downloader-${awemeId}`);
        const asciiFallback = safeBase.replace(/[^\x20-\x7E]/g, '_') || `NTB-Downloader-${awemeId}`;
        const encodedName = encodeURIComponent(`${safeBase}.mp4`);

        res.setHeader('Content-Type', upstream.headers.get('content-type') || 'video/mp4');
        const contentLength = upstream.headers.get('content-length');
        if (contentLength) {
          res.setHeader('Content-Length', contentLength);
        }
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${asciiFallback}.mp4"; filename*=UTF-8''${encodedName}`
        );
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');

        const reader = upstream.body.getReader();
        req.on('close', () => {
          void reader.cancel().catch(() => {});
        });

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            const canContinue = res.write(Buffer.from(value));
            if (!canContinue) {
              await new Promise<void>((resolve) => res.once('drain', resolve));
            }
          }
        }
        res.end();
      } catch (err) {
        if (!res.headersSent) {
          const message = err instanceof Error ? err.message : 'Download stream error';
          res.status(502).json({ error: message });
        } else {
          res.end();
        }
      }
      return;
    }

    const isYouTube = platformParam === 'youtube' || awemeId.startsWith('yt_');
    if (isYouTube) {
      const videoId = awemeId.startsWith('yt_') ? awemeId.slice(3) : awemeId;
      if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
        res.status(400).json({ error: 'Invalid YouTube video ID' });
        return;
      }

      const cached = getCachedYouTubeVideo(videoId);
      if (!cached || cached.qualities.length === 0) {
        res.status(404).json({
          error: 'Direct YouTube stream unavailable or expired. Use Preview or your configured tool.',
        });
        return;
      }

      const selectedQ = cached.qualities.find((q) => q.label === quality) || cached.qualities[0];
      const safeUrl = await assertSafeExternalUrl(selectedQ.url);
      if (!safeUrl || !isYouTubeStreamHost(safeUrl.hostname)) {
        res.status(400).json({ error: 'Invalid YouTube stream host' });
        return;
      }

      try {
        const upstream = await fetch(safeUrl.toString(), {
          method: 'GET',
          redirect: 'error',
          headers: {
            'User-Agent':
              'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12; en_US; Quest 3; Build/SQ3A.220605.009.A1)',
          },
          signal: AbortSignal.timeout(120000),
        });
        if (!upstream.ok || !upstream.body) {
          res.status(502).json({ error: 'Failed to stream YouTube video.' });
          return;
        }
        const safeBase = sanitizeFilename(rawName, `NTB-YouTube-${videoId}`);
        const asciiFallback = safeBase.replace(/[^\x20-\x7E]/g, '_') || `NTB-YouTube-${videoId}`;
        const encodedName = encodeURIComponent(`${safeBase}.mp4`);

        res.setHeader('Content-Type', upstream.headers.get('content-type') || selectedQ.mimeType || 'video/mp4');
        const contentLength = upstream.headers.get('content-length');
        if (contentLength) {
          res.setHeader('Content-Length', contentLength);
        }
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${asciiFallback}.mp4"; filename*=UTF-8''${encodedName}`
        );
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');

        const reader = upstream.body.getReader();
        req.on('close', () => {
          void reader.cancel().catch(() => {});
        });

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            const canContinue = res.write(Buffer.from(value));
            if (!canContinue) {
              await new Promise<void>((resolve) => res.once('drain', resolve));
            }
          }
        }
        res.end();
      } catch (err) {
        if (!res.headersSent) {
          const message = err instanceof Error ? err.message : 'Download stream error';
          res.status(502).json({ error: message });
        } else {
          res.end();
        }
      }
      return;
    }

    const isKuaishou = platformParam === 'kuaishou' || awemeId.startsWith('ks_');

    if (isKuaishou) {
      const photoId = awemeId.startsWith('ks_') ? awemeId.slice(3) : awemeId;
      if (!/^[a-zA-Z0-9_-]{4,64}$/.test(photoId)) {
        res.status(400).json({ error: 'Invalid Kuaishou video ID' });
        return;
      }

      let cached = getCachedKuaishouVideo(photoId);
      if (!cached && !photoId.startsWith('cdn_') && !photoId.includes('_')) {
        try {
          const reparsed = await parseViaKuaishou(`https://www.kuaishou.com/short-video/${photoId}`);
          cached = getCachedKuaishouVideo(reparsed.photoId);
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Kuaishou download link expired. Please extract again.';
          res.status(502).json({ error: message });
          return;
        }
      }

      if (!cached || cached.qualities.length === 0) {
        res.status(404).json({ error: 'Kuaishou download link expired. Please click extract again.' });
        return;
      }

      const selectedQ =
        cached.qualities.find((q) => q.label === quality) ||
        cached.qualities.find((q) => q.codec === 'h264') ||
        cached.qualities[0];
      const candidateUrls = [selectedQ.url, ...selectedQ.backupUrls];

      let upstream: globalThis.Response | null = null;
      for (const candidate of candidateUrls) {
        const allowed = isAllowedMediaCdnUrl(candidate);
        if (!allowed || !isKuaishouCdnHost(allowed.hostname)) continue;
        const safeUrl = await assertSafeExternalUrl(allowed.toString());
        if (!safeUrl) continue;
        try {
          const attempt = await fetch(safeUrl.toString(), {
            method: 'GET',
            redirect: 'error',
            headers: {
              Referer: 'https://www.kuaishou.com/',
              'User-Agent': DOUYINSAVER_HEADERS['User-Agent'],
            },
            signal: AbortSignal.timeout(120000),
          });
          if (attempt.ok && attempt.body) {
            upstream = attempt;
            break;
          }
          void attempt.body?.cancel().catch(() => {});
        } catch {
          // Try next backup CDN URL
        }
      }

      if (!upstream || !upstream.body) {
        res.status(502).json({
          error: 'Failed to stream Kuaishou video from CDN. Please re-extract and try again.',
        });
        return;
      }

      try {
        const safeBase = sanitizeFilename(rawName, `NTB-Kuaishou-${photoId}`);
        const asciiFallback = safeBase.replace(/[^\x20-\x7E]/g, '_') || `NTB-Kuaishou-${photoId}`;
        const encodedName = encodeURIComponent(`${safeBase}.mp4`);

        res.setHeader('Content-Type', upstream.headers.get('content-type') || 'video/mp4');
        const contentLength = upstream.headers.get('content-length');
        if (contentLength) {
          res.setHeader('Content-Length', contentLength);
        }
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${asciiFallback}.mp4"; filename*=UTF-8''${encodedName}`
        );
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');

        const reader = upstream.body.getReader();
        req.on('close', () => {
          void reader.cancel().catch(() => {});
        });

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            const canContinue = res.write(Buffer.from(value));
            if (!canContinue) {
              await new Promise<void>((resolve) => res.once('drain', resolve));
            }
          }
        }
        res.end();
      } catch (err) {
        if (!res.headersSent) {
          const message = err instanceof Error ? err.message : 'Download stream error';
          res.status(502).json({ error: message });
        } else {
          res.end();
        }
      }
      return;
    }

    if (!/^\d{10,25}$/.test(awemeId)) {
      res.status(400).json({ error: 'Invalid video ID' });
      return;
    }

    const baseEndpoint =
      type === 'audio'
        ? `https://api.douyinsaver.com/api/download/audio/${awemeId}`
        : `https://api.douyinsaver.com/api/download/video/${awemeId}`;

    const upstreamUrl =
      type === 'video' && quality
        ? `${baseEndpoint}?quality=${encodeURIComponent(quality)}`
        : baseEndpoint;

    try {
      const upstream = await fetch(upstreamUrl, {
        method: 'GET',
        headers: {
          Origin: 'https://douyinsaver.com',
          Referer: 'https://douyinsaver.com/',
          'User-Agent': DOUYINSAVER_HEADERS['User-Agent'],
        },
        signal: AbortSignal.timeout(120000),
      });

      if (!upstream.ok || !upstream.body) {
        res.status(upstream.status === 404 ? 404 : 502).json({
          error: `Upstream download failed (${upstream.status})`,
        });
        return;
      }

      const ext = type === 'audio' ? 'mp3' : 'mp4';
      const safeBase = sanitizeFilename(rawName, `NTB-Douyin-${awemeId}`);
      const asciiFallback = safeBase.replace(/[^\x20-\x7E]/g, '_') || `NTB-Douyin-${awemeId}`;
      const encodedName = encodeURIComponent(`${safeBase}.${ext}`);

      res.setHeader(
        'Content-Type',
        upstream.headers.get('content-type') || (type === 'audio' ? 'audio/mpeg' : 'video/mp4')
      );
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) {
        res.setHeader('Content-Length', contentLength);
      }
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${asciiFallback}.${ext}"; filename*=UTF-8''${encodedName}`
      );
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const reader = upstream.body.getReader();
      req.on('close', () => {
        void reader.cancel().catch(() => {});
      });

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          const canContinue = res.write(Buffer.from(value));
          if (!canContinue) {
            await new Promise<void>((resolve) => res.once('drain', resolve));
          }
        }
      }
      res.end();
    } catch (err) {
      if (!res.headersSent) {
        const message = err instanceof Error ? err.message : 'Download stream error';
        res.status(502).json({ error: message });
      } else {
        res.end();
      }
    }
  });

  app.get('/api/media-proxy', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const parsedUrl = isAllowedMediaCdnUrl(rawUrl);

    if (!parsedUrl) {
      res.status(400).json({ error: 'Invalid media URL' });
      return;
    }

    try {
      const safeUrl = await assertSafeExternalUrl(parsedUrl.toString());
      if (!safeUrl) {
        res.status(400).json({ error: 'Invalid media URL' });
        return;
      }

      const referer = isKuaishouCdnHost(safeUrl.hostname)
        ? 'https://www.kuaishou.com/'
        : isYouTubeThumbHost(safeUrl.hostname)
          ? 'https://www.youtube.com/'
          : isTikTokCdnHost(safeUrl.hostname)
            ? 'https://www.tiktok.com/'
            : isHongguoCdnHost(safeUrl.hostname)
              ? 'https://www.hongguoduanju.com/'
              : 'https://www.douyin.com/';

      const upstream = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'error',
        headers: {
          Referer: referer,
          'User-Agent': DOUYINSAVER_HEADERS['User-Agent'],
        },
        signal: AbortSignal.timeout(15000),
      });

      if (!upstream.ok || !upstream.body) {
        res.status(404).end();
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      if (!contentType.toLowerCase().startsWith('image/')) {
        res.status(415).end();
        return;
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.send(buffer);
    } catch {
      if (!res.headersSent) {
        res.status(502).end();
      }
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NTB Downloader running on http://0.0.0.0:${PORT}`);
  });
}

void createApp();
