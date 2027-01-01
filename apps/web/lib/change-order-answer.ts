/**
 * ✋ WHO CAN ANSWER A CHANGE. A change to the agreed deal is proposed by one side and answered by the other. A supplier
 * the hosts added themselves has nobody on the other side, so nothing is asked there: the hosts change the price in
 * their own record. Told by the LINK to a shop, never by a stored mark, so a supplier who joins gets the button back.
 */
export const NOBODY_ANSWERS_A_CHANGE = 'This supplier has no shop on Setnayan, so nobody can answer a change. Change the price in your record instead.';

/**
 * A waiting ask nobody will ever answer. The shop reads the changes that carry its own id (row rule), and one asked
 * before the supplier had a shop carries none, also after they join.
 */
export function nobodyWillAnswer(co: { status: string; raised_by: string; vendor_profile_id: string | null }): boolean {
  return co.status === 'proposed' && co.raised_by === 'couple' && co.vendor_profile_id === null;
}
