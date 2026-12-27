'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { canWith, shortRefusalFor, type AdminScopeRow } from '@/lib/admin/can';
import type { AdminArea, AdminLevel } from '@/lib/admin/areas';

/**
 * 🚧 A DECISION THIS ADMIN CANNOT MAKE IS SHOWN, DISABLED, WITH THE REASON (admin phone walk, 24 Dec 2026).
 *
 * The buttons used to look live to an admin without the area; the server refused after the press. The layout hands
 * down the admin's own areas, and a fence around a form turns every control in it off (one `<fieldset disabled>`) with
 * one short line. This is only what the screen says: each action still asks `requireAdminCan` itself. Without the
 * provider nothing is fenced and the server's answer stands.
 */
type Powers = { isOwner: boolean; scopes: ReadonlyArray<AdminScopeRow> | null };

const PowersContext = createContext<Powers | null>(null);
/** Inside a shut fence: a second fence says nothing more. */
const ShutContext = createContext(false);

export function AdminPowersProvider({ powers, children }: { powers: Powers; children: ReactNode }) {
  return <PowersContext.Provider value={powers}>{children}</PowersContext.Provider>;
}

/** The reason on its own, for a control where only some of the choices need the area (`SavePick needs`). */
export function useAreaRefusal(area: AdminArea, level: AdminLevel): string | null {
  const powers = useContext(PowersContext);
  const already = useContext(ShutContext);
  if (!powers || already || canWith({ userId: '', ...powers }, area, level)) return null;
  return shortRefusalFor(powers, area, level);
}

const NOTE = 'text-sn-sm text-[color:var(--m-slate-2)]';

/** The line on its own: once at the top of a page whose every control is fenced with `note="none"`. */
export function AreaNote({ area, level }: { area: AdminArea; level: AdminLevel }) {
  const why = useAreaRefusal(area, level);
  return why ? (
    <p className={`py-2 ${NOTE}`} data-area-note={area}>
      {why}
    </p>
  ) : null;
}

export function AreaFence({
  area,
  level,
  note = 'below',
  children,
}: {
  area: AdminArea;
  level: AdminLevel;
  /** `below` = under a form · `side` = under a button at the end of a row · `none` = said elsewhere on the page. */
  note?: 'below' | 'side' | 'none';
  children: ReactNode;
}) {
  const why = useAreaRefusal(area, level);
  if (!why) return <>{children}</>;
  const fenced = (
    <ShutContext.Provider value={true}>
      <fieldset
        disabled
        data-area-fence={area}
        className="contents [&_:disabled]:cursor-not-allowed [&_button:disabled:not(.ab)]:opacity-40 [&_input:disabled]:opacity-60 [&_label:has(:disabled)]:opacity-60 [&_textarea:disabled]:opacity-60"
      >
        {children}
      </fieldset>
    </ShutContext.Provider>
  );
  if (note === 'none') return fenced;
  if (note === 'side') {
    return (
      <div className="flex max-w-[10rem] flex-col items-end gap-1 text-right">
        {fenced}
        {/* A row's right side is `nowrap`; the reason wraps in its own width or it runs over the row's name. */}
        <p className={`whitespace-normal ${NOTE}`}>{why}</p>
      </div>
    );
  }
  return (
    <>
      {fenced}
      <p className={`mb-2 mt-1 w-full basis-full ${NOTE}`}>{why}</p>
    </>
  );
}
