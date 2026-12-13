import { menuHasDishes, type MenuMoment } from '@/lib/print-pieces';
import { DayTryAgain } from './day-doors';

/**
 * 🍽 THE MENU, WHOLE — on the day's Details page (the day template, owner-approved 8 Dec 2026; PR #8894 PLAN §3
 * Details "The menu, whole"). Every course with its dishes, read from what the couple wrote for print
 * (`events.print_details.menu`, `loadGuestMenu`). No dishes written → no section (empty means absent). A read that
 * failed says so, with Try again — never an empty menu.
 */
export const DAY_MENU_WORDS = { title: 'The menu', failed: 'Couldn’t load the menu.' } as const;

export function DayMenu({ menu }: { menu: readonly MenuMoment[] | 'failed' | null }) {
  if (menu === null) return null;
  if (menu === 'failed') {
    return (
      <section aria-label={DAY_MENU_WORDS.title} data-day-menu="failed" className="space-y-2">
        <p className="pahina-eyebrow">
          <span>{DAY_MENU_WORDS.title}</span>
        </p>
        <p role="alert" className="text-sn-lg text-terracotta-700">
          {DAY_MENU_WORDS.failed}
        </p>
        <DayTryAgain />
      </section>
    );
  }
  if (!menuHasDishes(menu)) return null;
  return (
    <section aria-label={DAY_MENU_WORDS.title} data-day-menu="" className="space-y-4">
      <p className="pahina-eyebrow">
        <span>{DAY_MENU_WORDS.title}</span>
      </p>
      <ol className="space-y-4">
        {menu
          .filter((m) => m.dishes.length > 0)
          .map((m, i) => (
            <li key={`${m.title}-${i}`} className="space-y-1">
              {m.title ? <h3 className="font-pahina text-sn-2xl font-medium text-ink">{m.title}</h3> : null}
              <ul className="space-y-0.5 text-sn-lg text-ink">
                {m.dishes.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </li>
          ))}
      </ol>
    </section>
  );
}
