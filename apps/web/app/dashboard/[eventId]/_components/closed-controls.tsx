'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { DelegateArea } from '@/lib/delegate-areas';
import { ONLY_HOSTS_WRITE_FIRST, limitedHelperAreaRefusal, supplierProposesRefusal } from '@/lib/limited-helper-gate';

/**
 * closed-controls.tsx — a control the server would refuse is not drawn ready to press.
 *
 * The event's layout already knows what this person's seat may change (it reads the seat to admit them), so it says it
 * once here, with no read of its own, and a control asks for its part. Null = nothing is closed by the seat: the hosts,
 * and a coordinator, whose own limits each action keeps saying itself.
 */
export type SeatMayChange = { editable: readonly DelegateArea[]; proposes: boolean } | null;

const Seat = createContext<SeatMayChange>(null);
/** Is the reader a host? True where nothing says otherwise: a control is never taken from a host by a missing answer. */
const Host = createContext(true);

export function SeatMayChangeProvider({ seat, host = true, children }: { seat: SeatMayChange; host?: boolean; children: ReactNode }) {
  return (
    <Host.Provider value={host}>
      <Seat.Provider value={seat}>{children}</Seat.Provider>
    </Host.Provider>
  );
}

/** For the few presses that are the hosts' alone, whatever a seat opens (ticking their to-do list). */
export function useIsHost(): boolean {
  return useContext(Host);
}

/** Why the first message to a supplier is closed to this reader, or null: it goes out in the hosts' name. */
export function useFirstMessageClosed(): string | null {
  return useContext(Host) ? null : ONLY_HOSTS_WRITE_FIRST;
}

/** Why this part's controls are closed to the seat, in the words the server refuses with; null = open. A null part is
 *  one no seat is given by itself (the paperwork). */
export function closedReason(seat: SeatMayChange, area: DelegateArea | null): string | null {
  if (!seat || (area && !seat.proposes && seat.editable.includes(area))) return null;
  if (seat.proposes) return supplierProposesRefusal(area);
  return area ? limitedHelperAreaRefusal(area) : 'You can view this but not change it.';
}

export function useClosedReason(area: DelegateArea | null): string | null {
  return closedReason(useContext(Seat), area);
}

/** A door to a page that is one single press: drawn only for a seat whose press is taken. */
export function DoorWhenOpen({ area, children }: { area: DelegateArea | null; children: ReactNode }) {
  return useClosedReason(area) ? null : children;
}

/** The part's controls: as they are, or switched off as a group. `say` puts the reason above them (once per page). */
export function PartControls({ area, say = false, className = '', children }: { area: DelegateArea | null; say?: boolean; className?: string; children: ReactNode }) {
  const reason = useClosedReason(area);
  if (!reason) return <div className={className}>{children}</div>;
  return (
    <div className={className}>
      {say ? (
        <p role="status" data-closed-controls="" className="mb-3 text-sm text-ink/70">
          {reason}
        </p>
      ) : null}
      <fieldset disabled className="m-0 min-w-0 border-0 p-0 [&_button]:cursor-not-allowed [&_button]:opacity-50 [&_input]:opacity-50">
        {children}
      </fieldset>
    </div>
  );
}

/**
 * A door to buy for the event. Only a host orders and pays (`coordinatorMoneyScopeAllowed`, asked by every order), so the
 * button is not drawn for a coordinator or a helper. `instead` = what stands there for them, where a gap would say nothing.
 */
export function BuyDoor({ instead = null, children }: { instead?: ReactNode; children: ReactNode }) {
  return <>{useIsHost() ? children : instead}</>;
}
