import Link from 'next/link';
import { ToolPin } from '@/app/vendor-dashboard/_components/tool-page';
import { Bell, CircleHelp, FileText, LayoutTemplate, Repeat, UserRound, Users, Wallet, Wrench } from 'lucide-react';
import { PushToggle } from '../notifications/push-toggle';
import type { PayoutReadiness } from '@/lib/deposit-pay-step';
import { PAYMENT_OPTIONS_HREF } from '../_components/payout-method-nudge';
import { formatCount } from '@/lib/format-number';
import { routes } from '@/lib/routes';
import { YOUR_PAGE_HREF } from '../shop/_components/shop-gear-sections';
import { Fold } from '@/app/_components/fold';
import { DatesRow } from '../customers/_components/dates-row';
import { HelpSheetRow } from './_components/help-sheet';
import { POLICY_LINKS } from '@/lib/policy-links';
import type { ShopToolShelf } from '../shop/shop-tool-shelves';

/**
 * SETTINGS — the screen (simpler supplier dashboard step 6; prototype SCREENS.settings). Presentational: every value
 * arrives read, every row opens a page that already exists. The page and `/dev/supplier-plan-lab` both mount it.
 *
 * ⛔ NO SIGN OUT HERE, although the prototype draws one. Owner 2026-08-13: *"sign out lives under the avatar and
 * nowhere else"* — held by `app/_components/auth/seam-invariants.test.ts`. The avatar sheet carries it.
 *
 * 📜 THE POLICIES, AS SMALL PRINT UNDER THE LIST (sweep 2026-10-19, row A2 — App Store 5.1.1(i)). The same four links,
 * in the same order and words, as the ☰ drawer's small print, read from the one list in `lib/policy-links.ts`. Plain
 * links, no frame: the drawer draws them as text, and so does this. Outside the `manager` gate on purpose — a scoped
 * team member is a signed-in person too. Account deletion is the Account row (`/dashboard/profile` › Delete my
 * account). Held by `lib/every-signed-in-menu-reaches-the-policies.test.ts`.
 */
export function SettingsView({
  unread,
  manager,
  payout,
  tools,
  helpOpen = false,
}: {
  /** `null` = the count could not be read (`readUnreadNotificationCount`) — said, never drawn as "nothing new". */
  unread: number | null;
  /** Owner or admin — a scoped team member sees Account · Notifications · Help · Your events only. */
  manager: boolean;
  payout: PayoutReadiness;
  tools: readonly ShopToolShelf[];
  /** Arrived from `/vendor-dashboard/help` (`?help=1`): the Help sheet opens at once. */
  helpOpen?: boolean;
}) {
  const toolCount = tools.reduce((n, g) => n + g.tools.length, 0);
  const ic = (Icon: typeof Bell) => <Icon aria-hidden className="h-[18px] w-[18px] flex-none text-[color:var(--m-slate-2)]" strokeWidth={1.75} />;

  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-16 sm:px-6" data-settings-screen="">
      {/* ‹ + the title, the one pinned row (final check B18). Risen from the avatar, the layer's head names it instead. */}
      <ToolPin route="/vendor-dashboard/settings" inPlace title="Settings" />
      {/* 🧭 FIVE TABS (owner 1 Dec 2026; drawing `supplier_five_tabs_2026-12-01` frame `shop-settings`): Settings is the
          Shop's sixth tile and holds what a supplier sets once — Your page · Papers · Getting paid · Notifications (ONE
          push switch; the list itself is the bell) · Team · More tools · Help · Account. The Shop cover ⚙ and Today ⚙
          left; their rows live here. */}
      <div className="mt-1" data-settings-rows="">
        {manager ? (
          <>
            <DatesRow data="settings-your-page" tour="shop-your-page" lead={ic(LayoutTemplate)} title="Your page" line="Look, link, reviews" href={YOUR_PAGE_HREF} />
            <DatesRow data="settings-papers" lead={ic(FileText)} title="Papers" line="Your papers and their dates" href={`${routes.vendorDashboard.profile()}#docs`} />
            <DatesRow
              data="settings-getting-paid"
              lead={ic(Wallet)}
              title="Getting paid"
              line={
                payout === 'ready'
                  ? 'Couples can see how to pay you'
                  : payout === 'in_review'
                    ? 'Waiting for Setnayan’s review'
                    : payout === 'none'
                      ? 'Not set up yet — couples can’t see how to pay you'
                      : 'How couples pay you'
              }
              badge={payout === 'none' ? { tone: 'wait', word: 'Set up' } : payout === 'in_review' ? { tone: 'quiet', word: 'Checking' } : null}
              href={PAYMENT_OPTIONS_HREF}
            />
          </>
        ) : null}

        <div className="border-t border-[color:var(--m-line)]" data-settings-fold="notifications" id="notifications">
          <Fold
            title="Notifications"
            line={
              unread === null
                ? 'This phone’s push switch · couldn’t count what’s new just now'
                : unread > 0
                  ? `This phone’s push switch · ${formatCount(unread)} new in the bell`
                  : 'This phone’s push switch'
            }
            lead={<span className="mr-1 flex">{ic(Bell)}</span>}
            data="settings-notifications"
          >
            <div className="py-2" data-settings-push="">
              <PushToggle />
            </div>
          </Fold>
        </div>

        {manager ? (
          <>
            <DatesRow data="settings-team" lead={ic(Users)} title="Team" line="Who helps you, and what each can do" href={routes.vendorDashboard.team()} />
            <div className="border-t border-[color:var(--m-line)]" data-settings-fold="more-tools" id="more-tools">
              <Fold title="More tools" line={`${formatCount(toolCount)} · what couples see · with others · protection`} lead={<span className="mr-1 flex">{ic(Wrench)}</span>} data="settings-more-tools">
                <div className="pb-3">
                  {tools.map((g) => (
                    <div key={g.key} data-settings-tools={g.key}>
                      <p className="home-k2 pt-3">{g.label}</p>
                      {g.tools.map((t) => (
                        <DatesRow key={t.href} data="settings-tool" title={t.label} line={t.sub} href={t.href} />
                      ))}
                    </div>
                  ))}
                </div>
              </Fold>
            </div>
          </>
        ) : null}

        {/* Help opens in place as the shared Sheet (final check B6); /vendor-dashboard/help forwards here with it open. */}
        <HelpSheetRow lead={ic(CircleHelp)} initialOpen={helpOpen} />
        <DatesRow data="settings-account" lead={ic(UserRound)} title="Account" line="Profile · password · delete account" href="/dashboard/profile" />
        <DatesRow data="settings-switch" lead={ic(Repeat)} title="Your events" line="Switch to Home — the events you plan yourself · another shop from the account menu" href="/dashboard?hub=1" />
      </div>
      <div className="mt-4 border-t border-[color:var(--m-line)] pt-1">
        <nav aria-label="Policies" className="-mx-1.5 flex flex-wrap gap-x-1 text-[13px] text-[color:var(--m-slate-2)]" data-settings-policies="">
          {POLICY_LINKS.map((p) => (
            <Link key={p.href} href={p.href} className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-1.5 hover:text-ink hover:underline">
              {p.label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
