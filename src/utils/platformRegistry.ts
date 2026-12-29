import type { DownloadFeatureItem } from '../types/admin';

export interface ActivePlatform {
  key: string;
  label: string;
  domains: string[];
  isBuiltIn: boolean;
  isNativeEngine: boolean;
  supportsMetadata: boolean;
  featureId?: string;
  externalToolUrl?: string;
  externalToolLabel?: string;
  sampleUrl?: string;
  badgeColor: 'rose' | 'amber' | 'red' | 'sky' | 'emerald' | 'slate';
}

export interface PlatformPreset {
  key: string;
  label: string;
  defaultTitle: string;
  defaultUrl: string;
  defaultButtonLabel: string;
  defaultCategory: string;
  defaultDescriptionKm: string;
  defaultDescriptionEn: string;
  keywords: string[];
  domains: string[];
  sampleUrl: string;
  badgeColor: ActivePlatform['badgeColor'];
}

export const BUILT_IN_PLATFORMS: ActivePlatform[] = [
  {
    key: 'douyin',
    label: 'Douyin',
    domains: ['douyin.com', 'iesdouyin.com'],
    isBuiltIn: true,
    isNativeEngine: true,
    supportsMetadata: true,
    sampleUrl: 'https://v.douyin.com/iRNBho6W/',
    badgeColor: 'rose',
  },
  {
    key: 'kuaishou',
    label: 'Kuaishou',
    domains: [
      'kuaishou.com',
      'chenzhongtech.com',
      'gifshow.com',
      'kwai.com',
      'kwaicdn.com',
      'kwcdn.com',
      'kwimgs.com',
      'kspkg.com',
    ],
    isBuiltIn: true,
    isNativeEngine: true,
    supportsMetadata: true,
    sampleUrl: 'https://www.kuaishou.com/short-video/3x89v6et6kaxnd4',
    badgeColor: 'amber',
  },
  {
    key: 'tiktok',
    label: 'TikTok Drama',
    domains: [
      'tiktok.com',
      'tiktokv.com',
      'tiktokcdn.com',
      'tiktokcdn-us.com',
      'tiktokcdn-eu.com',
      'muscdn.com',
    ],
    isBuiltIn: true,
    isNativeEngine: true,
    supportsMetadata: true,
    sampleUrl: 'https://www.tiktok.com/',
    badgeColor: 'slate',
  },
  {
    key: 'hongguo',
    label: 'Hongguo',
    domains: [
      'hongguoduanju.com',
      'hongguo.com',
      'novelquickapp.com',
      'fanqienovel.com',
      'changdunovel.com',
      'fqnovel.com',
      'fqnovelvod.com',
      'novelfm.com',
    ],
    isBuiltIn: true,
    isNativeEngine: true,
    supportsMetadata: true,
    sampleUrl: 'https://www.hongguoduanju.com/',
    badgeColor: 'emerald',
  },
];

export const PLATFORM_PRESETS: PlatformPreset[] = [
  {
    key: 'youtube',
    label: 'YouTube',
    defaultTitle: 'YouTube Downloader',
    defaultUrl: 'https://www.youtube.com/',
    defaultButtonLabel: 'YouTube',
    defaultCategory: 'Video',
    defaultDescriptionKm: 'ស្គាល់ Link YouTube & Shorts ដោយស្វ័យប្រវត្តិ និងមើលព័ត៌មានវីដេអូ។',
    defaultDescriptionEn: 'Auto-detect YouTube & Shorts links with metadata and preview.',
    keywords: ['youtube', 'youtu.be', 'yt shorts', 'yt downloader', 'y2mate', 'ytmp3', 'yt-dlp'],
    domains: ['youtube.com', 'youtu.be'],
    sampleUrl: 'https://youtube.com/shorts/HgX8LGr0jK4',
    badgeColor: 'red',
  },
  {
    key: 'facebook',
    label: 'Facebook',
    defaultTitle: 'Facebook Downloader',
    defaultUrl: 'https://www.facebook.com/',
    defaultButtonLabel: 'Facebook',
    defaultCategory: 'Video',
    defaultDescriptionKm: 'ស្គាល់ Link Facebook Video & Reels ដោយស្វ័យប្រវត្តិ។',
    defaultDescriptionEn: 'Auto-detect Facebook video and Reels links.',
    keywords: ['facebook', 'fb.watch', 'fb.com', 'fdown', 'snapsave'],
    domains: ['facebook.com', 'fb.watch', 'fb.com'],
    sampleUrl: 'https://www.facebook.com/',
    badgeColor: 'sky',
  },
  {
    key: 'instagram',
    label: 'Instagram',
    defaultTitle: 'Instagram Downloader',
    defaultUrl: 'https://www.instagram.com/',
    defaultButtonLabel: 'Instagram',
    defaultCategory: 'Social',
    defaultDescriptionKm: 'ស្គាល់ Link Instagram Reels & Posts ដោយស្វ័យប្រវត្តិ។',
    defaultDescriptionEn: 'Auto-detect Instagram Reels and Post links.',
    keywords: ['instagram', 'instagr.am', 'fastdl', 'snapinsta', 'ig downloader'],
    domains: ['instagram.com', 'instagr.am'],
    sampleUrl: 'https://www.instagram.com/',
    badgeColor: 'rose',
  },
  {
    key: 'twitter',
    label: 'X / Twitter',
    defaultTitle: 'X / Twitter Downloader',
    defaultUrl: 'https://x.com/',
    defaultButtonLabel: 'X / Twitter',
    defaultCategory: 'Video',
    defaultDescriptionKm: 'ស្គាល់ Link X (Twitter) ដោយស្វ័យប្រវត្តិ។',
    defaultDescriptionEn: 'Auto-detect X / Twitter video links.',
    keywords: ['twitter', 'x.com', 't.co', 'twitsave', 'ssstwitter'],
    domains: ['x.com', 'twitter.com'],
    sampleUrl: 'https://x.com/',
    badgeColor: 'slate',
  },
  {
    key: 'bilibili',
    label: 'Bilibili',
    defaultTitle: 'Bilibili Downloader',
    defaultUrl: 'https://www.bilibili.com/',
    defaultButtonLabel: 'Bilibili',
    defaultCategory: 'Video',
    defaultDescriptionKm: 'ស្គាល់ Link Bilibili & b23.tv ដោយស្វ័យប្រវត្តិ។',
    defaultDescriptionEn: 'Auto-detect Bilibili and b23.tv links.',
    keywords: ['bilibili', 'b23.tv'],
    domains: ['bilibili.com', 'b23.tv'],
    sampleUrl: 'https://www.bilibili.com/',
    badgeColor: 'sky',
  },
  {
    key: 'xiaohongshu',
    label: 'Xiaohongshu',
    defaultTitle: 'Xiaohongshu Downloader',
    defaultUrl: 'https://www.xiaohongshu.com/',
    defaultButtonLabel: 'RedNote',
    defaultCategory: 'Photos',
    defaultDescriptionKm: 'ស្គាល់ Link Xiaohongshu / RedNote ដោយស្វ័យប្រវត្តិ។',
    defaultDescriptionEn: 'Auto-detect Xiaohongshu / RedNote links.',
    keywords: ['xiaohongshu', 'xhslink', 'rednote', 'little red book'],
    domains: ['xiaohongshu.com', 'xhslink.com'],
    sampleUrl: 'https://www.xiaohongshu.com/',
    badgeColor: 'red',
  },
  {
    key: 'pinterest',
    label: 'Pinterest',
    defaultTitle: 'Pinterest Downloader',
    defaultUrl: 'https://www.pinterest.com/',
    defaultButtonLabel: 'Pinterest',
    defaultCategory: 'Photos',
    defaultDescriptionKm: 'ស្គាល់ Link Pinterest & pin.it ដោយស្វ័យប្រវត្តិ។',
    defaultDescriptionEn: 'Auto-detect Pinterest and pin.it links.',
    keywords: ['pinterest', 'pin.it'],
    domains: ['pinterest.com', 'pin.it'],
    sampleUrl: 'https://www.pinterest.com/',
    badgeColor: 'red',
  },
  {
    key: 'soundcloud',
    label: 'SoundCloud',
    defaultTitle: 'SoundCloud MP3',
    defaultUrl: 'https://soundcloud.com/',
    defaultButtonLabel: 'SoundCloud',
    defaultCategory: 'MP3',
    defaultDescriptionKm: 'ស្គាល់ Link SoundCloud ដោយស្វ័យប្រវត្តិ។',
    defaultDescriptionEn: 'Auto-detect SoundCloud audio links.',
    keywords: ['soundcloud'],
    domains: ['soundcloud.com'],
    sampleUrl: 'https://soundcloud.com/',
    badgeColor: 'amber',
  },
];

function isSafeHttpUrl(raw: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getHostname(rawUrl: string): string {
  try {
    const host = new URL(rawUrl.trim()).hostname.toLowerCase();
    return host.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function extractShortPlatformLabel(title: string): string {
  const cleaned = title
    .replace(/\b(video|audio|mp3|mp4|hd|no watermark|watermark free|downloader|download|saver|tool|parser|online|free)\b/gi, '')
    .replace(/[()\-–—_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length >= 2) return cleaned.slice(0, 24);
  return title.trim().slice(0, 24) || 'Custom';
}

function findMatchingPreset(feature: DownloadFeatureItem): PlatformPreset | null {
  const haystack = `${feature.title} ${feature.description} ${feature.url}`.toLowerCase();
  for (const preset of PLATFORM_PRESETS) {
    if (preset.keywords.some((kw) => haystack.includes(kw))) {
      return preset;
    }
  }
  return null;
}

function checkBuiltInMatch(
  feature: DownloadFeatureItem
): 'douyin' | 'kuaishou' | 'tiktok' | 'hongguo' | null {
  const haystack = `${feature.title} ${feature.url}`.toLowerCase();
  if (haystack.includes('kuaishou') || haystack.includes('kwai') || haystack.includes('gifshow')) {
    return 'kuaishou';
  }
  if (haystack.includes('douyin') || haystack.includes('iesdouyin')) {
    return 'douyin';
  }
  if (haystack.includes('tiktok') || haystack.includes('ssstik') || haystack.includes('snaptik')) {
    return 'tiktok';
  }
  if (
    haystack.includes('hongguo') ||
    haystack.includes('honggou') ||
    haystack.includes('novelquickapp') ||
    haystack.includes('fanqienovel') ||
    haystack.includes('红果')
  ) {
    return 'hongguo';
  }
  return null;
}

/**
 * Merges built-in engines (Douyin & Kuaishou) with all enabled Admin Manager
 * download_features so the main paste box updates automatically whenever Admin
 * adds, edits, toggles, or deletes a feature.
 */
export function buildActivePlatforms(features: DownloadFeatureItem[]): ActivePlatform[] {
  const map = new Map<string, ActivePlatform>();

  for (const builtin of BUILT_IN_PLATFORMS) {
    map.set(builtin.key, { ...builtin });
  }

  const enabledFeatures = features
    .filter((f) => f.enabled && f.title.trim())
    .sort((a, b) => a.sortOrder - b.sortOrder);

  for (const feat of enabledFeatures) {
    const validUrl = isSafeHttpUrl(feat.url) ? feat.url.trim() : '';
    const builtInKey = checkBuiltInMatch(feat);

    if (builtInKey) {
      const existing = map.get(builtInKey);
      if (existing && validUrl && !existing.externalToolUrl) {
        map.set(builtInKey, {
          ...existing,
          featureId: feat.id,
          externalToolUrl: validUrl,
          externalToolLabel: feat.buttonLabel || existing.label,
        });
      }
      continue;
    }

    const preset = findMatchingPreset(feat);
    if (preset) {
      if (!map.has(preset.key)) {
        map.set(preset.key, {
          key: preset.key,
          label: preset.label,
          domains: [...preset.domains],
          isBuiltIn: false,
          isNativeEngine: false,
          supportsMetadata: preset.key === 'youtube',
          featureId: feat.id,
          externalToolUrl: validUrl || undefined,
          externalToolLabel: feat.buttonLabel || preset.label,
          sampleUrl: preset.sampleUrl,
          badgeColor: preset.badgeColor,
        });
      }
      continue;
    }

    const host = getHostname(validUrl);
    const customKey = `custom_${feat.id}`;
    const domains = host ? [host] : [];

    map.set(customKey, {
      key: customKey,
      label: extractShortPlatformLabel(feat.title),
      domains,
      isBuiltIn: false,
      isNativeEngine: false,
      supportsMetadata: false,
      featureId: feat.id,
      externalToolUrl: validUrl || undefined,
      externalToolLabel: feat.buttonLabel || extractShortPlatformLabel(feat.title),
      badgeColor: 'emerald',
    });
  }

  return Array.from(map.values());
}

export function hostnameMatchesDomain(hostname: string, domain: string): boolean {
  const host = hostname.toLowerCase();
  const target = domain.toLowerCase().replace(/^\./, '');
  if (!host || !target) return false;
  return host === target || host.endsWith(`.${target}`);
}

export function matchPlatformForUrl(
  rawUrl: string,
  activePlatforms: ActivePlatform[] = BUILT_IN_PLATFORMS
): ActivePlatform | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();

    for (const platform of activePlatforms) {
      if (platform.domains.some((domain) => hostnameMatchesDomain(host, domain))) {
        return platform;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function buildSupportedSummary(platforms: ActivePlatform[]): string {
  return platforms.map((p) => p.label).join(' / ');
}

export function getPlatformBadgeClass(color?: ActivePlatform['badgeColor']): string {
  switch (color) {
    case 'amber':
      return 'font-medium text-amber-700 dark:text-amber-400';
    case 'red':
      return 'font-medium text-red-600 dark:text-red-400';
    case 'sky':
      return 'font-medium text-sky-700 dark:text-sky-400';
    case 'emerald':
      return 'font-medium text-emerald-700 dark:text-emerald-400';
    case 'slate':
      return 'font-medium text-slate-700 dark:text-slate-300';
    default:
      return 'font-medium text-rose-600 dark:text-rose-400';
  }
}

export function sanitizeEpisodePart(raw: string): string {
  return raw
    .replace(/[\r\n<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

export function sanitizeFilenameTitle(raw: string, maxUtf8Bytes = 110): string {
  const trimmedRaw = raw.trim();
  if (!trimmedRaw || /^https?:\/\//i.test(trimmedRaw)) return '';
  const cleaned = trimmedRaw
    .replace(/[\r\n<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[\s.\-]+|[\s.\-]+$/g, '');
  if (!cleaned) return '';

  const encoder = new TextEncoder();
  let out = '';
  let usedBytes = 0;
  for (const ch of cleaned) {
    const charBytes = encoder.encode(ch).length;
    if (usedBytes + charBytes > maxUtf8Bytes) break;
    out += ch;
    usedBytes += charBytes;
  }
  return out.trim().replace(/^[\s.\-]+|[\s.\-]+$/g, '');
}

/**
 * Formats filenames consistently with our website brand, zero-padded episode numbers,
 * and optional video title (e.g. "NTB-Downloader-EP01 - Title.mp4" or
 * "NTB-Downloader-MyDrama-EP01 - Title.mp4") so episodes keep both their title and order.
 */
export function formatEpisodeFilename(params: {
  siteBrand?: string;
  seriesName?: string;
  episodeNumber?: number;
  maxEpisodeNumber?: number;
  videoTitle?: string;
  includeTitle?: boolean;
  ext: string;
  fallbackBase?: string;
}): string {
  const brand = sanitizeEpisodePart(params.siteBrand || 'NTB-Downloader') || 'NTB-Downloader';
  const series = sanitizeEpisodePart(params.seriesName || '');
  const ext = params.ext.replace(/^\./, '') || 'mp4';
  const shouldIncludeTitle = params.includeTitle !== false;
  const cleanTitle = shouldIncludeTitle
    ? sanitizeFilenameTitle(params.videoTitle || '', 110)
    : '';

  if (typeof params.episodeNumber === 'number' && params.episodeNumber > 0) {
    const padWidth = Math.max(2, String(Math.max(params.maxEpisodeNumber || 0, params.episodeNumber)).length);
    const epTag = `EP${String(Math.floor(params.episodeNumber)).padStart(padWidth, '0')}`;
    const prefix = series ? `${brand}-${series}-${epTag}` : `${brand}-${epTag}`;
    const stem = cleanTitle ? `${prefix} - ${cleanTitle}` : prefix;
    return `${stem}.${ext}`;
  }

  const fallback =
    cleanTitle ||
    sanitizeFilenameTitle(params.fallbackBase || '', 110) ||
    brand;
  return fallback === brand ? `${brand}.${ext}` : `${brand} - ${fallback}.${ext}`;
}

