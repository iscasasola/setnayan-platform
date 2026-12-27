import { InfoTip } from '@/app/_components/info-tip';
import { AREA_LEVEL_WORD, AREA_UNSET_WORD } from '@/lib/delegate-areas';
import {
  COORDINATOR_SWITCH_LABEL,
  OWN_ACCESS_TIP,
  OWN_SWITCH_OFF_LINE,
  OWN_SWITCH_TIP,
  accessDayLabel,
  askableParts,
  type OwnAccess,
} from '@/lib/people-with-access';
import { AskTheHosts } from './ask-the-hosts';

/**
 * your-access.tsx — 🪪 YOUR ACCESS — a HELPER's own seat, READ-ONLY, the first row of Home's ⚙ Event Settings (owner 2026-10-31,
 * DECISION_LOG "A HELPER SEES THEIR OWN ACCESS AS THE FIRST ROW OF HOME ⚙ EVENT SETTINGS"). The same cells the hosts'
 * row for this person draws (`ownAccessOf` → `areaCells`), as WORDS: nothing here is pressable, so nothing is framed —
 * no toggle, no pill, a divider between parts (frames only on what you press). The role (and until when) is the one
 * visible line; what View · Edit · Off mean is its ⓘ.
 *
 * 🔀 A coordinator's access is the hosts' ONE switch: that line comes first, then only the parts it opens. A part that is
 * closed is never listed beside it as a second Off; Ask the hosts still offers every part they could be given.
 *
 * Its own file, beside People with access (the hosts' editor of the same cells): it imports no action, so it draws
 * wherever a seat's own access is read — and a test can render it.
 *
 * 🪪 ASK THE HOSTS (owner 2026-10-31, "yes"): the ONE press here besides the ⓘ, under the parts ("then at the bottom") —
 * `AskTheHosts` opens its own sheet; the parts themselves stay words. Not drawn when there is nothing more to ask for.
 */
export function YourAccess({ access, eventId, askedAt = null }: { access: OwnAccess; eventId: string; askedAt?: string | null }) {
  const oneSwitch = access.coordinatorSwitch;
  const parts = oneSwitch === null ? access.areas : oneSwitch === 'on' ? access.areas.filter((c) => c.choice !== 'off') : [];
  return (
    <div data-your-access="" className="space-y-1">
      <p className="text-[12.5px] text-ink/70" data-your-access-role="">
        <InfoTip label={`${access.roleWord}${access.lastDay ? ` · until ${accessDayLabel(access.lastDay)}` : ''}`} align="start">
          {oneSwitch === null ? OWN_ACCESS_TIP : OWN_SWITCH_TIP}
        </InfoTip>
      </p>
      {oneSwitch !== null ? (
        <p className="flex min-h-11 items-center justify-between gap-3 py-1 text-[13px] text-ink/75" data-your-access-switch={oneSwitch}>
          <span className="min-w-0">{COORDINATOR_SWITCH_LABEL}</span>
          <span className="shrink-0 font-medium text-ink">{oneSwitch === 'on' ? 'On' : 'Off'}</span>
        </p>
      ) : null}
      {oneSwitch === 'off' ? <p className="text-[13px] text-ink/70">{OWN_SWITCH_OFF_LINE}</p> : null}
      <ul className="divide-y divide-ink/5" data-your-access-areas="">
        {parts.map((cell) => (
          <li key={cell.area} className="flex min-h-11 items-center justify-between gap-3 py-1" data-area={cell.area} data-level={cell.choice}>
            <span className="min-w-0 text-[13px] text-ink/75">{cell.label}</span>
            <span className={`shrink-0 text-[13px] ${cell.choice === 'off' ? 'text-ink/70' : 'font-medium text-ink'}`}>
              {cell.unset ? AREA_UNSET_WORD : AREA_LEVEL_WORD[cell.choice]}
            </span>
          </li>
        ))}
      </ul>
      {askableParts(access.areas).length > 0 ? (
        <div className="pt-2" data-your-access-ask="">
          <AskTheHosts eventId={eventId} areas={access.areas} askedAt={askedAt} />
        </div>
      ) : null}
    </div>
  );
}
