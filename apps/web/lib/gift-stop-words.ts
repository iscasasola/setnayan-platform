/** What the owner reads when a teammate wanted to say yes and the shop had no gift left. No price, no fee. */
export function giftStopWords(who: { teammate: string | null; couple: string | null }): { title: string; body: string } {
  const teammate = who.teammate?.trim() || 'Your teammate';
  const couple = who.couple?.trim() || 'a couple';
  return {
    title: `${teammate} wants to agree to ${couple}, but there is no gift left`,
    body: 'Every booking needs at least 1 gift. Add one, then they can agree.',
  };
}
