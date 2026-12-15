import { Sk } from '@/components/skeletons';
import { ToolPageGhost, ToolPinGhost, ToolRowsGhost } from '../../../_components/tool-page-ghost';

/**
 * /vendor-dashboard/shop/qrs/[code] — one of My QRs while it reads (Phase 8 · Supplier 1, board
 * `build-sessions/phase8-layouts-2026-12-08/layout-qr-share-card.html` § "Supplier · one of My QRs", Loading frame:
 * "Ghost: the plate shimmers at its real size; the row words show at once").
 *
 * Draws what `page.tsx` + `MyQrCode` draw: the pinned row (the code's name and its address are read, so grey), the
 * shared `QrCard` (`app/_components/qr-card.tsx`) — its 200 px white plate, the name, the line and the equal button row
 * at their real sizes, all grey (nothing fake to scan) — then "Print it" with its two rows, whose words never change.
 * "Scan or tap" is drawn only for Your page, and which code this is is not known here, so it is not promised.
 */
export default function MyQrCodeLoading() {
  return (
    <ToolPageGhost name="my-qr" label="Loading your code">
      <ToolPinGhost sub />
      <div className="mt-3 flex flex-col items-center gap-2.5 py-1.5" data-qr-card-ghost="">
        <Sk className="h-[200px] w-[200px] rounded-lg" />
        <Sk className="h-5 w-40 rounded" />
        <Sk className="h-3.5 w-60 max-w-full rounded" />
        <div className="grid w-full grid-cols-3 gap-2">
          <Sk className="h-11 rounded-full" />
          <Sk className="h-11 rounded-full" />
          <Sk className="h-11 rounded-full" />
        </div>
      </div>
      <ToolRowsGhost
        label="Print it"
        rows={[
          { title: 'Door print', line: 'We are part of Setnayan, with this code' },
          { title: 'Prints', line: 'This code on your cards, stickers and posters' },
        ]}
      />
    </ToolPageGhost>
  );
}
