import { Ghost, Screen, Sk } from '@/components/skeletons';
import u from './unihome.module.css';

/**
 * unihome-ghost.tsx — 👻 MY HOME WHILE IT READS (Phase 8 · Host 3, board
 * `build-sessions/phase8-layouts-2026-12-08/layout-home-dashboard.html`, "My Home · Loading" frames at 375 and 1440,
 * light and dark: "NEW (look): a Ghost. Today the page draws nothing while it loads." The board's note: "A Ghost: the
 * name line, “Yours”, a grey photo block and two grey rows.")
 *
 * It is `Unihome`'s own frame, built from the same CSS module, so the page lands on top of it without a jump:
 *   · the name line — not known here, so grey (`.who`'s height);
 *   · "Yours" — fixed words, shown at once; the tally beside it is grey;
 *   · the soonest event's photo — a grey block at the photo's own 210 px and corners;
 *   · two grey rows on the list's own row frame (46 px thumbnail, name, sub-line);
 *   · "Create an event" in its floating place, grey: a loading screen has nothing to press.
 * Nothing else. The shell (rail, top bar, bottom bar) is already on screen and is not drawn again.
 *
 * 🔒 app/dashboard/(launcher)/my-home-waits-on-its-own-ghost.test.ts
 */
export function UnihomeGhost() {
  return (
    <div className={u.page} data-unihome-ghost="">
      <div className={u.col}>
        <Screen label="Loading your events" className="">
          <header className={u.yhead} data-unihome-ghost-head="">
            <Sk className="my-0.5 h-3 w-32 rounded" />
            <div className={u.r1}>
              <Ghost known="Yours" textClassName={u.yt} />
              <span className={u.ct}>
                <Sk className="h-4 w-36 max-w-full rounded" />
              </span>
            </div>
          </header>

          <div className={u.heroWrap} data-unihome-ghost-photo="">
            <Sk className={u.ghostPhoto} />
          </div>

          <div className={u.ylist} data-unihome-ghost-rows="">
            {[0, 1].map((i) => (
              <div key={i} className={u.yr}>
                <span className={u.th}>
                  <Sk />
                </span>
                <span className={u.tx}>
                  <Sk className="h-4 w-40 max-w-full rounded" />
                  <Sk className="mt-1.5 h-3 w-28 rounded" />
                </span>
              </div>
            ))}
          </div>
        </Screen>
      </div>

      <div className={u.create} aria-hidden data-unihome-ghost-create="">
        <Sk className="h-11 w-44 rounded-full" />
      </div>
    </div>
  );
}
