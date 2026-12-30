/**
 * WHO HOLDS A CLIENT, from the shop's live seats (`lib/shop-notice.server.ts` reads them).
 *
 * The person the conversation is with comes first, whatever their rank from Account Manager up: the client is with one
 * person. Only with nobody named there does the card speak: every Account or Branch Manager it gives the client to.
 * A handler whose seat is paused is not among the live seats, so the card's people are told instead.
 */
export function holdersOfTheClient(input: {
  seats: ReadonlyArray<{ vendor_team_member_id: string; user_id: string; role: string }>;
  /** `chat_shop_team_user_ids`: everybody in the shop who may read this client. */
  withClient: readonly string[];
  handlerSeat: string | null;
}): string[] {
  const live = input.seats.filter((s) => s.role !== 'viewer');
  const handler = live.find((s) => s.vendor_team_member_id === input.handlerSeat);
  if (handler) return [handler.user_id];
  return [...new Set(live.filter((s) => s.role === 'agent' && input.withClient.includes(s.user_id)).map((s) => s.user_id))];
}

/** Is this client with a live seat that is not this person's? A paused or unnamed holder is nobody: the card speaks. */
export const withSomebodyElse = (
  handlerSeat: string | null,
  live: ReadonlyArray<{ vendor_team_member_id: string; user_id: string }>,
  userId: string,
): boolean => {
  const holder = live.find((s) => s.vendor_team_member_id === handlerSeat);
  return holder !== undefined && holder.user_id !== userId;
};
