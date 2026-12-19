import { Award, Ticket } from 'lucide-react';
import { Fold } from '@/app/_components/fold';
import { DatesRow } from '@/app/vendor-dashboard/customers/_components/dates-row';
import { BadgeUpgradesSection, type BadgeUpgradesSectionData } from '@/app/vendor-dashboard/subscription/_components/badge-upgrades-section';
import { formatCount } from '@/lib/format-number';
import { FREE_FEE_SUBLINE, FREE_FEE_TITLE, freeFeeSummary, rewardSourceWords, rewardWords, type GrantedReward, type RewardNames } from '@/lib/badge-rewards';
import { manilaDayOf, offerDayWords } from '@/lib/personal-invite-offer';

/**
 * 🏅 BADGE REWARDS — ONE HOME, THE BADGES TILE (the 15 Dec 2026 audit of the six Shop tiles: "Badge rewards are split
 * across Badges, Promote and Plan"; owner approved doing it after 18 Dec). Everything a badge gave the shop, in one
 * place, under the badges that gave it:
 *
 *   Badge rewards
 *   Free booking fee · Your next customer                     N     (was Promote › Gifts)
 *   Rewards earned ▾ · each gift a badge added, each free fee's story (was Promote › Gifts › "Badge rewards")
 *   Your upgrades ⓘ · four weeks of an add-on, Ready until Start     (was Plan › "Your upgrades")
 *
 * Nothing is re-coded: the rows, their words (`lib/badge-rewards.ts`) and the upgrades section with its one write
 * (`startBadgeUpgrade`) moved as they were. The gifts themselves stay in Promote › Gifts' stock (a ticket's "🏅 N badge
 * reward" says how much of it a badge gave); Promote and Plan each keep one small link here and nothing more.
 * Presentational: every value arrives read; `granted: null` = could not be read (said, never "none").
 * 🔒 app/vendor-dashboard/shop/each-shop-tile-holds-one-kind.test.ts
 */
const icFee = <Ticket aria-hidden className="h-[18px] w-[18px] flex-none text-[color:var(--m-slate-2)]" strokeWidth={1.75} />;
const icReward = <Award aria-hidden className="h-[18px] w-[18px] flex-none text-[color:var(--m-slate-2)]" strokeWidth={1.75} />;

/** The Manila day in the page's one phrasing ("4 Dec 2026"), by pure arithmetic — the same on every runtime. */
function rewardDay(iso: string): string {
  const d = manilaDayOf(iso);
  return d ? offerDayWords(d) : '';
}

export function BadgeRewards({
  granted,
  names,
  upgrades,
}: {
  /** Every reward a badge gave this shop, newest first; null = the read failed. */
  granted: GrantedReward[] | null;
  names: RewardNames;
  upgrades: BadgeUpgradesSectionData;
}) {
  const fee = granted ? freeFeeSummary(granted) : null;
  const stockRewards = granted?.filter((g) => g.kind !== 'fee_waiver') ?? [];
  return (
    <section id="rewards" className="mt-8 scroll-mt-24" data-badge-rewards="" aria-labelledby="badge-rewards-h">
      <h2 id="badge-rewards-h" className="sn-sec">
        Badge rewards
      </h2>
      <p className="mt-1 text-sn-base leading-snug text-[color:var(--m-slate-2)]" data-badge-rewards-what="">
        What your badges gave you. A gift for your couples waits in Promote › Gifts; a free booking fee is used by itself
        on your next booking that would carry a fee.
      </p>
      <div className="mt-2">
        <DatesRow
          data="badge-rewards-free-fee"
          lead={icFee}
          title={FREE_FEE_TITLE}
          line={fee === null ? 'Couldn’t read your badge rewards right now' : FREE_FEE_SUBLINE}
          strong={fee ? formatCount(fee.waiting) : null}
        />
      </div>
      {/* No reward earned yet: the fold isn't drawn until there is one. A failed read still says so. */}
      {granted?.length !== 0 ? (
        <div className="border-t border-ink/10" data-badge-rewards-fold="">
          <Fold title="Rewards earned" line={granted === null ? 'Couldn’t load — nothing is lost' : formatCount(granted.length)} data="badge-rewards-earned">
            <div className="pb-3">
              {granted === null ? (
                <p className="py-2 text-sn-md text-[color:var(--m-slate-2)]" role="status">
                  Your badge rewards couldn&rsquo;t load. Reload to try again — nothing you earned has changed.
                </p>
              ) : (
                <>
                  {stockRewards.map((g) => (
                    <DatesRow
                      key={g.rewardId}
                      data="badge-reward-row"
                      lead={icReward}
                      title={rewardWords({ kind: g.kind, units: g.units }, names)}
                      line={`${rewardDay(g.grantedAt)} · ${rewardSourceWords(g.key)}`}
                      badge={{ tone: 'ok', word: 'Badge reward' }}
                    />
                  ))}
                  {fee?.history.map((h) => (
                    <DatesRow
                      key={h.rewardId}
                      data="badge-reward-free-fee-row"
                      lead={icFee}
                      title={<span aria-label={h.sentence}>{h.title}</span>}
                      line={h.line}
                      badge={{ tone: h.state === 'waiting' ? 'ok' : 'quiet', word: h.state === 'used' ? 'Used' : h.state === 'revoked' ? 'Taken back' : 'Waiting' }}
                    />
                  ))}
                </>
              )}
            </div>
          </Fold>
        </div>
      ) : null}
      <BadgeUpgradesSection data={upgrades} />
    </section>
  );
}
