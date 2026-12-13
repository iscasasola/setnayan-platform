'use client';

import { useState } from 'react';
import { Check, Share } from 'lucide-react';
import { ActionButton } from '@/components/action-button';

/**
 * 📤 REFER'S ONE SHARE BUTTON (Phase 8 · Host 1, board `layout-qr-share-card.html`, "Refer: the link-only variant: code
 * box, link row, one Share button. No plate."). The phone's own share sheet; where there is none, the link is copied
 * and the button says so. A press always ends in something the person can see: shared, copied, or a plain reason.
 * 🔒 app/dashboard/[eventId]/refer/refer-is-the-link-only-card.test.ts
 */
export function ShareReferral({ url, title }: { url: string; title: string }) {
  const [said, setSaid] = useState<'copied' | 'failed' | null>(null);

  async function onShare() {
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    if (nav?.share) {
      try {
        await nav.share({ title, url });
        return;
      } catch (e) {
        // Closing the share sheet is the person's answer, not a failure.
        if (e instanceof DOMException && e.name === 'AbortError') return;
      }
    }
    try {
      if (!nav?.clipboard?.writeText) throw new Error('no clipboard');
      await nav.clipboard.writeText(url);
      setSaid('copied');
      setTimeout(() => setSaid(null), 1600);
    } catch {
      setSaid('failed');
    }
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <ActionButton
        tone="brand"
        main
        icon={said === 'copied' ? <Check aria-hidden strokeWidth={1.9} /> : <Share aria-hidden strokeWidth={1.9} />}
        label={said === 'copied' ? 'Link copied' : 'Share'}
        onClick={onShare}
        data-refer-share=""
      />
      {said === 'failed' ? (
        <p role="status" className="text-sn-12 text-ink/70">
          Couldn&rsquo;t copy the link on this device. Hold the link above to copy it.
        </p>
      ) : null}
    </div>
  );
}
