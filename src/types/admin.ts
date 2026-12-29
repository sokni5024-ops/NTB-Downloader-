export type AdPlacement =
  | 'all'
  | 'top_banner'
  | 'mid_workspace'
  | 'sidebar_card'
  | 'bottom_banner'
  | 'sticky_bottom';

export type ActiveSlotKey =
  | 'top_banner'
  | 'mid_workspace'
  | 'sidebar_card'
  | 'bottom_banner'
  | 'sticky_bottom';

export type InviteCardStyle = 'default' | 'highlight' | 'compact';

export interface SiteConfig {
  adsEnabled: boolean;
  adRotationSeconds: number;
  adRandomMode: boolean;
  adHeadline: string;
  adCtaLabel: string;
  adStyle: 'compact' | 'card';
  placementTop: boolean;
  placementMid: boolean;
  placementSidebar: boolean;
  placementBottom: boolean;
  placementStickyBottom: boolean;
  inviteEnabled: boolean;
  inviteBadgeLabel: string;
  inviteTitle: string;
  inviteDescription: string;
  inviteButtonLabel: string;
  inviteShareLabel: string;
  inviteShareMessage: string;
  inviteWelcomeText: string;
  inviteShowStats: boolean;
  inviteShowTelegram: boolean;
  inviteShowFacebook: boolean;
  inviteStyle: InviteCardStyle;
  inviteBaseUrl: string;
  hideDouyinSaverBrand: boolean;
  hideDouyinSaverFooter: boolean;
  hideCustomFeatures: boolean;
}

export interface AdLinkItem {
  id: string;
  url: string;
  title: string;
  imageUrl: string;
  ctaLabel: string;
  placement: AdPlacement;
  enabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DownloadFeatureItem {
  id: string;
  title: string;
  description: string;
  url: string;
  buttonLabel: string;
  category: string;
  enabled: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  adsEnabled: true,
  adRotationSeconds: 5,
  adRandomMode: true,
  adHeadline: 'Sponsored Partner',
  adCtaLabel: 'Open Link',
  adStyle: 'compact',
  placementTop: true,
  placementMid: true,
  placementSidebar: false,
  placementBottom: true,
  placementStickyBottom: false,
  inviteEnabled: true,
  inviteBadgeLabel: 'កម្មវិធីអញ្ជើញមិត្តភក្តិ',
  inviteTitle: 'អញ្ជើញមិត្តភក្តិប្រើប្រាស់ NTB Downloader',
  inviteDescription:
    'ចែករំលែក Link នេះទៅកាន់មិត្តភក្តិ ដើម្បីឱ្យពួកគេអាចទាញយកវីដេអូ Douyin គ្មាន Logo បានលឿន និងឥតគិតថ្លៃ។',
  inviteButtonLabel: 'Copy Invite Link',
  inviteShareLabel: 'ចែករំលែក',
  inviteShareMessage:
    'ទាញយកវីដេអូ Douyin គ្មាន Logo កម្រិត HD ដោយឥតគិតថ្លៃជាមួយ NTB Downloader!',
  inviteWelcomeText: 'សូមស្វាគមន៍! អ្នកបានចូលប្រើប្រាស់តាមរយៈការអញ្ជើញរបស់មិត្តភក្តិ។',
  inviteShowStats: true,
  inviteShowTelegram: true,
  inviteShowFacebook: true,
  inviteStyle: 'default',
  inviteBaseUrl: '',
  hideDouyinSaverBrand: true,
  hideDouyinSaverFooter: false,
  hideCustomFeatures: false,
};
