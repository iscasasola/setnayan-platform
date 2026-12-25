/** A name at the end of a sentence: "Cruz Catering" gets its full stop, "Cruz Catering Co." already has one. */
export function endSentence(name: string): string {
  const n = name.trimEnd();
  return /[.!?…]$/.test(n) ? n : `${n}.`;
}
