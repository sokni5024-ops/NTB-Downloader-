import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Megaphone, X } from 'lucide-react';
import type { ActiveSlotKey, AdLinkItem, SiteConfig } from '../types/admin';
import { isSafeHttpUrl } from '../services/siteConfigService';
import { AdImage } from './AdImage';

interface AdSlotProps {
  slotKey: ActiveSlotKey;
  config: SiteConfig;
  ads: AdLinkItem[];
  className?: string;
}

function getPlacementEnabled(config: SiteConfig, slotKey: ActiveSlotKey): boolean {
  if (!config.adsEnabled) return false;
  switch (slotKey) {
    case 'top_banner':
      return config.placementTop;
    case 'mid_workspace':
      return config.placementMid;
    case 'sidebar_card':
      return config.placementSidebar;
    case 'bottom_banner':
      return config.placementBottom;
    case 'sticky_bottom':
      return config.placementStickyBottom;
  }
}

export function AdSlot({ slotKey, config, ads, className = '' }: AdSlotProps) {
  const [dismissedSticky, setDismissedSticky] = useState(false);

  const eligibleAds = useMemo(
    () =>
      ads.filter(
        (ad) =>
          ad.enabled &&
          isSafeHttpUrl(ad.url) &&
          (ad.placement === 'all' || ad.placement === slotKey)
      ),
    [ads, slotKey]
  );

  const [currentIndex, setCurrentIndex] = useState<number>(() =>
    eligibleAds.length > 0 ? Math.floor(Math.random() * eligibleAds.length) : 0
  );

  useEffect(() => {
    if (eligibleAds.length === 0) return;
    setCurrentIndex((prev) => {
      if (config.adRandomMode && eligibleAds.length > 1) {
        return Math.floor(Math.random() * eligibleAds.length);
      }
      return prev % eligibleAds.length;
    });
  }, [eligibleAds.length, config.adRandomMode]);

  useEffect(() => {
    if (eligibleAds.length <= 1) return;
    const intervalMs = Math.max(1000, Math.round((config.adRotationSeconds || 5) * 1000));
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => {
        if (!config.adRandomMode) {
          return (prev + 1) % eligibleAds.length;
        }
        let next = Math.floor(Math.random() * eligibleAds.length);
        if (next === prev && eligibleAds.length > 1) {
          next =
            (prev + 1 + Math.floor(Math.random() * (eligibleAds.length - 1))) %
            eligibleAds.length;
        }
        return next;
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [eligibleAds.length, config.adRotationSeconds, config.adRandomMode]);

  const slotEnabled = getPlacementEnabled(config, slotKey);
  if (!slotEnabled || eligibleAds.length === 0) return null;
  if (slotKey === 'sticky_bottom' && dismissedSticky) return null;

  const activeAd = eligibleAds[currentIndex % eligibleAds.length];
  if (!activeAd) return null;

  const displayTitle = activeAd.title || config.adHeadline || 'Sponsored Link';
  const displayCta = activeAd.ctaLabel || config.adCtaLabel || 'Open Link';
  let displayHost = activeAd.url;
  try {
    displayHost = new URL(activeAd.url).hostname.replace(/^www\./, '');
  } catch {
    displayHost = activeAd.url;
  }

  const hasValidImage = Boolean(activeAd.imageUrl && isSafeHttpUrl(activeAd.imageUrl));

  if (slotKey === 'sticky_bottom') {
    return (
      <div
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-950/95"
        role="region"
        aria-label="Sponsored banner"
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <a
            href={activeAd.url}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="group flex min-w-0 flex-1 items-center gap-3"
          >
            {hasValidImage ? (
              <div className="flex h-10 w-20 shrink-0 items-center justify-center overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
                <AdImage
                  src={activeAd.imageUrl}
                  alt={displayTitle}
                  className="h-full w-full object-contain"
                  fallback={
                    <span className="flex h-8 w-8 items-center justify-center text-slate-500 dark:text-slate-300">
                      <Megaphone className="h-4 w-4" />
                    </span>
                  }
                />
              </div>
            ) : (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <Megaphone className="h-4 w-4" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-900 group-hover:underline dark:text-slate-100">
                {displayTitle}
              </p>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                Ad · {displayHost}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0 dark:bg-slate-100 dark:text-slate-950">
              <span>{displayCta}</span>
              <ExternalLink className="h-3 w-3" />
            </span>
          </a>
          <button
            type="button"
            onClick={() => setDismissedSticky(true)}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close ad bar"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  const isCard = config.adStyle === 'card' || slotKey === 'sidebar_card';

  if (isCard) {
    return (
      <a
        href={activeAd.url}
        target="_blank"
        rel="noopener noreferrer sponsored"
        className={`group block overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 ${className}`}
      >
        {hasValidImage && (
          <div className="flex max-h-56 w-full items-center justify-center overflow-hidden bg-slate-100 dark:bg-slate-800">
            <AdImage
              src={activeAd.imageUrl}
              alt={displayTitle}
              className="max-h-56 w-full object-contain"
              fallback={null}
            />
          </div>
        )}
        <div className="flex items-center justify-between gap-4 p-4">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Ad · {displayHost}
            </p>
            <p className="mt-0.5 truncate text-sm font-semibold text-slate-900 group-hover:text-rose-600 dark:text-white dark:group-hover:text-rose-400">
              {displayTitle}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0 group-hover:border-rose-200 group-hover:bg-rose-50 group-hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:group-hover:border-rose-900 dark:group-hover:bg-rose-950/50 dark:group-hover:text-rose-300">
            <span>{displayCta}</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </span>
        </div>
      </a>
    );
  }

  return (
    <a
      href={activeAd.url}
      target="_blank"
      rel="noopener noreferrer sponsored"
      className={`group flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 ${className}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {hasValidImage ? (
          <div className="flex h-12 w-24 shrink-0 items-center justify-center overflow-hidden rounded-md bg-slate-100 sm:h-14 sm:w-28 dark:bg-slate-800">
            <AdImage
              src={activeAd.imageUrl}
              alt={displayTitle}
              className="h-full w-full object-contain"
              fallback={
                <span className="flex h-9 w-9 items-center justify-center text-slate-500 dark:text-slate-300">
                  <Megaphone className="h-4 w-4" />
                </span>
              }
            />
          </div>
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <Megaphone className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-rose-600 dark:text-white dark:group-hover:text-rose-400">
            {displayTitle}
          </p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            Ad · {displayHost}
          </p>
        </div>
      </div>

      <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors group-hover:bg-rose-600 whitespace-nowrap shrink-0 dark:bg-slate-100 dark:text-slate-950 dark:group-hover:bg-rose-600 dark:group-hover:text-white">
        <span>{displayCta}</span>
        <ExternalLink className="h-3.5 w-3.5" />
      </span>
    </a>
  );
}
