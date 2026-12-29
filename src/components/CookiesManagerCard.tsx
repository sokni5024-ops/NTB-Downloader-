import { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Cookie,
  FileUp,
  ListOrdered,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { Language } from '../types/downloader';
import {
  getMatchingCookieCountForUrl,
  parseCookiesText,
  summarizeCookieBadge,
} from '../utils/cookiesParser';
import type { ExtractedLinkMatch } from '../utils/douyinLinks';
import { formatEpisodeFilename, getPlatformBadgeClass } from '../utils/platformRegistry';

export interface PerLinkCookieEntry {
  rawText: string;
  fileName?: string;
}

interface CookiesManagerCardProps {
  lang: Language;
  globalCookiesText: string;
  globalCookiesFileName: string;
  onGlobalCookiesChange: (text: string, fileName: string) => void;
  linkMatches: ExtractedLinkMatch[];
  perLinkCookies: Record<string, PerLinkCookieEntry>;
  onPerLinkCookieChange: (url: string, entry: PerLinkCookieEntry | null) => void;
  episodeNamingEnabled: boolean;
  onEpisodeNamingEnabledChange: (enabled: boolean) => void;
  includeTitleInFilename: boolean;
  onIncludeTitleInFilenameChange: (enabled: boolean) => void;
  seriesName: string;
  onSeriesNameChange: (name: string) => void;
  startEpisodeNumber: number;
  onStartEpisodeNumberChange: (num: number) => void;
  autoSave1hEnabled: boolean;
  onAutoSave1hEnabledChange: (enabled: boolean) => void;
  autoSaveRemainingLabel: string | null;
  onClearAutoSaveNow: () => void;
}

export function CookiesManagerCard({
  lang,
  globalCookiesText,
  globalCookiesFileName,
  onGlobalCookiesChange,
  linkMatches,
  perLinkCookies,
  onPerLinkCookieChange,
  episodeNamingEnabled,
  onEpisodeNamingEnabledChange,
  includeTitleInFilename,
  onIncludeTitleInFilenameChange,
  seriesName,
  onSeriesNameChange,
  startEpisodeNumber,
  onStartEpisodeNumberChange,
  autoSave1hEnabled,
  onAutoSave1hEnabledChange,
  autoSaveRemainingLabel,
  onClearAutoSaveNow,
}: CookiesManagerCardProps) {
  const km = lang === 'km';
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [showPerLinkList, setShowPerLinkList] = useState(false);
  const globalFileRef = useRef<HTMLInputElement | null>(null);
  const rowFileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const parsedGlobal = useMemo(
    () => parseCookiesText(globalCookiesText),
    [globalCookiesText]
  );

  const attachedPerLinkCount = useMemo(
    () => linkMatches.filter((m) => Boolean(perLinkCookies[m.url]?.rawText)).length,
    [linkMatches, perLinkCookies]
  );

  const maxEpPreview = Math.max(startEpisodeNumber, startEpisodeNumber + Math.max(0, linkMatches.length - 1));
  const sampleTitle1 = km ? 'ចំណងជើងវីដេអូ ១' : 'Video Title 1';
  const sampleTitle2 = km ? 'ចំណងជើងវីដេអូ ២' : 'Video Title 2';
  const previewFile1 = formatEpisodeFilename({
    siteBrand: 'NTB-Downloader',
    seriesName,
    episodeNumber: startEpisodeNumber,
    maxEpisodeNumber: maxEpPreview,
    videoTitle: sampleTitle1,
    includeTitle: includeTitleInFilename,
    ext: 'mp4',
  });
  const previewFile2 = formatEpisodeFilename({
    siteBrand: 'NTB-Downloader',
    seriesName,
    episodeNumber: startEpisodeNumber + 1,
    maxEpisodeNumber: maxEpPreview,
    videoTitle: sampleTitle2,
    includeTitle: includeTitleInFilename,
    ext: 'mp4',
  });

  const handleGlobalFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 256 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      onGlobalCookiesChange(content, file.name);
    };
    reader.readAsText(file);
  };

  const handleRowFile = (url: string, file: File | undefined) => {
    if (!file) return;
    if (file.size > 256 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      onPerLinkCookieChange(url, { rawText: content, fileName: file.name });
    };
    reader.readAsText(file);
  };

  return (
    <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Multi-Site cookies.txt + Per-Link Cookie Assignment */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7 space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Cookie className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {km
                  ? 'Cookies Multi-Site (Get cookies.txt LOCALLY)'
                  : 'Multi-Site Cookies (Get cookies.txt LOCALLY)'}
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {km
                ? 'ប្រើសម្រាប់ TikTok Short Drama, Hongguo, Kuaishou ឬ YouTube — អាចដាក់ cookies.txt រួម ឬភ្ជាប់ Link មួយ cookies មួយកុំឱ្យច្រឡំភាគ។'
                : 'For TikTok Short Drama, Hongguo, Kuaishou, or YouTube — upload one multi-site cookies.txt or attach one cookie file per episode link.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={globalFileRef}
              type="file"
              accept=".txt,text/plain"
              className="hidden"
              onChange={(e) => {
                handleGlobalFile(e.target.files?.[0]);
                e.currentTarget.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => globalFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>{km ? 'បញ្ចូល cookies.txt' : 'Upload cookies.txt'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPasteBox((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <span>{showPasteBox ? (km ? 'លាក់ប្រអប់' : 'Hide') : km ? 'Paste ផ្ទាល់' : 'Paste Text'}</span>
            </button>
            {parsedGlobal.totalValid > 0 && (
              <button
                type="button"
                onClick={() => onGlobalCookiesChange('', '')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-red-50 hover:border-red-200 hover:text-red-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-red-950/40"
                title={km ? 'សម្អាត Cookies' : 'Clear Cookies'}
                aria-label={km ? 'សម្អាត Cookies' : 'Clear Cookies'}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Parsed Multi-Site Summary (masked — never prints raw cookie secrets) */}
        {parsedGlobal.totalValid > 0 ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs dark:border-emerald-900/60 dark:bg-emerald-950/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800 dark:text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                {summarizeCookieBadge(globalCookiesText, globalCookiesFileName || undefined)}
              </span>
              {parsedGlobal.totalExpired > 0 && (
                <span className="text-[11px] text-amber-700 dark:text-amber-400">
                  {km
                    ? `រំលង ${parsedGlobal.totalExpired} ដែលផុតកំណត់`
                    : `Skipped ${parsedGlobal.totalExpired} expired`}
                </span>
              )}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
              {parsedGlobal.domains.slice(0, 8).map((d) => (
                <span key={d.domain} className="font-mono">
                  {d.domain} ({d.count})
                </span>
              ))}
              {parsedGlobal.domains.length > 8 && (
                <span>+{parsedGlobal.domains.length - 8} more</span>
              )}
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {autoSave1hEnabled
              ? km
                ? 'សុវត្ថិភាព៖ ទិន្នន័យ និង Cookies ត្រូវបានរក្សាទុកស្វ័យប្រវត្តិរយៈពេល ១ ម៉ោងលើឧបករណ៍នេះ រួចលុបចោលដោយស្វ័យប្រវត្តិ។'
                : 'Privacy: Draft links, cookies, and episode settings auto-save for 1 hour on this device, then auto-clear.'
              : km
                ? 'សុវត្ថិភាព៖ Cookies រក្សាទុកតែក្នុង Tab នេះប៉ុណ្ណោះ ហើយផ្ញើតែទៅ domain ដែលត្រូវគ្នា។'
                : 'Privacy: Cookies stay only in this browser tab session and are sent strictly to matching domains.'}
          </p>
        )}

        {/* 1-Hour Temporary Auto-Save Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-[11px] dark:border-slate-700 dark:bg-slate-800/50">
          <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-200">
            <Clock className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
              <input
                type="checkbox"
                checked={autoSave1hEnabled}
                onChange={(e) => onAutoSave1hEnabledChange(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              <span>
                {km ? 'រក្សាទុកស្វ័យប្រវត្តិ ១ ម៉ោង' : 'Auto-save for 1 hour'}
              </span>
            </label>
            {autoSave1hEnabled && autoSaveRemainingLabel && (
              <span className="font-mono text-emerald-700 dark:text-emerald-400">
                · {km ? `នៅសល់ ${autoSaveRemainingLabel}` : `${autoSaveRemainingLabel} left`}
              </span>
            )}
          </div>
          {autoSaveRemainingLabel && (
            <button
              type="button"
              onClick={onClearAutoSaveNow}
              className="text-[11px] font-medium text-rose-600 hover:underline dark:text-rose-400"
            >
              {km ? 'លុបឥឡូវ' : 'Clear now'}
            </button>
          )}
        </div>

        {showPasteBox && (
          <textarea
            value={globalCookiesText}
            onChange={(e) => onGlobalCookiesChange(e.target.value, '')}
            rows={4}
            spellCheck={false}
            placeholder={
              '# Netscape HTTP Cookie File\n.tiktok.com\tTRUE\t/\tTRUE\t1799999999\tsessionid\t...\n.hongguoduanju.com\tTRUE\t/\tTRUE\t1799999999\tsessionid\t...'
            }
            className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        )}

        {/* Per-Link Cookie Mapper (1 link = 1 cookie so episodes never mix) */}
        {linkMatches.length > 0 && (
          <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowPerLinkList((v) => !v)}
              className="flex w-full items-center justify-between text-left text-xs font-medium text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white"
            >
              <span>
                {km
                  ? `ភ្ជាប់ Cookie ដាច់ដោយឡែកតាម Link (${attachedPerLinkCount}/${linkMatches.length} ភាគ)`
                  : `Per-Link Cookie Assignment (${attachedPerLinkCount}/${linkMatches.length} attached)`}
              </span>
              {showPerLinkList ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {showPerLinkList && (
              <div className="mt-2.5 max-h-56 space-y-2 overflow-y-auto pr-1">
                {linkMatches.map((match, idx) => {
                  const epNum = startEpisodeNumber + idx;
                  const padW = Math.max(2, String(maxEpPreview).length);
                  const epTag = `EP${String(epNum).padStart(padW, '0')}`;
                  const rowCookie = perLinkCookies[match.url];
                  const fallbackCount =
                    !rowCookie && globalCookiesText
                      ? getMatchingCookieCountForUrl(globalCookiesText, match.url)
                      : 0;

                  return (
                    <div
                      key={match.url}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800/70"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                            {epTag}
                          </span>
                          <span className={getPlatformBadgeClass(match.platform.badgeColor)}>
                            {match.platform.label}
                          </span>
                          <span className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {match.url}
                          </span>
                        </div>
                        {rowCookie ? (
                          <p className="mt-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            {summarizeCookieBadge(rowCookie.rawText, rowCookie.fileName)}
                          </p>
                        ) : fallbackCount > 0 ? (
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {km
                              ? `ប្រើ Multi-Site cookie ស្វ័យប្រវត្តិ (${fallbackCount})`
                              : `Using multi-site cookie (${fallbackCount} matched)`}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <input
                          ref={(el) => {
                            rowFileRefs.current[match.url] = el;
                          }}
                          type="file"
                          accept=".txt,text/plain"
                          className="hidden"
                          onChange={(e) => {
                            handleRowFile(match.url, e.target.files?.[0]);
                            e.currentTarget.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => rowFileRefs.current[match.url]?.click()}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                        >
                          <FileUp className="h-3 w-3" />
                          <span>{rowCookie ? (km ? 'ប្តូរ' : 'Replace') : 'Cookie .txt'}</span>
                        </button>
                        {rowCookie && (
                          <button
                            type="button"
                            onClick={() => onPerLinkCookieChange(match.url, null)}
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:border-slate-600 dark:text-slate-400"
                            aria-label="Remove per-link cookie"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: Standardized Sequential Episode Filename Settings */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ListOrdered className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {km ? 'ដាក់ឈ្មោះ & បង់លេខរៀងភាគរឿង' : 'Episode Sequential Naming'}
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {km
                ? 'ទោះទាញមុនឬក្រោយក៏ដោយ ឯកសារនឹងដាក់ឈ្មោះ NTB-Downloader ជាមួយលេខរៀងភាគត្រឹមត្រូវ។'
                : 'Files always keep the NTB-Downloader brand with fixed zero-padded episode numbers even when downloaded out of order.'}
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold shrink-0">
            <input
              type="checkbox"
              checked={episodeNamingEnabled}
              onChange={(e) => onEpisodeNamingEnabledChange(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
            />
            <span>{episodeNamingEnabled ? 'On' : 'Off'}</span>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {km ? 'ឈ្មោះរឿង (ស្រេចចិត្ត)' : 'Series Name (optional)'}
            </label>
            <input
              type="text"
              disabled={!episodeNamingEnabled}
              value={seriesName}
              onChange={(e) => onSeriesNameChange(e.target.value)}
              placeholder={km ? 'ឧ. LoveDrama' : 'e.g. LoveDrama'}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {km ? 'ចាប់ពីភាគទី' : 'Start EP #'}
            </label>
            <input
              type="number"
              min={1}
              max={9999}
              disabled={!episodeNamingEnabled}
              value={startEpisodeNumber}
              onChange={(e) =>
                onStartEpisodeNumberChange(Math.max(1, Math.min(9999, Number(e.target.value) || 1)))
              }
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            disabled={!episodeNamingEnabled}
            checked={includeTitleInFilename}
            onChange={(e) => onIncludeTitleInFilenameChange(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500 disabled:opacity-50"
          />
          <span>
            {km ? 'រួមបញ្ចូលចំណងជើងវីដេអូក្នុងឈ្មោះឯកសារ' : 'Include video title in filename'}
          </span>
        </label>

        {episodeNamingEnabled && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] font-mono text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
            <span className="font-sans font-medium text-slate-500 dark:text-slate-400">
              {km ? 'គំរូឈ្មោះឯកសារ៖ ' : 'Output preview: '}
            </span>
            <span className="block mt-1 truncate">{previewFile1}</span>
            <span className="block truncate text-slate-500 dark:text-slate-400">{previewFile2}</span>
          </div>
        )}
      </div>
    </div>
  );
}
