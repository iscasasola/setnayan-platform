/**
 * 🪑👗 /dev/seat-plan-3d-lab — seat plan step E, the Carmina 3D room, on SYNTHETIC data with no database: the approved
 * drawing v8's own room (specs `prototypes/carmina_seat_plan_3d_2026-12-02/index.html` `ROOM`, `PEOPLE`) drawn by the
 * SHIPPED room (`SeatingLabLoader` → `seating-lab-3d.tsx` → `CarminaRoom`), and the guest's look sheet
 * (`app/[slug]/_components/seat-look-sheet.tsx`) — "Choose your look" saves into this page's state only.
 * `?dark=1` turns the app's dark mode on for this page (a /dev route never gets it from the theme rule), for the dark shots.
 * `?view=hair&fig=female|male` every hair style, each head from the front, three-quarters and the back (`hair-lab.tsx`).
 * `?view=cards&fig=female|male` every cut as the look sheet's close-up draws it: strips (`hair-cards.ts`) over a darker shell.
 * `?big=1` seats 230 guests on 25 tables, the phone budget's measuring plan. 404 in production.
 */
import { notFound } from 'next/navigation';
import { SeatPlan3dLab } from './seat-plan-3d-lab';
import { HairCardsLab, HairLab } from './hair-lab';

export default async function SeatPlan3dLabPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const sp = await searchParams;
  if (sp.view === 'hair') return <HairLab fig={sp.fig === 'female' ? 'female' : 'male'} />;
  if (sp.view === 'cards') return <HairCardsLab fig={sp.fig === 'female' ? 'female' : 'male'} />;
  return <SeatPlan3dLab big={sp.big === '1'} dark={sp.dark === '1'} />;
}
