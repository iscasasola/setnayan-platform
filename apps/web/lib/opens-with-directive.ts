/**
 * opens-with-directive.ts — does a source file open with `'use client'` / `'use server'`? For the source-reading guards.
 *
 * The directive must be the first statement; whitespace and comments may come before it.
 *
 * A linear scan, on purpose. Seven guards carried a regex of this shape instead:
 *
 *     ^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/[^\n]*\n\s*)*['"]use client['"]
 *
 * When the directive is missing, its lazy `[\s\S]*?` may stretch past the first `*\/` to ANY later one, so the
 * retries grow exponentially with the number of block comments in the file: ~24 s on `lib/hub-draft.ts` alone, each
 * time it was asked. Same answer (compared over every non-test file in app/, components/ and lib/, 2026-12-26), each
 * character read once. `opens-with-directive.test.ts` holds it linear.
 */
export function opensWithDirective(src: string, directive: 'use client' | 'use server'): boolean {
  let i = 0;
  for (;;) {
    while (i < src.length && /\s/.test(src[i]!)) i += 1;
    if (src.startsWith('/*', i)) {
      const end = src.indexOf('*/', i + 2);
      if (end < 0) return false;
      i = end + 2;
    } else if (src.startsWith('//', i)) {
      const end = src.indexOf('\n', i + 2);
      if (end < 0) return false;
      i = end + 1;
    } else break;
  }
  const quote = (c: string | undefined) => c === "'" || c === '"';
  return quote(src[i]) && src.startsWith(directive, i + 1) && quote(src[i + 1 + directive.length]);
}

/** Is this source a `'use client'` module? */
export const isClientModule = (src: string): boolean => opensWithDirective(src, 'use client');
