/**
 * THE COLUMN LISTS A SOURCE FILE REALLY SELECTS — for tests that ask "is this column read here?".
 *
 * `.select('a, b')` gives its own words. `.select(PAGE_COLUMNS)` gives the words of that one const in the same file, so
 * a column that leaves the list leaves the answer. A name with no list in the file throws: a test must never read
 * nothing and pass. `${OTHER}` inside a list stays as it is written. Pass source without comments.
 */
export function selectListsIn(source: string): string[] {
  const literal = String.raw`'([^']*)'|"([^"]*)"|` + '`([^`]*)`';
  const said = (m: RegExpMatchArray) => m[1] ?? m[2] ?? m[3] ?? '';
  return [...source.matchAll(/\.select\(\s*(?=(['"`]|[A-Za-z_$][\w$]*\s*[,)]))/g)].map((at) => {
    const rest = source.slice(at.index! + at[0].length);
    const own = rest.match(new RegExp(`^(?:${literal})`));
    if (own) return said(own);
    const name = /^[\w$]+/.exec(rest)![0];
    const list = source.match(new RegExp(String.raw`\bconst ${name.replace(/\$/g, '\\$')}\s*(?::[^=]+)?=\s*(?:${literal})`));
    if (!list) throw new Error(`.select(${name}): its list is not in this file`);
    return said(list);
  });
}
