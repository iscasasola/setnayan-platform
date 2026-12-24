/**
 * Does this reply decline the whole event? `cantTicked` = parts ticked as "can't make", `parts` = parts on the
 * invitation. The same reading as `resolveChapterReply`: some parts but not all = still coming.
 */
export function declinesEveryPart(answer: unknown, cantTicked: number, parts: number): boolean {
  return answer === 'declined' && (cantTicked === 0 || cantTicked >= parts);
}
