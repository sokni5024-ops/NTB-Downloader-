import { useMemo, useState } from 'react';
import { Check, CheckCircle2, Copy, Share2, UserCheck, Users } from 'lucide-react';
import type { SiteConfig } from '../types/admin';
import type { Language } from '../types/downloader';
import { buildRealInviteUrl } from '../utils/inviteLinks';

interface InviteFriendsSectionProps {
  config: SiteConfig;
  lang: Language;
  myInviteCode: string;
  referredBy: string | null;
  friendsJoined: number;
  serverAppUrl?: string;
  isPreview?: boolean;
}

export function InviteFriendsSection({
  config,
  lang,
  myInviteCode,
  referredBy,
  friendsJoined,
  serverAppUrl,
  isPreview = false,
}: InviteFriendsSectionProps) {
  const [copied, setCopied] = useState(false);

  const realInviteUrl = useMemo(
    () => buildRealInviteUrl(myInviteCode, serverAppUrl),
    [myInviteCode, serverAppUrl]
  );

  if (!config.inviteEnabled && !isPreview) return null;

  const km = lang === 'km';
  const shareText = config.inviteShareMessage?.trim() || config.inviteTitle;

  const handleCopy = async () => {
    if (!realInviteUrl) return;
    try {
      await navigator.clipboard.writeText(realInviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback
    }
  };

  const handleShare = async () => {
    if (!realInviteUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: config.inviteTitle,
          text: shareText,
          url: realInviteUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    void handleCopy();
  };

  const telegramShareUrl = `https://t.me/share/url?url=${encodeURIComponent(realInviteUrl)}&text=${encodeURIComponent(shareText)}`;
  const facebookShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(realInviteUrl)}`;

  const cardClasses =
    config.inviteStyle === 'highlight'
      ? 'rounded-xl border border-rose-200 bg-rose-50/50 p-6 dark:border-rose-900/60 dark:bg-rose-950/20'
      : config.inviteStyle === 'compact'
        ? 'rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900'
        : 'rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900';

  return (
    <section id={isPreview ? undefined : 'invite'} className={isPreview ? cardClasses : `mt-12 ${cardClasses}`}>
      {referredBy && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              {config.inviteWelcomeText ||
                (km
                  ? 'សូមស្វាគមន៍! អ្នកបានចូលប្រើប្រាស់តាមរយៈការអញ្ជើញរបស់មិត្តភក្តិ។'
                  : 'Welcome! You joined via a friend invite link.')}
            </span>
          </div>
          <span className="font-mono text-[11px] font-semibold">Ref: {referredBy}</span>
        </div>
      )}

      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-xl">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium text-rose-600 dark:text-rose-400">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-4 w-4" />
              <span>
                {config.inviteBadgeLabel ||
                  (km ? 'កម្មវិធីអញ្ជើញមិត្តភក្តិ' : 'Invite Friends')}
              </span>
            </span>

            {config.inviteShowStats && (
              <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <UserCheck className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {km
                    ? `មិត្តភក្តិចូលរួម៖ ${friendsJoined}`
                    : `Friends joined: ${friendsJoined}`}
                </span>
              </span>
            )}
          </div>

          <h2 className="mt-1.5 text-lg font-bold text-slate-950 dark:text-white">
            {config.inviteTitle}
          </h2>

          {config.inviteDescription && (
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {config.inviteDescription}
            </p>
          )}
        </div>

        <div className="flex w-full flex-col gap-2.5 lg:max-w-md">
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={realInviteUrl}
              onClick={(e) => e.currentTarget.select()}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              aria-label="Ready-to-use invite link"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>
                {copied
                  ? km
                    ? 'បាន Copy!'
                    : 'Copied!'
                  : config.inviteButtonLabel}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{config.inviteShareLabel || (km ? 'ចែករំលែក' : 'Share')}</span>
            </button>

            {config.inviteShowTelegram && (
              <a
                href={telegramShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <span>Telegram</span>
              </a>
            )}

            {config.inviteShowFacebook && (
              <a
                href={facebookShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <span>Facebook</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
