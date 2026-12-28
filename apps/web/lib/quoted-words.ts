/** A person's own words inside our sentence: “They said today”. Their last full stop goes, because ours follows. */
export function quotedWords(words: string): string {
  return `“${words.trim().replace(/(?<!\.)\.$/, '')}”`;
}
