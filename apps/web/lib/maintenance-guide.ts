/**
 * 🔧 MAINTENANCE GUIDES — `docs/maintenance/<id>.md`, shown on Admin › Maintenance under "How to do this"
 * (owner 13 Dec 2026: full runbooks a non-developer can follow).
 *
 * The repo ships no markdown renderer, so this is the smallest safe one: it turns the guide into plain BLOCKS
 * (heading · paragraph · numbered list · bullet list · code) whose inline parts are plain TEXT runs (`code`, **bold**).
 * React draws each run as a text node, so nothing in a guide can ever become HTML — no `dangerouslySetInnerHTML`.
 * Anything it does not know (a table, a link's markup, raw HTML) stays visible as the words it is.
 *
 * Pure: no fs, no React. `lib/maintenance-guide.server.ts` reads the file; `maintenance-guide.test.ts` holds the
 * parser and that every guide has the seven parts below.
 */

/** The seven parts every guide has, in this order (the owner's brief, 13 Dec 2026). */
export const GUIDE_PARTS = [
  'What it is and why it matters',
  'What breaks if it’s missed',
  'Steps',
  'Commands',
  'How to check it worked',
  'Where to keep the result',
  'What to send Claude if you’re stuck',
] as const;

export type GuideRun = { kind: 'text' | 'code' | 'bold'; text: string };
export type GuideBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'para'; runs: GuideRun[] }
  | { kind: 'ol' | 'ul'; items: GuideRun[][] }
  | { kind: 'code'; text: string };

/** Inline runs: `code` and **bold**; everything else is text, exactly as written. */
export function parseInline(line: string): GuideRun[] {
  const runs: GuideRun[] = [];
  const re = /`([^`]+)`|\*\*([^*]+)\*\*/g;
  let last = 0;
  for (let m = re.exec(line); m; m = re.exec(line)) {
    if (m.index > last) runs.push({ kind: 'text', text: line.slice(last, m.index) });
    runs.push(m[1] !== undefined ? { kind: 'code', text: m[1] } : { kind: 'bold', text: m[2]! });
    last = m.index + m[0].length;
  }
  if (last < line.length) runs.push({ kind: 'text', text: line.slice(last) });
  return runs;
}

/** The guide as blocks. A level-1 `#` title is dropped (the row already names it); `##` and `###` are headings. */
export function parseGuide(md: string): GuideBlock[] {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const blocks: GuideBlock[] = [];
  let para: string[] = [];
  let list: { kind: 'ol' | 'ul'; items: string[] } | null = null;

  const flush = () => {
    if (para.length) blocks.push({ kind: 'para', runs: parseInline(para.join(' ')) });
    para = [];
    if (list) blocks.push({ kind: list.kind, items: list.items.map(parseInline) });
    list = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^```/.test(line)) {
      flush();
      const body: string[] = [];
      for (i++; i < lines.length && !/^```/.test(lines[i]!); i++) body.push(lines[i]!);
      blocks.push({ kind: 'code', text: body.join('\n') });
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      if (heading[1]!.length > 1) blocks.push({ kind: 'heading', text: heading[2]!.trim() });
      continue;
    }
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const ul = /^\s*[-*]\s+(.*)$/.exec(line);
    if (ol || ul) {
      const kind = ol ? 'ol' : 'ul';
      if (para.length) flush();
      if (list && list.kind !== kind) flush();
      if (!list) list = { kind, items: [] };
      list.items.push((ol ?? ul)![1]!.trim());
      continue;
    }
    if (line.trim() === '') {
      flush();
      continue;
    }
    // An indented line under a list item continues that item.
    if (list && /^\s{2,}\S/.test(line)) {
      list.items[list.items.length - 1] += ` ${line.trim()}`;
      continue;
    }
    if (list) flush();
    para.push(line.trim());
  }
  flush();
  return blocks;
}

/** Straight and curly apostrophes read the same, so a heading typed either way matches its part. */
const norm = (s: string) => s.replace(/[‘’]/g, "'").trim().toLowerCase();

/** The parts a guide is missing (by its `##` headings), in GUIDE_PARTS order. [] = complete. */
export function missingGuideParts(md: string): string[] {
  const have = new Set(
    parseGuide(md)
      .filter((b): b is { kind: 'heading'; text: string } => b.kind === 'heading')
      .map((b) => norm(b.text)),
  );
  return GUIDE_PARTS.filter((p) => !have.has(norm(p)));
}

/** A guide's file, from the repo root. The slug comes from the registry, never from a request. */
export function guidePath(slug: string): string {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) throw new Error(`Bad guide name: ${slug}`);
  return `docs/maintenance/${slug}.md`;
}
