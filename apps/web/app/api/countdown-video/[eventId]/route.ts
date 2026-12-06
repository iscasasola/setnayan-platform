import { NextResponse, type NextRequest } from 'next/server';
import { saveCountdownSetup } from '@/lib/countdown-video-save.server';
import { countdownDownloadPath } from '@/lib/countdown-video-file';
import {
  countdownDownloadUrl,
  finalizeCountdownUpload,
  presignCountdownUpload,
  sendCountdownVideo,
} from '@/lib/countdown-video-file.server';

/**
 * /api/countdown-video/[eventId] — ⏳ THE EVENT ULTRA COUNTDOWN VIDEO'S ONE ROUTE (owner, planning session 7 Dec 2026).
 *
 * POST `{ op: 'save', setup }` — the couple's photos, their order, the optional line and the screen shape
 * (`saveCountdownSetup`, lib/countdown-video-save.server.ts: host · Event Ultra · open window · this event's photos
 * only, written on the couple's own session under RLS).
 * POST `{ op: 'presign', sizeBytes, shape }` · `{ op: 'finalize', key, shape }` · `{ op: 'send', vendorProfileId }` — the
 * finished MP4 (lib/countdown-video-file.server.ts): a single PUT into the event's private folder, a HEAD of what
 * landed, and the link posted into the couple's chat with their booked lights-and-sounds supplier.
 *
 * GET — THE ONE DOOR TO THE FILE (the link the supplier is sent): a host, or a member of a shop the couple sent it to
 * that is still booked, until the event day ends; a short-lived signed download. Anyone else is told plainly why not.
 *
 * 🧮 WHY A ROUTE AND NOT A SERVER ACTION: the server-action budget sits at its ceiling
 * (`apps/web/scripts/lint-server-action-budget.mjs`, CLAUDE.md "fold, never raise the ceiling"). The countdown's every
 * write — this save, and the finished file's upload and send in the next PR — folds into this ONE route, so the feature
 * costs no server action at all.
 *
 * Same-origin JSON only: a request whose Origin is another site, or whose body is not JSON, is refused before any read.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function refuse(reason: string, status: number) {
  return NextResponse.json({ ok: false, reason }, { status });
}

/** The browser's Origin must be this site's own. A request with no Origin header (not a browser form) is let through to the session checks. */
function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === req.nextUrl.host;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  if (!UUID_RE.test(eventId)) return refuse('Not found.', 404);
  if (!sameOrigin(req)) return refuse('Refused.', 403);
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return refuse('Refused.', 415);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return refuse("We couldn't read that. Try again.", 400);
  }
  const op = body && typeof body === 'object' ? (body as { op?: unknown }).op : null;
  const b = body as Record<string, unknown>;
  const result =
    op === 'save'
      ? await saveCountdownSetup(eventId, b.setup)
      : op === 'presign'
        ? await presignCountdownUpload(eventId, { sizeBytes: b.sizeBytes, shape: b.shape })
        : op === 'finalize'
          ? await finalizeCountdownUpload(eventId, { key: b.key, shape: b.shape })
          : op === 'send'
            ? await sendCountdownVideo(eventId, { vendorProfileId: b.vendorProfileId })
            : null;
  if (!result) return refuse('Refused.', 400);
  return NextResponse.json(result, { status: result.ok ? 200 : 422 });
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  if (!UUID_RE.test(eventId)) return new NextResponse('This countdown video is not here.', { status: 404 });
  const out = await countdownDownloadUrl(eventId);
  if (out.ok) return NextResponse.redirect(out.url, 302);
  // Signed out (a supplier opening the link on a new phone): sign in, then come straight back here.
  if (out.status === 401) {
    return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(countdownDownloadPath(eventId))}`, req.url), 302);
  }
  return new NextResponse(out.reason, {
    status: out.status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}
