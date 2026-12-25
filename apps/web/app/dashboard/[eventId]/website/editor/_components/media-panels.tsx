'use client';

import { LAUNCH_PHASE_CHOICES, launchPhaseLabel, type LaunchPhaseKey } from './launch-phase-choices';
import { useFormStatus } from 'react-dom';
import { useRef, useState } from 'react';
import { useMaker } from '../../../launch/_components/maker-context';
import { parseTicketUrl, TICKET_URL_ERROR_TEXT, TICKET_URL_MAX } from '@/lib/ticket-url';
import { HubDraftField, HubSavesImmediately } from '../../_components/hub-draft-field';
import { FileUpload } from '@/app/_components/file-upload';
/* 🎵 Our music's Song row and list — a lazy door, warmed with the Maker's other pieces (`scene-styles-lazy.tsx`). */
import { MusicButtonRow, OurMusicSong } from './scene-styles-lazy';
import { PickMenu } from './pick-menu';
import { isHubMusicRef, type HubMusicChoice } from '@/lib/hub-music-ref';
import type { HubMusicButton } from '@/lib/hub-music-button';
import type { hubDraftAction } from '../../hub-draft-actions';
import {
  SPATIAL_THEMES,
  type RsvpBackdropConfig,
  type SpatialIntensity,
  type SpatialThemeKey,
} from '@/lib/spatial-backdrop';
import { SafeForm } from '@/app/dashboard/[eventId]/_components/safe-form';

/**
 * Media + choice panels for the unified editor (PR-6) — the WYSIWYG push.
 *
 * Owner 2026-07-25: *"they should not need to jump to multiple pages to edit a
 * single website … like any WYSIWYG website editor but focused on their event."*
 * These panels bring the picture-and-sound settings INTO the rail, beside the
 * live preview, instead of sending the couple to a separate page each time.
 *
 * Every panel is a plain `<form action={serverAction}>` posting to the SAME
 * action its old sub-page used — the single write layer is untouched — plus the
 * hidden `return_to` that brings the couple back to the editor with the row open
 * (lib/editor-return.ts). `<FileUpload>` is the shared uploader those pages
 * already used, with identical bucket / prefix / MIME / size settings, so the R2
 * path and validation behaviour are unchanged.
 */

const IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const AUDIO_TYPES = ['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/wav'];
/** Look › Edit › Music's upload row — the approved drawing v17's words. */
export const MAKER_UPLOAD_SONG_LABEL = 'Upload your own song ◆';
export const MAKER_UPLOAD_SONG_HINT = 'MP3 or M4A from your phone or computer';

function ReturnTo({ eventId, rowKey }: { eventId: string; rowKey: string }) {
  return (
    <input
      type="hidden"
      name="return_to"
      value={`/dashboard/${eventId}/website/editor?open=${rowKey}`}
    />
  );
}

function SaveButton({ label = 'Save' }: { label?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="ab ab-brand mt-2"
    >
      {pending ? 'Saving…' : label}
    </button>
  );
}

const PANEL = 'border-t border-dashed border-ink/10 bg-cream/40 p-3';


/** Hero photo — the picture at the top of the page. */
export function HeroPhotoPanel({
  action,
  eventId,
  currentRef,
  displayUrls,
}: {
  action: (formData: FormData) => void | Promise<void>;
  eventId: string;
  currentRef: string | null;
  displayUrls?: Record<string, string>;
}) {
  return (
    <SafeForm action={action} className={PANEL}>
      {/* Into the draft — `uploadHeroPhoto`'s own door (Maker Phase 6). */}
      <HubDraftField />
      <input type="hidden" name="event_id" value={eventId} />
      <ReturnTo eventId={eventId} rowKey="hero" />
      <FileUpload
        bucket="media"
        pathPrefix={`events/${eventId}/landing-page-hero`}
        name="hero_image_url"
        unsavedHint="press Save below"
        multiple={false}
        maxSizeMB={10}
        acceptedTypes={IMAGE_TYPES}
        currentValue={currentRef}
        initialDisplayUrls={displayUrls}
        label="Hero photo"
        help="Shown at the top of your page. JPG, PNG or WebP up to 10 MB."
      />
      <SaveButton />
    </SafeForm>
  );
}

/** Photos you add — the host's own uploaded shots (Website Pro). */
export function GalleryPanel({
  action,
  eventId,
  currentRefs,
  displayUrls,
  maxFiles,
}: {
  action: (formData: FormData) => void | Promise<void>;
  eventId: string;
  currentRefs: string[];
  displayUrls?: Record<string, string>;
  maxFiles: number;
}) {
  return (
    <SafeForm action={action} className={PANEL}>
      {/* Into the draft (`updateOurPhotos`' door, owner 2026-09-29) — tried by
          every couple; Apply puts the photos live, with Event Pro. */}
      <HubDraftField />
      <ReturnTo eventId={eventId} rowKey="gallery" />
      <FileUpload
        bucket="media"
        pathPrefix={`events/${eventId}/our-photos`}
        name="photos"
        unsavedHint="press Save below"
        multiple
        maxFiles={maxFiles}
        maxSizeMB={10}
        acceptedTypes={IMAGE_TYPES}
        currentValue={currentRefs}
        initialDisplayUrls={displayUrls}
        label="Photos you add"
        help={`Photos you upload yourself — up to ${maxFiles}.`}
      />
      <SaveButton />
    </SafeForm>
  );
}

/**
 * Background music (Website Pro) and the hero video, which share one action.
 *
 * 🎵🎬 TWO PARTS, TWO PLACES (owner 2026-10-08, the Look restudy — *"i see a hero
 * video on music. this should be for the background"*): `part="music"` is Look ›
 * Music (the song and its on/off, nothing else) and `part="video"` is Look ›
 * Background (the hero video). Each is its own form posting only its own field —
 * `updateSiteChrome` writes a column only when the form carried its field (the
 * omit-when-untouched hardening from PR #3642), so neither can clear the other.
 *
 * 🚫 NO SAVE BUTTON, ANYWHERE (owner 2026-10-08, *"and no save button"*; round 3
 * did it for the new Maker's Studio, this is the rest): the form posts itself —
 * into the SAME draft door (`HubDraftField`) — the moment an upload lands or the
 * switch flips; ✓ Apply publishes it.
 */
export function SiteChromePanel({
  action,
  eventId,
  part,
  musicRef,
  musicEnabled,
  musicDisplay,
  videoRef,
  videoDisplay,
  ourMusic,
  musicButton,
  draftAction,
}: {
  action: (formData: FormData) => void | Promise<void>;
  eventId: string;
  part: 'music' | 'video';
  musicRef: string | null;
  musicEnabled: boolean;
  musicDisplay?: Record<string, string>;
  videoRef: string | null;
  videoDisplay?: Record<string, string>;
  /** 🎵 "Our music" — the published tracks, or `null` when they could not be read. Music part only. */
  ourMusic?: readonly HubMusicChoice[] | null;
  /** 🎵 The guest's music button design, the draft over live. Given → the Music part draws the "Music button" row. */
  musicButton?: HubMusicButton;
  /** The draft door for that row — the dev lab hands its own stand-in. */
  draftAction?: typeof hubDraftAction;
}) {
  const studio = useMaker()?.stagesStudio === true;
  const formRef = useRef<HTMLFormElement>(null);
  /* 🎵 SOURCE ▾ — Our music · Upload your own (owner 2026-10-08, verbatim: *"Pick a music from our listing or upload
     your own"* — the second source was first drawn as "Your music"). Which one a song
     came from is read off the song itself (`isHubMusicRef`); with no song yet
     it opens on Our music once there is any. Picking a source only changes
     what is drawn — it writes nothing. */
  const songIsOurs = isHubMusicRef(musicRef);
  const [source, setSource] = useState<'ours' | 'yours'>(
    songIsOurs || (!musicRef && (ourMusic?.length ?? 0) > 0) ? 'ours' : 'yours',
  );
  const [pickedTrack, setPickedTrack] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState(false);
  const switchRef = useRef<HTMLInputElement>(null);
  const ourTrack = pickedTrack ?? ourMusic?.find((c) => c.ref === musicRef)?.trackId ?? null;
  /* After React has written the new value into the upload's hidden field. */
  const draftNow = () => void window.requestAnimationFrame(() => formRef.current?.requestSubmit());
  const hint = 'it is added to your draft as soon as it uploads';
  return (
    <SafeForm ref={formRef} action={action} className={PANEL} data-site-chrome={part}>
      {/* Into the draft (`updateSiteChrome`'s door, owner 2026-09-29) — the song
          and the video are tried by every couple; Apply puts them live, with Pro. */}
      <HubDraftField />
      <ReturnTo eventId={eventId} rowKey={part === 'music' ? 'music' : 'hero-video'} />
      {part === 'music' ? (
        <>
          <div className="flex min-h-11 items-center justify-between gap-3" data-music-source={source}>
            <p className="shrink-0 text-[12px] font-semibold text-ink/80">Source</p>
            <PickMenu
              label="Music source"
              value={source}
              dataAttr="data-music-source-pick"
              options={[
                { key: 'ours', label: 'Our music', hint: 'Setnayan’s own songs, by mood · free to use' },
                /* 🎵 "Upload your own song ◆" (owner 20 Nov 2026, DECISION_LOG "MAKER: … UPLOAD YOUR OWN SONG IS ◆" (2)): part of
                   the full Event Hub — tried by anyone, asked at ✓ Apply. The same upload, never a second store. */
                { key: 'yours', label: MAKER_UPLOAD_SONG_LABEL, hint: MAKER_UPLOAD_SONG_HINT },
              ]}
              onPick={(k) => setSource(k === 'ours' ? 'ours' : 'yours')}
            />
          </div>
          {source === 'ours' ? (
            <>
              {/* The form names a TRACK; the server looks its file up. With no
                  pick to post, `bg_music_keep` lets the switch below be saved
                  without touching the song in place. */}
              {ourTrack ? (
                <input type="hidden" name="bg_music_track" value={ourTrack} />
              ) : musicRef ? (
                <input type="hidden" name="bg_music_keep" value="1" />
              ) : null}
              <OurMusicSong
                choices={ourMusic ?? null}
                currentRef={songIsOurs ? musicRef : null}
                onPick={(trackId) => {
                  // A first song is picked to be heard: the switch goes on with it.
                  if (!musicRef && switchRef.current) switchRef.current.checked = true;
                  setPickedTrack(trackId);
                  draftNow();
                }}
              />
            </>
          ) : (
            <>
              {songIsOurs && !uploaded ? <input type="hidden" name="bg_music_keep" value="1" /> : null}
              <FileUpload
                bucket="media"
                pathPrefix={`events/${eventId}/site-music`}
                name="bg_music_url"
                unsavedHint={hint}
                onChange={(value) => {
                  setUploaded(Boolean(value));
                  draftNow();
                }}
                multiple={false}
                maxSizeMB={20}
                acceptedTypes={AUDIO_TYPES}
                audioGuard
                currentValue={songIsOurs ? null : musicRef}
                initialDisplayUrls={musicDisplay}
                label="Background music"
                help="Plays only when a guest taps the speaker — never on its own."
              />
            </>
          )}
          {/* 🔀 The Studio draws it as a switch (owner 2026-10-08) — the SAME `bg_music_enabled` checkbox, its
              look in the Studio's server-drawn CSS (`studioFullScreenCss`), so the Maker's first load carries no styles for it. */}
          <label className="mt-2 flex items-center gap-2 text-xs text-ink/70" data-music-switch={studio ? '' : undefined}>
            <input
              ref={switchRef}
              type="checkbox"
              role={studio ? 'switch' : undefined}
              name="bg_music_enabled"
              defaultChecked={musicEnabled}
              onChange={draftNow}
              className="h-3.5 w-3.5 rounded border-ink/30"
            />
            Play music on my Event Hub
          </label>
          {/* 🎵 The button a guest taps, in three designs — its own held draft write, never this form's. */}
          {musicButton ? (
            <MusicButtonRow eventId={eventId} design={musicButton} hasSong={Boolean(musicRef) || pickedTrack !== null || uploaded} draftAction={draftAction} />
          ) : null}
        </>
      ) : (
        <FileUpload
          bucket="media"
          pathPrefix={`events/${eventId}/landing-page-hero-video`}
          name="hero_video_url"
          unsavedHint={hint}
          onChange={draftNow}
          multiple={false}
          maxSizeMB={100}
          acceptedTypes={['video/mp4', 'video/quicktime', 'video/webm']}
          currentValue={videoRef}
          initialDisplayUrls={videoDisplay}
          label="Hero video"
          help="Plays in place of the hero photo when set."
        />
      )}
    </SafeForm>
  );
}

/** Who can view — the visibility choice, inline. */
export function VisibilityPanel({
  action,
  eventId,
  visibility,
  ticketUrl = null,
}: {
  action: (formData: FormData) => void | Promise<void>;
  eventId: string;
  visibility: 'public' | 'unlisted' | 'private';
  /** `events.ticket_url` — the organizer's own ticket page, or null. */
  ticketUrl?: string | null;
}) {
  // Which option is picked RIGHT NOW (before Save) — so "Where to get tickets"
  // appears the moment Public is chosen, in place, not after a round trip.
  const [picked, setPicked] = useState<'public' | 'unlisted' | 'private'>(visibility);
  const [ticketError, setTicketError] = useState<string | null>(null);
  return (
    <SafeForm
      action={action}
      className={PANEL}
      onSubmit={(e) => {
        // The same rule the server and the database hold (lib/ticket-url.ts) —
        // said in words here, before the round trip.
        if (picked !== 'public') return;
        const field = e.currentTarget.elements.namedItem('ticket_url');
        const parsed = parseTicketUrl(field instanceof HTMLInputElement ? field.value : null);
        if (!parsed.ok) {
          e.preventDefault();
          setTicketError(TICKET_URL_ERROR_TEXT[parsed.reason]);
        } else {
          setTicketError(null);
        }
      }}
    >
      <HubSavesImmediately />
      <input type="hidden" name="event_id" value={eventId} />
      <ReturnTo eventId={eventId} rowKey="visibility" />
      <fieldset>
        <legend className="mb-1.5 text-[12px] font-semibold text-ink/75">
          Who can open your Event Hub
        </legend>
        {(
          [
            ['private', 'Private', 'Only your hosts and your guests.'],
            ['unlisted', 'Unlisted', 'Anyone with the link — not listed publicly.'],
            ['public', 'Public', 'Anyone can find and open it.'],
          ] as const
        ).map(([value, label, hint]) => (
          <label
            key={value}
            className="mb-1 flex cursor-pointer items-start gap-2 rounded-lg bg-raised px-2.5 py-2"
          >
            <input
              type="radio"
              name="visibility"
              value={value}
              defaultChecked={visibility === value}
              onChange={() => setPicked(value)}
              className="mt-0.5 h-3.5 w-3.5"
            />
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-ink">{label}</span>
              <span className="block text-[12px] text-ink/75">{hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {picked === 'public' ? (
        <div className="mt-2 space-y-2" data-public-extras="">
          {/* 🌐 Owner 2026-09-29: choosing Public turns on "Accept" (How guests get in).
              Said here, on the switch, so it is never a surprise — and only on
              the switch: a Public event keeps whatever the host chose since. */}
          {visibility !== 'public' ? (
            <p className="text-[12px] text-ink/75" data-public-turns-on-asks="">
              Public turns on &ldquo;Accept&rdquo; — people without a key can ask to join, and
              they wait in Requests until you Accept, Decline or Link them. You can turn it off on your RSVP page.
            </p>
          ) : null}
          {/* 🎟 "Where to get tickets" — the organizer's own ticket page. The
              organizer sells the tickets; Setnayan never does. */}
          <label className="block">
            <span className="block text-[12px] font-semibold text-ink/75">
              Where to get tickets <span className="font-normal text-ink/75">(optional)</span>
            </span>
            <input
              className="mt-1 block min-h-[44px] w-full rounded-lg border border-ink/15 bg-raised px-3 text-base text-ink placeholder:text-ink/35 sm:text-sm"
              type="url"
              name="ticket_url"
              inputMode="url"
              autoComplete="url"
              defaultValue={ticketUrl ?? ''}
              maxLength={TICKET_URL_MAX}
              placeholder="https://"
              aria-invalid={ticketError ? true : undefined}
              aria-describedby={ticketError ? `ticket-error-${eventId}` : undefined}
              onInput={() => setTicketError(null)}
            />
            <span className="mt-1 block text-[12px] text-ink/75">
              Guests get a &ldquo;Get tickets&rdquo; button that opens this link. You sell the tickets — Setnayan
              never does. Leave it blank for no button.
            </span>
          </label>
          {ticketError ? (
            <p id={`ticket-error-${eventId}`} role="alert" className="text-[12px] font-medium text-terracotta-700">
              {ticketError}
            </p>
          ) : null}
        </div>
      ) : null}
      <SaveButton />
    </SafeForm>
  );
}

/** Open browsing — the five-tab master switch, flipped inline (owner 2026-07-25). */
export function OpenBrowsePanel({
  action,
  eventId,
  on,
}: {
  action: (formData: FormData) => void | Promise<void>;
  eventId: string;
  on: boolean;
}) {
  return (
    <SafeForm action={action} className={PANEL}>
      <HubSavesImmediately />
      <input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="open_browse" value={on ? '0' : '1'} />
      <ReturnTo eventId={eventId} rowKey="open-browse" />
      <p className="text-xs text-ink/75">
        {on
          ? 'Guests can browse every page of your Event Hub from day one.'
          : 'Guests currently see only the page for the current moment (invitation, day-of, after).'}
      </p>
      <SaveButton label={on ? 'Turn off open browsing' : 'Turn on open browsing'} />
    </SafeForm>
  );
}


/** The four faces, in the order the site lives through them. Same words the
 *  owner ribbon on the live page used for its preview links (removed 2026-10-15). */




/* 🔴 `launchPhaseLabel()` MOVED OUT — see `launch-phase-choices.ts`. This file
   is `'use client'`, the server editor page called it, and a client export is a
   reference rather than a function in a production build. Not re-exported here:
   a re-export would make the broken import path work again. */

/**
 * "Which version guests see" — Automatic, or pin one phase (DAY-33 · owner
 * 2026-07-02). One radio group: picking a phase is picking manual, and picking
 * Automatic clears the pin, so "activating one deactivates the other" holds by
 * construction. `autoPhase` is what the clock says today, shown on the
 * Automatic option so the couple can see what they would be handing back to.
 */
export function LaunchPhasePanel({
  action,
  eventId,
  pinned,
  autoPhase,
  refused,
}: {
  action: (formData: FormData) => void | Promise<void>;
  eventId: string;
  pinned: LaunchPhaseKey | null;
  autoPhase: LaunchPhaseKey;
  refused: boolean;
}) {
  const option = (checked: boolean) =>
    `flex cursor-pointer gap-2.5 rounded-xl border p-2.5 transition ${
      checked ? 'border-ink/40 bg-ink/[0.03]' : 'border-ink/10 hover:border-ink/25'
    }`;
  return (
    <SafeForm action={action} className={PANEL}>
      <HubSavesImmediately />
      <input type="hidden" name="event_id" value={eventId} />
      <ReturnTo eventId={eventId} rowKey="launch-phase" />
      {refused ? (
        <p role="alert" className="mb-2 rounded-lg bg-terracotta/10 px-2.5 py-1.5 text-xs text-terracotta-700">
          That didn’t save — only the couple can change which version guests see.
        </p>
      ) : null}
      <p className="text-xs text-ink/75">
        {pinned
          ? `Every guest sees the ${launchPhaseLabel(pinned)} version until you switch back to Automatic — the date no longer moves it.`
          : 'Your Event Hub changes by itself as the day gets closer. Pin a version to keep it on one — for example, keep the Invitation up so guests can still RSVP.'}
      </p>
      <fieldset className="mt-2">
        <legend className="sr-only">Which version guests see</legend>
        <div className="grid gap-2">
          <label className={option(pinned === null)}>
            <input
              type="radio"
              name="launch_phase"
              value="auto"
              defaultChecked={pinned === null}
              className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-ink"
            />
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-ink">Automatic</span>
              <span className="mt-0.5 block text-[12px] leading-snug text-ink/75">
                Follows your date. Today that is: {launchPhaseLabel(autoPhase)}.
              </span>
            </span>
          </label>
          {LAUNCH_PHASE_CHOICES.map((c) => (
            <label key={c.key} className={option(pinned === c.key)}>
              <input
                type="radio"
                name="launch_phase"
                value={c.key}
                defaultChecked={pinned === c.key}
                className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-ink"
              />
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-ink">Always show: {c.label}</span>
                <span className="mt-0.5 block text-[12px] leading-snug text-ink/75">{c.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <SaveButton />
    </SafeForm>
  );
}

const INTENSITY_COPY: Record<SpatialIntensity, string> = {
  subtle: 'Barely there — a hint of depth behind the words.',
  standard: 'The intended look.',
  lavish: 'Full depth and motion.',
};

/**
 * The RSVP spatial backdrop — the moving scene behind the invitation page.
 *
 * 🔑 THIS PANEL IS THE ONLY WAY TO SET IT. `events.rsvp_backdrop` has been read
 * and rendered by the public site all along; its only editor died with the
 * legacy `/site-editor` route, whose four pages are bare redirects now. The two
 * server actions survived that port; the control did not, so between then and
 * 2026-09-03 the setting could be read by every guest and changed by nobody.
 *
 * Two forms, on purpose. Choosing a scene POSTs theme + intensity together
 * (they are one JSONB value and a partial write would mean inventing the half
 * the couple did not send). "Turn it off" is its own form because it nulls the
 * column rather than writing a value — a radio for "none" would have to encode
 * absence as a theme key, and `isSpatialThemeKey` correctly rejects that.
 */
export function RsvpBackdropPanel({
  saveAction,
  clearAction,
  eventId,
  current,
}: {
  saveAction: (formData: FormData) => void | Promise<void>;
  clearAction: (formData: FormData) => void | Promise<void>;
  eventId: string;
  current: RsvpBackdropConfig | null;
}) {
  const keys = Object.keys(SPATIAL_THEMES) as SpatialThemeKey[];
  const activeTheme = current?.theme ?? keys[0];
  const activeIntensity: SpatialIntensity = current?.intensity ?? 'standard';

  return (
    <div className={PANEL}>
      <p className="text-xs text-ink/75">
        {current
          ? 'Guests see this scene move behind your invitation as they scroll.'
          : 'Your invitation currently has a plain background. Pick a scene to add depth behind it.'}
      </p>

      <SafeForm action={saveAction} className="mt-1">
        <HubDraftField />
        <input type="hidden" name="event_id" value={eventId} />
        <ReturnTo eventId={eventId} rowKey="backdrop" />

        <fieldset>
          <legend className="sr-only">Scene</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {keys.map((key) => {
              const theme = SPATIAL_THEMES[key];
              const checked = key === activeTheme;
              return (
                <label
                  key={key}
                  className={`flex cursor-pointer gap-3 rounded-xl border p-2.5 transition ${
                    checked
                      ? 'border-ink/40 bg-ink/[0.03]'
                      : 'border-ink/10 hover:border-ink/25'
                  }`}
                >
                  <input
                    type="radio"
                    name="theme"
                    value={key}
                    defaultChecked={checked}
                    className="mt-1 h-3.5 w-3.5 shrink-0 accent-ink"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={theme.thumb}
                    alt=""
                    className="h-12 w-16 shrink-0 rounded-lg object-cover"
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-ink">{theme.label}</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-ink/75">
                      {theme.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <label className="mt-3 block">
          <span className="block text-xs font-medium text-ink/70">How strong</span>
          <select
            name="intensity"
            defaultValue={activeIntensity}
            className="mt-1 w-full rounded-lg border border-ink/15 bg-raised px-2.5 py-1.5 text-xs text-ink"
          >
            {(['subtle', 'standard', 'lavish'] as const).map((i) => (
              <option key={i} value={i}>
                {i[0]!.toUpperCase() + i.slice(1)} — {INTENSITY_COPY[i]}
              </option>
            ))}
          </select>
        </label>

        <SaveButton label={current ? 'Save scene' : 'Turn on backdrop'} />
      </SafeForm>

      {current ? (
        <SafeForm action={clearAction} className="mt-3 border-t border-ink/10 pt-3">
          <HubDraftField />
          <input type="hidden" name="event_id" value={eventId} />
          <ReturnTo eventId={eventId} rowKey="backdrop" />
          <button
            type="submit"
            className="text-xs font-medium text-ink/75 underline underline-offset-2 transition-colors hover:text-ink"
          >
            Turn the backdrop off
          </button>
        </SafeForm>
      ) : null}
    </div>
  );
}
