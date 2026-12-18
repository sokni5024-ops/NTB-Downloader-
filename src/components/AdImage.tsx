import { useEffect, useState, type ReactNode } from 'react';
import { isSafeHttpUrl } from '../services/siteConfigService';

interface AdImageProps {
  src: string;
  alt: string;
  className?: string;
  fallback: ReactNode;
}

export function buildAdImageProxyUrl(rawUrl: string): string {
  return `/api/ad-image?url=${encodeURIComponent(rawUrl.trim())}`;
}

export function AdImage({ src, alt, className = '', fallback }: AdImageProps) {
  const trimmed = src.trim();
  const valid = Boolean(trimmed && isSafeHttpUrl(trimmed));
  const shouldStartWithProxy =
    valid &&
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    trimmed.toLowerCase().startsWith('http://');

  const [stage, setStage] = useState<'direct' | 'proxy' | 'failed'>(
    !valid ? 'failed' : shouldStartWithProxy ? 'proxy' : 'direct'
  );

  useEffect(() => {
    if (!valid) {
      setStage('failed');
      return;
    }
    setStage(shouldStartWithProxy ? 'proxy' : 'direct');
  }, [trimmed, valid, shouldStartWithProxy]);

  if (!valid || stage === 'failed') {
    return <>{fallback}</>;
  }

  const resolvedSrc = stage === 'proxy' ? buildAdImageProxyUrl(trimmed) : trimmed;

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      loading="eager"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        setStage((prev) => (prev === 'direct' ? 'proxy' : 'failed'));
      }}
      className={className}
    />
  );
}
