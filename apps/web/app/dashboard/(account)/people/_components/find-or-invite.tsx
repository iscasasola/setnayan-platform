'use client';

import { useEffect, useMemo, useRef, useState, useTransition, type RefObject } from 'react';
import { Check, Clock, Search } from 'lucide-react';
import { InfoTip } from '@/app/_components/info-tip';
import { Sheet } from '@/app/_components/sheet';
import { ClearButton } from '@/components/clear-field';
import { ThumbField } from '../../_components/account-thumb-row';
import { ActionButton } from '@/components/action-button';
import gs from '@/app/dashboard/[eventId]/guests/_components/guests-screen.module.css';
import ps from './people-screen.module.css';
import { addConfirmation, normalizeEmail } from '@/lib/people-add';
import { parsePersonLine } from '@/lib/people-parse';
import type { PersonHit } from '@/lib/people-search-query';
import {
  addPersonByPublicId,
  addPersonConnection,
  findPeopleByName,
  setFollowByPublicId,
} from '../actions';
import { PersonAvatar } from './person-avatar';

/** 📵 What a press says when its request never answered. */
const unheard = () => ({ ok: false as const, error: 'We couldn’t reach Setnayan — nothing changed. Check your connection and try again.' });

/**
 * find-or-invite.tsx — the People page's one line: type a name to find them,
 * or a name and their email to invite (owner 2026-08-21, *"just like
 * facebook"*). Lifted out of `people-roster-view.tsx` unchanged in behaviour so
 * the Connected, Following and Followers views can all carry it — frame D of
 * the approved People redesign: *"The find-or-invite line stays at the top (it
 * is the same 'every findable name' half)."*
 *
 * ── WHAT THE REDESIGN ADDED: FOLLOW BESIDE ADD (frame F) ──────────────────
 * Owner 2026-09-28: *"They can follow without request but adding them will be
 * connected people."* So a hit carries both: Follow (one-way, no request —
 * drawn only when their profile is public, which is exactly what `followUser`
 * accepts) and Add (the request, always). After a tap the row stays and says
 * so — "Following", "Asked" — because clearing it would look like nothing
 * happened, or like a connection that has not been made.
 *
 * ── 2026-10-22: THE LINE MOVES INTO THE THUMB ROW ─────────────────────────
 * Owner, 22 Oct: *"People must look similar to guests."* The approved
 * prototype (`prototypes/people_and_memories_template_2026-10-22.html`, P2)
 * moves the line to exactly where Guests keeps "Search or add" — the field of
 * the glass thumb row. So this file is now ONE state (`useFindOrInvite`) read
 * by TWO pieces: `FindField` (the thumb row's box) and `FindResults` (the hits
 * and the invite card, in the list). The behaviour is unchanged: the same
 * parser, the same Follow · Add pair, the same invite. What is new is the
 * Add card's own email box ("Not the one? Invite … by email") — the one-line
 * "name email" still works, it simply fills that box.
 *
 * ── 2026-10-25: NO ＋ INVITE — THE TYPED LINE IS THE INVITE ────────────────
 * Owner, verbatim: *"Yes, remove the + on the guest list. Typing in the search
 * adds; put From People, Import and Scan in the search results and the menu. Do
 * the same on People."* So the row is ≡ · "Find or invite" — no round ＋. While
 * a name is typed, the FIRST result is the invite card (`InviteCard`): "Invite
 * “Ana” by email", its email box in place when the line holds none, the same
 * `addPersonConnection`. The sheet the ＋ opened (`InviteSheet`, the same two
 * fields) is now opened from ≡ → "Invite someone", for an empty field.
 * 🔒 people/people-wears-the-guest-list.test.ts
 */
export type FindOrInviteState = ReturnType<typeof useFindOrInvite>;

export function useFindOrInvite() {
  const [pending, startTransition] = useTransition();
  const [line, setLine] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const draft = useMemo(() => parsePersonLine(line), [line]);
  // The address is the one typed on the line ("Ana ana@x.com"), else the card's own box.
  const address = draft.email || email;
  const inviteName = (draft.email ? draft.name : line).trim();
  const canAdd = inviteName.length > 0 && normalizeEmail(address) !== null;

  // The same one line does both: type an address and it invites, type a name
  // and it looks. No mode switch, because a person typing a name should not
  // first have to tell the app what kind of thing they are typing.
  const [hits, setHits] = useState<PersonHit[]>([]);
  const [looking, setLooking] = useState(false);
  // Who you have ALREADY asked / followed in this sitting — Facebook's
  // "Requested": the row stays put and its button changes.
  const [asked, setAsked] = useState<Set<string>>(new Set());
  const [followed, setFollowed] = useState<Set<string>>(new Set());
  const nameQuery = draft.email ? '' : line.trim();

  useEffect(() => {
    // An address is not a name — while one is being typed, nothing is searched.
    if (nameQuery.length < 2) {
      setHits([]);
      setLooking(false);
      return;
    }
    // Debounced, and every stale answer is dropped: `cancelled` is what stops a
    // slow response for "Ma" landing on top of the results for "Maria".
    let cancelled = false;
    setLooking(true);
    const t = setTimeout(async () => {
      const found = await findPeopleByName(nameQuery);
      if (cancelled) return;
      setHits(found);
      setLooking(false);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [nameQuery]);

  function addPicked(hit: PersonHit) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      const res = await addPersonByPublicId({ publicId: hit.publicId }).catch(unheard);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setAsked((prev) => new Set(prev).add(hit.publicId));
      setNotice(`Asked ${hit.name}. You're connected when they say yes.`);
    });
  }

  function followPicked(hit: PersonHit) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      const res = await setFollowByPublicId({ publicId: hit.publicId, follow: true }).catch(unheard);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setFollowed((prev) => new Set(prev).add(hit.publicId));
    });
  }

  function submitAdd() {
    if (!canAdd || pending) return;
    const name = inviteName;
    const to = address;
    setError(null);
    setNotice(null);
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      const res = await addPersonConnection({ name, email: to }).catch(unheard);
      if (!res.ok) {
        // Keep the line so they can fix the address rather than retype it.
        setError(res.error);
        return;
      }
      setNotice(addConfirmation(name, res.delivered));
      setLine('');
      setEmail('');
      inputRef.current?.focus();
    });
  }

  return {
    pending,
    line,
    setLine,
    email,
    setEmail,
    draft,
    canAdd,
    inviteName,
    nameQuery,
    hits,
    looking,
    asked,
    followed,
    error,
    notice,
    inputRef,
    addPicked,
    followPicked,
    submitAdd,
  };
}

/** The thumb row's field — "Find or invite" (the owner's words for People, 2026-10-22), in the shared row's field seat. */
export function FindField({ f, inputRef }: { f: FindOrInviteState; inputRef?: RefObject<HTMLInputElement | null> }) {
  return (
    <ThumbField words="Find or invite">
      <input
        ref={(el) => {
          (f.inputRef as { current: HTMLInputElement | null }).current = el;
          if (inputRef) (inputRef as { current: HTMLInputElement | null }).current = el;
        }}
        value={f.line}
        onChange={(e) => f.setLine(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            f.submitAdd();
          }
        }}
        disabled={f.pending}
        placeholder="Find or invite"
        aria-label="Find or invite — a name finds them, a name and their email invites them"
        enterKeyHint="search"
        autoComplete="off"
        data-find-field=""
        data-tour="people-find"
        className="h-full min-h-0 min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-[color:var(--sn-ink-500)]"
      />
      {f.line ? (
        <ClearButton
          onClear={() => {
            f.setLine('');
            f.inputRef.current?.focus();
          }}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full"
        />
      ) : null}
    </ThumbField>
  );
}

/**
 * The invite sheet — the same invite the field does on Enter (`addPersonConnection`), with the typed name carried
 * in. It was the row's ＋ Invite; since 2026-10-25 (no ＋ on the row) ≡ → "Invite someone" opens it, so an empty
 * field still has a door. Mounted only while open.
 */
export function InviteSheet({ f, open, onClose }: { f: FindOrInviteState; open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <Sheet open={open} onClose={onClose} labelledById="invite-someone-title" rise>
      <div data-invite-sheet="">
        <InfoTip label="Invite someone" labelAs="h2" labelId="invite-someone-title" labelClassName="text-lg font-semibold text-ink" align="start">
          They get an email either way. If they aren’t on Setnayan yet it invites them to join — add them again once
          they’re in. You set what they are to you after they’re on your list.
        </InfoTip>
        <input
          value={f.draft.email ? f.draft.name : f.line}
          onChange={(e) => f.setLine(e.target.value)}
          placeholder="Their name"
          aria-label="Their name"
          className="mt-3 block h-12 w-full rounded-xl border border-ink/15 bg-cream px-3 text-[15px] text-ink outline-none placeholder:text-[color:var(--sn-ink-500)]" // no-card-ok: the name field, not a container
        />
        <input
          type="email"
          autoComplete="off"
          inputMode="email"
          value={f.draft.email || f.email}
          onChange={(e) => f.setEmail(e.target.value)}
          placeholder="their@email.com"
          aria-label="Their email"
          className="mt-2 block h-12 w-full rounded-xl border border-ink/15 bg-cream px-3 text-[15px] text-ink outline-none placeholder:text-[color:var(--sn-ink-500)]" // no-card-ok: the email field, not a container
        />
        <p className="mt-2 text-[13px] leading-snug text-ink/70">They get an email either way.</p>
        {f.error ? (
          <p role="alert" className="mt-2 text-sm text-[rgb(var(--color-danger))]">
            {f.error}
          </p>
        ) : null}
        {f.notice ? (
          <p role="status" className="mt-2 text-sm text-mulberry-600">
            {f.notice}
          </p>
        ) : null}
        <div className="mt-4 grid">
          <ActionButton tone="brand" main icon={Check} label={f.pending ? 'Inviting…' : 'Invite'} onClick={f.submitAdd} disabled={f.pending || !f.canAdd} className="w-full !min-h-12" />
        </div>
      </div>
    </Sheet>
  );
}

/** ≡'s "Invite someone" — one option for the People menus (the roster's ≡ and the other views' `PeopleViewPicker`). */
export const INVITE_SOMEONE_KEY = 'add:invite';

/**
 * INVITE “…” — the FIRST result while a name is typed (owner 2026-10-25, "do the same on People"). Title + one short
 * line; the rest is in the ⓘ. The email box sits in place when the line holds no address ("Ana ana@x.com" fills it).
 */
export function InviteCard({ f }: { f: FindOrInviteState }) {
  const typedAnAddress = Boolean(f.draft.email);
  if (!(f.nameQuery.length >= 2 || typedAnAddress)) return null;
  const name = f.inviteName || f.line.trim();
  return (
    <div className="mb-2.5 mt-1" data-invite-card="" data-search-result="">
      <InfoTip label={`Invite “${name}” by email`} labelClassName="text-[15px] font-semibold text-ink" align="start">
        If they aren’t on Setnayan yet it invites them to join — add them again once they’re in. You set what they are
        to you after they’re on your list.
      </InfoTip>
      <p className="mt-0.5 text-[13px] leading-snug text-ink/70">They get an email either way.</p>
      <div className="mt-2 flex items-center gap-2.5">
        {typedAnAddress ? (
          <span className="min-w-0 flex-1 truncate text-sm text-ink/70">{f.draft.email}</span>
        ) : (
          <input
            type="email"
            autoComplete="off"
            inputMode="email"
            value={f.email}
            onChange={(e) => f.setEmail(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                f.submitAdd();
              }
            }}
            placeholder="their@email.com"
            aria-label="Their email"
            className="block h-11 min-w-0 flex-1 rounded-xl border border-ink/15 bg-cream px-3 text-[15px] text-ink outline-none placeholder:text-[color:var(--sn-ink-500)] focus-visible:ring-2 focus-visible:ring-terracotta" // no-card-ok: the email field, not a container
          />
        )}
        <ActionButton
          tone="brand"
          main
          icon={Check}
          label={f.pending ? 'Adding…' : 'Invite'}
          onClick={f.submitAdd}
          disabled={f.pending || !f.canAdd}
          data-testid="people-invite"
        />
      </div>
    </div>
  );
}

/**
 * What the line found — the invite card FIRST (2026-10-25), then "On Setnayan" (Follow · Add, the shipped pair).
 * Drawn in the list; the roster draws the card itself above its own "On your list" matches and passes `card={false}`.
 */
export function FindResults({ f, card = true }: { f: FindOrInviteState; card?: boolean }) {
  const { nameQuery, hits, looking, followed, asked, pending, followPicked, addPicked } = f;
  return (
    <div data-find-or-invite="">
      {card ? <InviteCard f={f} /> : null}
      {nameQuery.length >= 2 ? (
        <section className={gs.sec} data-find-hits="">
          <div className={gs.barWrap}>
            <span className={gs.bar} style={{ cursor: 'default' }}>
              <span className={gs.ico} aria-hidden>
                <Search strokeWidth={1.9} />
              </span>
              <span className={gs.lab}>On Setnayan</span>
              <span className={gs.n}>{looking ? '· looking…' : `· ${hits.length}`}</span>
            </span>
          </div>
          {looking && hits.length === 0 ? null : hits.length === 0 ? (
            <p className={gs.empty}>
              {/* An opted-out person, a name nobody has, and a name only
                  half-finished accounts carry all land HERE — the empty result
                  must never say which of the three happened. */}
              Nobody by that name. Invite them by email above.
            </p>
          ) : (
            <ul className="flex list-none flex-col">
              {hits.map((h) => {
                const isFollowing = h.following || followed.has(h.publicId);
                return (
                  <li key={h.publicId} className={gs.g} data-find-hit="">
                    <span className={gs.ava} aria-hidden>
                      <PersonAvatar name={h.name} photoUrl={h.photoUrl} size="row" />
                    </span>
                    <span className="min-w-0">
                      <span className={gs.nm}>
                        <span className={gs.nmt}>{h.name}</span>
                      </span>
                      <span className={`${gs.meta} block truncate`}>
                        {[h.handle, h.fullName, h.hint].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className={gs.acts}>
                      {/* FOLLOW — only toward a public profile, the one case the
                          write is accepted. A private profile shows Add alone. */}
                      {isFollowing ? (
                        <span className={`${gs.pill} ${gs.pillOk} ${ps.pillRow}`} data-following>
                          <Check aria-hidden className="h-3 w-3" strokeWidth={2.2} />
                          Following
                        </span>
                      ) : h.followable ? (
                        <ActionButton tone="neutral" icon={Check} label="Follow" onClick={() => followPicked(h)} disabled={pending} />
                      ) : null}
                      {asked.has(h.publicId) ? (
                        <span className={`${gs.pill} ${gs.pillWine} ${ps.pillRow}`}>
                          <Clock aria-hidden className="h-3 w-3" strokeWidth={2} />
                          Asked
                        </span>
                      ) : (
                        <ActionButton tone="brand" main icon={Check} label="Add" onClick={() => addPicked(h)} disabled={pending} />
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}

/**
 * What the last find-or-invite press said — an error, or "Invited Ana…". Drawn by the HOST above its list, outside the
 * typed results: a successful invite clears the line, and with it the results, so a note inside them would vanish the
 * moment it was earned (the ＋ sheet used to be where it showed).
 */
export function FindNotes({ f }: { f: FindOrInviteState }) {
  if (!f.error && !f.notice) return null;
  return (
    <div data-find-notes="">
      {f.error ? (
        <p role="alert" className="mt-2 text-sm text-[rgb(var(--color-danger))]">
          {f.error}
        </p>
      ) : null}
      {f.notice ? (
        <p role="status" className="mt-2 text-sm text-mulberry-600">
          {f.notice}
        </p>
      ) : null}
    </div>
  );
}
