export type Language = 'km' | 'en';

export type PreferredFormat = 'hd' | 'compatible' | 'audio';

export type FilterTab = 'all' | 'ready' | 'completed' | 'error';

export type ItemStatus =
  | 'parsing'
  | 'ready'
  | 'downloading'
  | 'completed'
  | 'error';

export interface VideoQuality {
  label: string;
  height: number;
  width: number;
  bitrate: number;
  codec: string;
  size: number;
}

export interface DouyinVideoItem {
  id: string;
  sourceUrl: string;
  status: ItemStatus;
  selected: boolean;
  awemeId?: string;
  title?: string;
  author?: string;
  cover?: string;
  duration?: number;
  mediaType?: 'video' | 'images';
  images?: string[];
  qualities: VideoQuality[];
  selectedQualityLabel: string; // quality label or '__audio__'
  hasAudio?: boolean;
  progress: number; // 0-100
  errorMessage?: string;
  addedAt: number;
}

export interface HistoryEntry {
  awemeId: string;
  sourceUrl: string;
  title: string;
  author: string;
  cover: string;
  duration: number;
  mediaType: 'video' | 'images';
  downloadedAt: number;
}
