import type { Language } from '../types/downloader';

export const TRANSLATIONS: Record<
  Language,
  {
    brand: string;
    navDownloader: string;
    navQueue: string;
    navInvite: string;
    navAdmin: string;
    navAction: string;
    heroTitle: string;
    heroSubtitle: string;
    poweredBy: string;
    pasteSectionTitle: string;
    pastePlaceholder: string;
    btnPasteClipboard: string;
    btnSampleLink: string;
    btnClearInput: string;
    linksDetected: (count: number) => string;
    duplicatesRemoved: (count: number) => string;
    settingsTitle: string;
    videoLimitLabel: string;
    limitAll: string;
    limitCustom: string;
    limitSummary: (toProcess: number, total: number) => string;
    qualityLabel: string;
    qualityHd: string;
    qualityCompatible: string;
    qualityAudio: string;
    concurrencyLabel: string;
    queueModeLabel: string;
    modeAppend: string;
    modeReplace: string;
    btnFetchVideos: string;
    btnStopFetching: string;
    fetchingProgress: (done: number, total: number) => string;
    queueTitle: string;
    selectAll: string;
    selectFirstLabel: string;
    btnApplyCount: string;
    filterAll: string;
    filterReady: string;
    filterCompleted: string;
    filterError: string;
    btnDownloadSelected: (count: number) => string;
    btnDownloadZip: (count: number) => string;
    zipPacking: (done: number, total: number) => string;
    btnRetryFailed: string;
    btnClearQueue: string;
    colVideo: string;
    colFormat: string;
    colStatus: string;
    colAction: string;
    statusParsing: string;
    statusReady: string;
    statusDownloading: string;
    statusCompleted: string;
    statusError: string;
    btnDownloadSingle: string;
    btnPreview: string;
    btnRemove: string;
    emptyQueueTitle: string;
    emptyQueueDesc: string;
    guideTitle: string;
    guideStep1Title: string;
    guideStep1Desc: string;
    guideStep2Title: string;
    guideStep2Desc: string;
    guideStep3Title: string;
    guideStep3Desc: string;
    historyTitle: string;
    historyEmpty: string;
    btnClearHistory: string;
    btnReaddQueue: string;
    previewTitle: string;
    btnClose: string;
    slideshowNotice: (count: number) => string;
    btnDownloadPhotosZip: string;
    clipboardError: string;
    footerNote: string;
  }
> = {
  km: {
    brand: 'NTB Downloader',
    navDownloader: 'ទាញយកវីដេអូ',
    navQueue: 'បញ្ជីវីដេអូ',
    navInvite: 'អញ្ជើញមិត្ត',
    navAdmin: 'Admin',
    navAction: 'បិទភ្ជាប់ Link',
    heroTitle: 'ទាញយកវីដេអូ Douyin & Kuaishou គ្មាន Logo ជាក្រុម',
    heroSubtitle:
      'បិទភ្ជាប់ Link វីដេអូ Douyin ឬ Kuaishou គ្មានដែនកំណត់ (Unlimited) ជ្រើសរើសចំនួនវីដេអូដែលត្រូវការ ហើយទាញយកព្រមគ្នាក្នុងគុណភាព HD។',
    poweredBy: 'ដំណើរការដោយ douyinsaver.com',
    pasteSectionTitle: 'បិទភ្ជាប់ Link Douyin / Kuaishou (គ្មានដែនកំណត់)',
    pastePlaceholder:
      'Paste Link វីដេអូ Douyin ឬ Kuaishou ចូលទីនេះ (អាច Paste ម្តងច្រើន Link ឬអត្ថបទ Share ផ្ទាល់)...\nឧទាហរណ៍៖\nhttps://v.douyin.com/iRNBho6W/\nhttps://www.kuaishou.com/short-video/3x89v6et6kaxnd4',
    btnPasteClipboard: 'Paste ពី Clipboard',
    btnSampleLink: 'សាកល្បង Link គំរូ',
    btnClearInput: 'សម្អាត',
    linksDetected: (count) => `រកឃើញ ${count} Link ត្រឹមត្រូវ`,
    duplicatesRemoved: (count) => `ដកចេញ ${count} Link ស្ទួន`,
    settingsTitle: 'កំណត់ចំនួន និងគុណភាពទាញយក',
    videoLimitLabel: 'ជ្រើសរើសចំនួនវីដេអូត្រូវទាញយក',
    limitAll: 'ទាំងអស់',
    limitCustom: 'កំណត់ចំនួន',
    limitSummary: (toProcess, total) =>
      total === 0
        ? 'មិនទាន់មាន Link នៅឡើយ'
        : `នឹងទាញយក ${toProcess} ក្នុងចំណោម ${total} វីដេអូ`,
    qualityLabel: 'គុណភាពលំនាំដើម',
    qualityHd: 'ច្បាស់បំផុត (HD)',
    qualityCompatible: 'H.264 MP4',
    qualityAudio: 'សំឡេង MP3',
    concurrencyLabel: 'ល្បឿនទាញយកព្រមគ្នា',
    queueModeLabel: 'របៀបបញ្ចូលបញ្ជី',
    modeAppend: 'បន្ថែមចូលបញ្ជី',
    modeReplace: 'ជំនួសបញ្ជីចាស់',
    btnFetchVideos: 'ទាញយកទិន្នន័យវីដេអូ',
    btnStopFetching: 'បញ្ឈប់',
    fetchingProgress: (done, total) => `កំពុងទាញទិន្នន័យ ${done} / ${total}`,
    queueTitle: 'បញ្ជីវីដេអូត្រៀមទាញយក',
    selectAll: 'ជ្រើសរើសទាំងអស់',
    selectFirstLabel: 'ជ្រើសចំនួនវីដេអូដំបូង៖',
    btnApplyCount: 'ជ្រើសរើស',
    filterAll: 'ទាំងអស់',
    filterReady: 'រួចរាល់',
    filterCompleted: 'បានទាញយក',
    filterError: 'មានបញ្ហា',
    btnDownloadSelected: (count) => `ទាញយកដែលបានជ្រើស (${count})`,
    btnDownloadZip: (count) => `ទាញយកជា ZIP (${count})`,
    zipPacking: (done, total) => `កំពុងបង្ហាប់ ZIP (${done}/${total})`,
    btnRetryFailed: 'ព្យាយាមម្តងទៀត',
    btnClearQueue: 'សម្អាតបញ្ជី',
    colVideo: 'វីដេអូ',
    colFormat: 'គុណភាព',
    colStatus: 'ស្ថានភាព',
    colAction: 'សកម្មភាព',
    statusParsing: 'កំពុងត្រួតពិនិត្យ...',
    statusReady: 'រួចរាល់',
    statusDownloading: 'កំពុងទាញយក',
    statusCompleted: 'ទាញយករួចរាល់',
    statusError: 'បរាជ័យ',
    btnDownloadSingle: 'ទាញយក',
    btnPreview: 'មើល',
    btnRemove: 'លុប',
    emptyQueueTitle: 'មិនទាន់មានវីដេអូក្នុងបញ្ជីនៅឡើយទេ',
    emptyQueueDesc:
      'សូម Paste Link វីដេអូ Douyin ឬ Kuaishou នៅប្រអប់ខាងលើ រួចជ្រើសរើសចំនួនវីដេអូ និងចុច "ទាញយកទិន្នន័យវីដេអូ"។',
    guideTitle: 'របៀបប្រើប្រាស់ NTB Downloader',
    guideStep1Title: '០១. Copy Link ពី Douyin / Kuaishou',
    guideStep1Desc:
      'បើកកម្មវិធី Douyin ឬ Kuaishou ចុច Share រួច Copy Link វីដេអូមួយ ឬច្រើនវីដេអូតាមតម្រូវការ។',
    guideStep2Title: '០២. Paste និងជ្រើសរើសចំនួន',
    guideStep2Desc:
      'Paste Link ចូលប្រអប់គ្មានដែនកំណត់ រួចជ្រើសរើសចំនួនវីដេអូដែលអ្នកចង់ទាញយក (ឧ. 5, 10, 20 ឬទាំងអស់)។',
    guideStep3Title: '០៣. ទាញយកជា MP4 ឬ ZIP',
    guideStep3Desc:
      'ចុច "ទាញយកដែលបានជ្រើស" ដើម្បីរក្សាទុកវីដេអូគ្មាន Logo ជាបន្តបន្ទាប់ ឬទាញយករួមគ្នាជាឯកសារ ZIP តែមួយ។',
    historyTitle: 'ប្រវត្តិទាញយកថ្មីៗ',
    historyEmpty: 'មិនទាន់មានប្រវត្តិទាញយកនៅឡើយទេ។',
    btnClearHistory: 'សម្អាតប្រវត្តិ',
    btnReaddQueue: 'បញ្ចូលបញ្ជីវិញ',
    previewTitle: 'មើលវីដេអូជាមុន',
    btnClose: 'បិទ',
    slideshowNotice: (count) => `ប្រភេទរូបភាពស្លាយ (${count} សន្លឹក)`,
    btnDownloadPhotosZip: 'ទាញយករូបភាពទាំងអស់ (ZIP)',
    clipboardError: 'មិនអាចអាន Clipboard បានទេ សូមចុច Ctrl+V ដើម្បី Paste ដោយផ្ទាល់។',
    footerNote: 'NTB Downloader · Batch Douyin & Kuaishou Media Utility',
  },
  en: {
    brand: 'NTB Downloader',
    navDownloader: 'Downloader',
    navQueue: 'Batch Queue',
    navInvite: 'Invite Friends',
    navAdmin: 'Admin',
    navAction: 'Paste Links',
    heroTitle: 'Batch Douyin & Kuaishou Downloader Without Watermark',
    heroSubtitle:
      'Paste unlimited Douyin or Kuaishou links at once, choose the exact number of videos to fetch or download, and save HD MP4 or MP3 files.',
    poweredBy: 'Powered by douyinsaver.com',
    pasteSectionTitle: 'Paste Douyin / Kuaishou Links (Unlimited)',
    pastePlaceholder:
      'Paste one or unlimited Douyin or Kuaishou links or raw share messages here...\nExample:\nhttps://v.douyin.com/iRNBho6W/\nhttps://www.kuaishou.com/short-video/3x89v6et6kaxnd4',
    btnPasteClipboard: 'Paste Clipboard',
    btnSampleLink: 'Sample Link',
    btnClearInput: 'Clear',
    linksDetected: (count) => `${count} valid link${count === 1 ? '' : 's'} detected`,
    duplicatesRemoved: (count) => `${count} duplicate${count === 1 ? '' : 's'} skipped`,
    settingsTitle: 'Download Count & Batch Settings',
    videoLimitLabel: 'Select number of videos to process',
    limitAll: 'All',
    limitCustom: 'Custom',
    limitSummary: (toProcess, total) =>
      total === 0
        ? 'Paste links to calculate batch count'
        : `Will process ${toProcess} of ${total} detected video${total === 1 ? '' : 's'}`,
    qualityLabel: 'Default Format & Quality',
    qualityHd: 'Best HD (MP4)',
    qualityCompatible: 'H.264 MP4',
    qualityAudio: 'MP3 Audio',
    concurrencyLabel: 'Parallel Downloads',
    queueModeLabel: 'Queue Mode',
    modeAppend: 'Append to queue',
    modeReplace: 'Replace queue',
    btnFetchVideos: 'Extract & Prepare Videos',
    btnStopFetching: 'Stop',
    fetchingProgress: (done, total) => `Extracting ${done} / ${total}`,
    queueTitle: 'Batch Download Queue',
    selectAll: 'Select All',
    selectFirstLabel: 'Select first:',
    btnApplyCount: 'Select',
    filterAll: 'All',
    filterReady: 'Ready',
    filterCompleted: 'Saved',
    filterError: 'Failed',
    btnDownloadSelected: (count) => `Download Selected (${count})`,
    btnDownloadZip: (count) => `Download ZIP (${count})`,
    zipPacking: (done, total) => `Packing ZIP (${done}/${total})`,
    btnRetryFailed: 'Retry Failed',
    btnClearQueue: 'Clear Queue',
    colVideo: 'Video',
    colFormat: 'Quality',
    colStatus: 'Status',
    colAction: 'Action',
    statusParsing: 'Extracting...',
    statusReady: 'Ready',
    statusDownloading: 'Downloading',
    statusCompleted: 'Saved',
    statusError: 'Failed',
    btnDownloadSingle: 'Download',
    btnPreview: 'Preview',
    btnRemove: 'Remove',
    emptyQueueTitle: 'No videos in your download queue yet',
    emptyQueueDesc:
      'Paste one or more Douyin or Kuaishou links above, choose how many videos to extract, and click "Extract & Prepare Videos".',
    guideTitle: 'How to Use NTB Downloader',
    guideStep1Title: '01. Copy Douyin / Kuaishou Links',
    guideStep1Desc:
      'Open Douyin or Kuaishou, tap Share, and copy one or dozens of video links—share captions are extracted automatically.',
    guideStep2Title: '02. Paste & Set Video Count',
    guideStep2Desc:
      'Paste unlimited links into the input box and select the exact batch count (5, 10, 20, custom, or all).',
    guideStep3Title: '03. Download MP4 or ZIP',
    guideStep3Desc:
      'Download watermark-free HD MP4 files concurrently or package every selected video into a single ZIP archive.',
    historyTitle: 'Recent Downloads',
    historyEmpty: 'Your downloaded videos will appear here for quick re-download.',
    btnClearHistory: 'Clear History',
    btnReaddQueue: 'Add to Queue',
    previewTitle: 'Video Preview',
    btnClose: 'Close',
    slideshowNotice: (count) => `Image slideshow (${count} photos)`,
    btnDownloadPhotosZip: 'Download All Photos (ZIP)',
    clipboardError: 'Clipboard permission denied. Press Ctrl+V / Cmd+V directly in the box.',
    footerNote: 'NTB Downloader · Batch Douyin & Kuaishou Media Utility',
  },
};
