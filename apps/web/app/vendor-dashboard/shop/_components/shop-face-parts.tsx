'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { TypedRow } from '@/app/_components/form-row';
import { Save } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { MICROSITE_ABOUT_MAX } from '@/lib/vendor-microsite';
import { useToast } from '@/app/_components/toast/toast-provider';
import { DRAWN_FOR_SHOP } from '@/lib/shop-page-editor';
import { applyVendorPageDraft } from '../../actions';
import { findFairHits } from '@/lib/fair-presentation';
import { FairNote } from '@/app/_components/fair-note';
import type { ClaimWord } from '@/lib/service-card-checks';
import { OLD_SHOP_ANCHORS } from './shop-sections';
import { notThrough } from '@/lib/not-through';

/**
 * 🚪 The Shop face's old `#anchors` (Analytics, Badges, Makers, Services…) — a hash never reaches the server, so this
 * lands each on its job's new home (`OLD_SHOP_ANCHORS`) once, on arrival. Unknown anchors stay on the face.
 */
export function ShopOldAnchors() {
  const router = useRouter();
  useEffect(() => {
    const key = window.location.hash.replace(/^#/, '');
    const to = key ? OLD_SHOP_ANCHORS[key] : undefined;
    if (to) router.replace(to);
  }, [router]);
  return null;
}

/**
 * ✎ ABOUT — Your page's About paragraph, saved by Your page's own action (`applyVendorPageDraft`, the About part only;
 * it still asks fair presentation and the plan). A refusal is said in its own words; nothing else on the page moves.
 */
export function AboutEditor({ vendorId, initial, words, onSaved }: { vendorId: string; initial: string; words: ClaimWord[] | null; onSaved: () => void }) {
  const toast = useToast();
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // ⚖️ Fair presentation, live under the field — and Save waits while it is open (the server asks again before it writes).
  const aboutFair = findFairHits([{ field: 'about', value: text }], { words });
  const save = () => {
    const fd = new FormData();
    fd.append('field', 'microsite_about');
    fd.append('microsite_about', text.trim());
    fd.set(DRAWN_FOR_SHOP, vendorId);
    setError(null);
    start(async () => {
      const res = await applyVendorPageDraft(null, fd).catch(notThrough);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success('About saved.');
      onSaved(); // the action revalidated /vendor-dashboard/shop — its answer carries the new face
    });
  };
  return (
    <div className="space-y-2" data-shop-about-editor="">
      <TypedRow
        boxed
        long
        counts
        name="About"
        value={text}
        maxLength={MICROSITE_ABOUT_MAX}
        placeholder="Two or three sentences on who you are and the clients you work with."
        onType={setText}
        onKeep={(t) => setText(t)}
        data="shop-about"
      />
      <FairNote hits={aboutFair} field="about" />
      {error ? (
        <p role="alert" className="text-sn-base text-[rgb(var(--color-warn))]">
          {error}
        </p>
      ) : null}
      <ActionButton tone="brand" main icon={<Save aria-hidden strokeWidth={2} />} label="Save" onClick={save} disabled={text.trim() === initial.trim() || aboutFair.length > 0} busy={pending ? 'Saving…' : null} />
    </div>
  );
}

