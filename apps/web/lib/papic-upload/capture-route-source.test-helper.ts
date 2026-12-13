/**
 * A CAPTURE ROUTE'S SOURCE, AS ONE TEXT — for guards that read a Papic capture route as text.
 *
 * Until app 1.1 PR 2 (record a shot when it lands) each capture route held its whole sign / record / attach body.
 * That PR moved each body, unchanged, into ONE lane module the route and the cookie-less /api/papic/landed both
 * call (`runGuestCaptureOp`, `runVendorCaptureOp`, `runSeatCaptureOp`). A guard still reading the route alone would
 * scan a thin file and fail, or worse, pass on what is left. So every such guard reads the route THEN its lane: the
 * same order the code runs in (the route's auth and parse, then the lane's ops).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Each capture route and the lane module it hands every op to. */
export const CAPTURE_LANE_OF: Readonly<Record<string, string>> = {
  'app/api/papic/guest-capture/route.ts': 'lib/papic-upload/guest-lane.server.ts',
  'app/api/vendor/papic-capture/route.ts': 'lib/papic-upload/vendor-lane.server.ts',
  'app/api/papic/seat-capture/route.ts': 'lib/papic-upload/seat-lane.server.ts',
};

/** `rel` (apps/web-relative) read raw — plus its lane module when `rel` is a capture route. */
export function readCaptureSource(web: string, rel: string): string {
  const own = readFileSync(join(web, rel), 'utf8');
  const lane = CAPTURE_LANE_OF[rel];
  return lane ? `${own}\n${readFileSync(join(web, lane), 'utf8')}` : own;
}
