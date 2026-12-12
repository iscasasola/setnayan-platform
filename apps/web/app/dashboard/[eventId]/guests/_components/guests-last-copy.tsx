'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useLastSeenScope } from '@/app/_components/last-seen/last-seen-scope';
import { REFRESH_TIMEOUT_MS, noteLastSeenShown, refreshPhase } from '@/app/_components/last-seen/last-seen-mark';
import { GuestsScreen } from './guests-screen';
import { RoleNamesProvider } from './role-names-context';
import { useKeptGuestList } from './guest-list-copy';

/**
 * 📋 THE GUEST LIST OPENS FROM THE PHONE (owner 2026-10-16: *"loads fast instead of always waiting for that
 * 2.5 sec load everytime"*) — the Guest list's loading screen.
 *
 * While the server renders the fresh list, this draws the host's LAST COPY of it (`guest-list-copy.ts`) with
 * the REAL screen — the same `GuestsScreen`, so the rows sit exactly where the fresh ones will land, and the
 * host can already scroll, fold a section or search a name. Under the selector, IN THE FLOW (never over
 * anything): "Your last copy · updating…". When the fresh list arrives, Next swaps this screen for the page,
 * and the same line says "Updated just now", then folds away (`guest-copy-mark.tsx`).
 *
 * 🔒 THE HONEST-READ RULES (lib/guests.ts, guests-read-is-honest.test.ts):
 *  · nothing on the copy writes — no Select, no Remove, no Add (`GuestsScreen` `copy`);
 *  · offline, or no fresh list after `REFRESH_TIMEOUT_MS`, and the line changes to "Couldn't update ·
 *    showing your copy from <when>" with a small Try again; the copy's counts and rows dim;
 *  · nothing kept (a first visit, another account, a filtered address) → the skeleton, as before.
 */
export function GuestsLastCopy({ children }: { children: ReactNode }) {
  const scope = useLastSeenScope();
  const kept = useKeptGuestList(true);
  const [waited, setWaited] = useState(0);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    if (!kept) return;
    noteLastSeenShown('guests');
    setOnline(navigator.onLine !== false);
    const timer = window.setTimeout(() => setWaited(REFRESH_TIMEOUT_MS), REFRESH_TIMEOUT_MS);
    const off = () => setOnline(false);
    window.addEventListener('offline', off);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('offline', off);
    };
  }, [kept]);

  if (!kept || !scope) return <>{children}</>;
  const { list, savedAt } = kept;
  return (
    <RoleNamesProvider names={list.roleNames}>
      {/* The page's own frame (InspectorLayout › master › section), so the copy sits where the list lands. */}
      {/* `data-page-copy`: this IS the page, so the fresh list replaces it in place — never a second fade
          (lib/page-arrival.ts § 3, owner 10 Dec 2026). */}
      <div className="sn-inspector-shell sn-inspector-shell--card" data-open="false" data-page-copy="">
        <div className="sn-inspector-master">
          <section className="sn-col max-w-none flex flex-col gap-6" data-roster-full-width="">
            <div className="contents" data-guests-title-group="">
              <h1 className="sr-only">Guests</h1>
            </div>
            <div className="flex min-w-0 flex-col gap-4" data-guests-blocks="">
              <GuestsScreen
                eventId={scope.eventId}
                gview="list"
                guests={list.rows}
                measured
                hasSides={list.hasSides}
                groupsByGuest={list.groupsByGuest}
                groups={[]}
                tables={[]}
                tableByGuest={list.tableByGuest}
                songsByGuest={{}}
                faceByGuest={list.faceByGuest}
                requests={list.requests}
                rootLabel={list.rootLabel}
                copy={{ freshness: refreshPhase({ online, waitedMs: waited }), savedAt }}
              />
            </div>
          </section>
        </div>
      </div>
    </RoleNamesProvider>
  );
}
