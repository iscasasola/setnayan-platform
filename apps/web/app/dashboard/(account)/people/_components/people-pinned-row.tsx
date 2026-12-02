'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { HandHeart, Plus, UserPlus } from 'lucide-react';
import type { PickOption } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { MenuSettingsButton } from '@/app/_components/menu-settings-button';
import type { PinnedDoor } from '@/app/_components/pinned-row/pinned-row';
import { PinDoor } from '@/app/_components/pinned-row/pin-door';
import { ActionButton } from '@/components/action-button';
import { SwitchRow } from '@/app/_components/form-row';
import { formatCount } from '@/lib/format-number';
import { PINNED_FACE_LABEL, peopleViewHref, pickedPeopleHref, type PeopleView, type PeopleViewGates, type PinnedFace } from '@/lib/people-views';
import { AccountListTop, ListSliders } from '../../_components/account-list-top';
import { saveInPlace } from '@/app/_actions/save-in-place';

/**
 * ↪ 2 DEC 2026 — THE ROW BECAME THE PAGE'S TOP (owner "yes to all 10" answer 8, DECISION_LOG 2026-12-02 "MY HOME
 * SIMPLER: YES TO ALL 10"; drawing `prototypes/my_home_simpler_2026-12-02/` frame 7): your name · People · its counts ·
 * sliders · ⚙ (`AccountListTop`). The "People ▾" picker became the sliders (the same view list, no Home sections — the
 * bar holds those now), and Invite moved into ⚙ with New group and Loved ones. The counts are still the filter doors.
 * The history below is the row's, kept.
 *
 * people-pinned-row.tsx — 📌 THE PEOPLE PAGE'S ONE PINNED ROW (owner 2026-10-28, DECISION_LOG "USER DASHBOARD PART 1 —
 * PEOPLE & GROUPS — APPROVED", *"People and Groups approved. Send it to the build screen"*; the 27 Oct template
 * "THE PINNED ROW IS THE APP-WIDE TEMPLATE"; prototype `prototypes/user_dash_2026-10-28/` frames B–D).
 *
 * ONE 44-px row, sticky, left → right:
 *   · the EXISTING view picker (`lib/people-views.ts`, the shared `PickMenu`) shown as "People ▾" / "Groups ▾";
 *   · the page's live counts as FILTER DOORS — People: connected · asking you; Groups: groups · with stories;
 *   · ONE action — Invite on People (the shipped invite sheet), ＋ New on Groups (the page that already creates one);
 *   · ⚙ People settings at the right end — the shipped `MenuSettingsButton`, mounted HERE ONLY, so both faces share
 *     one door (`every-menu-has-one-settings-button.test.ts` counts one site).
 *
 * The row itself is the app's SHARED `PinnedRow` (`app/_components/pinned-row/pinned-row.tsx`) — this file only says
 * what People puts in it. Same box at rest and pinned, so nothing under it jumps.
 * 🔒 people/the-people-pinned-row.test.ts
 */

export type PinDoor = PinnedDoor;

export type PinAction = { kind: 'invite'; onTap: () => void } | { kind: 'new-group' };

/** People settings' one row, read on the server. null = the read was refused — said, never drawn as "off". */
export type PeopleSettings = { findable: boolean | null };

export function PeoplePinnedRow({
  face,
  who,
  view,
  options,
  gates,
  doors,
  note = null,
  action,
  settings,
  tour,
}: {
  face: PinnedFace;
  /** The person's name — the top's small line (`AccountListTop`). null = not read: no line. */
  who: string | null;
  /** 🔦 The spotlight anchor on the doors (`people-counts` on the People face). */
  tour?: string;
  /** The view the sliders show as picked. */
  view: PeopleView;
  /** `pinnedViewOptions(…)` — People · Groups · Following · Followers · Loved ones. */
  options: readonly PickOption[];
  gates: PeopleViewGates;
  doors: readonly PinnedDoor[];
  /** Said in the doors' place when there is nothing to count ("Nobody yet", a refusal). */
  note?: string | null;
  action: PinAction;
  settings: PeopleSettings;
}) {
  const router = useRouter();
  const [settingsOpen, setSettingsOpen] = useState(false);
  return (
    <AccountListTop
      data={`people-${face}`}
      who={who}
      title={PINNED_FACE_LABEL[face]}
      summary={
        <span className="inline-flex items-center" data-people-pin={face} data-tour={tour}>
          {note ? (
            <span role="status" data-pinned-note="">
              {note}
            </span>
          ) : (
            doors.map((d) => (
              <PinDoor key={d.key} value={formatCount(d.n)} word={d.word} hot={d.hot} on={d.on} onTap={d.onTap} mark={{ 'data-pinned-door': d.key }} />
            ))
          )}
        </span>
      }
      tools={
        <>
          <ListSliders
            label="People — show"
            value={view}
            options={options}
            onPick={(k) => router.push(pickedPeopleHref(k, gates))}
            dataAttr="data-pinned-picker"
          />
          <MenuSettingsButton menu="people" open={settingsOpen} onOpenChange={setSettingsOpen}>
            <PeopleSettingsDoors
              action={action}
              gates={gates}
              close={() => setSettingsOpen(false)}
            />
            <PeopleSettingsRows settings={settings} />
          </MenuSettingsButton>
        </>
      }
    />
  );
}

/**
 * ⚙ THE PAGE'S OTHER VERBS (brief § 3.4, drawing frame 7 "Invite leaves the head → People ⚙ (with New group, Loved
 * ones, the tree)"): Invite someone (the shipped invite sheet — the ≡ list's same "Invite someone"), New group (the page
 * that already makes one) and Loved ones (their folded section's own view, where "Add a loved one" lives). The
 * connection tree stays the list's last folded section, where it is drawn.
 */
function PeopleSettingsDoors({ action, gates, close }: { action: PinAction; gates: PeopleViewGates; close: () => void }) {
  return (
    <div className="flex flex-wrap gap-2 px-4 pb-2 pt-3" data-people-settings-doors="">
      {action.kind === 'invite' ? (
        <ActionButton
          tone="neutral"
          icon={UserPlus}
          label="Invite someone"
          aria-haspopup="dialog"
          data-pinned-action="invite"
          onClick={() => {
            close();
            action.onTap();
          }}
        />
      ) : null}
      <ActionButton tone="neutral" icon={Plus} label="New group" href="/dashboard/samahan/new" data-pinned-action="new-group" />
      {gates.showDependents ? (
        <ActionButton tone="neutral" icon={HandHeart} label="Loved ones" href={peopleViewHref('alaga', gates)} data-pinned-action="alaga" />
      ) : null}
    </div>
  );
}

/**
 * People settings — "Can people find you by name?", the People search's own switch (`users.discoverable_by_name`),
 * the same writer the profile's Privacy section posts to. It saves in place (`stay=people`): the sheet stays open.
 */
function PeopleSettingsRows({ settings }: { settings: PeopleSettings }) {
  const [on, setOn] = useState(settings.findable);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => setOn(settings.findable), [settings.findable]);
  if (on === null) {
    return (
      <p role="status" className="px-4 py-4 text-sm text-ink/65" data-people-settings="refused">
        We couldn’t read your People settings just now. Nothing is changed — refresh in a moment.
      </p>
    );
  }
  return (
    <div className="px-4 pb-4" data-people-settings="">
      <SwitchRow
        name="Can people find you by name?"
        about={{ words: 'They see your name and photo — never your email, phone or events — and nothing connects until you confirm. Off: only someone with your email can add you.' }}
        on={on}
        disabled={pending}
        data="people-findable"
        onChange={(next) => {
          setOn(next);
          setError(null);
          const fd = new FormData();
          fd.set('discoverable_by_name', next ? 'true' : 'false');
          fd.set('stay', 'people');
          start(async () => {
            /* The profile's own switch, through its stay door (`accProfile.updateDiscoverableByName`). */
            const r = await saveInPlace('accProfile.updateDiscoverableByName', fd).catch(() => ({ ok: false as const }));
            if (!r.ok) {
              setOn(!next);
              setError('That didn’t save — try again in a moment.');
            }
          });
        }}
      />
      {error ? (
        <p role="alert" className="pt-2 text-[13px] text-danger-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
