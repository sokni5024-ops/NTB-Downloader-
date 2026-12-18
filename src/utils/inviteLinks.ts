const MY_INVITE_CODE_KEY = 'ntb_my_invite_code_v1';
const VISITOR_ID_KEY = 'ntb_visitor_id_v1';
const REFERRED_BY_KEY = 'ntb_referred_by';

const SAFE_CODE_REGEX = /^[a-zA-Z0-9_-]{3,40}$/;

function generateRandomToken(prefix: string, length: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = prefix;
  const randomValues = new Uint32Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(randomValues);
  } else {
    for (let i = 0; i < length; i++) {
      randomValues[i] = Math.floor(Math.random() * chars.length);
    }
  }
  for (let i = 0; i < length; i++) {
    result += chars[randomValues[i] % chars.length];
  }
  return result;
}

export function getOrCreateMyInviteCode(): string {
  try {
    const existing = localStorage.getItem(MY_INVITE_CODE_KEY);
    if (existing && SAFE_CODE_REGEX.test(existing)) {
      return existing;
    }
    const created = generateRandomToken('NTB', 6);
    localStorage.setItem(MY_INVITE_CODE_KEY, created);
    return created;
  } catch {
    return 'NTBINVITE';
  }
}

export function getOrCreateVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,64}$/.test(existing)) {
      return existing;
    }
    const created = generateRandomToken('V', 14);
    localStorage.setItem(VISITOR_ID_KEY, created);
    return created;
  } catch {
    return `V${Date.now()}`;
  }
}

export function getStoredReferredBy(): string | null {
  try {
    const saved = localStorage.getItem(REFERRED_BY_KEY);
    if (saved && SAFE_CODE_REGEX.test(saved)) return saved;
  } catch {
    // Ignore storage error
  }
  return null;
}

export function setStoredReferredBy(refCode: string): void {
  try {
    if (SAFE_CODE_REGEX.test(refCode)) {
      localStorage.setItem(REFERRED_BY_KEY, refCode);
    }
  } catch {
    // Ignore storage error
  }
}

export function resolveRealSiteOrigin(serverAppUrl?: string): string {
  if (typeof window !== 'undefined') {
    const { origin, hostname, protocol } = window.location;
    const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
    if (!isLocal && (protocol === 'https:' || protocol === 'http:')) {
      return origin;
    }
    if (serverAppUrl) {
      try {
        const parsed = new URL(serverAppUrl);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          return parsed.origin;
        }
      } catch {
        // Fallback to window origin
      }
    }
    return origin;
  }
  if (serverAppUrl) {
    try {
      return new URL(serverAppUrl).origin;
    } catch {
      return '';
    }
  }
  return '';
}

export function buildRealInviteUrl(inviteCode: string, serverAppUrl?: string): string {
  const origin = resolveRealSiteOrigin(serverAppUrl);
  if (!origin) return '';
  try {
    const url = new URL(origin);
    url.searchParams.set('ref', inviteCode);
    return url.toString();
  } catch {
    return `${origin}/?ref=${encodeURIComponent(inviteCode)}`;
  }
}
