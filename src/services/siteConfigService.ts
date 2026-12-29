import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  PRIMARY_ADMIN_EMAILS,
  auth,
  db,
  handleFirestoreError,
} from '../firebase';
import {
  DEFAULT_SITE_CONFIG,
  type AdLinkItem,
  type AdPlacement,
  type DownloadFeatureItem,
  type InviteCardStyle,
  type SiteConfig,
} from '../types/admin';

export function isSafeHttpUrl(raw: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function extractUnlimitedLinks(rawText: string): string[] {
  if (!rawText.trim()) return [];
  const matches = rawText.match(/https?:\/\/[^\s"'<>]+/gi) || [];
  const seen = new Set<string>();
  const results: string[] = [];
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;!?)\]]+$/, '');
    if (!isSafeHttpUrl(cleaned)) continue;
    if (seen.has(cleaned)) continue;
    seen.add(cleaned);
    results.push(cleaned);
  }
  return results;
}

export async function checkIsAdminUser(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  if (user.email && PRIMARY_ADMIN_EMAILS.includes(user.email.toLowerCase())) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

function normalizeInviteStyle(value: unknown): InviteCardStyle {
  if (value === 'highlight' || value === 'compact') return value;
  return 'default';
}

export async function fetchPublicSiteConfig(): Promise<SiteConfig> {
  try {
    const snap = await getDoc(doc(db, 'site_config', 'main'));
    if (!snap.exists()) return DEFAULT_SITE_CONFIG;
    const data = snap.data();
    return {
      adsEnabled: Boolean(data.adsEnabled ?? DEFAULT_SITE_CONFIG.adsEnabled),
      adRotationSeconds: Math.min(
        3600,
        Math.max(1, Number(data.adRotationSeconds ?? DEFAULT_SITE_CONFIG.adRotationSeconds))
      ),
      adRandomMode: Boolean(data.adRandomMode ?? DEFAULT_SITE_CONFIG.adRandomMode),
      adHeadline: String(data.adHeadline ?? DEFAULT_SITE_CONFIG.adHeadline).slice(0, 120),
      adCtaLabel: String(data.adCtaLabel || DEFAULT_SITE_CONFIG.adCtaLabel).slice(0, 40),
      adStyle: data.adStyle === 'card' ? 'card' : 'compact',
      placementTop: Boolean(data.placementTop ?? DEFAULT_SITE_CONFIG.placementTop),
      placementMid: Boolean(data.placementMid ?? DEFAULT_SITE_CONFIG.placementMid),
      placementSidebar: Boolean(data.placementSidebar ?? DEFAULT_SITE_CONFIG.placementSidebar),
      placementBottom: Boolean(data.placementBottom ?? DEFAULT_SITE_CONFIG.placementBottom),
      placementStickyBottom: Boolean(
        data.placementStickyBottom ?? DEFAULT_SITE_CONFIG.placementStickyBottom
      ),
      inviteEnabled: Boolean(data.inviteEnabled ?? DEFAULT_SITE_CONFIG.inviteEnabled),
      inviteBadgeLabel: String(
        data.inviteBadgeLabel ?? DEFAULT_SITE_CONFIG.inviteBadgeLabel
      ).slice(0, 60),
      inviteTitle: String(data.inviteTitle || DEFAULT_SITE_CONFIG.inviteTitle).slice(0, 120),
      inviteDescription: String(
        data.inviteDescription ?? DEFAULT_SITE_CONFIG.inviteDescription
      ).slice(0, 300),
      inviteButtonLabel: String(
        data.inviteButtonLabel || DEFAULT_SITE_CONFIG.inviteButtonLabel
      ).slice(0, 40),
      inviteShareLabel: String(
        data.inviteShareLabel || DEFAULT_SITE_CONFIG.inviteShareLabel
      ).slice(0, 40),
      inviteShareMessage: String(
        data.inviteShareMessage ?? DEFAULT_SITE_CONFIG.inviteShareMessage
      ).slice(0, 240),
      inviteWelcomeText: String(
        data.inviteWelcomeText ?? DEFAULT_SITE_CONFIG.inviteWelcomeText
      ).slice(0, 160),
      inviteShowStats: Boolean(data.inviteShowStats ?? DEFAULT_SITE_CONFIG.inviteShowStats),
      inviteShowTelegram: Boolean(
        data.inviteShowTelegram ?? DEFAULT_SITE_CONFIG.inviteShowTelegram
      ),
      inviteShowFacebook: Boolean(
        data.inviteShowFacebook ?? DEFAULT_SITE_CONFIG.inviteShowFacebook
      ),
      inviteStyle: normalizeInviteStyle(data.inviteStyle),
      inviteBaseUrl: '',
      hideDouyinSaverBrand: Boolean(data.hideDouyinSaverBrand ?? DEFAULT_SITE_CONFIG.hideDouyinSaverBrand),
      hideDouyinSaverFooter: Boolean(data.hideDouyinSaverFooter ?? DEFAULT_SITE_CONFIG.hideDouyinSaverFooter),
      hideCustomFeatures: Boolean(data.hideCustomFeatures ?? DEFAULT_SITE_CONFIG.hideCustomFeatures),
    };
  } catch {
    return DEFAULT_SITE_CONFIG;
  }
}

export async function saveSiteConfigToFirestore(config: SiteConfig): Promise<void> {
  const path = 'site_config/main';
  const payload = {
    adsEnabled: Boolean(config.adsEnabled),
    adRotationSeconds: Math.min(3600, Math.max(1, Math.round(Number(config.adRotationSeconds) || 5))),
    adRandomMode: Boolean(config.adRandomMode),
    adHeadline: config.adHeadline.trim().slice(0, 120),
    adCtaLabel: (config.adCtaLabel.trim() || 'Open Link').slice(0, 40),
    adStyle: config.adStyle === 'card' ? 'card' : 'compact',
    placementTop: Boolean(config.placementTop),
    placementMid: Boolean(config.placementMid),
    placementSidebar: Boolean(config.placementSidebar),
    placementBottom: Boolean(config.placementBottom),
    placementStickyBottom: Boolean(config.placementStickyBottom),
    inviteEnabled: Boolean(config.inviteEnabled),
    inviteBadgeLabel: config.inviteBadgeLabel.trim().slice(0, 60),
    inviteTitle: (config.inviteTitle.trim() || DEFAULT_SITE_CONFIG.inviteTitle).slice(0, 120),
    inviteDescription: config.inviteDescription.trim().slice(0, 300),
    inviteButtonLabel: (
      config.inviteButtonLabel.trim() || DEFAULT_SITE_CONFIG.inviteButtonLabel
    ).slice(0, 40),
    inviteShareLabel: (
      config.inviteShareLabel.trim() || DEFAULT_SITE_CONFIG.inviteShareLabel
    ).slice(0, 40),
    inviteShareMessage: config.inviteShareMessage.trim().slice(0, 240),
    inviteWelcomeText: config.inviteWelcomeText.trim().slice(0, 160),
    inviteShowStats: Boolean(config.inviteShowStats),
    inviteShowTelegram: Boolean(config.inviteShowTelegram),
    inviteShowFacebook: Boolean(config.inviteShowFacebook),
    inviteStyle: normalizeInviteStyle(config.inviteStyle),
    inviteBaseUrl: '',
    hideDouyinSaverBrand: Boolean(config.hideDouyinSaverBrand),
    hideDouyinSaverFooter: Boolean(config.hideDouyinSaverFooter),
    hideCustomFeatures: Boolean(config.hideCustomFeatures),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'site_config', 'main'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAds(includeDisabled: boolean): Promise<AdLinkItem[]> {
  const path = 'ads';
  try {
    const q = includeDisabled
      ? query(collection(db, 'ads'), limit(500))
      : query(collection(db, 'ads'), where('enabled', '==', true), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        url: String(data.url || ''),
        title: String(data.title || ''),
        imageUrl: String(data.imageUrl || ''),
        ctaLabel: String(data.ctaLabel || ''),
        placement: (data.placement || 'all') as AdPlacement,
        enabled: Boolean(data.enabled),
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAdBatch(
  urls: string[],
  options: {
    placement: AdPlacement;
    title?: string;
    ctaLabel?: string;
    imageUrl?: string;
  }
): Promise<AdLinkItem[]> {
  const path = 'ads';
  const validUrls = urls.filter(isSafeHttpUrl);
  if (validUrls.length === 0) return [];

  const created: AdLinkItem[] = [];
  const chunkSize = 400;

  try {
    for (let i = 0; i < validUrls.length; i += chunkSize) {
      const chunk = validUrls.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const url of chunk) {
        const ref = doc(collection(db, 'ads'));
        const nowTs = serverTimestamp();
        const item = {
          url: url.slice(0, 1024),
          title: (options.title || '').trim().slice(0, 120),
          imageUrl: isSafeHttpUrl(options.imageUrl || '')
            ? (options.imageUrl || '').trim().slice(0, 1024)
            : '',
          ctaLabel: (options.ctaLabel || '').trim().slice(0, 40),
          placement: options.placement,
          enabled: true,
          createdAt: nowTs,
          updatedAt: nowTs,
        };
        batch.set(ref, item);
        created.push({ id: ref.id, ...item });
      }
      await batch.commit();
    }
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateAdItem(item: AdLinkItem): Promise<void> {
  if (!isSafeHttpUrl(item.url)) {
    throw new Error('Invalid Ad URL');
  }
  const path = `ads/${item.id}`;
  try {
    await updateDoc(doc(db, 'ads', item.id), {
      url: item.url.trim().slice(0, 1024),
      title: item.title.trim().slice(0, 120),
      imageUrl: isSafeHttpUrl(item.imageUrl) ? item.imageUrl.trim().slice(0, 1024) : '',
      ctaLabel: item.ctaLabel.trim().slice(0, 40),
      placement: item.placement,
      enabled: Boolean(item.enabled),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdItem(adId: string): Promise<void> {
  const path = `ads/${adId}`;
  try {
    await deleteDoc(doc(db, 'ads', adId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllAds(adIds: string[]): Promise<void> {
  const path = 'ads';
  try {
    for (let i = 0; i < adIds.length; i += 400) {
      const batch = writeBatch(db);
      for (const id of adIds.slice(i, i + 400)) {
        batch.delete(doc(db, 'ads', id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchDownloadFeatures(
  includeDisabled: boolean
): Promise<DownloadFeatureItem[]> {
  const path = 'download_features';
  try {
    const q = includeDisabled
      ? query(collection(db, 'download_features'), limit(100))
      : query(
          collection(db, 'download_features'),
          where('enabled', '==', true),
          limit(100)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || ''),
          description: String(data.description || ''),
          url: String(data.url || ''),
          buttonLabel: String(data.buttonLabel || 'Open Tool'),
          category: String(data.category || ''),
          enabled: Boolean(data.enabled),
          sortOrder: Number(data.sortOrder ?? 0),
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveDownloadFeature(
  feature: Omit<DownloadFeatureItem, 'id'> & { id?: string }
): Promise<DownloadFeatureItem> {
  if (!isSafeHttpUrl(feature.url)) {
    throw new Error('Invalid feature URL');
  }
  const ref = feature.id
    ? doc(db, 'download_features', feature.id)
    : doc(collection(db, 'download_features'));
  const path = `download_features/${ref.id}`;
  const isNew = !feature.id;

  const basePayload = {
    title: feature.title.trim().slice(0, 80) || 'Download Tool',
    description: feature.description.trim().slice(0, 200),
    url: feature.url.trim().slice(0, 1024),
    buttonLabel: feature.buttonLabel.trim().slice(0, 40) || 'Open',
    category: feature.category.trim().slice(0, 40),
    enabled: Boolean(feature.enabled),
    sortOrder: Math.min(10000, Math.max(0, Number(feature.sortOrder) || 0)),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isNew) {
      await setDoc(ref, { ...basePayload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, basePayload);
    }
    return { id: ref.id, ...basePayload };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDownloadFeature(featureId: string): Promise<void> {
  const path = `download_features/${featureId}`;
  try {
    await deleteDoc(doc(db, 'download_features', featureId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
