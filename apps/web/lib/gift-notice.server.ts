import 'server-only';
import { GIFTS_SENT_HASH, giftNoticeBody, giftNoticeTitle } from '@/lib/gift-record';
import { emitNotification } from '@/lib/notification-emit';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';

/** Where "Gifts sent to you" is: the Maker's E-Gifts item, with the list open (`#gifts-sent`). The notice and the E-Gifts page both open it. */
export const giftsSentHref = (eventId: string) => `/dashboard/${eventId}/launch?tool=details&item=gifts#${GIFTS_SENT_HASH}`;

/**
 * 🔔 A GUEST SAID THEY SENT A GIFT → THE COUPLE'S BELL (guest walk, 25 Dec 2026). The record was kept and nobody was
 * told. The same recipients as an RSVP (`event_members`, member type "couple", each account once), in the app only. Called
 * for a NEW record, after the guest has their answer. Never throws: the gift is already kept.
 */
export async function tellTheCoupleOfAGift(
  eventId: string,
  gift: { giverName: string; amountPhp: number; wishName: string | null },
): Promise<void> {
  try {
    const { data, error } = await createAdminClient()
      .from('event_members')
      .select('user_id')
      .eq('event_id', eventId)
      .eq('member_type', 'couple');
    if (error) {
      logQueryError('tellTheCoupleOfAGift', error, { event_id: eventId }, 'graceful_degrade');
      return;
    }
    const hosts = new Set((data ?? []).map((m) => m.user_id as string | null).filter((id): id is string => Boolean(id)));
    for (const userId of hosts) {
      await emitNotification({
        userId,
        type: 'guest_gift_told',
        title: giftNoticeTitle(gift.giverName),
        body: giftNoticeBody(gift.amountPhp, gift.wishName),
        relatedUrl: giftsSentHref(eventId),
        eventId,
      });
    }
  } catch (e) {
    console.error('[gift] telling the couple failed:', e);
  }
}
