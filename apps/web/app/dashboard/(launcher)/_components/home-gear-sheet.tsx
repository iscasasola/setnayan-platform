'use client';

import Link from 'next/link';
import { useState } from 'react';
import { BookOpen, ChevronRight, ExternalLink, Link2, PenLine, Plus, Sparkles } from 'lucide-react';
import { MenuSettingsButton } from '@/app/_components/menu-settings-button';
import { SettingsSection } from '@/app/_components/settings/settings-section';
import { profileInitials } from '@/app/u/_components/profile-header';
import { pictureFrameStyle, type PictureFrame } from '@/lib/picture-frame';
import { homeGearSections, type HomeGearRow, type HomeGearShops, type HomeStoryDoors } from '@/lib/home-gear';
import g from './home-gear-sheet.module.css';

/**
 * home-gear-sheet.tsx — ⚙ MY HOME (owner 2 Dec 2026, DECISION_LOG "MY HOME SIMPLER: YES TO ALL 10" answer 6 and "MY HOME
 * SIMPLER DRAWING APPROVED"; drawing `prototypes/my_home_simpler_2026-12-02/` frame 4).
 *
 * My Home's ONE settings place: Profile (photo, frame, name, @handle) · Public page · Shops (View your shop page, and
 * Create your own shop when the account may open one) · Your story (Untold · Told). The rows are `lib/home-gear.ts`'s;
 * this file only draws them. Each row is one tap to the shipped page that changes or shows that thing — never a second
 * editor.
 *
 * THE DOOR AND THE FRAME ARE THE HOUSE ⚙'s (`MenuSettingsButton`, menu `myhome`): the 44-px icon-only ⚙ at the right
 * end of the name line (`data-first-row`), rising into the ONE settings screen (Settings v2, owner 13 Nov: every ⚙ rises
 * the same way). One mount: `HomeProfile`.
 *
 * NOT HERE, ON PURPOSE: Billing, Appearance, Help, Show me around, other accounts and Sign out — they stay behind the
 * top-right photo (frame 5, unchanged), so nothing lives in two places.
 * 🔒 ./home-gear-sheet.test.ts
 */
export function HomeGearSheet({
  me,
  handle,
  publicAddress,
  shops,
  storyDoors,
}: {
  me: { name: string; photoUrl: string | null; photoFrame?: PictureFrame | null };
  handle: { slug: string | null; publicOn: boolean | null };
  publicAddress: string;
  shops?: HomeGearShops | null;
  storyDoors?: HomeStoryDoors;
}) {
  const [open, setOpen] = useState(false);
  const sections = homeGearSections({ handle, publicAddress, shops, storyDoors });
  return (
    <MenuSettingsButton menu="myhome" open={open} onOpenChange={setOpen}>
      <div className="px-4 pb-6" data-home-gear-sheet="">
        {sections.map((s) => (
          <SettingsSection key={s.key} title={s.title} data={`home-gear-${s.key}`}>
            {s.unread ? (
              <p role="status" className={g.unread} data-home-gear-unread={s.key}>
                {s.unread}
              </p>
            ) : null}
            {s.rows.map((r) => (
              <GearRow key={r.key} row={r} me={me} onGo={() => setOpen(false)} />
            ))}
          </SettingsSection>
        ))}
      </div>
    </MenuSettingsButton>
  );
}

const ICON = { link: Link2, plus: Plus, untold: BookOpen, told: Sparkles } as const;
const END = { pen: PenLine, chevron: ChevronRight, external: ExternalLink } as const;

function GearRow({ row, me, onGo }: { row: HomeGearRow; me: { name: string; photoUrl: string | null; photoFrame?: PictureFrame | null }; onGo: () => void }) {
  const End = END[row.end];
  const title = row.lead.kind === 'me' ? me.name : row.title;
  return (
    <Link href={row.href} onClick={onGo} className={g.row} data-home-gear-row={row.key}>
      <Lead row={row} me={me} />
      <span className={g.words}>
        <span className={g.title}>{title}</span>
        <span className={g.line}>{row.line}</span>
      </span>
      <End aria-hidden className={g.end} strokeWidth={1.9} />
    </Link>
  );
}

function Lead({ row, me }: { row: HomeGearRow; me: { name: string; photoUrl: string | null; photoFrame?: PictureFrame | null } }) {
  const lead = row.lead;
  if (lead.kind === 'me') {
    return (
      <span aria-hidden className={g.photo}>
        {me.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- a presigned photo, the account sheet's own way
          <img src={me.photoUrl} alt="" width={44} height={44} style={pictureFrameStyle(me.photoFrame ?? null)} />
        ) : (
          profileInitials(me.name)
        )}
      </span>
    );
  }
  if (lead.kind === 'shop') {
    return (
      <span aria-hidden className={g.photo}>
        {lead.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- a presigned logo, the account sheet's own way
          <img src={lead.logoUrl} alt="" width={44} height={44} />
        ) : (
          profileInitials(lead.name)
        )}
      </span>
    );
  }
  const Icon = ICON[lead.icon];
  return (
    <span aria-hidden className={g.mark}>
      <Icon strokeWidth={1.9} />
    </span>
  );
}
