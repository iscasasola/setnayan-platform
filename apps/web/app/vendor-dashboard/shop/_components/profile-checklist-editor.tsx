'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import { InfoTip } from '@/app/_components/info-tip';

import type { BusinessProfileItem } from '@/lib/vendor-profile';
import { EditableRow, RequestOnlyRow, ServiceCoverageRow, ShownRow, type ProfileFieldData } from './editable-row';
import { ADMIN_SET_UP_ROW_FIELD, rowAsks, type LockedIdentityFieldKey } from '@/lib/vendor-corrections';
import { formatCount } from '@/lib/format-number';

/**
 * The interactive body of the My Shop → Profile panel (2026-07-02).
 *
 * Replaces the old read-only checklist (every row deep-linked to the full
 * /profile form) with in-place editing: each of the 8 profile-surface rows is an
 * `<EditableRow>` that expands into a one-field editor and auto-saves. Exactly
 * ONE row is open at a time (mirrors the ManageTiles one-open discipline a level
 * down). Verification documents are NOT a checklist item (2026-07-03) — they
 * live in the always-visible "Get verified" section below the Manage grid.
 *
 * Signature moment: the completeness bar + % (derived from `items`, which
 * revalidate after each save) sweeps forward as gaps close — the one animated
 * element on the surface.
 */
export function ProfileChecklistEditor({
  items,
  data,
  isVerified,
  showProgress = true,
  flat = false,
  asks,
  pickedLogo = null,
  ownerOnly = false,
  mayAsk = false,
}: {
  items: BusinessProfileItem[];
  data: ProfileFieldData;
  isVerified: boolean;
  /**
   * Your details (step 5) mounts this editor once per fold with that fold's rows only, under the screen's ONE
   * progress line — so the per-editor badge, count and bar step aside there. Default: exactly as it was.
   */
  showProgress?: boolean;
  /** 🧾 House form rows — no card around each row (Today's setup steps, owner 2026-10-28). Absent → as it was. */
  flat?: boolean;
  /**
   * 🏷 Which fields change only BY REQUEST (`DetailsData.requestOnly`, from `identityLockOf`) and which already have
   * one waiting (the open requests' `field_key`s). A filled name / address row in that list becomes "Ask to change"
   * (or "Change asked · waiting") instead of a save the server would refuse. Absent → every row as it was.
   */
  asks?: { requestOnly: readonly LockedIdentityFieldKey[]; pending: readonly string[] };
  /** 📂 Shop › Logo's "Upload photo": the file the device picker chose — the logo row opens with it, into its framer. */
  pickedLogo?: readonly File[] | null;
  /** 🔒 Drawn for somebody who isn't the shop's owner: each row shows its value and nothing opens. */
  ownerOnly?: boolean;
  /** …but this person may ask Setnayan to change a locked one: a Shop Manager. */
  mayAsk?: boolean;
}) {
  const [openKey, setOpenKey] = useState<string | null>(pickedLogo && pickedLogo.length > 0 ? 'logo' : null);

  const done = items.filter((i) => i.ok).length;
  const total = items.length;
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);

  return (
    <div className="space-y-4">
      {showProgress ? (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {isVerified ? (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium"
              style={{
                background: 'color-mix(in srgb, var(--m-sage-deep) 12%, transparent)',
                color: 'var(--m-sage-deep)',
              }}
            >
              <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden />
              Verified
            </span>
          ) : (
            <span
              className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
              style={{ background: 'var(--m-paper)', color: 'var(--m-slate-2)' }}
            >
              Unverified
            </span>
          )}
          <span className="text-xs tabular-nums" style={{ color: 'var(--m-slate)' }} aria-live="polite">
            {formatCount(done)} of {formatCount(total)} complete · {pct}%
          </span>
        </div>
        {/* Signature moment — the one animated element: the bar sweeps as gaps
            close (items revalidate after each inline save). Snaps under
            reduced-motion. */}
        <div
          className="h-1.5 w-full overflow-hidden rounded-full"
          style={{ background: 'var(--m-line-soft)' }}
        >
          <span
            className="block h-full rounded-full transition-[width] [transition-duration:var(--sn-pill-dur)] [transition-timing-function:var(--sn-ease-rise)] motion-reduce:transition-none"
            style={{ width: `${pct}%`, background: 'var(--m-orange)' }}
          />
        </div>
        {pct < 100 ? (
          <InfoTip
            label="Fix each item right here."
            labelAs="p"
            labelClassName="text-[13px] text-[color:var(--m-slate-2)]"
            align="start"
          >
            A complete profile is what lets clients see and contact you, and it&rsquo;s what unlocks getting verified.
          </InfoTip>
        ) : (
          <p
            className="inline-flex items-center gap-1 text-xs font-medium"
            style={{ color: 'var(--m-sage-deep)' }}
          >
            <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
            All set — your profile is ready to publish.
          </p>
        )}
      </div>
      ) : null}

      <ul className={flat ? '' : 'space-y-2'}>
        {items.map((item) =>
          // "Services covered" is taxonomy-driven — it jumps to the Coverage
          // flow instead of editing a column inline (owner 2026-07-03).
          item.key === 'services' ? (
            <ServiceCoverageRow key={item.key} item={item} count={data.serviceCategoryCount} flat={flat} />
          ) : ownerOnly && !(mayAsk && rowAsks(item.key, item.ok, asks)) ? (
            <ShownRow key={item.key} item={item} data={data} flat={flat} />
          ) : rowAsks(item.key, item.ok, asks) ? (
            <RequestOnlyRow
              key={item.key}
              item={item}
              data={data}
              field={ADMIN_SET_UP_ROW_FIELD[item.key as keyof typeof ADMIN_SET_UP_ROW_FIELD]}
              pending={rowAsks(item.key, item.ok, asks) === 'pending'}
              flat={flat}
            />
          ) : (
            <EditableRow
              key={item.key}
              item={item}
              data={data}
              isOpen={openKey === item.key}
              onOpen={() => setOpenKey(item.key)}
              onClose={() => setOpenKey((cur) => (cur === item.key ? null : cur))}
              // Re-open after a rejected save ONLY if the user hasn't opened a
              // different row meanwhile — a late rejection must never steal the
              // open slot from (and force-commit) the row they moved to.
              onReopenAfterError={() => setOpenKey((cur) => (cur === null ? item.key : cur))}
              flat={flat}
              pickedFiles={item.key === 'logo' ? pickedLogo : null}
            />
          ),
        )}
      </ul>
    </div>
  );
}

