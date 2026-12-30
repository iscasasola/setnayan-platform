import type { NextRequest } from 'next/server';
import { authVendorBearer } from '@/lib/api/vendor-bearer';
import { sendChatMessageCore, type SendMessageError } from '@/lib/chat-send';

// Native-facing plain-text send. The Expo app calls this with its Supabase
// session token; we scope a client to it and run sendChatMessageCore — the SAME
// accept-gate + couple-follow-up + FREE-vendor tier gate the web server action
// runs. No gating is re-implemented natively. Mirrors the Papic-gallery pattern.
export const dynamic = 'force-dynamic';

// Map the core's expected-gate codes to HTTP. 401 = auth; 403 = a gate the
// caller can't pass (declined / not accepted / FREE tier); 422 = bad payload;
// 404 = missing thread; 500 = an unexpected insert failure.
const STATUS_BY_CODE: Record<SendMessageError, number> = {
  empty: 422,
  too_long: 422,
  unauthenticated: 401,
  thread_not_found: 404,
  not_member: 403,
  declined: 403,
  followup_used: 403,
  not_accepted: 403,
  tier_free: 403,
  read_only: 403, // the hosts left this chat to be read by this seat
  attachment_invalid: 422,
  attachment_failed: 500,
  contact_blocked: 422, // off-platform contact info — caller edits + resends
  private_words_only: 422, // a private message is words only — send the file to everyone instead
  fee_words_only: 403, // a booking-fee top-up is overdue — words only until it is settled
  plus_unverified: 403, // a file is a ＋ tool — words only until the shop is verified
  private_recipient: 403, // the private recipient is not in this chat
  whisper_refused: 403, // a whisper nobody can hear, or from a non-host — refused, never sent to everyone
  tool_share_refused: 403, // a tool share from a shop that is not verified or does not hold that tool
  role_unread: 503, // the seat could not be read just now — nothing was sent; try again
  insert_failed: 500,
};

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ threadId: string }> },
) {
  const { threadId } = await params;
  const auth = await authVendorBearer(req);
  if (auth.response) return auth.response;

  let body = '';
  try {
    const json = (await req.json()) as { body?: unknown };
    body = typeof json.body === 'string' ? json.body : '';
  } catch {
    return Response.json({ error: 'invalid_json', message: 'Couldn’t read your request.' }, { status: 422 });
  }

  // 🏪 The supplier app's endpoint: the shop speaks, even when this login also hosts the event (owner, 11 Nov).
  const result = await sendChatMessageCore(auth.supabase, { threadId, body, asSide: 'vendor' });
  if (!result.ok) {
    return Response.json(
      { error: result.code, message: result.message },
      { status: STATUS_BY_CODE[result.code] ?? 400 },
    );
  }
  return Response.json({ ok: true });
}
