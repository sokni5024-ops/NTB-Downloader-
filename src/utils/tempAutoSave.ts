import type { PerLinkCookieEntry } from '../components/CookiesManagerCard';

const AUTOSAVE_DATA_KEY = 'ntb_temp_autosave_1h_v1';
const AUTOSAVE_ENABLED_KEY = 'ntb_temp_autosave_enabled_v1';
const MAX_PAYLOAD_BYTES = 512 * 1024;

export const ONE_HOUR_MS = 60 * 60 * 1000;

export interface TempAutoSavePayload {
  inputText: string;
  globalCookiesText: string;
  globalCookiesFileName: string;
  perLinkCookies: Record<string, PerLinkCookieEntry>;
  episodeNamingEnabled: boolean;
  includeTitleInFilename: boolean;
  seriesName: string;
  startEpisodeNumber: number;
}

export interface TempAutoSaveSnapshot extends TempAutoSavePayload {
  version: 1;
  savedAt: number;
  expiresAt: number;
}

export function loadAutoSaveEnabled(): boolean {
  try {
    const raw = localStorage.getItem(AUTOSAVE_ENABLED_KEY);
    if (raw === null) return true;
    return raw === '1';
  } catch {
    return true;
  }
}

export function persistAutoSaveEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AUTOSAVE_ENABLED_KEY, enabled ? '1' : '0');
    if (!enabled) {
      localStorage.removeItem(AUTOSAVE_DATA_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearAutoSaveSnapshot(): void {
  try {
    localStorage.removeItem(AUTOSAVE_DATA_KEY);
  } catch {
    // Ignore storage errors
  }
}

function isValidPerLinkMap(value: unknown): value is Record<string, PerLinkCookieEntry> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  for (const [, entry] of Object.entries(value)) {
    if (!entry || typeof entry !== 'object') return false;
    const candidate = entry as Record<string, unknown>;
    if (typeof candidate.rawText !== 'string') return false;
    if (candidate.fileName !== undefined && typeof candidate.fileName !== 'string') return false;
  }
  return true;
}

export function loadValidAutoSave(now = Date.now()): TempAutoSaveSnapshot | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_DATA_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TempAutoSaveSnapshot>;
    if (
      !parsed ||
      parsed.version !== 1 ||
      typeof parsed.expiresAt !== 'number' ||
      typeof parsed.savedAt !== 'number' ||
      parsed.expiresAt <= now
    ) {
      localStorage.removeItem(AUTOSAVE_DATA_KEY);
      return null;
    }

    const perLinkCookies = isValidPerLinkMap(parsed.perLinkCookies)
      ? parsed.perLinkCookies
      : {};

    return {
      version: 1,
      savedAt: parsed.savedAt,
      expiresAt: parsed.expiresAt,
      inputText: typeof parsed.inputText === 'string' ? parsed.inputText : '',
      globalCookiesText:
        typeof parsed.globalCookiesText === 'string' ? parsed.globalCookiesText : '',
      globalCookiesFileName:
        typeof parsed.globalCookiesFileName === 'string' ? parsed.globalCookiesFileName : '',
      perLinkCookies,
      episodeNamingEnabled:
        typeof parsed.episodeNamingEnabled === 'boolean' ? parsed.episodeNamingEnabled : true,
      includeTitleInFilename:
        typeof parsed.includeTitleInFilename === 'boolean'
          ? parsed.includeTitleInFilename
          : true,
      seriesName: typeof parsed.seriesName === 'string' ? parsed.seriesName : '',
      startEpisodeNumber:
        typeof parsed.startEpisodeNumber === 'number' && parsed.startEpisodeNumber >= 1
          ? Math.min(9999, Math.floor(parsed.startEpisodeNumber))
          : 1,
    };
  } catch {
    clearAutoSaveSnapshot();
    return null;
  }
}

export function hasAutoSaveContent(data: TempAutoSavePayload): boolean {
  return Boolean(
    data.inputText.trim() ||
      data.globalCookiesText.trim() ||
      Object.keys(data.perLinkCookies).length > 0 ||
      data.seriesName.trim() ||
      data.startEpisodeNumber !== 1 ||
      !data.episodeNamingEnabled ||
      !data.includeTitleInFilename
  );
}

export function saveAutoSaveSnapshot(
  data: TempAutoSavePayload,
  now = Date.now()
): TempAutoSaveSnapshot | null {
  if (!hasAutoSaveContent(data)) {
    clearAutoSaveSnapshot();
    return null;
  }

  const snapshot: TempAutoSaveSnapshot = {
    version: 1,
    savedAt: now,
    expiresAt: now + ONE_HOUR_MS,
    inputText: data.inputText,
    globalCookiesText: data.globalCookiesText,
    globalCookiesFileName: data.globalCookiesFileName,
    perLinkCookies: data.perLinkCookies,
    episodeNamingEnabled: data.episodeNamingEnabled,
    includeTitleInFilename: data.includeTitleInFilename,
    seriesName: data.seriesName,
    startEpisodeNumber: data.startEpisodeNumber,
  };

  try {
    const serialized = JSON.stringify(snapshot);
    if (serialized.length > MAX_PAYLOAD_BYTES) {
      return null;
    }
    localStorage.setItem(AUTOSAVE_DATA_KEY, serialized);
    return snapshot;
  } catch {
    return null;
  }
}

export function formatRemainingTime(expiresAt: number, lang: 'km' | 'en', now = Date.now()): string {
  const diffMs = Math.max(0, expiresAt - now);
  const mins = Math.ceil(diffMs / 60000);
  if (mins <= 1) {
    return lang === 'km' ? 'តិចជាង ១ នាទី' : '< 1 min';
  }
  return lang === 'km' ? `${mins} នាទី` : `${mins} min`;
}
