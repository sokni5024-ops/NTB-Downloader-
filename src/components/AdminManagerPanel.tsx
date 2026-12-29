import { useEffect, useMemo, useRef, useState } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  Cloud,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  Megaphone,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  clearAllAds,
  createAdBatch,
  deleteAdItem,
  deleteDownloadFeature,
  extractUnlimitedLinks,
  isSafeHttpUrl,
  saveDownloadFeature,
  saveSiteConfigToFirestore,
  updateAdItem,
} from '../services/siteConfigService';
import {
  DEFAULT_SITE_CONFIG,
  type AdLinkItem,
  type AdPlacement,
  type DownloadFeatureItem,
  type InviteCardStyle,
  type SiteConfig,
} from '../types/admin';
import type { Language } from '../types/downloader';
import { buildRealInviteUrl } from '../utils/inviteLinks';
import { PLATFORM_PRESETS } from '../utils/platformRegistry';
import { AdImage } from './AdImage';
import { InviteFriendsSection } from './InviteFriendsSection';

interface AdminManagerPanelProps {
  lang: Language;
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  config: SiteConfig;
  ads: AdLinkItem[];
  features: DownloadFeatureItem[];
  myInviteCode: string;
  friendsJoined: number;
  serverAppUrl?: string;
  onConfigChange: (next: SiteConfig) => void;
  onAdsChange: (next: AdLinkItem[]) => void;
  onFeaturesChange: (next: DownloadFeatureItem[]) => void;
  onBackToDownloader: () => void;
  onReloadAdminData: () => Promise<void>;
}

type AdminTab = 'ads' | 'features' | 'invite';

export function AdminManagerPanel({
  lang,
  user,
  authReady,
  isAdmin,
  config,
  ads,
  features,
  myInviteCode,
  friendsJoined,
  serverAppUrl,
  onConfigChange,
  onAdsChange,
  onFeaturesChange,
  onBackToDownloader,
  onReloadAdminData,
}: AdminManagerPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('ads');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [lastSavedTime, setLastSavedTime] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');
  const [copiedAdminInvite, setCopiedAdminInvite] = useState<boolean>(false);

  // Bulk ad paste state
  const [adPasteText, setAdPasteText] = useState<string>('');
  const [batchAdPlacement, setBatchAdPlacement] = useState<AdPlacement>('all');
  const [batchAdTitle, setBatchAdTitle] = useState<string>('');
  const [batchAdCta, setBatchAdCta] = useState<string>('');
  const [batchAdImage, setBatchAdImage] = useState<string>('');
  const [addingAds, setAddingAds] = useState<boolean>(false);

  // New download feature form
  const [newFeatTitle, setNewFeatTitle] = useState<string>('');
  const [newFeatUrl, setNewFeatUrl] = useState<string>('');
  const [newFeatDesc, setNewFeatDesc] = useState<string>('');
  const [newFeatBtn, setNewFeatBtn] = useState<string>(lang === 'km' ? 'បើកប្រើ' : 'Open');
  const [newFeatCategory, setNewFeatCategory] = useState<string>('Video');
  const [addingFeature, setAddingFeature] = useState<boolean>(false);
  const [featureError, setFeatureError] = useState<string>('');

  const lastSavedConfigJsonRef = useRef<string>(JSON.stringify(config));
  const initializedRef = useRef<boolean>(false);

  const km = lang === 'km';

  // Auto-save SiteConfig changes after 1.1s debounce
  useEffect(() => {
    if (!isAdmin) return;
    const serialized = JSON.stringify(config);
    if (!initializedRef.current) {
      initializedRef.current = true;
      lastSavedConfigJsonRef.current = serialized;
      return;
    }
    if (serialized === lastSavedConfigJsonRef.current) return;

    setSaveState('saving');
    const timer = window.setTimeout(async () => {
      try {
        await saveSiteConfigToFirestore(config);
        lastSavedConfigJsonRef.current = serialized;
        setSaveState('saved');
        setLastSavedTime(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        );
      } catch {
        setSaveState('error');
      }
    }, 1100);

    return () => window.clearTimeout(timer);
  }, [config, isAdmin]);

  const detectedAdLinks = useMemo(() => extractUnlimitedLinks(adPasteText), [adPasteText]);

  const markSaved = () => {
    setSaveState('saved');
    setLastSavedTime(
      new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    );
  };

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
      await onReloadAdminData();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleAddUnlimitedAds = async () => {
    if (detectedAdLinks.length === 0 || addingAds) return;
    setAddingAds(true);
    setSaveState('saving');
    try {
      const created = await createAdBatch(detectedAdLinks, {
        placement: batchAdPlacement,
        title: batchAdTitle,
        ctaLabel: batchAdCta,
        imageUrl: batchAdImage,
      });
      onAdsChange([...created, ...ads]);
      setAdPasteText('');
      setBatchAdTitle('');
      setBatchAdCta('');
      setBatchAdImage('');
      markSaved();
    } catch {
      setSaveState('error');
    } finally {
      setAddingAds(false);
    }
  };

  const handleAutoSaveAdItem = async (updated: AdLinkItem) => {
    onAdsChange(ads.map((a) => (a.id === updated.id ? updated : a)));
    if (!isSafeHttpUrl(updated.url)) return;
    setSaveState('saving');
    try {
      await updateAdItem(updated);
      markSaved();
    } catch {
      setSaveState('error');
    }
  };

  const handleDeleteAd = async (adId: string) => {
    onAdsChange(ads.filter((a) => a.id !== adId));
    setSaveState('saving');
    try {
      await deleteAdItem(adId);
      markSaved();
    } catch {
      setSaveState('error');
    }
  };

  const handleClearAllAds = async () => {
    if (ads.length === 0) return;
    const ids = ads.map((a) => a.id);
    onAdsChange([]);
    setSaveState('saving');
    try {
      await clearAllAds(ids);
      markSaved();
    } catch {
      setSaveState('error');
    }
  };

  const handleAddFeature = async () => {
    setFeatureError('');
    if (!newFeatTitle.trim() || !isSafeHttpUrl(newFeatUrl)) {
      setFeatureError(
        km
          ? 'សូមបញ្ចូលឈ្មោះ និង Link (https://...) ឱ្យបានត្រឹមត្រូវ។'
          : 'Please enter a valid title and https:// link.'
      );
      return;
    }
    setAddingFeature(true);
    setSaveState('saving');
    try {
      const saved = await saveDownloadFeature({
        title: newFeatTitle,
        description: newFeatDesc,
        url: newFeatUrl,
        buttonLabel: newFeatBtn || (km ? 'បើកប្រើ' : 'Open'),
        category: newFeatCategory,
        enabled: true,
        sortOrder: features.length,
      });
      onFeaturesChange([...features, saved]);
      setNewFeatTitle('');
      setNewFeatUrl('');
      setNewFeatDesc('');
      markSaved();
    } catch (err) {
      setSaveState('error');
      setFeatureError(err instanceof Error ? err.message : 'Failed to save feature');
    } finally {
      setAddingFeature(false);
    }
  };

  const handleAutoSaveFeature = async (updated: DownloadFeatureItem) => {
    onFeaturesChange(features.map((f) => (f.id === updated.id ? updated : f)));
    if (!updated.title.trim() || !isSafeHttpUrl(updated.url)) return;
    setSaveState('saving');
    try {
      await saveDownloadFeature(updated);
      markSaved();
    } catch {
      setSaveState('error');
    }
  };

  const handleDeleteFeature = async (featureId: string) => {
    onFeaturesChange(features.filter((f) => f.id !== featureId));
    setSaveState('saving');
    try {
      await deleteDownloadFeature(featureId);
      markSaved();
    } catch {
      setSaveState('error');
    }
  };

  if (!authReady) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-rose-600" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
        <ShieldCheck className="mx-auto h-9 w-9 text-rose-600" />
        <h2 className="mt-3 text-lg font-bold text-slate-950 dark:text-white">
          {km ? 'ចូលប្រើប្រាស់ Admin Manager' : 'Admin Manager Sign In'}
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {km
            ? 'សូមចូលដោយប្រើគណនី Google របស់ Admin ដើម្បីគ្រប់គ្រង Ads, Invite Friends និងបន្ថែមមុខងារ Download ផ្សេងៗ។'
            : 'Sign in with your administrator Google account to manage rotating ads, invite settings, and custom download tools.'}
        </p>
        {authError && <p className="mt-3 text-xs text-red-600 dark:text-red-400">{authError}</p>}
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={handleSignIn}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
          >
            <LogIn className="h-4 w-4" />
            <span>{km ? 'ចូលជាមួយ Google' : 'Sign in with Google'}</span>
          </button>
          <button
            type="button"
            onClick={onBackToDownloader}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{km ? 'ត្រឡប់ទៅទំព័រទាញយក' : 'Back to Downloader'}</span>
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
        <ShieldCheck className="mx-auto h-9 w-9 text-amber-500" />
        <h2 className="mt-3 text-base font-bold text-slate-950 dark:text-white">
          {km ? 'គ្មានសិទ្ធិ Admin ទេ' : 'Admin Access Required'}
        </h2>
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
          {km ? 'គណនីបច្ចុប្បន្ន៖' : 'Signed in as:'}{' '}
          <span className="font-mono font-medium">{user.email}</span>
        </p>
        <div className="mt-5 flex justify-center gap-2.5">
          <button
            type="button"
            onClick={handleSignOut}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {km ? 'ចាកចេញ' : 'Sign Out'}
          </button>
          <button
            type="button"
            onClick={onBackToDownloader}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950"
          >
            {km ? 'ត្រឡប់ក្រោយ' : 'Back'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Bar of Admin Manager with Auto Save indicator */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-950 dark:text-white">
              {km ? 'Admin Manager' : 'Admin Manager'}
            </h1>
            <span className="text-xs text-slate-500 dark:text-slate-400">· {user.email}</span>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {km
              ? 'គ្រប់ការកែប្រែទាំងអស់នឹងរក្សាទុកដោយស្វ័យប្រវត្តិ (Auto Save) ភ្លាមៗ។'
              : 'All changes auto-save automatically to the live site.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Auto Save Status */}
          <div className="inline-flex items-center gap-1.5 text-xs font-medium tabular-nums">
            {saveState === 'saving' && (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-600" />
                <span className="text-slate-600 dark:text-slate-300">
                  {km ? 'កំពុង Auto Save...' : 'Auto-saving...'}
                </span>
              </>
            )}
            {saveState === 'saved' && (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span className="text-emerald-700 dark:text-emerald-400">
                  {km ? `បានរក្សាទុក ${lastSavedTime}` : `Auto-saved ${lastSavedTime}`}
                </span>
              </>
            )}
            {saveState === 'error' && (
              <span className="text-red-600 dark:text-red-400">
                {km ? 'រក្សាទុកមិនជោគជ័យ' : 'Save failed'}
              </span>
            )}
            {saveState === 'idle' && (
              <>
                <Cloud className="h-3.5 w-3.5 text-slate-400" />
                <span className="text-slate-500 dark:text-slate-400">
                  {km ? 'Auto Save បើកដំណើរការ' : 'Auto Save active'}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={async () => {
              const serialized = JSON.stringify(config);
              if (isAdmin && serialized !== lastSavedConfigJsonRef.current) {
                setSaveState('saving');
                try {
                  await saveSiteConfigToFirestore(config);
                  lastSavedConfigJsonRef.current = serialized;
                  markSaved();
                } catch {
                  setSaveState('error');
                }
              }
              onBackToDownloader();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{km ? 'ទំព័រទាញយក' : 'Downloader'}</span>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{km ? 'ចាកចេញ' : 'Sign Out'}</span>
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setActiveTab('ads')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'ads'
              ? 'bg-rose-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Megaphone className="h-3.5 w-3.5" />
          <span>{km ? `គ្រប់គ្រង Ads (${ads.length})` : `Ads Manager (${ads.length})`}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('features')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'features'
              ? 'bg-rose-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>
            {km
              ? `មុខងារ Download បន្ថែម (${features.length})`
              : `Custom Features (${features.length})`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('invite')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'invite'
              ? 'bg-rose-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>{km ? 'កំណត់ Invite Friends' : 'Invite Friends'}</span>
        </button>
      </div>

      {/* TAB 1: ADS MANAGER */}
      {activeTab === 'ads' && (
        <div className="space-y-6">
          {/* Global Ad Controls & Placements */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                  {km ? 'កំណត់ការបង្ហាញ Ads ដោយសេរី' : 'Ad Rotation & Display'}
                </h2>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={config.adsEnabled}
                    onChange={(e) => onConfigChange({ ...config, adsEnabled: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                  />
                  <span>{config.adsEnabled ? (km ? 'បើកដំណើរការ' : 'Enabled') : km ? 'បិទ' : 'Disabled'}</span>
                </label>
              </div>

              {/* Rotation Seconds */}
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {km
                    ? 'រយៈពេលប្តូរ Ads ដោយស្វ័យប្រវត្តិ (គិតជាវិនាទី)'
                    : 'Auto-rotate interval (seconds)'}
                </label>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {[3, 5, 10, 15, 30, 60].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onConfigChange({ ...config, adRotationSeconds: sec })}
                      className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs font-medium transition-colors ${
                        config.adRotationSeconds === sec
                          ? 'border-rose-600 bg-rose-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={3600}
                    value={config.adRotationSeconds}
                    onChange={(e) =>
                      onConfigChange({
                        ...config,
                        adRotationSeconds: Math.min(3600, Math.max(1, Number(e.target.value) || 1)),
                      })
                    }
                    className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    aria-label="Custom seconds"
                  />
                </div>
              </div>

              {/* Random vs Sequential & Style */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {km ? 'របៀបប្តូរ Link' : 'Rotation Order'}
                  </span>
                  <div className="mt-1.5 flex rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => onConfigChange({ ...config, adRandomMode: true })}
                      className={`flex-1 rounded-md py-1 text-xs font-medium ${
                        config.adRandomMode
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {km ? 'Random' : 'Random'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onConfigChange({ ...config, adRandomMode: false })}
                      className={`flex-1 rounded-md py-1 text-xs font-medium ${
                        !config.adRandomMode
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {km ? 'តាមលំដាប់' : 'Sequential'}
                    </button>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {km ? 'ទម្រង់បង្ហាញ' : 'Display Style'}
                  </span>
                  <div className="mt-1.5 flex rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => onConfigChange({ ...config, adStyle: 'compact' })}
                      className={`flex-1 rounded-md py-1 text-xs font-medium ${
                        config.adStyle === 'compact'
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {km ? 'របារខ្លី' : 'Compact'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onConfigChange({ ...config, adStyle: 'card' })}
                      className={`flex-1 rounded-md py-1 text-xs font-medium ${
                        config.adStyle === 'card'
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {km ? 'កាតធំ' : 'Card'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Default Title & CTA */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {km ? 'ចំណងជើងលំនាំដើម' : 'Default Ad Headline'}
                  </label>
                  <input
                    type="text"
                    value={config.adHeadline}
                    onChange={(e) => onConfigChange({ ...config, adHeadline: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {km ? 'អក្សរលើប៊ូតុង' : 'Default Button Label'}
                  </label>
                  <input
                    type="text"
                    value={config.adCtaLabel}
                    onChange={(e) => onConfigChange({ ...config, adCtaLabel: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>

            {/* Free Placements Anywhere & Bottom */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-6 space-y-3">
              <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                {km ? 'ទីតាំងដាក់ Ads (ដាក់បានគ្រប់កន្លែង & Bottom)' : 'Ad Placements (Anywhere & Bottom)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {km
                  ? 'បើក ឬបិទទីតាំងណាមួយដោយសេរី — ទីតាំងនីមួយៗនឹងប្តូរ Link ផ្សាយពាណិជ្ជកម្មដោយស្វ័យប្រវត្តិ។'
                  : 'Enable any placement freely—each active slot rotates links automatically.'}
              </p>

              <div className="space-y-2.5 pt-1">
                {(
                  [
                    {
                      key: 'placementTop',
                      label: km ? 'ផ្នែកខាងលើ (Top Banner)' : 'Top Banner (Above Downloader)',
                    },
                    {
                      key: 'placementMid',
                      label: km ? 'ផ្នែកកណ្តាល (ចន្លោះ Input និងបញ្ជីវីដេអូ)' : 'Middle Workspace (Above Queue)',
                    },
                    {
                      key: 'placementSidebar',
                      label: km ? 'ផ្នែកចំហៀង / កាតណែនាំ' : 'Guide Sidebar Card',
                    },
                    {
                      key: 'placementBottom',
                      label: km ? 'ផ្នែកខាងក្រោម (Bottom Banner)' : 'Bottom Banner (Above Footer)',
                    },
                    {
                      key: 'placementStickyBottom',
                      label: km ? 'ជាប់បាតអេក្រង់ខាងក្រោម (Sticky Bottom Bar)' : 'Sticky Bottom Bar (Fixed Bottom)',
                    },
                  ] as const
                ).map((slot) => (
                  <label
                    key={slot.key}
                    className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <span>{slot.label}</span>
                    <input
                      type="checkbox"
                      checked={config[slot.key]}
                      onChange={(e) => onConfigChange({ ...config, [slot.key]: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Unlimited Ad Links Paste Box */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                  {km ? 'Paste Link Ads គ្មានដែនកំណត់ (Unlimited)' : 'Paste Unlimited Ad Links'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {km
                    ? 'Paste Link https://... ចូលប៉ុន្មានក៏បាន ប្រព័ន្ធនឹងទាញយក Link ទាំងអស់ដោយស្វ័យប្រវត្តិ។'
                    : 'Paste as many https:// ad URLs as you want (one per line or mixed text).'}
                </p>
              </div>
              <span className="font-mono text-xs font-medium text-slate-600 tabular-nums dark:text-slate-300">
                {km
                  ? `រកឃើញ ${detectedAdLinks.length} Link`
                  : `${detectedAdLinks.length} valid links detected`}
              </span>
            </div>

            <textarea
              value={adPasteText}
              onChange={(e) => setAdPasteText(e.target.value)}
              rows={5}
              placeholder="https://example-partner-1.com&#10;https://example-partner-2.com&#10;https://t.me/yourchannel"
              spellCheck={false}
              className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <select
                value={batchAdPlacement}
                onChange={(e) => setBatchAdPlacement(e.target.value as AdPlacement)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                aria-label="Target placement"
              >
                <option value="all">{km ? 'គ្រប់ទីតាំងទាំងអស់' : 'All Placements'}</option>
                <option value="top_banner">{km ? 'ខាងលើ (Top)' : 'Top Banner'}</option>
                <option value="mid_workspace">{km ? 'កណ្តាល (Middle)' : 'Middle'}</option>
                <option value="sidebar_card">{km ? 'ចំហៀង (Sidebar)' : 'Sidebar'}</option>
                <option value="bottom_banner">{km ? 'ខាងក្រោម (Bottom)' : 'Bottom Banner'}</option>
                <option value="sticky_bottom">{km ? 'ជាប់បាត (Sticky Bottom)' : 'Sticky Bottom'}</option>
              </select>

              <input
                type="text"
                value={batchAdTitle}
                onChange={(e) => setBatchAdTitle(e.target.value)}
                placeholder={km ? 'ចំណងជើង (ស្រេចចិត្ត)' : 'Optional title'}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />

              <input
                type="text"
                value={batchAdCta}
                onChange={(e) => setBatchAdCta(e.target.value)}
                placeholder={km ? 'អក្សរលើប៊ូតុង (ស្រេចចិត្ត)' : 'Optional button label'}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={batchAdImage}
                  onChange={(e) => setBatchAdImage(e.target.value)}
                  placeholder={km ? 'Link រូបភាព / .GIF (https://...)' : 'Image / .GIF URL (https://...)'}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                {isSafeHttpUrl(batchAdImage) && (
                  <div className="flex h-9 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
                    <AdImage
                      src={batchAdImage}
                      alt="GIF preview"
                      className="h-full w-full object-contain"
                      fallback={<ImageIcon className="h-4 w-4 text-slate-400" />}
                    />
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={detectedAdLinks.length === 0 || addingAds}
                onClick={handleAddUnlimitedAds}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-50"
              >
                {addingAds ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>{km ? `បន្ថែម Ads (${detectedAdLinks.length})` : `Add Ads (${detectedAdLinks.length})`}</span>
              </button>
            </div>
          </div>

          {/* Ad Links List */}
          <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                {km ? `បញ្ជី Link Ads ទាំងអស់ (${ads.length})` : `All Ad Links (${ads.length})`}
              </h3>
              {ads.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAllAds}
                  className="text-xs font-medium text-red-600 hover:underline dark:text-red-400"
                >
                  {km ? 'លុប Ads ទាំងអស់' : 'Clear All Ads'}
                </button>
              )}
            </div>

            {ads.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {km ? 'មិនទាន់មាន Link Ads នៅឡើយទេ។' : 'No ad links added yet.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {ads.map((ad) => (
                  <div key={ad.id} className="space-y-2.5 p-4">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-center">
                      <div className="flex items-center gap-2.5 sm:col-span-4">
                        <div className="flex h-10 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
                          {isSafeHttpUrl(ad.imageUrl) ? (
                            <AdImage
                              src={ad.imageUrl}
                              alt={ad.title || 'Ad preview'}
                              className="h-full w-full object-contain"
                              fallback={<Megaphone className="h-4 w-4 text-slate-400" />}
                            />
                          ) : (
                            <ImageIcon className="h-4 w-4 text-slate-400" />
                          )}
                        </div>
                        <input
                          type="text"
                          value={ad.url}
                          onChange={(e) =>
                            onAdsChange(
                              ads.map((a) => (a.id === ad.id ? { ...a, url: e.target.value } : a))
                            )
                          }
                          onBlur={() => void handleAutoSaveAdItem(ad)}
                          placeholder="https://..."
                          className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          aria-label="Ad URL"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <input
                          type="text"
                          value={ad.title}
                          placeholder={km ? 'ចំណងជើង' : 'Title'}
                          onChange={(e) =>
                            onAdsChange(
                              ads.map((a) => (a.id === ad.id ? { ...a, title: e.target.value } : a))
                            )
                          }
                          onBlur={() => void handleAutoSaveAdItem(ad)}
                          className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          aria-label="Ad Title"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <select
                          value={ad.placement}
                          onChange={(e) =>
                            void handleAutoSaveAdItem({
                              ...ad,
                              placement: e.target.value as AdPlacement,
                            })
                          }
                          className="w-full rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          aria-label="Ad Placement"
                        >
                          <option value="all">{km ? 'គ្រប់ទីតាំង' : 'All Slots'}</option>
                          <option value="top_banner">Top</option>
                          <option value="mid_workspace">Mid</option>
                          <option value="sidebar_card">Sidebar</option>
                          <option value="bottom_banner">Bottom</option>
                          <option value="sticky_bottom">Sticky Bottom</option>
                        </select>
                      </div>

                      <div className="flex items-center justify-end gap-2 sm:col-span-3">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs">
                          <input
                            type="checkbox"
                            checked={ad.enabled}
                            onChange={(e) =>
                              void handleAutoSaveAdItem({ ...ad, enabled: e.target.checked })
                            }
                            className="h-4 w-4 rounded border-slate-300 text-rose-600"
                          />
                          <span>{ad.enabled ? 'On' : 'Off'}</span>
                        </label>
                        {isSafeHttpUrl(ad.url) && (
                          <a
                            href={ad.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                            aria-label="Test Ad Link"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteAd(ad.id)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-red-950/40"
                          aria-label="Delete Ad"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                      <div className="sm:col-span-8">
                        <input
                          type="text"
                          value={ad.imageUrl}
                          onChange={(e) =>
                            onAdsChange(
                              ads.map((a) =>
                                a.id === ad.id ? { ...a, imageUrl: e.target.value } : a
                              )
                            )
                          }
                          onBlur={() => void handleAutoSaveAdItem(ad)}
                          placeholder={
                            km
                              ? 'Link រូបភាព ឬ .GIF (ឧ. https://example.com/banner.gif)'
                              : 'Image or .GIF URL (e.g. https://example.com/banner.gif)'
                          }
                          className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          aria-label="Ad Image or GIF URL"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <input
                          type="text"
                          value={ad.ctaLabel}
                          onChange={(e) =>
                            onAdsChange(
                              ads.map((a) =>
                                a.id === ad.id ? { ...a, ctaLabel: e.target.value } : a
                              )
                            )
                          }
                          onBlur={() => void handleAutoSaveAdItem(ad)}
                          placeholder={km ? 'អក្សរលើប៊ូតុង (ឧ. Open Link)' : 'Button label (e.g. Open Link)'}
                          className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          aria-label="Ad Button Label"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CUSTOM DOWNLOAD FEATURES */}
      {activeTab === 'features' && (
        <div className="space-y-6">
          {/* Visibility Toggle for Extra Download Features Section */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <label className="flex cursor-pointer items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                  {km
                    ? 'លាក់ផ្នែក «មុខងារទាញយកបន្ថែម» ពីទំព័រមុខ'
                    : 'Hide "More Download Features" section on homepage'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {km
                    ? 'ពេលបើក ផ្នែកមុខងារទាញយកបន្ថែមខាងក្រោមនឹងត្រូវលាក់ពីអ្នកប្រើប្រាស់ ប៉ុន្តែមុខងារដែលបានបើក (On) នៅតែភ្ជាប់ស្វ័យប្រវត្តិទៅប្រអប់ Paste Link ដដែល។'
                    : 'When enabled, hides the extra feature cards from visitors while keeping enabled platforms synced with the link box.'}
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.hideCustomFeatures}
                onChange={(e) =>
                  onConfigChange({ ...config, hideCustomFeatures: e.target.checked })
                }
                className="h-5 w-5 shrink-0 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
            </label>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-bold text-slate-950 dark:text-white">
              {km ? 'បន្ថែមមុខងារ Download ផ្សេងៗដោយខ្លួនឯង' : 'Add Custom Download Feature'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {km
                ? 'រាល់មុខងារដែលអ្នកបន្ថែម និងបើក (On) នៅទីនេះ នឹង Update ដោយស្វ័យប្រវត្តិទៅកាន់ប្រអប់ Paste Link ខាងមុខភ្លាមៗ (ឧ. YouTube, TikTok, Facebook, Instagram...)។'
                : 'Any feature you add and enable here automatically syncs to the main Downloader paste box (title, platform badges, and URL detection).'}
            </p>

            {/* Quick 1-click platform presets */}
            <div className="mt-3">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {km ? 'ជ្រើសរើសគំរូរហ័ស (ចុចម្តងបំពេញស្វ័យប្រវត្តិ)៖' : 'Quick platform presets:'}
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {PLATFORM_PRESETS.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => {
                      setNewFeatTitle(preset.defaultTitle);
                      setNewFeatUrl(preset.defaultUrl);
                      setNewFeatBtn(preset.defaultButtonLabel);
                      setNewFeatCategory(preset.defaultCategory);
                      setNewFeatDesc(km ? preset.defaultDescriptionKm : preset.defaultDescriptionEn);
                      setFeatureError('');
                    }}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <input
                type="text"
                value={newFeatTitle}
                onChange={(e) => setNewFeatTitle(e.target.value)}
                placeholder={km ? 'ឈ្មោះមុខងារ (ឧ. YouTube Downloader)' : 'Feature Title (e.g. YouTube Downloader)'}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <input
                type="text"
                value={newFeatUrl}
                onChange={(e) => setNewFeatUrl(e.target.value)}
                placeholder="https://..."
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <input
                type="text"
                value={newFeatBtn}
                onChange={(e) => setNewFeatBtn(e.target.value)}
                placeholder={km ? 'អក្សរលើប៊ូតុង' : 'Button Label'}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <select
                value={newFeatCategory}
                onChange={(e) => setNewFeatCategory(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                aria-label="Category"
              >
                <option value="Video">Video</option>
                <option value="Short Video">Short Video</option>
                <option value="MP3">MP3 / Audio</option>
                <option value="Social">Social</option>
                <option value="Photos">Photos</option>
                <option value="Other">Other</option>
              </select>
              <input
                type="text"
                value={newFeatDesc}
                onChange={(e) => setNewFeatDesc(e.target.value)}
                placeholder={km ? 'ការពន្យល់ខ្លីៗ' : 'Short description'}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:col-span-2 lg:col-span-1"
              />
              <button
                type="button"
                disabled={addingFeature}
                onClick={handleAddFeature}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {addingFeature ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>{km ? 'បន្ថែមមុខងារ' : 'Add Feature'}</span>
              </button>
            </div>
            {featureError && (
              <p className="mt-2 text-xs text-red-600 dark:text-red-400">{featureError}</p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                {km
                  ? `មុខងារ Download ដែលបានបន្ថែម (${features.length})`
                  : `Saved Download Features (${features.length})`}
              </h3>
            </div>

            {features.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {km ? 'មិនទាន់មានមុខងារបន្ថែមនៅឡើយទេ។' : 'No custom features added yet.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {features.map((feat) => (
                  <div
                    key={feat.id}
                    className="grid grid-cols-1 gap-2.5 p-4 sm:grid-cols-12 sm:items-center"
                  >
                    <div className="sm:col-span-3">
                      <input
                        type="text"
                        value={feat.title}
                        onChange={(e) =>
                          onFeaturesChange(
                            features.map((f) =>
                              f.id === feat.id ? { ...f, title: e.target.value } : f
                            )
                          )
                        }
                        onBlur={() => void handleAutoSaveFeature(feat)}
                        className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        aria-label="Feature title"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={feat.url}
                        onChange={(e) =>
                          onFeaturesChange(
                            features.map((f) =>
                              f.id === feat.id ? { ...f, url: e.target.value } : f
                            )
                          )
                        }
                        onBlur={() => void handleAutoSaveFeature(feat)}
                        className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        aria-label="Feature URL"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="text"
                        value={feat.buttonLabel}
                        onChange={(e) =>
                          onFeaturesChange(
                            features.map((f) =>
                              f.id === feat.id ? { ...f, buttonLabel: e.target.value } : f
                            )
                          )
                        }
                        onBlur={() => void handleAutoSaveFeature(feat)}
                        className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        aria-label="Feature button"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2 sm:col-span-3">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs">
                        <input
                          type="checkbox"
                          checked={feat.enabled}
                          onChange={(e) =>
                            void handleAutoSaveFeature({ ...feat, enabled: e.target.checked })
                          }
                          className="h-4 w-4 rounded border-slate-300 text-rose-600"
                        />
                        <span>{feat.enabled ? 'On' : 'Off'}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleDeleteFeature(feat.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-red-950/40"
                        aria-label="Delete feature"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: INVITE FRIENDS SETTINGS & CUSTOMIZATION */}
      {activeTab === 'invite' && (
        <div className="space-y-6">
          {/* Ready-to-Use Automatic Real Invite Link Status */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 dark:border-emerald-900/60 dark:bg-emerald-950/20">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                  {km
                    ? 'Invite Link ស្វ័យប្រវត្តិ (ប្រើបានពិតប្រាកដភ្លាមៗ)'
                    : 'Ready-to-Use Standard Invite Link'}
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {km
                    ? 'ប្រព័ន្ធបង្កើត Link អញ្ជើញមិត្តភក្តិពិតប្រាកដ (?ref=...) ដោយស្វ័យប្រវត្តិតាម Link គេហទំព័រជាក់ស្តែង មិនចាំបាច់បង្កើត Domain ខ្លួនឯងទេ។'
                    : 'Invite links (?ref=...) are automatically generated from the live site URL and track friend visits automatically.'}
                </p>
              </div>
              <span className="rounded-md border border-emerald-300 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-emerald-700 tabular-nums dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-400">
                {km ? `មិត្តភក្តិចូលរួម៖ ${friendsJoined}` : `Friends joined: ${friendsJoined}`}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                type="text"
                readOnly
                value={buildRealInviteUrl(myInviteCode, serverAppUrl)}
                onClick={(e) => e.currentTarget.select()}
                className="min-w-0 flex-1 rounded-lg border border-emerald-200 bg-white px-3 py-2 font-mono text-xs text-slate-800 focus:outline-none dark:border-emerald-900 dark:bg-slate-950 dark:text-slate-100"
                aria-label="Live Invite Link Preview"
              />
              <button
                type="button"
                onClick={async () => {
                  const link = buildRealInviteUrl(myInviteCode, serverAppUrl);
                  if (!link) return;
                  await navigator.clipboard.writeText(link);
                  setCopiedAdminInvite(true);
                  window.setTimeout(() => setCopiedAdminInvite(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
              >
                {copiedAdminInvite ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedAdminInvite ? (km ? 'បាន Copy!' : 'Copied!') : 'Copy'}</span>
              </button>
              <a
                href={buildRealInviteUrl(myInviteCode, serverAppUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-50 whitespace-nowrap shrink-0 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{km ? 'សាកល្បងបើក Link' : 'Test Link'}</span>
              </a>
            </div>
          </div>

          {/* Full Invite Friends Customization Editor */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                  {km ? 'កែសម្រួលប្រព័ន្ធ Invite Friends តាមចិត្ត' : 'Customize Invite Friends Section'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {km
                    ? 'កែសម្រួលអក្សរ រចនាបថ ប៊ូតុងចែករំលែក និងសារស្វាគមន៍ដោយសេរី (Auto Save)។'
                    : 'Customize all labels, share messages, toggles, and card appearance freely.'}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={config.inviteEnabled}
                    onChange={(e) => onConfigChange({ ...config, inviteEnabled: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-rose-600"
                  />
                  <span>
                    {config.inviteEnabled ? (km ? 'បង្ហាញលើទំព័រដើម' : 'Visible') : km ? 'លាក់' : 'Hidden'}
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() =>
                    onConfigChange({
                      ...config,
                      inviteEnabled: DEFAULT_SITE_CONFIG.inviteEnabled,
                      inviteBadgeLabel: DEFAULT_SITE_CONFIG.inviteBadgeLabel,
                      inviteTitle: DEFAULT_SITE_CONFIG.inviteTitle,
                      inviteDescription: DEFAULT_SITE_CONFIG.inviteDescription,
                      inviteButtonLabel: DEFAULT_SITE_CONFIG.inviteButtonLabel,
                      inviteShareLabel: DEFAULT_SITE_CONFIG.inviteShareLabel,
                      inviteShareMessage: DEFAULT_SITE_CONFIG.inviteShareMessage,
                      inviteWelcomeText: DEFAULT_SITE_CONFIG.inviteWelcomeText,
                      inviteShowStats: DEFAULT_SITE_CONFIG.inviteShowStats,
                      inviteShowTelegram: DEFAULT_SITE_CONFIG.inviteShowTelegram,
                      inviteShowFacebook: DEFAULT_SITE_CONFIG.inviteShowFacebook,
                      inviteStyle: DEFAULT_SITE_CONFIG.inviteStyle,
                      inviteBaseUrl: '',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{km ? 'ស្ដារលំនាំដើម' : 'Reset Defaults'}</span>
                </button>
              </div>
            </div>

            {/* Card Style & Badge */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {km ? 'ស្លាកខាងលើ (Badge Label)' : 'Top Badge Label'}
                </label>
                <input
                  type="text"
                  value={config.inviteBadgeLabel}
                  onChange={(e) => onConfigChange({ ...config, inviteBadgeLabel: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {km ? 'រចនាបថប្រអប់ Invite' : 'Card Style'}
                </span>
                <div className="mt-1 flex rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
                  {(
                    [
                      { id: 'default', label: km ? 'ស្តង់ដារ' : 'Standard' },
                      { id: 'highlight', label: km ? 'លេចធ្លោ' : 'Highlight' },
                      { id: 'compact', label: km ? 'សង្ខេប' : 'Compact' },
                    ] as const
                  ).map((styleOpt) => (
                    <button
                      key={styleOpt.id}
                      type="button"
                      onClick={() =>
                        onConfigChange({ ...config, inviteStyle: styleOpt.id as InviteCardStyle })
                      }
                      className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                        config.inviteStyle === styleOpt.id
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {styleOpt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Title, Copy Button, Share Button */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {km ? 'ចំណងជើង Invite' : 'Invite Title'}
                </label>
                <input
                  type="text"
                  value={config.inviteTitle}
                  onChange={(e) => onConfigChange({ ...config, inviteTitle: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {km ? 'អក្សរលើប៊ូតុង Copy' : 'Copy Button Label'}
                </label>
                <input
                  type="text"
                  value={config.inviteButtonLabel}
                  onChange={(e) => onConfigChange({ ...config, inviteButtonLabel: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {km ? 'អក្សរលើប៊ូតុង Share' : 'Share Button Label'}
                </label>
                <input
                  type="text"
                  value={config.inviteShareLabel}
                  onChange={(e) => onConfigChange({ ...config, inviteShareLabel: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Description & Share Message */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {km ? 'ការពន្យល់ខ្លីៗ' : 'Invite Description'}
                </label>
                <textarea
                  rows={3}
                  value={config.inviteDescription}
                  onChange={(e) => onConfigChange({ ...config, inviteDescription: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {km ? 'សារភ្ជាប់ពេលចែករំលែក (Telegram / Share)' : 'Pre-filled Share Message'}
                </label>
                <textarea
                  rows={3}
                  value={config.inviteShareMessage}
                  onChange={(e) =>
                    onConfigChange({ ...config, inviteShareMessage: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Welcome Banner Text */}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                {km
                  ? 'សារស្វាគមន៍ពេលមិត្តភក្តិបើក Link អញ្ជើញ'
                  : 'Welcome Message for Invited Friends'}
              </label>
              <input
                type="text"
                value={config.inviteWelcomeText}
                onChange={(e) => onConfigChange({ ...config, inviteWelcomeText: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            {/* Feature Toggles */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <span>{km ? 'បង្ហាញចំនួនមិត្តភក្តិចូលរួម' : 'Show Joined Counter'}</span>
                <input
                  type="checkbox"
                  checked={config.inviteShowStats}
                  onChange={(e) => onConfigChange({ ...config, inviteShowStats: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-rose-600"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <span>{km ? 'ប៊ូតុង Telegram' : 'Show Telegram Button'}</span>
                <input
                  type="checkbox"
                  checked={config.inviteShowTelegram}
                  onChange={(e) =>
                    onConfigChange({ ...config, inviteShowTelegram: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-rose-600"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <span>{km ? 'ប៊ូតុង Facebook' : 'Show Facebook Button'}</span>
                <input
                  type="checkbox"
                  checked={config.inviteShowFacebook}
                  onChange={(e) =>
                    onConfigChange({ ...config, inviteShowFacebook: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-rose-600"
                />
              </label>
            </div>

            {/* Branding Visibility Toggles */}
            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <h3 className="text-xs font-bold text-slate-950 dark:text-white">
                {km ? 'ការគ្រប់គ្រងការបង្ហាញពាណិជ្ជសញ្ញា (Branding Visibility)' : 'Branding Visibility Controls'}
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <span>{km ? 'លាក់អក្សរ douyinsaver.com (ផ្នែកខាងលើ)' : 'Hide "douyinsaver.com" badge'}</span>
                  <input
                    type="checkbox"
                    checked={config.hideDouyinSaverBrand}
                    onChange={(e) =>
                      onConfigChange({ ...config, hideDouyinSaverBrand: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-rose-600"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <span>{km ? 'លាក់អក្សរ តាមរយៈ DouyinSaver (ផ្នែកបាត)' : 'Hide "powered by DouyinSaver" footer'}</span>
                  <input
                    type="checkbox"
                    checked={config.hideDouyinSaverFooter}
                    onChange={(e) =>
                      onConfigChange({ ...config, hideDouyinSaverFooter: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-rose-600"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Live Preview */}
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              {km ? 'មើលជាមុន (Live Preview)' : 'Live Preview'}
            </p>
            <InviteFriendsSection
              config={config}
              lang={lang}
              myInviteCode={myInviteCode}
              referredBy="NTBDEMO1"
              friendsJoined={friendsJoined}
              serverAppUrl={serverAppUrl}
              isPreview
            />
          </div>
        </div>
      )}
    </div>
  );
}
