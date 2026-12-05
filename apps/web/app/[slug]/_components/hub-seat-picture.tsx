import { GuestSeatMap } from '@/app/_components/guest-seat-map';
import { YourSeatRoom } from '../find-seat/_components/your-seat-room';
import { seatViewParts } from '@/lib/guest-seat-view';
import type { GuestSeatMap as HubSeatMap } from '../_lib/types';
import { SeatFloorPlan } from './your-seat-styles';

/**
 * 🧭 The hub's map is "Your seat"'s (owner, 5 Dec 2026: "Yes, use it"): the room in its real shape, the dotted path
 * from the entrance with the guest walking it, and — the couple's Both, with the 3D room open — the 2D | 3D switch, the
 * room growing out of the map and the view following them from the door to their chair. The couple's "3D walk only"
 * keeps the printed plan here (their map is not shown).
 */
export function HubSeatPicture({
  picture,
  targetTableId,
  plan,
  tableLabel,
}: {
  picture: NonNullable<HubSeatMap['picture']>;
  targetTableId: string;
  plan: string;
  tableLabel: string;
}) {
  const parts = seatViewParts(picture.seatView, Boolean(picture.sceneUrl));
  if (!parts.map || picture.tables.length === 0) return <SeatFloorPlan plan={plan} tableLabel={tableLabel} />;
  if (parts.walk === 'link' && picture.sceneUrl) {
    return (
      <YourSeatRoom
        tables={picture.tables}
        entrance={picture.entrance}
        targetTableId={targetTableId}
        booths={picture.booths}
        room={picture.roomShape}
        sceneUrl={picture.sceneUrl}
        avatarHref={picture.avatarHref}
      />
    );
  }
  return (
    <GuestSeatMap
      look="theme"
      tables={picture.tables}
      entrance={picture.entrance}
      targetTableId={targetTableId}
      booths={picture.booths}
      room={picture.roomShape ?? undefined}
      walk={1}
    />
  );
}
