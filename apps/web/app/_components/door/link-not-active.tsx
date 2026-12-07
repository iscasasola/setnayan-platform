import type { ReactNode } from 'react';
import { DoorShell } from '@/app/_components/door/door-shell';
import { ErrorState } from '@/app/_components/states/error-state';

/**
 * 🔗 A LINK THAT NO LONGER OPENS ANYTHING — drawn ONE way (consolidation audit 6 Dec, § 2.10: "one state drawn five
 * ways"). Every token landing (`/claim`, `/papic/*`, `/panood/cam`, `/samahan/join`, `/join/crew`) that finds its link
 * expired, reissued or turned off renders this: the door frame (Setnayan's name on top, the way home) around the one
 * shared `ErrorState`, which says what broke, what is unchanged, and the next step. The title is the page heading for a
 * screen reader only; the card says it. `action` is the one way on, when there is one — a dead Papic link has none
 * (owner, guest answer 6): the wordmark goes home.
 */
export function LinkNotActive({
  title,
  broke,
  survived,
  todo,
  action,
}: {
  title: string;
  broke: string;
  survived: string;
  todo: string;
  action?: ReactNode;
}) {
  return (
    <DoorShell tone="dead_end" title={title} quietTop>
      <div data-link-not-active="">
        <ErrorState title={title} broke={broke} survived={survived} todo={todo} actions={action} />
      </div>
    </DoorShell>
  );
}
