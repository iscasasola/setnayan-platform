import { PapicStayForm } from './papic-stay-form';
import { eventEntitlementClient } from '@/lib/event-entitlement-client.server';
import { ScanFace } from 'lucide-react';

import { SubmitButton } from '@/app/_components/submit-button';
import { SettingRow } from './setting-row';
import { InfoTip } from '@/app/_components/info-tip';
import { SWITCH_BUTTON, SwitchTrack } from '@/app/_components/switch-track';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { resolveFaceTagging } from '@/lib/face-tagging-gate';
import { faceSelfiesLeft } from '@/lib/face-selfie-erase';
import { SELFIES_LEFT_LINE, SELFIES_UNREAD_LINE } from './selfies-left';
import { setCoupleFaceTaggingDeclined } from '../face-tagging-actions';
import type { PapicCardSeat } from '@/lib/papic-home-href';

/**
 * "Finding people in photos" — the couple's own say over face tagging.
 *
 * ── WHY THIS CARD EXISTS ────────────────────────────────────────────────────
 * Face tagging was optional at every level except the one that matters most.
 * The guest chooses (the enrolment block is skippable and stores nothing
 * without two ticks). An admin chooses, per event. The couple — whose wedding
 * it is, and whose guests they are — had no lever at all.
 *
 * ── IT ONLY EVER SAYS NO ────────────────────────────────────────────────────
 * The card renders nothing when face tagging is not available for this event,
 * because "turn it on" is not a thing a couple can do. Offering a control that
 * silently cannot enable anything is the empty-promise shape this project keeps
 * getting caught by; an absent card is the honest version.
 *
 * ⚠ `variant="row"` IS THE SAME CONTROL BEHIND A DIFFERENT DOOR. The approved
 * control-centre drawing files this under "Set once, change any time" as a row
 * showing its current answer, with the full explanation and the switch in the
 * sheet behind it. The form is passed through untouched — a redraw here would
 * be a second copy of a control, which is the thing this codebase pays for.
 *
 * 🔑 AND THE ABSENCE LOGIC STAYS INSIDE THIS COMPONENT, deliberately. If the
 * page decided whether to draw the row, a row would exist for events where the
 * control renders nothing — a gate with no handle, in a new costume.
 */
export async function FaceTaggingChoice({
  eventId,
  variant = 'card',
  returnTo = null,
  subLine = null,
}: {
  eventId: string;
  variant?: 'card' | 'row';
  /**
   * 📷 Inside the Papic card (owner 2026-10-24, the approved sketch): the EVENT switch on its row — "Face tagging",
   * its ⓘ, and the sub-line "On/Off · <subLine>" (each guest's own answer is on their guest card).
   */
  subLine?: string | null;
  /** 🖼 The Papic card's seat ('memories' since 2026-11-08) when drawn inside it — the save lands back there (`return_to`). */
  returnTo?: PapicCardSeat | null;
}) {
  // The caller's own client checks the row is theirs to read (RLS)…
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('events')
    .select('event_id, face_tagging_declined_by_couple')
    .eq('event_id', eventId)
    .maybeSingle();
  if (error) console.error('[supabase-error] app/dashboard/[eventId]/studio/papic/_components/face-tagging-choice.tsx · from:events.select', error);

  // 🔑 A REFUSED READ IS NOT "NOT AVAILABLE". Returning null here removed the
  // couple's only switch for face tagging on an event where it may be ON — the
  // same absence as "nothing to decline". Say we could not check (S41b).
  if (error) {
    const unreadable = (
      <>We couldn&rsquo;t check this setting just now. Refresh the page to see it and change it.</>
    );
    if (variant === 'row') {
      return (
        <SettingRow
          icon={<ScanFace aria-hidden className="h-4 w-4" strokeWidth={1.75} />}
          label="Finding people in photos"
          value="Couldn't load"
          sheetTitle="Finding people in photos"
        >
          <p className="mb-4 text-sm text-ink/70">{unreadable}</p>
        </SettingRow>
      );
    }
    return (
      <section className="border-t border-ink/10 space-y-1 py-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <ScanFace aria-hidden className="h-5 w-5 text-ink/70" strokeWidth={1.75} />
          Finding people in photos
        </h2>
        <p className="max-w-prose text-sm text-terracotta-700">{unreadable}</p>
      </section>
    );
  }
  if (!data) return null;

  // …and the ONE gate answers what runs (lib/face-tagging-gate.ts). ⚖ Owner
  // 2026-09-30 ("automatic"): face tagging is ON by itself wherever the event's
  // Papic is active — no admin step — so this card now shows on every such
  // event, not only where an admin once chose mode_a. Christening/debut stay
  // off until an admin turns them on; with nothing running there is nothing to
  // switch off, and the card is absent.
  const tagging = await resolveFaceTagging(await eventEntitlementClient(eventId), eventId);
  if (!tagging.available) return null;

  // The couple's own answer, read through THEIR client (RLS) — the same value
  // the gate read, so the button can never say the opposite of what runs.
  const declined = (data as { face_tagging_declined_by_couple?: boolean | null }).face_tagging_declined_by_couple === true;

  // ⚖ DPO ruling 2026-10-23: face tagging is OFF by default — the couple opts
  // in. `declined` defaults to TRUE (migration 20271284831032), so "Off" is the
  // answer nobody chose and "Turn it on" is the opt-in.
  const explanation = declined ? (
    <>
      Off for your event — face tagging stays off unless you turn it on.
      Guests get their photos when someone scans their QR or tags them, and
      nobody&rsquo;s face is measured. If you turn it on, each guest still
      chooses for themselves.
    </>
  ) : (
    <>
      On for your event, because you turned it on. Guests who say &ldquo;Yes,
      tag me&rdquo; take one selfie on the day and get their photos found for
      them. It is always their choice — nothing is stored unless they agree.
      Turning it off erases every guest&rsquo;s selfie; photos already tagged
      stay tagged.
    </>
  );

  // "Off" erases every selfie; while some are left the card says so, and it never says "done" on a count it could not read.
  // Counted by the server's own client, after the read above showed the event is theirs to see: a coordinator sees this card
  // but may read no selfie row, and their own count would say "none" while some are left. Only the number leaves here.
  const left = declined ? await faceSelfiesLeft(createAdminClient(), eventId) : 0;
  const erasing = left === 0 ? null : (
    <p role="status" className="max-w-prose text-xs text-ink/70" data-selfies-left="">
      {left === null ? SELFIES_UNREAD_LINE : SELFIES_LEFT_LINE}
    </p>
  );

  const control = (
    <PapicStayForm door="setCoupleFaceTaggingDeclined" action={setCoupleFaceTaggingDeclined}>
      <input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="declined" value={declined ? '0' : '1'} />
      {returnTo ? <input type="hidden" name="return_to" value={returnTo} /> : null}
      <SubmitButton
        pendingLabel="Saving…"
        className="rounded-lg bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink/70 hover:bg-ink/10"
      >
        {variant === 'row' ? (declined ? 'Turn on' : 'Turn off') : declined ? 'Turn it on for my event' : 'Turn it off for my event'}
      </SubmitButton>
    </PapicStayForm>
  );

  if (subLine) {
    return (
      <div className="flex items-center gap-3 py-3" data-papic-setting="face-tagging">
        <span className="min-w-0 flex-1">
          <InfoTip label="Face tagging" labelClassName="text-[15px] font-semibold text-ink" align="start">
            {explanation}
          </InfoTip>
          <span className="block text-[12.5px] text-ink/70">
            {declined ? 'Off' : 'On'} · {subLine}
          </span>
          {erasing}
        </span>
        <PapicStayForm door="setCoupleFaceTaggingDeclined" action={setCoupleFaceTaggingDeclined} className="shrink-0">
          <input type="hidden" name="event_id" value={eventId} />
          <input type="hidden" name="declined" value={declined ? '0' : '1'} />
          {returnTo ? <input type="hidden" name="return_to" value={returnTo} /> : null}
          <button type="submit" role="switch" aria-checked={!declined} aria-label="Face tagging" className={SWITCH_BUTTON}>
            <SwitchTrack on={!declined} />
          </button>
        </PapicStayForm>
      </div>
    );
  }

  if (variant === 'row') {
    return (
      /*
        ⚖ THE SWITCH IS ON THE ROW (owner 2026-09-22: *"set the toggles here if
        it only needs toggle switches"*). This sheet held exactly one control,
        so opening it was two taps to do what one could — and the row already
        showed the answer.

        🔑 THE ROW IS STILL A DOOR, and that is not a hedge. The sheet holds the
        EXPLANATION — that guests choose this for themselves, that nothing is
        stored unless they agree, and what turning it off does to them. A switch
        about somebody else's face with no way to read what it means is a worse
        control than a sheet, so the switch is ADDED to the row and the door is
        kept.
      */
      <SettingRow
        icon={<ScanFace aria-hidden className="h-4 w-4" strokeWidth={1.75} />}
        label="Face tagging"
        value={declined ? 'Off' : 'On'}
        sheetTitle="Face tagging"
        switchControl={control}
      >
        <p className="mb-4 text-sm text-ink/70">{explanation}</p>
        {erasing}
      </SettingRow>
    );
  }

  return (
    <section className="border-t border-ink/10 space-y-3 py-5 sm:p-6">
      <div className="space-y-1">
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <ScanFace aria-hidden className="h-5 w-5 text-ink/70" strokeWidth={1.75} />
          Finding people in photos
        </h2>
        <p className="max-w-prose text-sm text-ink/70">{explanation}</p>
        {erasing}
      </div>

      {control}
    </section>
  );
}
