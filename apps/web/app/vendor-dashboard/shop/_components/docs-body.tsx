'use client';

import { useMemo, useRef, useState, useTransition } from 'react';
import { Link2, Plus, X } from 'lucide-react';

import { ActionButton } from '@/components/action-button';
import { useToast } from '@/app/_components/toast/toast-provider';
import {
  APPLICATION_STATUS_LABEL,
  VENDOR_DOC_SLOTS,
  parseSocialLinks,
  type DocUpload,
} from '@/lib/vendor-verification';
import { addLinks, removeLink, siteLabel } from '@/lib/social-links-box';
import { formatCount } from '@/lib/format-number';
import {
  updateDocUploadInline,
  type InlineDocsPayload,
} from '../inline-docs-actions';
import { PaperUploadPlace } from './paper-upload-place';
import { notThrough } from '@/lib/not-through';

/**
 * "Verification and documents" — the supplier's papers page, kept SIMPLE (owner 2 Dec 2026, verbatim):
 *   · *"make that page also simple and easy to upload."*
 *   · *"on settings > papers — Verification and documents. no need for the portfolio samples, no need client
 *     reference, but yes on the social media. paste a link. and we auto detect what it is. and add another link."*
 *   · *"so just like documents 1 upload for the documents"* · *"for the link they can just type and put ',' or just
 *     keep adding."*
 *
 * So the page is: the one upload place for the three papers (`PaperUploadPlace` — it tells which paper each file
 * is), then Social media as ONE box. Nothing else. Portfolio samples and client references are no longer asked;
 * whatever an older application already stored stays stored (the admin desk still reads it), and the admin's checks
 * for them no longer count against a shop (`lib/verification-checks.ts`).
 *
 * 🔒 app/vendor-dashboard/shop/the-papers-page-is-simple.test.ts
 */

/** The one optional item the supplier is still asked for — found in the shipped slot list, never re-typed. */
const SOCIAL_SLOT = VENDOR_DOC_SLOTS.find((s) => s.key === 'social_media') ?? null;

export function DocsBody({
  payload,
  vendorProfileId,
  isVerified,
  onSaved,
}: {
  payload: InlineDocsPayload;
  vendorProfileId: string;
  isVerified: boolean;
  onSaved: () => void;
}) {
  const locked = !payload.editable;
  return (
    <div className="space-y-6">
      {locked ? (
        <p
          className="rounded-lg border border-dashed p-3 text-xs"
          style={{ borderColor: 'var(--m-line)', color: 'var(--m-slate)' }}
        >
          Your application is{' '}
          <strong>{payload.status ? APPLICATION_STATUS_LABEL[payload.status] : 'submitted'}</strong>
          , so documents are locked while we review.
        </p>
      ) : null}

      {/* ── THE ONE UPLOAD PLACE (owner-approved design v10, 2026-11-14): one button, the app tells which paper each
          file is, what it read is filled in read-only. ── */}
      <PaperUploadPlace payload={payload} vendorProfileId={vendorProfileId} isVerified={isVerified} onSaved={onSaved} />

      {SOCIAL_SLOT ? (
        <section className="space-y-2" data-social-links="">
          <h4 className="text-sm font-semibold" style={{ color: 'var(--m-ink)' }}>
            Social media
          </h4>
          <p className="text-xs" style={{ color: 'var(--m-slate-2)' }}>
            Paste your links. We can tell which site each one is.
          </p>
          <SocialLinksBox current={payload.docMap[SOCIAL_SLOT.key] ?? null} locked={locked} onSaved={onSaved} />
        </section>
      ) : null}
    </div>
  );
}

/**
 * 🔗 ONE BOX FOR EVERY LINK. Type or paste; a comma, a space or Enter adds what is typed (a phone number's own spaces
 * do not split it). Each link becomes a row saying which site it is, with its ×. Every add and every remove saves at
 * once — there is no separate Save. Stored as before: `{ [site]: link }`, one link per site; a newer link for the
 * same site replaces the older one, and the box says so.
 */
function SocialLinksBox({
  current,
  locked,
  onSaved,
}: {
  current: DocUpload | null;
  locked: boolean;
  onSaved: () => void;
}) {
  const toast = useToast();
  const seed = useMemo(() => parseSocialLinks(current), [current]);
  const [links, setLinks] = useState<Record<string, string>>(seed);
  const [text, setText] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  const save = (next: Record<string, string>, before: Record<string, string>) => {
    setLinks(next);
    start(async () => {
      const fd = new FormData();
      fd.set('slot_key', 'social_media');
      fd.set('social_json', JSON.stringify(next));
      const res = await updateDocUploadInline(null, fd).catch(notThrough);
      if (res.ok) {
        onSaved();
      } else {
        setLinks(before);
        toast.error(res.error);
      }
    });
  };

  const commit = (raw: string) => {
    if (!raw.trim()) return;
    const { next, replaced, notLinks } = addLinks(links, raw);
    const lines: string[] = [];
    if (replaced.length > 0) {
      lines.push(`Your newer ${replaced.map(siteLabel).join(' and ')} link replaced the earlier one — one link per site.`);
    }
    if (notLinks.length > 0) lines.push(`“${notLinks[0]}” isn’t a link, so it wasn’t added.`);
    setNote(lines.length > 0 ? lines.join(' ') : null);
    setText(notLinks.join(' '));
    if (JSON.stringify(next) !== JSON.stringify(links)) save(next, links);
  };

  const entries = Object.entries(links);

  return (
    <div className="space-y-2">
      {entries.length > 0 ? (
        <ul className="space-y-1.5" aria-label="Your links">
          {entries.map(([site, link]) => (
            <li
              key={site}
              className="sn-row flex min-h-[44px] items-center gap-2 rounded-lg px-3"
              data-social-link={site}
            >
              <Link2 aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} style={{ color: 'var(--m-slate-2)' }} />
              <span className="shrink-0 text-xs font-semibold" style={{ color: 'var(--m-ink)' }}>
                {siteLabel(site)}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs" style={{ color: 'var(--m-slate-2)' }}>
                {link}
              </span>
              {locked ? null : (
                <button
                  type="button"
                  onClick={() => {
                    setNote(null);
                    save(removeLink(links, site), links);
                  }}
                  disabled={pending}
                  aria-label={`Remove your ${siteLabel(site)} link`}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-50"
                  style={{ color: 'var(--m-slate-2)' }}
                >
                  <X aria-hidden className="h-4 w-4" strokeWidth={2} />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : locked ? (
        <p className="text-xs" style={{ color: 'var(--m-slate-2)' }}>
          No links added.
        </p>
      ) : null}

      {locked ? null : (
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-label="Add a link"
            value={text}
            onChange={(e) => {
              const v = e.target.value;
              // A comma, or a space after something that is not a phone number, adds what was typed.
              if (/[,\n]$/.test(v) || (/\s$/.test(v) && !/^\+?[\d\s().-]*$/.test(v.trim()))) {
                commit(v);
              } else {
                setText(v);
              }
            }}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData('text');
              if (/[,\s]/.test(pasted.trim()) || pasted.includes('.')) {
                e.preventDefault();
                commit(`${text} ${pasted}`);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commit(text);
              }
            }}
            onBlur={() => commit(text)}
            className="input-field h-11 min-w-0 flex-1 text-sm"
          />
          <ActionButton
            tone="brand"
            icon={Plus}
            label="Add"
            name="Add this link"
            disabled={pending || !text.trim()}
            onClick={() => {
              commit(text);
              inputRef.current?.focus();
            }}
          />
        </div>
      )}

      {note ? (
        <p className="text-xs" role="status" style={{ color: 'var(--m-slate-2)' }} data-social-note="">
          {note}
        </p>
      ) : null}
      {pending ? (
        <p className="text-xs" role="status" style={{ color: 'var(--m-slate-2)' }}>
          Saving…
        </p>
      ) : entries.length > 0 && !locked ? (
        <p className="text-xs" style={{ color: 'var(--m-slate-2)' }}>
          {formatCount(entries.length)} {entries.length === 1 ? 'link' : 'links'} saved.
        </p>
      ) : null}
    </div>
  );
}
