/**
 * /indexnow-key.txt — the IndexNow key, public by design (lib/indexnow.ts). Bing fetches it to prove a page
 * list sent to it came from whoever runs setnayan.com. A route, not a public/ file, so the key has one home.
 */
import { INDEXNOW_KEY } from '@/lib/indexnow';

export const dynamic = 'force-static';

export function GET(): Response {
  return new Response(INDEXNOW_KEY, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' },
  });
}
