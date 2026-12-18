import type { PreferredFormat, VideoQuality } from '../types/downloader';

const DOUYIN_HOST_LIST = new Set([
  'douyin.com',
  'www.douyin.com',
  'v.douyin.com',
  'm.douyin.com',
  'iesdouyin.com',
  'www.iesdouyin.com',
]);

export interface ExtractedLinksResult {
  validLinks: string[];
  duplicateCount: number;
  ignoredTokens: number;
}

/**
 * Extracts unlimited Douyin URLs from raw pasted text (handles share captions,
 * newline/space/comma-separated links, and deduplicates while preserving order).
 */
export function extractDouyinLinks(rawText: string): ExtractedLinksResult {
  if (!rawText.trim()) {
    return { validLinks: [], duplicateCount: 0, ignoredTokens: 0 };
  }

  const urlRegex = /https?:\/\/[^\s"'<>]+/gi;
  const matches = rawText.match(urlRegex) || [];
  const seen = new Set<string>();
  const validLinks: string[] = [];
  let duplicateCount = 0;
  let ignoredTokens = 0;

  for (const rawMatch of matches) {
    const cleaned = rawMatch.replace(/[.,;!?)\]]+$/, '');
    try {
      const parsed = new URL(cleaned);
      const host = parsed.hostname.toLowerCase();
      const isDouyin =
        DOUYIN_HOST_LIST.has(host) ||
        host.endsWith('.douyin.com') ||
        host.endsWith('.iesdouyin.com');

      if (!isDouyin || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) {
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
    } catch {
      ignoredTokens++;
    }
  }

  return { validLinks, duplicateCount, ignoredTokens };
}

export function pickDefaultQuality(
  qualities: VideoQuality[],
  preferred: PreferredFormat
): string {
  if (preferred === 'audio') {
    return '__audio__';
  }
  if (!qualities.length) {
    return '';
  }
  if (preferred === 'compatible') {
    const h264 = qualities.find(
      (q) =>
        q.codec.toLowerCase().includes('h264') ||
        q.label.toLowerCase().includes('compatible')
    );
    if (h264) return h264.label;
  }
  // Highest resolution / bitrate first
  const sorted = [...qualities].sort((a, b) => {
    if (b.height !== a.height) return b.height - a.height;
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
}): string {
  const isAudio = params.qualityLabel === '__audio__';
  const search = new URLSearchParams({
    awemeId: params.awemeId,
    type: isAudio ? 'audio' : 'video',
    filename: params.filename,
  });
  if (!isAudio && params.qualityLabel) {
    search.set('quality', params.qualityLabel);
  }
  return `/api/download?${search.toString()}`;
}

export function buildMediaProxyUrl(url?: string): string {
  if (!url) return '';
  return `/api/media-proxy?url=${encodeURIComponent(url)}`;
}
