'use client';

/**
 * 🔎 ONE SEARCH ON PEOPLE — board 1 of the "find and help anyone" drawing (`search.html`, source
 * `build-sessions/admin-people-search-2026-12-11/_src/board-search.mjs`; owner rulings 2026-12-11 "FIND AND HELP
 * ANYONE" 1–7).
 *
 * People, shops, events and guests answer together on `/admin/accounts`, whatever view is picked. Results replace the
 * list (the page does not draw the view while a word is in the box), grouped People · Shops · Events · Guests. Each row
 * says WHICH field matched and never the value; it opens the record (a guest: their event's Door, name filled in).
 *
 * RULE 0 — ONE READ, TWO DOORS. This calls the shipped `searchAdminRecords` (the ⌘K box's read). No second search.
 *
 * WHY THE WORD LIVES IN THE ADDRESS (`?find=`). The house `SearchBox` is address-driven: it moves the word into the
 * page's address after a pause. That is exactly what ruling 5 needs — a whole S89 ID that finds one record opens it at
 * once, and Back returns here with the ID still in the box (`?find=<ID>&opened=1`, and `opened` stops a second open).
 * `find`, not `q`: `q` stays each view's own search, which "Show all" opens.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { RotateCw, Users } from 'lucide-react';

import { SearchBox, holdTyping } from '@/app/_components/search-box';
import { EmptyState } from '@/app/_components/states/empty-state';
import { ErrorState } from '@/app/_components/states/error-state';
import { ActionButton } from '@/components/action-button';
import { Sk } from '@/components/skeletons';
import {
  PEOPLE_SEARCH_MIN_LENGTH,
  toAdminRecordGroups,
  type AdminRecordPageGroup,
  type AdminRecordPageResult,
} from '@/lib/admin-map/admin-record-rows';
import { searchAdminRecords } from '../../_components/record-search';
import { RECORD_LINK, RECORD_SUBLINE, RecordRow, RecordRows, RecordSection } from '../../_components/record-kit';

export const PEOPLE_SEARCH_PLACEHOLDER = 'Search people, shops, events';
/** Ghost rows show after this long (HOUSE D2) … */
const GHOST_AFTER_MS = 150;
/** … and, once shown, stay at least this long, so they never flash. */
const GHOST_AT_LEAST_MS = 400;

type Phase = 'idle' | 'loading' | 'done' | 'error';

export function PeopleSearch({
  find,
  opened,
  keep,
  children,
}: {
  /** The word as the page was drawn with it (`?find=`). */
  find: string;
  /** The page was drawn after an Exact ID opened its record (`?opened=1`): show the row, do not open again. */
  opened: boolean;
  /** The rest of the address (the view), kept as it is. */
  keep: string;
  /** The view's own list, drawn when no word is in the box. */
  children?: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const word = find.trim();
  const active = word.length >= PEOPLE_SEARCH_MIN_LENGTH;

  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<AdminRecordPageResult | null>(null);
  const [ghost, setGhost] = useState(false);
  const [retry, setRetry] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [boxKey, setBoxKey] = useState(0);
  const seq = useRef(0);
  const lastRetry = useRef(0);
  const openedRef = useRef(opened);
  openedRef.current = opened;

  useEffect(() => {
    if (!active) {
      seq.current += 1;
      setPhase('idle');
      setResult(null);
      setGhost(false);
      setRetrying(false);
      return;
    }
    const my = ++seq.current;
    // Try again keeps the groups that answered on screen; a new word starts from ghost rows.
    const isRetry = retry !== lastRetry.current && result !== null;
    lastRetry.current = retry;
    let ghostShownAt = 0;
    let ghostTimer: ReturnType<typeof setTimeout> | null = null;
    if (isRetry) setRetrying(true);
    else {
      setPhase('loading');
      ghostTimer = setTimeout(() => {
        ghostShownAt = Date.now();
        setGhost(true);
      }, GHOST_AFTER_MS);
    }

    const settle = (next: AdminRecordPageResult | null) => {
      if (ghostTimer) clearTimeout(ghostTimer);
      const wait = ghostShownAt ? Math.max(0, GHOST_AT_LEAST_MS - (Date.now() - ghostShownAt)) : 0;
      setTimeout(() => {
        if (seq.current !== my) return;
        setGhost(false);
        setRetrying(false);
        if (!next || next.failed) {
          setResult(null);
          setPhase('error');
          return;
        }
        setResult(next);
        setPhase('done');
        // 🎯 Ruling 5: one whole ID, one record → open it at once. The address first carries the ID and
        // `opened=1`, so Back lands here with the ID in the box and the row shown, not opened again.
        if (next.exact && !openedRef.current) {
          const params = new URLSearchParams(keep);
          params.set('find', word);
          params.set('opened', '1');
          router.replace(`${pathname}?${params.toString()}`, { scroll: false });
          router.push(next.exact.href);
        }
      }, wait);
    };

    searchAdminRecords(word).then(
      (groups) => settle(toAdminRecordGroups(groups, word)),
      () => settle(null),
    );
    return () => {
      if (ghostTimer) clearTimeout(ghostTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the word and Try again are the only triggers
  }, [word, active, retry]);

  /** "Show everyone": clear the box and draw the view's list again. */
  const showEveryone = () => {
    holdTyping(`${pathname}|find`, '');
    setBoxKey((k) => k + 1);
    router.replace(keep ? `${pathname}?${keep}` : pathname, { scroll: false });
  };
  const tryAgain = () => setRetry((n) => n + 1);

  return (
    <div data-people-search="">
      <div className="mb-3 lg:flex lg:justify-end">
        <div className="lg:w-96">
          <SearchBox
            key={boxKey}
            placeholder={PEOPLE_SEARCH_PLACEHOLDER}
            name="find"
            defaultValue={find}
            keep={keep}
            wait={250}
            data="people"
          />
        </div>
      </div>
      {!active ? (
        children
      ) : ghost || (phase === 'loading' && !result) ? (
        ghost ? <GhostRows /> : null
      ) : phase === 'error' ? (
        <ErrorState
          title="Couldn’t search"
          broke="The search could not be read just now."
          survived="Nothing was changed. The lists under Show all still open."
          todo="Try again, or clear the box to see everyone."
          actions={<ActionButton tone="neutral" icon={RotateCw} label="Try again" onClick={tryAgain} />}
        />
      ) : result && result.groups.length === 0 ? (
        <EmptyState
          Icon={Users}
          title={`No match for “${word}”`}
          blurb="No person, shop, event or guest matches these words."
          action={<ActionButton tone="neutral" main icon={Users} label="Show everyone" onClick={showEveryone} />}
          readPermitted
        />
      ) : result ? (
        <div data-people-search-results="">
          {result.groups.map((g) => (
            <SearchGroup key={g.key} group={g} all={result.groups} retrying={retrying} onRetry={tryAgain} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function SearchGroup({
  group,
  all,
  retrying,
  onRetry,
}: {
  group: AdminRecordPageGroup;
  all: AdminRecordPageGroup[];
  retrying: boolean;
  onRetry: () => void;
}) {
  const complete = all.filter((g) => !g.failed && g.key !== group.key).map((g) => g.label.toLowerCase());
  return (
    <RecordSection
      label={group.label}
      right={
        group.showAllHref && !group.failed ? (
          <Link href={group.showAllHref} className={RECORD_LINK} data-people-search-all={group.key}>
            Show all
          </Link>
        ) : null
      }
    >
      <RecordRows label={group.label}>
        {group.rows.map((r) => (
          <RecordRow
            key={`${r.kind}:${r.id}`}
            title={r.title}
            line={r.detail || undefined}
            right={r.matched ? <span className={RECORD_SUBLINE}>{r.matched}</span> : undefined}
            href={r.href}
          />
        ))}
        {group.failed ? (
          <RecordRow
            title={<span role="alert">Couldn’t search {group.label.toLowerCase()}</span>}
            line={
              complete.length
                ? `Not the same as none. ${sentenceList(complete)} above are complete.`
                : 'Not the same as none.'
            }
            right={
              <ActionButton
                tone="neutral"
                icon={RotateCw}
                label="Try again"
                busy={retrying ? 'Searching…' : null}
                onClick={onRetry}
                data-people-search-retry={group.key}
              />
            }
          />
        ) : null}
      </RecordRows>
    </RecordSection>
  );
}

/** "people, shops and events" → "People, shops and events". */
function sentenceList(words: string[]): string {
  const s = words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : words[0] ?? '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** What the results will draw: a name line and a status line, the "Matched" word at the end. Nothing else. */
function GhostRows() {
  return (
    <div role="status" aria-busy="true" data-people-search-ghost="">
      <span className="sr-only">Searching</span>
      <ul className="[&>li+li]:border-t [&>li+li]:border-[color:var(--m-line)]">
        {[0, 1, 2, 3].map((i) => (
          <li key={i} className="flex min-h-14 items-center gap-2.5 py-2">
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <Sk className="h-3.5 w-40 rounded" />
              <Sk className="h-3 w-24 rounded" />
            </span>
            <Sk className="h-3 w-16 rounded" />
          </li>
        ))}
      </ul>
    </div>
  );
}
