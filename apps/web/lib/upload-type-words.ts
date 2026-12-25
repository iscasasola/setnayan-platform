/** "PNG, JPG or WEBP" — the accepted types as a person says them. */
export function typeWordsOf(types: readonly string[]): string {
  const said: Record<string, string> = { jpeg: 'JPG', quicktime: 'MOV', mpeg: 'MP3', 'svg+xml': 'SVG', msword: 'Word' };
  const word = (t: string) => {
    const end = t.replace(/^.*\//, '');
    if (t === 'audio/mp4') return 'M4A';
    return said[end] ?? (end.includes('wordprocessingml') ? 'Word' : end.toUpperCase());
  };
  const names = [...new Set(types.map(word))];
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : (names[0] ?? '');
}
