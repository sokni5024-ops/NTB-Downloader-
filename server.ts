import express, { type Request, type Response } from 'express';
import dns from 'dns/promises';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const DOUYIN_HOSTS = new Set([
  'douyin.com',
  'www.douyin.com',
  'v.douyin.com',
  'm.douyin.com',
  'iesdouyin.com',
  'www.iesdouyin.com',
]);

const MEDIA_CDN_SUFFIXES = [
  '.douyinpic.com',
  '.byteimg.com',
  '.snssdk.com',
  '.amemv.com',
  '.pstatp.com',
  '.zjcdn.com',
  '.douyinvod.com',
  '.bytedance.com',
];

function extractValidDouyinUrl(rawInput: string): string | null {
  if (typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  const urlMatches = trimmed.match(/https?:\/\/[^\s"'<>]+/gi);
  const candidates = urlMatches && urlMatches.length > 0 ? urlMatches : [trimmed];

  for (const candidate of candidates) {
    const cleaned = candidate.replace(/[.,;!?)\]]+$/, '');
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        continue;
      }
      const host = parsed.hostname.toLowerCase();
      if (DOUYIN_HOSTS.has(host) || host.endsWith('.douyin.com') || host.endsWith('.iesdouyin.com')) {
        return parsed.toString();
      }
    } catch {
      continue;
    }
  }
  return null;
}

function isAllowedMediaCdnUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host)
    ) {
      return null;
    }
    const allowed = MEDIA_CDN_SUFFIXES.some((suffix) => host.endsWith(suffix));
    return allowed ? parsed : null;
  } catch {
    return null;
  }
}

function isPrivateIpAddress(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^::ffff:/, '');
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) return true;
    if (normalized.startsWith('ff')) return true;
    return false;
  }
  return true;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL | null> {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal'
    ) {
      return null;
    }
    if (net.isIP(host)) {
      return isPrivateIpAddress(host) ? null : parsed;
    }
    const records = await dns.lookup(host, { all: true });
    if (!records || records.length === 0) return null;
    for (const rec of records) {
      if (isPrivateIpAddress(rec.address)) {
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

function detectImageMimeFromBytes(buf: Buffer): string | null {
  if (buf.length < 6) return null;
  const head6 = buf.subarray(0, 6).toString('ascii');
  if (head6 === 'GIF87a' || head6 === 'GIF89a') return 'image/gif';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  const headText = buf.subarray(0, Math.min(buf.length, 256)).toString('utf8').trimStart();
  if (headText.startsWith('<svg') || headText.startsWith('<?xml')) {
    return 'image/svg+xml';
  }
  return null;
}

function extractMetaImageFromHtml(html: string, baseUrl: string): string | null {
  const patterns = [
    /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i,
    /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image(?::src)?["']/i,
  ];
  for (const regex of patterns) {
    const match = html.match(regex);
    if (match?.[1]) {
      try {
        return new URL(match[1].replace(/&amp;/g, '&'), baseUrl).toString();
      } catch {
        continue;
      }
    }
  }
  return null;
}

async function fetchExternalImageWithRedirects(
  startUrl: string,
  allowHtmlOgFallback = true
): Promise<{ buffer: Buffer; contentType: string } | null> {
  let currentUrl = startUrl;
  const maxRedirects = 4;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const safeUrl = await assertSafeExternalUrl(currentUrl);
    if (!safeUrl) return null;

    const upstream = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers: {
        Accept: 'image/gif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        'User-Agent': DOUYINSAVER_HEADERS['User-Agent'],
      },
      signal: AbortSignal.timeout(15000),
    });

    if (upstream.status >= 300 && upstream.status < 400) {
      const location = upstream.headers.get('location');
      if (!location) return null;
      currentUrl = new URL(location, safeUrl.toString()).toString();
      continue;
    }

    if (!upstream.ok) return null;

    const contentLength = Number(upstream.headers.get('content-length') || 0);
    if (contentLength > 15 * 1024 * 1024) return null;

    const rawCt = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const arrayBuf = await upstream.arrayBuffer();
    if (arrayBuf.byteLength > 15 * 1024 * 1024) return null;
    const buffer = Buffer.from(arrayBuf);

    if (rawCt.startsWith('image/')) {
      return { buffer, contentType: rawCt };
    }

    const sniffed = detectImageMimeFromBytes(buffer);
    if (sniffed) {
      return { buffer, contentType: sniffed };
    }

    if (allowHtmlOgFallback && rawCt.includes('text/html')) {
      const htmlSnippet = buffer.subarray(0, 256 * 1024).toString('utf8');
      const ogImg = extractMetaImageFromHtml(htmlSnippet, safeUrl.toString());
      if (ogImg) {
        return fetchExternalImageWithRedirects(ogImg, false);
      }
    }

    return null;
  }

  return null;
}

// Persistent lightweight referral tracker for real working invite links
interface InviteStatRecord {
  totalJoined: number;
  visitors: string[];
  lastJoinedAt: number;
}

const INVITE_STORE_FILE = path.resolve(__dirname, '.ntb-invite-stats.json');
const inviteStore = new Map<string, InviteStatRecord>();

function loadInviteStore() {
  try {
    if (!fs.existsSync(INVITE_STORE_FILE)) return;
    const raw = fs.readFileSync(INVITE_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, InviteStatRecord>;
    for (const [code, rec] of Object.entries(parsed)) {
      if (rec && typeof rec.totalJoined === 'number' && Array.isArray(rec.visitors)) {
        inviteStore.set(code, {
          totalJoined: rec.totalJoined,
          visitors: rec.visitors.slice(-5000),
          lastJoinedAt: Number(rec.lastJoinedAt || 0),
        });
      }
    }
  } catch {
    // Ignore store load error
  }
}

let inviteSavePending = false;
function scheduleSaveInviteStore() {
  if (inviteSavePending) return;
  inviteSavePending = true;
  setTimeout(() => {
    inviteSavePending = false;
    try {
      const obj: Record<string, InviteStatRecord> = {};
      for (const [k, v] of inviteStore.entries()) {
        obj[k] = v;
      }
      fs.writeFileSync(INVITE_STORE_FILE, JSON.stringify(obj), 'utf8');
    } catch {
      // Ignore disk write error
    }
  }, 500);
}

loadInviteStore();

function sanitizeFilename(input: string, fallback: string): string {
  const cleaned = input
    .replace(/[\r\n<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
}

const DOUYINSAVER_HEADERS = {
  'Content-Type': 'application/json',
  Accept: 'application/json',
  Origin: 'https://douyinsaver.com',
  Referer: 'https://douyinsaver.com/',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

interface UpstreamQuality {
  label?: string;
  height?: number;
  width?: number;
  bitrate?: number;
  codec?: string;
  url?: string;
  size?: number;
}

interface UpstreamParseResponse {
  aweme_id?: string;
  title?: string;
  author?: string;
  cover?: string;
  duration?: number;
  qualities?: UpstreamQuality[];
  audio_url?: string | null;
  media_type?: string;
  images?: string[];
  error?: string;
  message?: string;
}

async function parseViaDouyinSaver(douyinUrl: string): Promise<UpstreamParseResponse> {
  const endpoints = [
    'https://api.douyinsaver.com/api/parse',
    'https://douyinsaver.com/api/parse',
  ];

  let lastError = 'Unable to parse Douyin link';

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: DOUYINSAVER_HEADERS,
        body: JSON.stringify({ url: douyinUrl }),
        signal: AbortSignal.timeout(20000),
      });

      const text = await response.text();
      let data: UpstreamParseResponse | null = null;
      try {
        data = JSON.parse(text) as UpstreamParseResponse;
      } catch {
        data = null;
      }

      if (response.ok && data && data.aweme_id) {
        return data;
      }

      if (data?.error || data?.message) {
        lastError = data.message || data.error || lastError;
      } else {
        lastError = `Upstream responded with status ${response.status}`;
      }

      // If client error (e.g. invalid/deleted video 400/404), don't bother retrying fallback unless 429/5xx
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        break;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Network timeout while contacting DouyinSaver';
    }
  }

  throw new Error(lastError);
}

async function createApp() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'NTB Downloader' });
  });

  app.get('/api/site-info', (_req: Request, res: Response) => {
    res.json({
      appUrl: typeof process.env.APP_URL === 'string' ? process.env.APP_URL.trim() : '',
    });
  });

  app.post('/api/invite/track', (req: Request, res: Response) => {
    const refCode = typeof req.body?.refCode === 'string' ? req.body.refCode.trim() : '';
    const visitorId = typeof req.body?.visitorId === 'string' ? req.body.visitorId.trim() : '';
    const myCode = typeof req.body?.myCode === 'string' ? req.body.myCode.trim() : '';

    if (!/^[a-zA-Z0-9_-]{3,40}$/.test(refCode) || !/^[a-zA-Z0-9_-]{6,64}$/.test(visitorId)) {
      res.status(400).json({ error: 'Invalid referral parameters' });
      return;
    }

    if (myCode && myCode === refCode) {
      const existing = inviteStore.get(refCode);
      res.json({
        ok: true,
        refCode,
        counted: false,
        totalJoined: existing?.totalJoined ?? 0,
      });
      return;
    }

    const record = inviteStore.get(refCode) || {
      totalJoined: 0,
      visitors: [],
      lastJoinedAt: 0,
    };

    let counted = false;
    if (!record.visitors.includes(visitorId)) {
      record.visitors.push(visitorId);
      if (record.visitors.length > 5000) {
        record.visitors = record.visitors.slice(-5000);
      }
      record.totalJoined += 1;
      record.lastJoinedAt = Date.now();
      inviteStore.set(refCode, record);
      scheduleSaveInviteStore();
      counted = true;
    }

    res.json({
      ok: true,
      refCode,
      counted,
      totalJoined: record.totalJoined,
    });
  });

  app.get('/api/invite/stats/:code', (req: Request, res: Response) => {
    const code = typeof req.params.code === 'string' ? req.params.code.trim() : '';
    if (!/^[a-zA-Z0-9_-]{3,40}$/.test(code)) {
      res.status(400).json({ error: 'Invalid referral code' });
      return;
    }
    const record = inviteStore.get(code);
    res.json({
      code,
      totalJoined: record?.totalJoined ?? 0,
      lastJoinedAt: record?.lastJoinedAt ?? 0,
    });
  });

  app.get('/api/ad-image', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2048) {
      res.status(400).end();
      return;
    }

    try {
      const result = await fetchExternalImageWithRedirects(rawUrl, true);
      if (!result) {
        res.status(404).end();
        return;
      }

      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(result.buffer);
    } catch {
      if (!res.headersSent) {
        res.status(502).end();
      }
    }
  });

  app.post('/api/parse', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const validUrl = extractValidDouyinUrl(rawUrl);

    if (!validUrl) {
      res.status(400).json({
        error: 'Invalid Douyin URL. Please provide a valid douyin.com or v.douyin.com link.',
      });
      return;
    }

    try {
      const data = await parseViaDouyinSaver(validUrl);
      const rawQualities = Array.isArray(data.qualities)
        ? data.qualities.map((q) => ({
            label: String(q.label || 'Standard'),
            height: Number(q.height || 0),
            width: Number(q.width || 0),
            bitrate: Number(q.bitrate || 0),
            codec: String(q.codec || 'h264'),
            size: Number(q.size || 0),
          }))
        : [];

      const uniqueQualitiesMap = new Map<string, (typeof rawQualities)[number]>();
      for (const q of rawQualities) {
        const existing = uniqueQualitiesMap.get(q.label);
        if (!existing || q.bitrate > existing.bitrate || q.size > existing.size) {
          uniqueQualitiesMap.set(q.label, q);
        }
      }
      const qualities = Array.from(uniqueQualitiesMap.values());

      res.json({
        sourceUrl: validUrl,
        awemeId: String(data.aweme_id),
        title: String(data.title || `Douyin_${data.aweme_id}`),
        author: String(data.author || 'Douyin Creator'),
        cover: typeof data.cover === 'string' ? data.cover : '',
        duration: Number(data.duration || 0),
        mediaType: data.media_type === 'images' || (Array.isArray(data.images) && data.images.length > 0)
          ? 'images'
          : 'video',
        images: Array.isArray(data.images) ? data.images.filter((img) => typeof img === 'string') : [],
        qualities,
        hasAudio: Boolean(data.audio_url) || qualities.length > 0,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch video metadata';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/download', async (req: Request, res: Response) => {
    const awemeId = typeof req.query.awemeId === 'string' ? req.query.awemeId.trim() : '';
    const type = req.query.type === 'audio' ? 'audio' : 'video';
    const quality = typeof req.query.quality === 'string' ? req.query.quality.trim().slice(0, 48) : '';
    const rawName = typeof req.query.filename === 'string' ? req.query.filename : '';

    if (!/^\d{10,25}$/.test(awemeId)) {
      res.status(400).json({ error: 'Invalid video ID' });
      return;
    }

    const baseEndpoint =
      type === 'audio'
        ? `https://api.douyinsaver.com/api/download/audio/${awemeId}`
        : `https://api.douyinsaver.com/api/download/video/${awemeId}`;

    const upstreamUrl =
      type === 'video' && quality
        ? `${baseEndpoint}?quality=${encodeURIComponent(quality)}`
        : baseEndpoint;

    try {
      const upstream = await fetch(upstreamUrl, {
        method: 'GET',
        headers: {
          Origin: 'https://douyinsaver.com',
          Referer: 'https://douyinsaver.com/',
          'User-Agent': DOUYINSAVER_HEADERS['User-Agent'],
        },
        signal: AbortSignal.timeout(120000),
      });

      if (!upstream.ok || !upstream.body) {
        res.status(upstream.status === 404 ? 404 : 502).json({
          error: `Upstream download failed (${upstream.status})`,
        });
        return;
      }

      const ext = type === 'audio' ? 'mp3' : 'mp4';
      const safeBase = sanitizeFilename(rawName, `NTB-Douyin-${awemeId}`);
      const asciiFallback = safeBase.replace(/[^\x20-\x7E]/g, '_') || `NTB-Douyin-${awemeId}`;
      const encodedName = encodeURIComponent(`${safeBase}.${ext}`);

      res.setHeader(
        'Content-Type',
        upstream.headers.get('content-type') || (type === 'audio' ? 'audio/mpeg' : 'video/mp4')
      );
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) {
        res.setHeader('Content-Length', contentLength);
      }
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${asciiFallback}.${ext}"; filename*=UTF-8''${encodedName}`
      );
      res.setHeader('Cache-Control', 'no-store');

      const reader = upstream.body.getReader();
      req.on('close', () => {
        void reader.cancel().catch(() => {});
      });

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          const canContinue = res.write(Buffer.from(value));
          if (!canContinue) {
            await new Promise<void>((resolve) => res.once('drain', resolve));
          }
        }
      }
      res.end();
    } catch (err) {
      if (!res.headersSent) {
        const message = err instanceof Error ? err.message : 'Download stream error';
        res.status(502).json({ error: message });
      } else {
        res.end();
      }
    }
  });

  app.get('/api/media-proxy', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const parsedUrl = isAllowedMediaCdnUrl(rawUrl);

    if (!parsedUrl) {
      res.status(400).json({ error: 'Invalid media URL' });
      return;
    }

    try {
      const upstream = await fetch(parsedUrl.toString(), {
        method: 'GET',
        redirect: 'error',
        headers: {
          Referer: 'https://www.douyin.com/',
          'User-Agent': DOUYINSAVER_HEADERS['User-Agent'],
        },
        signal: AbortSignal.timeout(15000),
      });

      if (!upstream.ok || !upstream.body) {
        res.status(404).end();
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');

      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.send(buffer);
    } catch {
      if (!res.headersSent) {
        res.status(502).end();
      }
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NTB Downloader running on http://0.0.0.0:${PORT}`);
  });
}

void createApp();
