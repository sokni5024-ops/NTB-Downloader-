import { useEffect, useState } from 'react';
import { Download, ExternalLink, Images, Loader2, X } from 'lucide-react';
import JSZip from 'jszip';
import type { DouyinVideoItem, Language } from '../types/downloader';
import { TRANSLATIONS } from '../i18n/translations';
import { buildDownloadEndpoint, buildMediaProxyUrl, formatDuration } from '../utils/douyinLinks';

interface VideoPreviewModalProps {
  item: DouyinVideoItem | null;
  lang: Language;
  onClose: () => void;
  onDownloadItem: (item: DouyinVideoItem) => void;
}

export function VideoPreviewModal({
  item,
  lang,
  onClose,
  onDownloadItem,
}: VideoPreviewModalProps) {
  const t = TRANSLATIONS[lang];
  const [zippingPhotos, setZippingPhotos] = useState(false);

  useEffect(() => {
    if (!item) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [item, onClose]);

  if (!item || !item.awemeId) return null;

  const isSlideshow = item.mediaType === 'images' && item.images && item.images.length > 0;
  const isYouTubeEmbed =
    item.platform === 'youtube' && Boolean(item.videoId) && item.qualities.length === 0;
  const safeExternalUrl =
    item.externalToolUrl && /^https?:\/\//i.test(item.externalToolUrl)
      ? item.externalToolUrl
      : '';
  const videoStreamUrl = buildDownloadEndpoint({
    awemeId: item.awemeId,
    platform: item.platform,
    qualityLabel: item.selectedQualityLabel === '__audio__' ? '' : item.selectedQualityLabel,
    filename: item.title || `NTB-${item.awemeId}`,
  });

  const handleDownloadSlideshowZip = async () => {
    if (!item.images?.length || zippingPhotos) return;
    setZippingPhotos(true);
    try {
      const zip = new JSZip();
      for (let i = 0; i < item.images.length; i++) {
        const res = await fetch(buildMediaProxyUrl(item.images[i]));
        if (res.ok) {
          const blob = await res.blob();
          zip.file(`photo-${String(i + 1).padStart(2, '0')}.jpg`, blob);
        }
      }
      const content = await zip.generateAsync({ type: 'blob' });
      const blobUrl = URL.createObjectURL(content);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `NTB-Douyin-Photos-${item.awemeId}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } finally {
      setZippingPhotos(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t.previewTitle}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="min-w-0 pr-4">
            <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              {item.title || t.previewTitle}
            </h3>
            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
              @{item.author} · {formatDuration(item.duration)} · ID {item.awemeId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label={t.btnClose}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="bg-slate-950 p-4">
          {isSlideshow ? (
            <div className="max-h-[60vh] overflow-y-auto">
              <div className="mb-3 flex items-center justify-between text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Images className="h-4 w-4 text-rose-400" />
                  {t.slideshowNotice(item.images?.length || 0)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {item.images?.map((img, idx) => (
                  <img
                    key={idx}
                    src={buildMediaProxyUrl(img)}
                    alt={`${item.title || 'Douyin photo'} ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="aspect-[3/4] w-full rounded-lg object-cover bg-slate-900"
                  />
                ))}
              </div>
            </div>
          ) : isYouTubeEmbed && item.videoId ? (
            <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
              <iframe
                src={`https://www.youtube.com/embed/${encodeURIComponent(item.videoId)}?rel=0`}
                title={item.title || 'YouTube preview'}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>
          ) : (
            <video
              controls
              autoPlay
              playsInline
              poster={item.cover ? buildMediaProxyUrl(item.cover) : undefined}
              src={videoStreamUrl}
              className="mx-auto max-h-[60vh] w-full rounded-lg bg-black object-contain"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {t.btnClose}
          </button>
          {isSlideshow ? (
            <button
              type="button"
              disabled={zippingPhotos}
              onClick={handleDownloadSlideshowZip}
              className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {zippingPhotos ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{t.btnDownloadPhotosZip}</span>
            </button>
          ) : item.requiresExternalTool ? (
            <a
              href={safeExternalUrl || item.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap shrink-0"
            >
              <span>
                {item.externalToolLabel || (lang === 'km' ? 'បើកឧបករណ៍' : 'Open Tool')}
              </span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : (
            <button
              type="button"
              onClick={() => onDownloadItem(item)}
              className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t.btnDownloadSingle}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
