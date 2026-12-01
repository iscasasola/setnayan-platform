import { Suspense, type ReactNode } from 'react';
import { Sk } from '@/components/skeletons';
import { liveStudioRoamEnabled } from '@/lib/live-studio-roam';
import { hubToolOpensCard, type HubToolService } from '@/lib/event-hub-tools';
import { HomeLiveCard } from '../../_components/home-cards/home-live-card';
import { HomeMusicCard } from '../../_components/home-cards/home-music-card';
import { HomeBoothCard } from '../../_components/home-cards/home-booth-card';
import { HomePlannerCard } from '../../_components/home-cards/home-planner-card';

/**
 * 🧩 HUB › TOOLS' SERVICE CARDS — the SAME cards Today grew in place (`home-cards/`, owner 2026-10-23 "every service as
 * a widget"), moved to Hub › Tools on 1 Dec 2026 (answer 5), IMPORTED, never copied or redrawn. Each reads its own facts
 * (a self-reading server card), streamed behind its tile; the rule for which card a service draws is Today's
 * (`paidCard` in `home-first-screen.tsx`): Planner, Music and Live stream when owned (Live stream only where the
 * unified controller is on), the Video booth when owned or open. Anything else opens the service's own page.
 */
export function hubToolCard(eventId: string, svc: HubToolService): ReactNode | null {
  if (!hubToolOpensCard(svc.key, svc.state)) return null;
  const named = { eventId, name: svc.name, brand: svc.brand };
  const card =
    svc.key === 'ai' ? (
      <HomePlannerCard {...named} />
    ) : svc.key === 'live' ? (
      liveStudioRoamEnabled() ? <HomeLiveCard {...named} /> : null
    ) : svc.key === 'music' ? (
      <HomeMusicCard {...named} />
    ) : (
      <HomeBoothCard {...named} owned={svc.state === 'owned'} />
    );
  if (!card) return null;
  return <Suspense fallback={<Sk className="h-24 w-full rounded-xl" />}>{card}</Suspense>;
}
