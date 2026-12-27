import { NextResponse, type NextRequest } from 'next/server';
import { loadLiveScreen } from '../../_lib/load-screen';
import { screenStamp } from '../../_lib/screen-stamp';

/**
 * GET /live/screen/now?v=<stamp> — "has anything on this screen changed?", asked by the venue TV every few seconds in
 * place of drawing its whole page again.
 *
 * It is the page's own loader with the page's own cookie: a screen gets here exactly what `/live/screen` would draw for
 * it, and a device that is not paired gets "unpaired" and nothing else. The same stamp → only the stamp goes back;
 * another one → the new picture with it. A refused read is an outage (503): the TV keeps its picture.
 */
export const dynamic = 'force-dynamic';

const FRESH = { 'Cache-Control': 'private, no-store' };

export async function GET(req: NextRequest) {
  const loaded = await loadLiveScreen();
  if (loaded.state === 'down') return NextResponse.json({ error: 'down' }, { status: 503, headers: FRESH });
  const v = screenStamp(loaded);
  return NextResponse.json(req.nextUrl.searchParams.get('v') === v ? { v } : { v, loaded }, { headers: FRESH });
}
