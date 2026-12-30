/**
 * What the shop saw when it pressed "Send to the couple": the booking, the count and the difference. The server works the
 * numbers out again and sends nothing when they moved (`acceptPaxSurcharge`). One set of fields, for the chat's card and
 * for Decisions.
 */
export function GuestCountAskFields({ eventVendorId, threadId, livePax, deltaPhp }: { eventVendorId: string; threadId: string; livePax: number; deltaPhp: number }) {
  return (
    <>
      <input type="hidden" name="ask_the_couple" value="1" />
      <input type="hidden" name="event_vendor_id" value={eventVendorId} />
      <input type="hidden" name="thread_id" value={threadId} />
      <input type="hidden" name="live_pax" value={livePax} />
      <input type="hidden" name="delta_php" value={deltaPhp} />
    </>
  );
}
