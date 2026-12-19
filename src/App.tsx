import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  CheckCircle2,
  ClipboardPaste,
  Download,
  ExternalLink,
  Eye,
  Film,
  History as HistoryIcon,
  Images,
  Loader2,
  Moon,
  Plus,
  RotateCcw,
  Square,
  Sun,
  Trash2,
} from 'lucide-react';
import JSZip from 'jszip';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AdSlot } from './components/AdSlot';
import { AdminManagerPanel } from './components/AdminManagerPanel';
import { AdImage } from './components/AdImage';
import { CustomFeaturesSection } from './components/CustomFeaturesSection';
import { InviteFriendsSection } from './components/InviteFriendsSection';
import { VideoPreviewModal } from './components/VideoPreviewModal';
import { auth } from './firebase';
import { TRANSLATIONS } from './i18n/translations';
import {
  checkIsAdminUser,
  fetchAds,
  fetchDownloadFeatures,
  fetchPublicSiteConfig,
} from './services/siteConfigService';
import {
  DEFAULT_SITE_CONFIG,
  type AdLinkItem,
  type DownloadFeatureItem,
  type SiteConfig,
} from './types/admin';
import type {
  DouyinVideoItem,
  FilterTab,
  HistoryEntry,
  Language,
  PreferredFormat,
} from './types/downloader';
import {
  buildDownloadEndpoint,
  buildMediaProxyUrl,
  extractDouyinLinks,
  formatBytes,
  formatDuration,
  pickDefaultQuality,
} from './utils/douyinLinks';
import {
  getOrCreateMyInviteCode,
  getOrCreateVisitorId,
  getStoredReferredBy,
  setStoredReferredBy,
} from './utils/inviteLinks';

const HISTORY_STORAGE_KEY = 'ntb_downloader_history_v1';
const THEME_STORAGE_KEY = 'ntb_downloader_theme';
const LANG_STORAGE_KEY = 'ntb_downloader_lang';
const SAMPLE_DOUYIN_LINK = 'https://v.douyin.com/iRNBho6W/';

function triggerBlobDownload(blob: Blob, filename: string) {
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
}

function sanitizeFilePart(name: string, fallback: string): string {
  const cleaned = name
    .replace(/[\r\n<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 72);
  return cleaned || fallback;
}

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    return saved === 'en' ? 'en' : 'km';
  });

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return false;
  });

  const t = TRANSLATIONS[lang];

  const [rawInput, setRawInput] = useState<string>('');
  const [clipboardMessage, setClipboardMessage] = useState<string>('');

  // Batch count limit ("all" or positive integer)
  const [limitMode, setLimitMode] = useState<'all' | '5' | '10' | '20' | '50' | 'custom'>('all');
  const [customLimit, setCustomLimit] = useState<number>(15);

  // Format, concurrency, and queue append/replace
  const [preferredFormat, setPreferredFormat] = useState<PreferredFormat>('hd');
  const [concurrency, setConcurrency] = useState<number>(3);
  const [queueMode, setQueueMode] = useState<'append' | 'replace'>('append');

  // Queue & extraction state
  const [queue, setQueue] = useState<DouyinVideoItem[]>([]);
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [selectFirstCount, setSelectFirstCount] = useState<string>('10');
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [extractStats, setExtractStats] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });

  // Batch download & ZIP state
  const [isBatchDownloading, setIsBatchDownloading] = useState<boolean>(false);
  const [zipProgress, setZipProgress] = useState<{ active: boolean; done: number; total: number }>({
    active: false,
    done: 0,
    total: 0,
  });

  // Preview modal
  const [previewItem, setPreviewItem] = useState<DouyinVideoItem | null>(null);

  // Local history
  const [history, setHistory] = useState<HistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const extractAbortRef = useRef<AbortController | null>(null);
  const failedCoverIdsRef = useRef<Set<string>>(new Set());
  const [brokenCovers, setBrokenCovers] = useState<Record<string, boolean>>({});

  // View & Firebase / Admin / Ads / Invite / Custom Features state
  const [activeView, setActiveView] = useState<'downloader' | 'admin'>('downloader');
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [ads, setAds] = useState<AdLinkItem[]>([]);
  const [customFeatures, setCustomFeatures] = useState<DownloadFeatureItem[]>([]);
  const [referredBy, setReferredBy] = useState<string | null>(null);
  const [myInviteCode] = useState<string>(() => getOrCreateMyInviteCode());
  const [friendsJoined, setFriendsJoined] = useState<number>(0);
  const [serverAppUrl, setServerAppUrl] = useState<string>('');
  const [showAdModal, setShowAdModal] = useState<boolean>(false);
  const [adTimeLeft, setAdTimeLeft] = useState<number>(15);
  const [pendingExtractAction, setPendingExtractAction] = useState<(() => void) | null>(null);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (showAdModal && adTimeLeft > 0) {
      timer = setTimeout(() => {
        setAdTimeLeft((prev) => prev - 1);
      }, 1000);
    }
    return () => clearTimeout(timer);
  }, [showAdModal, adTimeLeft]);

  const handleTriggerExtractClick = () => {
    const linksToProcess = extraction.validLinks.slice(0, resolvedLimit);
    if (linksToProcess.length === 0 || isExtracting) return;

    if (siteConfig.adsEnabled) {
      setAdTimeLeft(15);
      setShowAdModal(true);
      setPendingExtractAction(() => handleExtractVideos);
    } else {
      void handleExtractVideos();
    }
  };

  const loadSiteData = useCallback(async (adminAccess: boolean) => {
    try {
      const [cfg, adList, featureList] = await Promise.all([
        fetchPublicSiteConfig(),
        fetchAds(adminAccess),
        fetchDownloadFeatures(adminAccess),
      ]);
      setSiteConfig(cfg);
      setAds(adList);
      setCustomFeatures(featureList);
    } catch {
      // Keep default site config if offline or unconfigured
    }
  }, []);

  useEffect(() => {
    const visitorId = getOrCreateVisitorId();
    try {
      const params = new URLSearchParams(window.location.search);
      const refCode = params.get('ref')?.trim();
      if (refCode && /^[a-zA-Z0-9_-]{3,40}$/.test(refCode) && refCode !== myInviteCode) {
        setStoredReferredBy(refCode);
        setReferredBy(refCode);
        void fetch('/api/invite/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            refCode,
            visitorId,
            myCode: myInviteCode,
          }),
        }).catch(() => {});
      } else {
        const storedRef = getStoredReferredBy();
        if (storedRef && storedRef !== myInviteCode) {
          setReferredBy(storedRef);
        }
      }
    } catch {
      // Ignore URL/storage errors
    }

    void fetch('/api/site-info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.appUrl && typeof data.appUrl === 'string') {
          setServerAppUrl(data.appUrl);
        }
      })
      .catch(() => {});

    void fetch(`/api/invite/stats/${encodeURIComponent(myInviteCode)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (typeof data?.totalJoined === 'number') {
          setFriendsJoined(data.totalJoined);
        }
      })
      .catch(() => {});
  }, [myInviteCode]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      const adminStatus = user ? await checkIsAdminUser() : false;
      setIsAdmin(adminStatus);
      setAuthReady(true);
      await loadSiteData(adminStatus);
    });
    return unsubscribe;
  }, [loadSiteData]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 30)));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  const extraction = useMemo(() => extractDouyinLinks(rawInput), [rawInput]);

  const resolvedLimit = useMemo(() => {
    const total = extraction.validLinks.length;
    if (total === 0) return 0;
    if (limitMode === 'all') return total;
    const numericLimit =
      limitMode === 'custom'
        ? Math.max(1, Math.floor(customLimit || 1))
        : Number(limitMode);
    return Math.min(total, numericLimit);
  }, [extraction.validLinks.length, limitMode, customLimit]);

  const handlePasteFromClipboard = async () => {
    setClipboardMessage('');
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setRawInput((prev) => (prev.trim() ? `${prev.trim()}\n${text.trim()}` : text.trim()));
      }
    } catch {
      setClipboardMessage(t.clipboardError);
    }
  };

  const handleAddSampleLink = () => {
    setClipboardMessage('');
    setRawInput((prev) =>
      prev.includes(SAMPLE_DOUYIN_LINK)
        ? prev
        : prev.trim()
          ? `${prev.trim()}\n${SAMPLE_DOUYIN_LINK}`
          : SAMPLE_DOUYIN_LINK
    );
  };

  const recordHistory = useCallback((item: DouyinVideoItem) => {
    if (!item.awemeId) return;
    const entry: HistoryEntry = {
      awemeId: item.awemeId,
      sourceUrl: item.sourceUrl,
      title: item.title || `Douyin_${item.awemeId}`,
      author: item.author || 'Douyin Creator',
      cover: item.cover || '',
      duration: item.duration || 0,
      mediaType: item.mediaType || 'video',
      downloadedAt: Date.now(),
    };
    setHistory((prev) => {
      const filtered = prev.filter((h) => h.awemeId !== entry.awemeId);
      return [entry, ...filtered].slice(0, 30);
    });
  }, []);

  const parseSingleItem = useCallback(
    async (
      itemId: string,
      sourceUrl: string,
      formatChoice: PreferredFormat,
      signal?: AbortSignal
    ) => {
      try {
        const res = await fetch('/api/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: sourceUrl }),
          signal,
        });

        const text = await res.text();
        let data: any = {};
        try {
          data = JSON.parse(text);
        } catch {
          data = { error: text.slice(0, 100) || 'Failed to extract video' };
        }

        if (!res.ok) {
          throw new Error(data?.error || `Failed to extract video (${res.status})`);
        }

        const qualities = Array.isArray(data.qualities) ? data.qualities : [];
        const defaultQuality = pickDefaultQuality(qualities, formatChoice);

        setQueue((prev) =>
          prev.map((q) =>
            q.id === itemId
              ? {
                  ...q,
                  status: 'ready',
                  selected: true,
                  awemeId: String(data.awemeId),
                  title: String(data.title || `Douyin_${data.awemeId}`),
                  author: String(data.author || 'Douyin Creator'),
                  cover: typeof data.cover === 'string' ? data.cover : '',
                  duration: Number(data.duration || 0),
                  mediaType: data.mediaType === 'images' ? 'images' : 'video',
                  images: Array.isArray(data.images) ? data.images : [],
                  qualities,
                  selectedQualityLabel: defaultQuality,
                  hasAudio: Boolean(data.hasAudio),
                  progress: 0,
                  errorMessage: undefined,
                }
              : q
          )
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setQueue((prev) =>
            prev.map((q) =>
              q.id === itemId
                ? {
                    ...q,
                    status: 'error',
                    selected: false,
                    errorMessage: 'Cancelled',
                  }
                : q
            )
          );
          return;
        }
        const message = err instanceof Error ? err.message : 'Extraction failed';
        setQueue((prev) =>
          prev.map((q) =>
            q.id === itemId
              ? {
                  ...q,
                  status: 'error',
                  selected: false,
                  errorMessage: message,
                }
              : q
          )
        );
      }
    },
    []
  );

  const handleExtractVideos = async () => {
    const linksToProcess = extraction.validLinks.slice(0, resolvedLimit);
    if (linksToProcess.length === 0 || isExtracting) return;

    const controller = new AbortController();
    extractAbortRef.current = controller;
    setIsExtracting(true);
    setExtractStats({ done: 0, total: linksToProcess.length });

    const newItems: DouyinVideoItem[] = linksToProcess.map((url, index) => ({
      id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
      sourceUrl: url,
      status: 'parsing',
      selected: false,
      qualities: [],
      selectedQualityLabel: '',
      progress: 0,
      addedAt: Date.now(),
    }));

    setQueue((prev) => (queueMode === 'replace' ? newItems : [...newItems, ...prev]));

    // Scroll smoothly to queue
    window.setTimeout(() => {
      document.getElementById('queue')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);

    let cursor = 0;
    const poolSize = Math.min(4, newItems.length);
    const workers = Array.from({ length: poolSize }, async () => {
      while (cursor < newItems.length) {
        if (controller.signal.aborted) break;
        const currentIndex = cursor++;
        const item = newItems[currentIndex];
        await parseSingleItem(item.id, item.sourceUrl, preferredFormat, controller.signal);
        setExtractStats((prev) => ({ ...prev, done: prev.done + 1 }));
      }
    });

    await Promise.all(workers);
    setIsExtracting(false);
    extractAbortRef.current = null;
  };

  const handleStopExtraction = () => {
    extractAbortRef.current?.abort();
  };

  const fetchMediaBlobWithProgress = async (
    item: DouyinVideoItem
  ): Promise<{ blob: Blob; filename: string } | null> => {
    if (!item.awemeId) return null;

    if (item.mediaType === 'images' && item.images && item.images.length > 0) {
      const zip = new JSZip();
      for (let i = 0; i < item.images.length; i++) {
        const res = await fetch(buildMediaProxyUrl(item.images[i]));
        if (res.ok) {
          const imgBlob = await res.blob();
          zip.file(`photo-${String(i + 1).padStart(2, '0')}.jpg`, imgBlob);
        }
        const pct = Math.round(((i + 1) / item.images.length) * 100);
        setQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, progress: pct } : q))
        );
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const base = sanitizeFilePart(item.title || '', `NTB-Douyin-${item.awemeId}`);
      return { blob, filename: `${base}-photos.zip` };
    }

    const endpoint = buildDownloadEndpoint({
      awemeId: item.awemeId,
      qualityLabel: item.selectedQualityLabel,
      filename: item.title || `NTB-Douyin-${item.awemeId}`,
    });

    const response = await fetch(endpoint);
    if (!response.ok || !response.body) {
      let errText = `Download failed (${response.status})`;
      try {
        const errJson = await response.json();
        if (errJson?.error) errText = errJson.error;
      } catch {
        // Ignore parse error
      }
      throw new Error(errText);
    }

    const totalBytes = Number(response.headers.get('content-length') || 0);
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let receivedBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        receivedBytes += value.byteLength;
        if (totalBytes > 0) {
          const pct = Math.min(99, Math.round((receivedBytes / totalBytes) * 100));
          setQueue((prev) =>
            prev.map((q) => (q.id === item.id ? { ...q, progress: pct } : q))
          );
        }
      }
    }

    const isAudio = item.selectedQualityLabel === '__audio__';
    const mimeType = isAudio ? 'audio/mpeg' : 'video/mp4';
    const ext = isAudio ? 'mp3' : 'mp4';
    const blob = new Blob(chunks as BlobPart[], { type: mimeType });
    const base = sanitizeFilePart(item.title || '', `NTB-Douyin-${item.awemeId}`);
    return { blob, filename: `${base}.${ext}` };
  };

  const downloadSingleItem = async (item: DouyinVideoItem) => {
    if (!item.awemeId || item.status === 'downloading') return;

    setQueue((prev) =>
      prev.map((q) =>
        q.id === item.id ? { ...q, status: 'downloading', progress: 0, errorMessage: undefined } : q
      )
    );

    try {
      const result = await fetchMediaBlobWithProgress(item);
      if (!result) throw new Error('Unavailable media');
      triggerBlobDownload(result.blob, result.filename);
      setQueue((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, status: 'completed', progress: 100 } : q))
      );
      recordHistory(item);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Download failed';
      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id ? { ...q, status: 'error', progress: 0, errorMessage: message } : q
        )
      );
    }
  };

  const selectedDownloadableItems = useMemo(
    () =>
      queue.filter(
        (item) =>
          item.selected &&
          item.awemeId &&
          (item.status === 'ready' || item.status === 'completed' || item.status === 'error')
      ),
    [queue]
  );

  const handleBatchDownloadIndividual = async () => {
    const targets = selectedDownloadableItems;
    if (targets.length === 0 || isBatchDownloading || zipProgress.active) return;

    setIsBatchDownloading(true);
    let cursor = 0;
    const poolSize = Math.min(concurrency, targets.length);

    const workers = Array.from({ length: poolSize }, async () => {
      while (cursor < targets.length) {
        const item = targets[cursor++];
        await downloadSingleItem(item);
      }
    });

    await Promise.all(workers);
    setIsBatchDownloading(false);
  };

  const handleBatchDownloadZip = async () => {
    const targets = selectedDownloadableItems;
    if (targets.length === 0 || isBatchDownloading || zipProgress.active) return;

    setZipProgress({ active: true, done: 0, total: targets.length });
    const masterZip = new JSZip();
    const usedNames = new Set<string>();

    let cursor = 0;
    const poolSize = Math.min(concurrency, targets.length);

    const workers = Array.from({ length: poolSize }, async () => {
      while (cursor < targets.length) {
        const itemIndex = cursor++;
        const item = targets[itemIndex];

        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id ? { ...q, status: 'downloading', progress: 0, errorMessage: undefined } : q
          )
        );

        try {
          const result = await fetchMediaBlobWithProgress(item);
          if (result) {
            let fileName = `${String(itemIndex + 1).padStart(2, '0')}_${result.filename}`;
            if (usedNames.has(fileName)) {
              fileName = `${String(itemIndex + 1).padStart(2, '0')}_${item.awemeId}_${result.filename}`;
            }
            usedNames.add(fileName);
            masterZip.file(fileName, result.blob);

            setQueue((prev) =>
              prev.map((q) => (q.id === item.id ? { ...q, status: 'completed', progress: 100 } : q))
            );
            recordHistory(item);
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Download failed';
          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id ? { ...q, status: 'error', progress: 0, errorMessage: message } : q
            )
          );
        } finally {
          setZipProgress((prev) => ({ ...prev, done: prev.done + 1 }));
        }
      }
    });

    await Promise.all(workers);

    if (Object.keys(masterZip.files).length > 0) {
      const zipBlob = await masterZip.generateAsync({ type: 'blob' });
      const stamp = new Date().toISOString().slice(0, 10);
      triggerBlobDownload(zipBlob, `NTB-Douyin-Batch-${stamp}.zip`);
    }

    setZipProgress({ active: false, done: 0, total: 0 });
  };

  const handleSelectFirstN = () => {
    const count = Math.max(0, Math.floor(Number(selectFirstCount) || 0));
    let selectedSoFar = 0;
    setQueue((prev) =>
      prev.map((item) => {
        const eligible = item.status === 'ready' || item.status === 'completed';
        if (eligible && selectedSoFar < count) {
          selectedSoFar++;
          return { ...item, selected: true };
        }
        return { ...item, selected: false };
      })
    );
  };

  const handleToggleSelectAll = (checked: boolean) => {
    setQueue((prev) =>
      prev.map((item) => {
        if (item.status === 'parsing') return item;
        if (!item.awemeId) return { ...item, selected: false };
        return { ...item, selected: checked };
      })
    );
  };

  const handleRetryFailed = async () => {
    const failedItems = queue.filter((q) => q.status === 'error');
    if (failedItems.length === 0) return;

    setQueue((prev) =>
      prev.map((q) =>
        q.status === 'error' ? { ...q, status: 'parsing', errorMessage: undefined } : q
      )
    );

    let cursor = 0;
    const poolSize = Math.min(4, failedItems.length);
    await Promise.all(
      Array.from({ length: poolSize }, async () => {
        while (cursor < failedItems.length) {
          const item = failedItems[cursor++];
          await parseSingleItem(item.id, item.sourceUrl, preferredFormat);
        }
      })
    );
  };

  const handleReaddFromHistory = async (entry: HistoryEntry) => {
    const exists = queue.some((q) => q.awemeId === entry.awemeId);
    if (exists) {
      document.getElementById('queue')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const placeholder: DouyinVideoItem = {
      id: tempId,
      sourceUrl: entry.sourceUrl,
      status: 'parsing',
      selected: false,
      qualities: [],
      selectedQualityLabel: '',
      progress: 0,
      addedAt: Date.now(),
    };

    setQueue((prev) => [placeholder, ...prev]);
    document.getElementById('queue')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    await parseSingleItem(tempId, entry.sourceUrl, preferredFormat);
  };

  const counts = useMemo(() => {
    let ready = 0;
    let completed = 0;
    let error = 0;
    let selected = 0;
    for (const item of queue) {
      if (item.status === 'ready') ready++;
      if (item.status === 'completed') completed++;
      if (item.status === 'error') error++;
      if (item.selected) selected++;
    }
    return { all: queue.length, ready, completed, error, selected };
  }, [queue]);

  const filteredQueue = useMemo(() => {
    if (filterTab === 'all') return queue;
    if (filterTab === 'ready') return queue.filter((q) => q.status === 'ready' || q.status === 'downloading' || q.status === 'parsing');
    if (filterTab === 'completed') return queue.filter((q) => q.status === 'completed');
    return queue.filter((q) => q.status === 'error');
  }, [queue, filterTab]);

  const allSelectableChecked =
    counts.all > 0 &&
    queue.some((q) => Boolean(q.awemeId)) &&
    queue.filter((q) => Boolean(q.awemeId)).every((q) => q.selected);

  return (
    <div id="top" className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090D16] dark:text-slate-100">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-xs dark:border-slate-800 dark:bg-[#090D16]/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0 dark:text-white"
          >
            {t.brand}
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#downloader"
              onClick={() => setActiveView('downloader')}
              className="hover:text-slate-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 dark:hover:text-white"
            >
              {t.navDownloader}
            </a>
            <a
              href="#queue"
              onClick={() => setActiveView('downloader')}
              className="hover:text-slate-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 dark:hover:text-white"
            >
              {t.navQueue}
            </a>
            <a
              href="#invite"
              onClick={() => setActiveView('downloader')}
              className="hover:text-slate-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 dark:hover:text-white"
            >
              {t.navInvite}
            </a>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveView((prev) => (prev === 'admin' ? 'downloader' : 'admin'))}
                className={`hover:text-slate-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 dark:hover:text-white ${
                  activeView === 'admin' ? 'text-rose-600 font-semibold dark:text-rose-400' : ''
                }`}
              >
                {t.navAdmin}
              </button>
            )}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveView('downloader');
                window.setTimeout(() => {
                  document.getElementById('downloader')?.scrollIntoView({ behavior: 'smooth' });
                  textareaRef.current?.focus();
                }, 80);
              }}
              className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 whitespace-nowrap shrink-0"
            >
              {t.navAction}
            </button>
          </div>
        </div>
      </header>

      <main
        className={`mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-10 ${
          siteConfig.adsEnabled && siteConfig.placementStickyBottom ? 'pb-24' : ''
        }`}
      >
        {activeView === 'admin' ? (
          <AdminManagerPanel
            lang={lang}
            user={authUser}
            authReady={authReady}
            isAdmin={isAdmin}
            config={siteConfig}
            ads={ads}
            features={customFeatures}
            myInviteCode={myInviteCode}
            friendsJoined={friendsJoined}
            serverAppUrl={serverAppUrl}
            onConfigChange={setSiteConfig}
            onAdsChange={setAds}
            onFeaturesChange={setCustomFeatures}
            onBackToDownloader={() => setActiveView('downloader')}
            onReloadAdminData={async () => {
              const adminStatus = await checkIsAdminUser();
              setIsAdmin(adminStatus);
              await loadSiteData(adminStatus);
            }}
          />
        ) : (
          <>
            <AdSlot slotKey="top_banner" config={siteConfig} ads={ads} className="mb-6" />
            {/* Hero + Workspace Controls */}
            <section id="downloader" className="mb-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              {!siteConfig.hideDouyinSaverBrand && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {t.poweredBy}
                </p>
              )}
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-4xl [text-wrap:balance] dark:text-white">
                {t.heroTitle}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
                {t.heroSubtitle}
              </p>
            </div>

            {/* Workspace Toolbar (Language & Theme switches live here, outside header) */}
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div
                className="flex items-center rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900"
                role="group"
                aria-label="Language"
              >
                <button
                  type="button"
                  onClick={() => setLang('km')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    lang === 'km'
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  ខ្មែរ
                </button>
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    lang === 'en'
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  English
                </button>
              </div>

              <button
                type="button"
                onClick={() => setDarkMode((prev) => !prev)}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                aria-label="Toggle color theme"
              >
                {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                <span>{darkMode ? 'Light' : 'Dark'}</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveView('admin')}
                  className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 md:hidden dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {t.navAdmin}
                </button>
              )}
            </div>
          </div>

          {/* Unlimited Paste Box & Download Count Settings Split */}
          <div className="mt-7 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
            {/* Left: Unlimited Link Paste Input */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label
                    htmlFor="douyin-links-input"
                    className="text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    {t.pasteSectionTitle}
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePasteFromClipboard}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" />
                      <span>{t.btnPasteClipboard}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddSampleLink}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{t.btnSampleLink}</span>
                    </button>
                    {rawInput.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setRawInput('');
                          setClipboardMessage('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t.btnClearInput}</span>
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  id="douyin-links-input"
                  ref={textareaRef}
                  value={rawInput}
                  onChange={(e) => {
                    setRawInput(e.target.value);
                    if (clipboardMessage) setClipboardMessage('');
                  }}
                  rows={8}
                  placeholder={t.pastePlaceholder}
                  spellCheck={false}
                  className="mt-3 w-full resize-y rounded-lg border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-rose-500 dark:focus:bg-slate-950"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-2 tabular-nums">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {t.linksDetected(extraction.validLinks.length)}
                  </span>
                  {extraction.duplicateCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{t.duplicatesRemoved(extraction.duplicateCount)}</span>
                    </>
                  )}
                </div>
                {clipboardMessage && (
                  <span className="text-amber-600 dark:text-amber-400">{clipboardMessage}</span>
                )}
              </div>
            </div>

            {/* Right: Batch Count Selection & Quality Settings */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
              <div className="space-y-5">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t.settingsTitle}
                </h2>

                {/* Video Count Selector */}
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {t.videoLimitLabel}
                    </span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {resolvedLimit}/{extraction.validLinks.length}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                    {(['all', '5', '10', '20', '50', 'custom'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setLimitMode(mode)}
                        className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                          limitMode === mode
                            ? 'border-rose-600 bg-rose-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {mode === 'all' ? t.limitAll : mode === 'custom' ? t.limitCustom : mode}
                      </button>
                    ))}
                  </div>

                  {limitMode === 'custom' && (
                    <div className="mt-2.5 flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={9999}
                        value={customLimit}
                        onChange={(e) => setCustomLimit(Math.max(1, Number(e.target.value) || 1))}
                        className="w-28 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        aria-label={t.limitCustom}
                      />
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {t.limitSummary(resolvedLimit, extraction.validLinks.length)}
                      </span>
                    </div>
                  )}

                  {limitMode !== 'custom' && (
                    <p className="mt-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {t.limitSummary(resolvedLimit, extraction.validLinks.length)}
                    </p>
                  )}
                </div>

                {/* Default Quality */}
                <div>
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t.qualityLabel}
                  </span>
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'hd', label: t.qualityHd },
                        { id: 'compatible', label: t.qualityCompatible },
                        { id: 'audio', label: t.qualityAudio },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPreferredFormat(opt.id)}
                        className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap truncate ${
                          preferredFormat === opt.id
                            ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-950'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Concurrency & Queue Mode */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {t.concurrencyLabel}
                    </span>
                    <div className="mt-1.5 flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
                      {[1, 3, 5].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setConcurrency(num)}
                          className={`flex-1 rounded-md py-1 font-mono text-xs font-medium transition-colors ${
                            concurrency === num
                              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                          }`}
                        >
                          {num}×
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {t.queueModeLabel}
                    </span>
                    <div className="mt-1.5 flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
                      <button
                        type="button"
                        onClick={() => setQueueMode('append')}
                        className={`flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors truncate ${
                          queueMode === 'append'
                            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                        }`}
                      >
                        {t.modeAppend}
                      </button>
                      <button
                        type="button"
                        onClick={() => setQueueMode('replace')}
                        className={`flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors truncate ${
                          queueMode === 'replace'
                            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                        }`}
                      >
                        {t.modeReplace}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Fetch / Stop CTA */}
              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
                {isExtracting ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-700 tabular-nums dark:text-slate-200">
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-600" />
                        {t.fetchingProgress(extractStats.done, extractStats.total)}
                      </span>
                      <button
                        type="button"
                        onClick={handleStopExtraction}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Square className="h-3 w-3 fill-current" />
                        <span>{t.btnStopFetching}</span>
                      </button>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full bg-rose-600 transition-all duration-200"
                        style={{
                          width: `${
                            extractStats.total > 0
                              ? Math.round((extractStats.done / extractStats.total) * 100)
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={resolvedLimit === 0}
                    onClick={handleTriggerExtractClick}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                  >
                    <Download className="h-4 w-4" />
                    <span>{t.btnFetchVideos}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        <AdSlot slotKey="mid_workspace" config={siteConfig} ads={ads} className="mb-6" />

        {/* Batch Queue Section */}
        <section
          id="queue"
          className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
        >
          {/* Queue Header & Batch Controls */}
          <div className="border-b border-slate-200 p-5 dark:border-slate-800">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-4">
                <h2 className="text-base font-bold text-slate-950 dark:text-white">
                  {t.queueTitle}
                </h2>
                {/* Filter Tabs */}
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                  {(
                    [
                      { id: 'all', label: `${t.filterAll} (${counts.all})` },
                      { id: 'ready', label: `${t.filterReady} (${counts.ready})` },
                      { id: 'completed', label: `${t.filterCompleted} (${counts.completed})` },
                      { id: 'error', label: `${t.filterError} (${counts.error})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilterTab(tab.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                        filterTab === tab.id
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Primary Batch Download Buttons */}
              <div className="flex flex-wrap items-center gap-2.5">
                {counts.error > 0 && (
                  <button
                    type="button"
                    onClick={handleRetryFailed}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t.btnRetryFailed}</span>
                  </button>
                )}

                {counts.all > 0 && (
                  <button
                    type="button"
                    onClick={() => setQueue([])}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{t.btnClearQueue}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={
                    selectedDownloadableItems.length === 0 ||
                    isBatchDownloading ||
                    zipProgress.active
                  }
                  onClick={handleBatchDownloadZip}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                >
                  {zipProgress.active ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {zipProgress.active
                      ? t.zipPacking(zipProgress.done, zipProgress.total)
                      : t.btnDownloadZip(selectedDownloadableItems.length)}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={
                    selectedDownloadableItems.length === 0 ||
                    isBatchDownloading ||
                    zipProgress.active
                  }
                  onClick={handleBatchDownloadIndividual}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 whitespace-nowrap shrink-0 tabular-nums dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                >
                  {isBatchDownloading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span>{t.btnDownloadSelected(selectedDownloadableItems.length)}</span>
                </button>
              </div>
            </div>

            {/* Selection Bar: Select All + Quick Select First N */}
            {counts.all > 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={allSelectableChecked}
                    onChange={(e) => handleToggleSelectAll(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 dark:border-slate-600 dark:bg-slate-800"
                  />
                  <span>{t.selectAll}</span>
                </label>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    {t.selectFirstLabel}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, counts.all)}
                    value={selectFirstCount}
                    onChange={(e) => setSelectFirstCount(e.target.value)}
                    className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    aria-label={t.selectFirstLabel}
                  />
                  <button
                    type="button"
                    onClick={handleSelectFirstN}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {t.btnApplyCount}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Queue Body */}
          {filteredQueue.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <Film className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
              <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                {t.emptyQueueTitle}
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {t.emptyQueueDesc}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                    <th className="w-10 py-3 pl-5 pr-2">#</th>
                    <th className="py-3 px-3">{t.colVideo}</th>
                    <th className="py-3 px-3 w-44">{t.colFormat}</th>
                    <th className="py-3 px-3 w-40">{t.colStatus}</th>
                    <th className="py-3 pl-3 pr-5 text-right w-44">{t.colAction}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredQueue.map((item, idx) => {
                    const selectedQ = item.qualities.find(
                      (q) => q.label === item.selectedQualityLabel
                    );
                    const coverFailed = brokenCovers[item.id] || failedCoverIdsRef.current.has(item.id);
                    const isSlideshow = item.mediaType === 'images';

                    return (
                      <tr
                        key={item.id}
                        className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        {/* Checkbox + Index */}
                        <td className="py-3.5 pl-5 pr-2 align-middle">
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              disabled={!item.awemeId || item.status === 'parsing'}
                              checked={item.selected}
                              onChange={(e) =>
                                setQueue((prev) =>
                                  prev.map((q) =>
                                    q.id === item.id ? { ...q, selected: e.target.checked } : q
                                  )
                                )
                              }
                              className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 disabled:opacity-40 dark:border-slate-600 dark:bg-slate-800"
                              aria-label={`Select item ${idx + 1}`}
                            />
                            <span className="font-mono text-xs text-slate-400 tabular-nums">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                          </div>
                        </td>

                        {/* Thumbnail + Title + Unboxed Metadata */}
                        <td className="py-3.5 px-3 align-middle">
                          <div className="flex items-center gap-3.5">
                            <div className="relative h-14 w-11 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
                              {item.cover && !coverFailed ? (
                                <img
                                  src={buildMediaProxyUrl(item.cover)}
                                  alt={item.title || 'Douyin thumbnail'}
                                  referrerPolicy="no-referrer"
                                  onError={() => {
                                    failedCoverIdsRef.current.add(item.id);
                                    setBrokenCovers((prev) => ({ ...prev, [item.id]: true }));
                                  }}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-slate-400 dark:text-slate-500">
                                  {isSlideshow ? (
                                    <Images className="h-4 w-4" />
                                  ) : (
                                    <Film className="h-4 w-4" />
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 max-w-md">
                              <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                                {item.title || item.sourceUrl}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                                {item.author && <span className="truncate max-w-[140px]">@{item.author}</span>}
                                {item.duration ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{formatDuration(item.duration)}</span>
                                  </>
                                ) : null}
                                {selectedQ?.size ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{formatBytes(selectedQ.size)}</span>
                                  </>
                                ) : null}
                                {isSlideshow && item.images ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{t.slideshowNotice(item.images.length)}</span>
                                  </>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Quality Selector */}
                        <td className="py-3.5 px-3 align-middle">
                          {item.status === 'parsing' ? (
                            <div className="h-8 w-32 animate-pulse rounded-md bg-slate-100 dark:bg-slate-800" />
                          ) : isSlideshow ? (
                            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                              Photos (ZIP)
                            </span>
                          ) : item.qualities.length > 0 ? (
                            <select
                              value={item.selectedQualityLabel}
                              disabled={item.status === 'downloading'}
                              onChange={(e) =>
                                setQueue((prev) =>
                                  prev.map((q) =>
                                    q.id === item.id
                                      ? { ...q, selectedQualityLabel: e.target.value }
                                      : q
                                  )
                                )
                              }
                              className="w-full max-w-[165px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                              aria-label="Quality"
                            >
                              {item.qualities.map((q, qIdx) => (
                                <option key={`${q.label}-${q.codec}-${qIdx}`} value={q.label}>
                                  {q.label} {q.size ? `(${formatBytes(q.size)})` : ''}
                                </option>
                              ))}
                              {item.hasAudio && (
                                <option value="__audio__">MP3 Audio</option>
                              )}
                            </select>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>

                        {/* Status with explicit icon + text */}
                        <td className="py-3.5 px-3 align-middle">
                          {item.status === 'parsing' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-600" />
                              <span>{t.statusParsing}</span>
                            </span>
                          )}
                          {item.status === 'ready' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                              <CheckCircle2 className="h-3.5 w-3.5 text-slate-400" />
                              <span>{t.statusReady}</span>
                            </span>
                          )}
                          {item.status === 'downloading' && (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 tabular-nums dark:text-rose-400">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                <span>
                                  {t.statusDownloading} {item.progress}%
                                </span>
                              </span>
                              <div className="h-1 w-28 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                <div
                                  className="h-full bg-rose-600 transition-all duration-150"
                                  style={{ width: `${item.progress}%` }}
                                />
                              </div>
                            </div>
                          )}
                          {item.status === 'completed' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>{t.statusCompleted}</span>
                            </span>
                          )}
                          {item.status === 'error' && (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                <span>{t.statusError}</span>
                              </span>
                              {item.errorMessage && (
                                <p className="max-w-[160px] truncate text-[11px] text-red-500/90" title={item.errorMessage}>
                                  {item.errorMessage}
                                </p>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Row Actions */}
                        <td className="py-3.5 pl-3 pr-5 text-right align-middle">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {item.awemeId && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setPreviewItem(item)}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                  title={t.btnPreview}
                                  aria-label={t.btnPreview}
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={item.status === 'downloading'}
                                  onClick={() => downloadSingleItem(item)}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap shrink-0 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  <span>{t.btnDownloadSingle}</span>
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setQueue((prev) => prev.filter((q) => q.id !== item.id))
                              }
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-red-50 hover:border-red-200 hover:text-red-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                              title={t.btnRemove}
                              aria-label={t.btnRemove}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Custom Download Features Added by Admin */}
        <CustomFeaturesSection features={customFeatures} lang={lang} />

        {/* Invite Friends Section */}
        <InviteFriendsSection
          config={siteConfig}
          lang={lang}
          myInviteCode={myInviteCode}
          referredBy={referredBy}
          friendsJoined={friendsJoined}
          serverAppUrl={serverAppUrl}
        />

        {/* How It Works (3-Step Standard Editorial Guide) + Optional Sidebar Ad */}
        <section id="guide" className="mt-12">
          <h2 className="text-lg font-bold text-slate-950 dark:text-white">{t.guideTitle}</h2>
          <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t.guideStep1Title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {t.guideStep1Desc}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t.guideStep2Title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {t.guideStep2Desc}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t.guideStep3Title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {t.guideStep3Desc}
              </p>
            </div>
          </div>
          <AdSlot slotKey="sidebar_card" config={siteConfig} ads={ads} className="mt-5" />
        </section>

        {/* Recent History */}
        <section id="history" className="mt-12">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <HistoryIcon className="h-4 w-4 text-slate-500" />
              <h2 className="text-lg font-bold text-slate-950 dark:text-white">
                {t.historyTitle}
              </h2>
            </div>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => setHistory([])}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-white"
              >
                {t.btnClearHistory}
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t.historyEmpty}</p>
          ) : (
            <div className="mt-4 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {history.slice(0, 10).map((entry) => (
                <div
                  key={entry.awemeId}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                      {entry.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      @{entry.author} · {formatDuration(entry.duration)} ·{' '}
                      {new Date(entry.downloadedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={entry.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                      aria-label="Open original Douyin link"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleReaddFromHistory(entry)}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {t.btnReaddQueue}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <AdSlot slotKey="bottom_banner" config={siteConfig} ads={ads} className="mt-10" />
          </>
        )}
      </main>

      <footer
        className={`mt-14 border-t border-slate-200 py-6 dark:border-slate-800 ${
          siteConfig.adsEnabled && siteConfig.placementStickyBottom ? 'pb-20' : ''
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:px-6 dark:text-slate-400">
          <span>{siteConfig.hideDouyinSaverFooter ? 'NTB Downloader · Batch Douyin Media Utility' : t.footerNote}</span>
          {!siteConfig.hideDouyinSaverFooter && (
            <a
              href="https://douyinsaver.com/"
              target="_blank"
              rel="noreferrer"
              className="hover:text-slate-900 hover:underline dark:hover:text-white"
            >
              douyinsaver.com
            </a>
          )}
        </div>
      </footer>

      <AdSlot slotKey="sticky_bottom" config={siteConfig} ads={ads} />

      <VideoPreviewModal
        item={previewItem}
        lang={lang}
        onClose={() => setPreviewItem(null)}
        onDownloadItem={(item) => {
          void downloadSingleItem(item);
        }}
      />

      {showAdModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between mb-4">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
                {siteConfig.adHeadline || 'Sponsored Ad'}
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {adTimeLeft > 0
                  ? lang === 'km'
                    ? `សូមរង់ចាំ ${adTimeLeft} វិនាទី...`
                    : `Please wait ${adTimeLeft}s...`
                  : lang === 'km'
                  ? 'រួចរាល់!'
                  : 'Ready!'}
              </span>
            </div>

            {(() => {
              const activeAds = ads.filter((a) => a.enabled);
              const currentAd =
                activeAds.length > 0
                  ? activeAds[Math.floor(Math.random() * activeAds.length)]
                  : null;
              const adUrl = currentAd?.url || 'https://movie-play-drama-hd-2027.vercel.app/?ref=GLD-9NBH-62WG';
              return (
                <div className="space-y-4">
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 aspect-video flex items-center justify-center dark:border-slate-800 dark:bg-slate-800/50">
                    {currentAd?.imageUrl ? (
                      <AdImage
                        src={currentAd.imageUrl}
                        alt={currentAd.title || 'Ad banner'}
                        className="w-full h-full object-cover"
                        fallback={
                          <div className="p-4 text-center text-xs text-slate-400">
                            {currentAd.title || siteConfig.adHeadline}
                          </div>
                        }
                      />
                    ) : (
                      <div className="p-6 text-center">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {currentAd?.title || siteConfig.adHeadline}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          NTB Downloader Partner Ad
                        </p>
                      </div>
                    )}
                  </div>

                  <a
                    href={adUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block w-full text-center rounded-lg bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-200 transition-colors dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {currentAd?.ctaLabel || siteConfig.adCtaLabel || 'Open Link'} ↗
                  </a>
                </div>
              );
            })()}

            <div className="mt-6 flex items-center justify-end gap-3">
              {adTimeLeft > 0 ? (
                <button
                  type="button"
                  disabled
                  className="w-full rounded-xl bg-slate-200 px-4 py-3 text-xs font-bold text-slate-500 cursor-not-allowed dark:bg-slate-800 dark:text-slate-400"
                >
                  {lang === 'km'
                    ? `សូមរង់ចាំ ${adTimeLeft} វិនាទី...`
                    : `Please wait ${adTimeLeft}s...`}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    window.open('https://movie-play-drama-hd-2027.vercel.app/?ref=GLD-9NBH-62WG', '_blank');
                    setShowAdModal(false);
                    if (pendingExtractAction) {
                      pendingExtractAction();
                      setPendingExtractAction(null);
                    }
                  }}
                  className="w-full rounded-xl bg-rose-600 px-4 py-3 text-xs font-bold text-white hover:bg-rose-700 transition-colors shadow-lg shadow-rose-600/25 flex items-center justify-center gap-2"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>
                    {lang === 'km' ? 'Bottom Back (បន្តទាញយក)' : 'Bottom Back (Continue)'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
