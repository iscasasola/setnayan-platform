/**
 * © THE YEAR IT IS, IN MANILA — every footer's one source (walk, 1 Jan 2027: two footers still said "© 2026").
 *
 * A page built on 31 December is opened on 1 January, so the words the server wrote and the year the phone works out
 * can differ until the page is next built: `suppressHydrationWarning` keeps that from being an error.
 */
export function copyrightYear(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', year: 'numeric' }).format(now);
}

export function CopyrightYear() {
  return <span suppressHydrationWarning>{copyrightYear()}</span>;
}
