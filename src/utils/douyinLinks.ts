import type { Platform, PreferredFormat, VideoQuality } from '../types/downloader';
import {
  BUILT_IN_PLATFORMS,
  matchPlatformForUrl,
  type ActivePlatform,
} from './platformRegistry';

export function detectPlatform(
  rawUrl: string,
  activePlatforms: ActivePlatform[] = BUILT_IN_PLATFORMS
): Platform | null {
  const match = matchPlatformForUrl(rawUrl, activePlatforms);
  return match ? match.key : null;
}

export interface ExtractedLinkMatch {
  url: string;
  platform: ActivePlatform;
}

export interface ExtractedLinksResult {
  validLinks: string[];
  matches: ExtractedLinkMatch[];
  platformCounts: Record<string, number>;
  douyinCount: number;
  kuaishouCount: number;
  duplicateCount: number;
  ignoredTokens: number;
}

/**
 * Extracts unlimited supported video URLs from raw pasted text using the built-in
 * engines plus every enabled platform configured in Admin Manager.
 */
export function extractDouyinLinks(
  rawText: string,
  activePlatforms: ActivePlatform[] = BUILT_IN_PLATFORMS
): ExtractedLinksResult {
  if (!rawText.trim()) {
    return {
      validLinks: [],
      matches: [],
      platformCounts: {},
      douyinCount: 0,
      kuaishouCount: 0,
      duplicateCount: 0,
      ignoredTokens: 0,
    };
  }

  const urlRegex = /https?:\/\/[^\s"'<>]+/gi;
  const rawMatches = rawText.match(urlRegex) || [];
  const seen = new Set<string>();
  const validLinks: string[] = [];
  const matches: ExtractedLinkMatch[] = [];
  const platformCounts: Record<string, number> = {};
  let douyinCount = 0;
  let kuaishouCount = 0;
  let duplicateCount = 0;
  let ignoredTokens = 0;

  for (const rawMatch of rawMatches) {
    const cleaned = rawMatch.replace(/[.,;!?)\]]+$/, '');
    try {
      const parsed = new URL(cleaned);
      const platform = matchPlatformForUrl(parsed.toString(), activePlatforms);

      if (!platform) {
        ignoredTokens++;
        continue;
      }

      const normalized = parsed.toString();
      if (seen.has(normalized)) {
        duplicateCount++;
        continue;
      }
      seen.add(normalized);
      validLinks.push(normalized);
      matches.push({ url: normalized, platform });
      platformCounts[platform.key] = (platformCounts[platform.key] || 0) + 1;
      if (platform.key === 'kuaishou') {
        kuaishouCount++;
      } else if (platform.key === 'douyin') {
        douyinCount++;
      }
    } catch {
      ignoredTokens++;
    }
  }

  return {
    validLinks,
    matches,
    platformCounts,
    douyinCount,
    kuaishouCount,
    duplicateCount,
    ignoredTokens,
  };
}

export function pickDefaultQuality(
  qualities: VideoQuality[],
  preferred: PreferredFormat,
  hasAudio = true
): string {
  if (preferred === 'audio' && hasAudio) {
    return '__audio__';
  }
  if (!qualities.length) {
    return '';
  }
  if (preferred === 'compatible') {
    const h264 = qualities.find(
      (q) =>
        q.codec.toLowerCase().includes('h264') ||
        q.codec.toLowerCase().includes('avc') ||
        q.label.toLowerCase().includes('compatible') ||
        q.label.toLowerCase().includes('h.264')
    );
    if (h264) return h264.label;
  }
  // Highest resolution / bitrate first (prefer H.264 on tie for broad playback compatibility)
  const sorted = [...qualities].sort((a, b) => {
    if (b.height !== a.height) return b.height - a.height;
    const aH264 = a.codec.toLowerCase().includes('h264') || a.codec.toLowerCase().includes('avc') ? 1 : 0;
    const bH264 = b.codec.toLowerCase().includes('h264') || b.codec.toLowerCase().includes('avc') ? 1 : 0;
    if (bH264 !== aH264) return bH264 - aH264;
    return b.bitrate - a.bitrate;
  });
  return sorted[0]?.label || qualities[0].label;
}

export function formatDuration(msOrSec?: number): string {
  if (!msOrSec || msOrSec <= 0) return '0:00';
  const totalSeconds = msOrSec > 1000 ? Math.round(msOrSec / 1000) : Math.round(msOrSec);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function buildDownloadEndpoint(params: {
  awemeId: string;
  qualityLabel: string;
  filename: string;
  platform?: Platform;
}): string {
  const isAudio = params.qualityLabel === '__audio__';
  const search = new URLSearchParams({
    awemeId: params.awemeId,
    type: isAudio ? 'audio' : 'video',
    filename: params.filename,
  });
  if (params.platform) {
    search.set('platform', params.platform);
  }
  if (!isAudio && params.qualityLabel) {
    search.set('quality', params.qualityLabel);
  }
  return `/api/download?${search.toString()}`;
}

export function buildMediaProxyUrl(url?: string): string {
  if (!url) return '';
  return `/api/media-proxy?url=${encodeURIComponent(url)}`;
}
