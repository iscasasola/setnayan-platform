'use client';

/**
 * 👟 THE SHOE MAKER, OPENED FROM A CLIENT'S CHAT WITH THE SHOP (owner, 21 Dec 2026: *"make ring maker and other makers
 * live"*; specs SHOE_MAKER_PLAN_2026-12-12 S3). The Cake and Gown Makers' doors, for shoes: the client's ＋ › "Design
 * shoes" tile (`shoe-plus.tsx`) and the shop's invite card ("Design your shoes with us").
 *
 * It reads the shop through `shoeAction({ op: 'open' })` — the shop's name and logo, the client's Mood Board colours,
 * what the shop makes (its lists, never its prices) and its house rules. Send goes through `shoeAction({ op: 'send' })`,
 * which checks the design again against the shop's library and posts it as one message (S4).
 * While that read is out a still frame holds the place; a refused read is "Couldn't open the Shoe Maker" with Try again,
 * never an empty maker.
 */
import { useCallback, useEffect, useState } from 'react';
import { MessageCircle, RotateCw } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { RiseScreen } from '@/app/_components/rise/rise-screen';
import { ErrorState } from '@/app/_components/states/error-state';
import { useToast } from '@/app/_components/toast/toast-provider';
import { Sk } from '@/components/skeletons';
import { sanitizeShoeConfig, type ShoeConfig } from '@/lib/shoe-config';
import { MakerDraftLine, useMakerDraft } from '@/app/_components/maker-design-draft';
import { ShoeDesigner } from './shoe-designer';
import { shoeAction } from './shoe-call';
import type { ShoeOpenRead } from './shoe-actions';

/** A kept draft, through the server's own check (the designer then fits it to the shop's library), or null. */
function shoeDraftOf(raw: unknown): ShoeConfig | null {
  const checked = sanitizeShoeConfig(raw);
  return checked.ok ? checked.config : null;
}

type ReadState = { s: 'loading' } | { s: 'failed'; message: string } | { s: 'ok'; data: ShoeOpenRead };

export function ShoeChatMaker({
  threadId,
  shopName: knownShop = null,
  start = null,
  onClose,
  onSent,
  seed,
}: {
  threadId: string;
  /** The shop's name when the door already knows it. */
  shopName?: string | null;
  /** Start from this design instead of a fresh pair. */
  start?: ShoeConfig | null;
  onClose: () => void;
  /** After the design is posted — the chat refreshes its messages. */
  onSent?: () => void;
  /** Labs only: the shop's read without a call ('failed' draws the refusal, 'loading' holds the still frame). */
  seed?: ShoeOpenRead | 'failed' | 'loading';
}) {
  const toast = useToast();
  const [read, setRead] = useState<ReadState>(seed === 'failed' ? { s: 'failed', message: 'We couldn’t read the shop just now.' } : seed && seed !== 'loading' ? { s: 'ok', data: seed } : { s: 'loading' });
  const load = useCallback(() => {
    setRead({ s: 'loading' });
    void shoeAction({ op: 'open', threadId })
      .then((r) => setRead(r.ok && r.op === 'open' ? { s: 'ok', data: r } : { s: 'failed', message: r.ok ? 'Couldn’t open the Shoe Maker. Try again.' : r.message }))
      .catch(() => setRead({ s: 'failed', message: 'Couldn’t open the Shoe Maker. Try again.' }));
  }, [threadId]);
  useEffect(() => {
    if (!seed) load();
  }, [load, seed]);
  // 📝 The design in progress is kept on this device until Send (lib/maker-design-draft.ts); labs keep nothing.
  const draft = useMakerDraft<ShoeConfig>({ maker: 'shoe', threadId, start, off: seed != null });
  const restored = read.s === 'ok' ? draft.restore((raw) => shoeDraftOf(raw)) : null;

  if (read.s === 'ok') {
    return (
      <>
        <MakerDraftLine show={draft.showLine && restored != null} onStartFresh={draft.startFresh} />
        <ShoeDesigner
          round={draft.round}
          onDraft={draft.keep}
          shopName={read.data.shopName}
          logoUrl={read.data.logoUrl}
          floorLogo={read.data.floorLogo !== false}
          moodColours={read.data.mood}
          offer={read.data.offer}
          houseRules={read.data.houseRules}
          keptFeet={read.data.keptFeet}
          gown={read.data.gown}
          onForgetFeet={async () => {
            const r = await shoeAction({ op: 'forget' });
            if (r.ok) toast.success('Your kept feet are forgotten');
            return r.ok;
          }}
          start={restored ?? start}
          onClose={onClose}
          send={async (config, { feet, keep }) => {
            const r = await shoeAction({ op: 'send', threadId, config, feet, keep });
            if (!r.ok) return { ok: false, message: r.message };
            // The design went across; only keeping the feet on their record failed. Said, never hidden.
            if (r.op === 'send' && r.keepFailed) toast.error('Sent. Your feet weren’t kept on your record; tick Keep again next time.');
            draft.clear();
            onSent?.();
            return { ok: true };
          }}
        />
      </>
    );
  }
  const shopName = knownShop;
  return (
    <RiseScreen title="Shoe Maker" line={shopName ?? undefined} kind="zoom" fill onClose={onClose} data="shoe-maker">
      {read.s === 'loading' ? (
        <div className="grid gap-3 p-4" aria-busy="true" data-shoe-maker-ghost="">
          <Sk className="h-[40vh] w-full" />
          <p className="text-sn-sm text-ink/70">For · Shape · Look · Size · Notes</p>
          <Sk className="h-11 w-full" />
        </div>
      ) : (
        <div data-shoe-maker-failed="">
          <ErrorState
            title="Couldn’t open the Shoe Maker"
            broke={read.message}
            survived={`Your chat with ${shopName ?? 'the shop'} and every design you sent are still there.`}
            todo="Try again in a moment."
            actions={
              <>
                <ActionButton tone="brand" main icon={RotateCw} label="Try again" onClick={load} />
                <ActionButton tone="neutral" icon={MessageCircle} label="Back to the chat" onClick={onClose} />
              </>
            }
          />
        </div>
      )}
    </RiseScreen>
  );
}
