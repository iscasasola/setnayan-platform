import { PartClosed } from '@/app/dashboard/[eventId]/_components/part-closed';
import { toolIsClosed } from '@/lib/part-closed.server';
import { CalendarClock, Gem, Plus } from 'lucide-react';
import { gateCountdownVideo } from './gate';
import { PageMasthead } from '@/app/_components/page-masthead';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import { ActionButton } from '@/components/action-button';
import { readCountdownVideoPage } from '@/lib/countdown-video.server';
import { readCountdownLibrary, readCountdownUploadSeat } from '@/lib/countdown-video-upload.server';
import { getIapGate } from '@/lib/request-platform';
import { IapPapicSheet } from '@/app/_components/iap/iap-papic-sheet';
import { PLAN_NAME, planScreenHref } from '@/lib/plan-buy-doors';
import { formatPhp } from '@/lib/php';
import { formatLongDate } from '@/lib/format-date';
import { formatCount } from '@/lib/format-number';
import { routes } from '@/lib/routes';
import { COUNTDOWN_PHOTOS_ASKED, COUNTDOWN_SECONDS } from '@/lib/countdown-video';
import { CountdownMaker } from './_components/countdown-maker';
import { CountdownStill } from './_components/countdown-still';
import { BuyDoor } from '@/app/dashboard/[eventId]/_components/closed-controls';

export const metadata = { title: 'Countdown Video · Memories' };
export const dynamic = 'force-dynamic';

const MINUTES = COUNTDOWN_SECONDS / 60;

/**
 * /dashboard/[eventId]/memories/countdown — ⏳ THE EVENT ULTRA COUNTDOWN VIDEO (owner, planning session 7 Dec 2026, every
 * rule final; DECISION_LOG row drafted in this PR's body for the controller).
 *
 * A 5-minute photo countdown the venue screen plays before the couple's entrance: 60 of their photos as white instant
 * prints on the event's colour, a big Fraunces clock, the last ten seconds as one huge numeral, then their names.
 *
 *   · WHO — Event Ultra events only, through the shipped gate (`eventUltraActive`). Anyone else sees the 🔒 lock:
 *     Problem → Solution → a still of their own photos → the price from the catalogue → one button to Event Ultra.
 *   · WHEN — it opens one calendar month before the event date (Manila) and follows the date if it moves; before then
 *     the page says the day it opens (`countdownVideoWindow`, lib/countdown-video-window.ts).
 *   · THE PAGE READS ONCE (`readCountdownVideoPage`, one `Promise.all`), and a refused read says so — never an empty
 *     grid the couple could then save over.
 *
 * Its door is the Countdown button of Memories' keepsake row (`countdownVideoHref`). Making the MP4, sending it to the
 * lights-and-sounds supplier, and deleting it after the event day arrive in the next PR.
 */
export default async function CountdownVideoPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  // 🚪 Sign-in and host are decided by `./layout.tsx` before `./loading.tsx` streams (`./gate.ts`); this is the same answer.
  const { user } = await gateCountdownVideo(eventId);
  if (await toolIsClosed(eventId, 'photos')) return <PartClosed part="photos" />;

  // One batch: the page's read, this host's camera + what it can still spend (new photos cost Papic credits, owner
  // 8 Dec 2026), the library photos a new pick is checked against (one the couple already has is free), and which Get
  // more credits door this surface offers.
  const [read, upload, library, iap] = await Promise.all([
    readCountdownVideoPage(eventId),
    readCountdownUploadSeat(eventId, user.id),
    readCountdownLibrary(eventId),
    getIapGate(),
  ]);
  // The ONE Get more credits, as Memories offers it: Apple's sheet in the app, Event services on the web, none in an
  // app build without Apple's shop (no web checkout there).
  const buy = iap.iap ? (
    <BuyDoor instead={<p className="text-sn-sm text-ink/70">The hosts can add more credits.</p>}><IapPapicSheet eventId={eventId} left={upload.pot} label="Get more credits" /></BuyDoor>
  ) : iap.storeShell ? null : (
    <BuyDoor instead={<p className="text-sn-sm text-ink/70">The hosts can add more credits.</p>}><ActionButton tone="brand" icon={<Plus aria-hidden strokeWidth={1.9} />} label="Get more credits" href={routes.dashboard.eventServices(eventId, 'photos')} /></BuyDoor>
  );

  return (
    <div className="sn-col space-y-6 py-8" data-countdown-page={read.kind === 'ultra' ? read.window.state : read.kind}>
      <PageMasthead title="Countdown Video" />
      {read.kind === 'read-failed' ? (
        <ReadRefusedNotice what={read.what} />
      ) : read.kind === 'locked' ? (
        <div role="note" className="sn-frame flex flex-col gap-3 p-4" data-countdown-lock="">
          <p className="flex items-center gap-1.5 text-sn-lg font-semibold text-ink">
            <span aria-hidden>🔒</span>
            The countdown video comes with {PLAN_NAME.ultra}
          </p>
          <p className="text-sn-md text-ink/70">
            <b className="font-semibold text-ink/80">Problem · </b>
            Before your entrance, the venue screen sits still while everyone waits.
          </p>
          <p className="text-sn-md text-ink/70">
            <b className="font-semibold text-ink/80">Solution · </b>
            {formatCount(MINUTES)} minutes of your photos on that screen: {formatCount(COUNTDOWN_PHOTOS_ASKED)} prints, a clock, your names.
          </p>
          <p className="text-sn-md text-ink/70">Made on your laptop, ready for your lights and sounds supplier.</p>
          <CountdownStill
            shape="16:9"
            photoUrls={read.previewUrls}
            ground={read.look.ground}
            caption={null}
            names={read.look.names}
            at={30}
          />
          <p className="text-sn-md text-ink/80" data-countdown-lock-price="">
            {PLAN_NAME.ultra} ·{' '}
            {read.ultraPricePhp !== null
              ? formatPhp(read.ultraPricePhp)
              : read.priceRead
                ? 'not on sale right now'
                : 'Couldn’t read the price'}
          </p>
          <div>
            <BuyDoor instead={<p className="text-sn-sm text-ink/70">The hosts can choose a plan for this event.</p>}>
              <ActionButton tone="brand" icon={<Gem aria-hidden />} label={`Get ${PLAN_NAME.ultra}`} href={planScreenHref(eventId, 'ultra')} data-countdown-get-ultra="" />
            </BuyDoor>
          </div>
        </div>
      ) : read.window.state === 'no-date' ? (
        <div className="sn-frame flex flex-col gap-3 p-4" data-countdown-no-date="">
          <p className="text-sn-lg font-semibold text-ink">Set your event day first</p>
          <p className="text-sn-md text-ink/70">
            The countdown video opens one month before your date. Your event has no set day yet.
          </p>
          <div>
            <ActionButton tone="brand" icon={<CalendarClock aria-hidden />} label="Set your date" href={routes.dashboard.details(eventId)} />
          </div>
        </div>
      ) : read.window.state === 'not-yet' ? (
        <div className="sn-frame flex flex-col gap-3 p-4" data-countdown-not-yet="">
          <p className="text-sn-lg font-semibold text-ink">Opens on {formatLongDate(read.window.opensOn)}</p>
          <p className="text-sn-md text-ink/70">
            One month before your date. If your date moves, this moves with it.
          </p>
          <p className="text-sn-md text-ink/70">Here is how it will look with your photos.</p>
          <CountdownStill
            shape={read.setup.shape}
            photoUrls={read.setup.photos.map((p) => read.photoUrls[p.ref]).filter((u): u is string => typeof u === 'string')}
            ground={read.look.ground}
            caption={read.setup.caption}
            names={read.look.names}
            at={30}
          />
        </div>
      ) : read.window.state === 'ended' ? (
        <div className="sn-frame flex flex-col gap-2 p-4" data-countdown-ended="">
          <p className="text-sn-lg font-semibold text-ink">Your event day has passed</p>
          <p className="text-sn-md text-ink/70">
            The countdown video was for {formatLongDate(read.window.lastDay)}.
            {read.file.kind === 'none' ? '' : ' Its file is removed after the day, as planned.'} Your photos stay in Memories.
          </p>
        </div>
      ) : (
        <CountdownMaker
          eventId={eventId}
          initial={read.setup}
          photoUrls={read.photoUrls}
          galleryRead={read.galleryRead}
          ground={read.look.ground}
          names={read.look.names}
          file={read.file}
          suppliers={read.suppliers}
          lastDay={read.window.lastDay}
          upload={upload}
          library={library}
          buy={buy}
          storeShell={iap.storeShell}
        />
      )}
    </div>
  );
}
