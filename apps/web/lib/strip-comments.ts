/**
 * strip-comments.ts — the ONE string-aware comment stripper for source-scanning
 * guards.
 *
 * ── WHY THIS FILE EXISTS ────────────────────────────────────────────────────
 * Half the guards in this repo work by reading source text and matching a
 * pattern, so every one of them needs the same first step: remove comments, so
 * that PROSE ABOUT a banned construct is not mistaken for the construct. Three
 * separate strippers had been written for that, two of them regex-based and
 * both wrong in ways nobody could see:
 *
 *   src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
 *
 * That is not a comment stripper. It is a regex that DELETES REAL CODE:
 *
 *   • `/*` inside a STRING opens a comment that never existed. `accept="image/*"`
 *     — an ordinary file input — starts a block comment that runs to the next
 *     real `*​/`, usually the end of the next JSDoc. Measured on this codebase
 *     when `vendor-publish-guard.test.ts` shipped with the regex version:
 *     **5,104 distinct lines of real code across 1,031 files in `app/` + `lib/`**
 *     were being blanked before any scan read them (set-difference on trimmed
 *     lines, which UNDER-counts — a lost line that also appears elsewhere in the
 *     same file does not register). One such window in `lib/papic-fullres-drop.ts`
 *     is opened by the string `video/*` alone. A banned construct inside a window
 *     is invisible, and the window MOVES whenever someone adds an
 *     `accept="image/*"` — with no signal that coverage just shrank.
 *   • The `^\s*` anchor means a TRAILING `// comment` is never stripped at all,
 *     so a guard fails on a colleague's explanatory note.
 *
 * Both directions were reproduced, not theorised: the verbatim hazard line
 * `{ is_published: formData.get('is_published') === 'on' }` inserted into a
 * scanned file left that guard fully green.
 *
 * ⚠ THE FIX CANNOT BE A BETTER REGEX. Deciding whether `/` begins a comment
 * requires knowing whether you are inside a string, a template literal or an
 * escape — that is lexing, not matching. So this is a small lexer.
 *
 * ── RELATIONSHIP TO `scripts/port-controls.mjs` ─────────────────────────────
 * That file has the same lexer and got there first; its docblock records being
 * bitten by `href="https://…"`. This is a PORT, not a rewrite — behaviour must
 * stay identical (the code here was rewritten for speed on 2026-12-26; the output was not), and
 * `strip-comments.test.ts` pins the cases both care about.
 * They are separate copies for one mechanical reason: `tsconfig.json` sets
 * `allowJs: false`, and the lint scripts run under plain `node` with no TS
 * loader, so neither can import the other. If that ever changes, collapse them.
 *
 * Characters are replaced with SPACES rather than deleted, so byte offsets —
 * and therefore any line numbers a guard reports — stay true.
 *
 * ── 🚨 2026-08-30 · THIS LEXER HAD A BIGGER HOLE THAN THE REGEX IT REPLACED ──
 * Judged by TYPESCRIPT'S OWN PARSER over the 4,735 files under app/ + lib/ +
 * components/ + tests/ — a comment stripper that removes only comments cannot
 * make a file that parses stop parsing — the score was:
 *
 *     the naive regex (what 301 guard files still use)      22 files broken
 *     THIS LEXER, as shipped                               330 files broken
 *     this lexer, with the two fixes below                    0 files broken
 *
 * Fifteen times worse than the thing it was written to replace, in the SILENT
 * direction: a guard whose subject was eaten asserts against a blank and passes.
 * Two causes, both fixed here:
 *
 *   1 · REGEX LITERALS. `/foo\//g` ends in the three characters `\`, `/`, `/`.
 *       The lexer saw the last two, called it a line comment, and blanked the
 *       rest of the line. Any file holding a pattern with an escaped slash lost
 *       everything after it — and the guards that scan for banned constructs are
 *       exactly the files most likely to contain such patterns.
 *   2 · AN UNTERMINATED `/*` NO LONGER EATS TO END OF FILE. It now strips
 *       nothing. In a file that COMPILES an unterminated block opener cannot be
 *       a real comment — the compiler would have refused it — so it is text or
 *       data, and this codebase writes it constantly: `content-type video/*`,
 *       `accept="image/*"`, and JSX prose like `(/api/v1/vendor/*)`, which is
 *       the case that survived every other fix. That last one is not inside a
 *       string, so no amount of quote-tracking can see it; refusing to treat a
 *       never-closed opener as a comment is what handles it.
 *
 * ⚖ AND THE BIAS IS DELIBERATE. Leaving a comment standing makes a guard
 * complain about PROSE — loud, and someone fixes it in minutes. Eating code
 * makes a guard pass while checking nothing. When the two trade off, this file
 * chooses the loud failure every time.
 */
/**
 * Characters that can precede a REGEX LITERAL. After any of these a `/` opens a
 * pattern; after an identifier, a number, `)` or `]` it is division.
 *
 * 🪤 `>` IS LOAD-BEARING AND `<` IS DELIBERATELY ABSENT. `=> /re/.test(x)` is
 * everywhere in this codebase, so dropping `>` re-broke three files. `<` was
 * tried and removed: it buys almost nothing (`a < /re/.test(b)` is not a thing
 * anyone writes) and in TSX it makes every closing tag `</p>` look like the
 * start of a pattern.
 *
 * 🪤 `}` IS DELIBERATELY ABSENT TOO (2026-11-22). In TSX a `}` is far more often
 * the end of a JSX expression container than the end of a block, and the `/`
 * after one is a SELF-CLOSE or JSX TEXT, never a pattern:
 *
 *     icon={<S x={1.9} />} href={`/a`}       ← `/>} href={\`` read as a regex
 *     {formatCount(i)} / {formatCount(n)}    ← JSX text, not a pattern
 *
 * With `}` in this set the first line's ` />` opened a "regex" that ran to the
 * next `/` — inside the template — so the leftover backtick opened a template
 * that never closed and every comment after it in the file survived. That is
 * how a "40%" inside a `{/* … *​/}` in `app/admin/gifts/page.tsx` red-lined
 * `the-gift-limit-is-one-setting.test.ts` while merging PR #8018.
 * Measured with TypeScript's own parser over app/ + lib/ + components/ +
 * tests/ + scripts/ that day: 0 regex literals start after a `}` on the same
 * line, against 12,000+ JSX self-closes that do. A pattern after a block still
 * lexes as one when it starts a new line, because a newline resets `prevChar`.
 * `strip-comments.test.ts` pins the case. Checked against every comment
 * TypeScript's parser finds in that corpus, the comments this lexer left
 * standing fell from 217 in 28 files to 166 in 17, and no file gained one.
 * (The test file's parse oracle cannot see this class: a comment that SURVIVES never
 * stops a file parsing.)
 *
 * A substitution's own closing `}` never reaches this test at all: the template
 * stack in `stripComments` resumes template text there instead (2026-11-22).
 */
const REGEX_MAY_FOLLOW_CHAR = new Set([
  '(', ',', '=', ':', '[', '!', '&', '|', '?', '{', ';',
  '+', '-', '*', '%', '~', '^', '>', '\n', '',
]);

/** Keywords after which a `/` opens a regex rather than dividing. */
const REGEX_MAY_FOLLOW_WORD = new Set([
  'return', 'typeof', 'instanceof', 'case', 'in', 'of', 'new',
  'delete', 'void', 'throw', 'do', 'else', 'yield', 'await',
]);

/** The longest of those words: anything longer can never be one, so `prevWord` stops growing past it. */
const LONGEST_WORD = 10;

/** `[A-Za-z0-9_$]` by character code. */
const isWordChar = (c: number) =>
  (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || (c >= 48 && c <= 57) || c === 95 || c === 36;

/** `\s` by character code; the regex is only asked about non-ASCII characters. */
const isSpaceChar = (c: number) => c === 32 || (c >= 9 && c <= 13) || (c > 127 && /\s/.test(String.fromCharCode(c)));

const NEWLINE = 10;
const DOUBLE_QUOTE = 34;
const DOLLAR = 36;
const SINGLE_QUOTE = 39;
const STAR = 42;
const SLASH = 47;
const OPEN_BRACKET = 91;
const BACKSLASH = 92;
const CLOSE_BRACKET = 93;
const BACKTICK = 96;
const OPEN_BRACE = 123;
const CLOSE_BRACE = 125;

/**
 * ⚡ WRITTEN FOR SPEED (2026-12-26), BECAUSE IT WAS THE UNIT SUITE'S BIGGEST COST. Over half the test files call this,
 * many over every source file in the app. The first version copied the source into an array of one-character strings
 * and asked a regex about each one; this one reads character codes, takes a whole word at a time, and copies the text
 * between comments in one piece. Same rules, about 8× faster: the output was compared with the old version's, byte for
 * byte, over every ts/js/css/json/sql file in the repo and 8.6 million random strings, with no difference.
 */
export function stripComments(source: string): string {
  const n = source.length;
  let out = '';
  let copied = 0; // everything before this index is already in `out`
  let i = 0;
  let quote = 0; // the code of the open `'` or `"`, or 0 — a template is NOT a quote, see below
  // 🪤 A TEMPLATE LITERAL IS NOT A FLAT STRING (2026-11-22). Its `${ … }` is
  // CODE: it can hold comments, strings and further templates. Read backtick to
  // backtick, a comment in a substitution survived, and a template nested in one
  // closed the OUTER template at the inner backtick — after which the lexer ran
  // out of step for the rest of the file, in either direction.
  // So: `inTemplate` is the text mode; each `${` pushes the brace depth it was
  // opened at, and only the `}` that returns to that depth resumes the text.
  let inTemplate = false;
  const substitutions: number[] = [];
  let depth = 0;
  // The last non-whitespace character, and the identifier ending at it. Together
  // they decide whether a `/` opens a pattern or divides.
  let prevChar = '';
  let prevWord = '';
  while (i < n) {
    const c = source.charCodeAt(i);
    if (inTemplate) {
      if (c === BACKSLASH) {
        i += 2;
        continue;
      }
      if (c === BACKTICK) {
        inTemplate = false;
        prevChar = '`';
        prevWord = '';
      } else if (c === DOLLAR && source.charCodeAt(i + 1) === OPEN_BRACE) {
        inTemplate = false;
        substitutions.push(depth);
        prevChar = '{'; // a substitution opens like a block: a `/` here starts a pattern
        prevWord = '';
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }
    if (quote !== 0) {
      if (c === BACKSLASH) {
        i += 2;
        continue;
      }
      if (c === quote) quote = 0;
      i += 1;
      continue;
    }
    if (isWordChar(c)) {
      let end = i + 1;
      while (end < n && isWordChar(source.charCodeAt(end))) end += 1;
      if (prevWord.length <= LONGEST_WORD) prevWord += source.slice(i, Math.min(end, i + LONGEST_WORD + 1));
      prevChar = 'a'; // any word character: none of them may precede a pattern
      i = end;
      continue;
    }
    if (c === SINGLE_QUOTE || c === DOUBLE_QUOTE) {
      quote = c;
      prevChar = '"';
      prevWord = '';
      i += 1;
      continue;
    }
    if (c === BACKTICK) {
      inTemplate = true;
      i += 1;
      continue;
    }
    if (c === OPEN_BRACE) depth += 1;
    if (c === CLOSE_BRACE) {
      if (substitutions.length > 0 && substitutions[substitutions.length - 1] === depth) {
        substitutions.pop();
        inTemplate = true;
        i += 1;
        continue;
      }
      depth -= 1;
    }
    if (c === SLASH) {
      const next = source.charCodeAt(i + 1);
      if (next === SLASH) {
        const newline = source.indexOf('\n', i);
        const end = newline === -1 ? n : newline;
        out += source.slice(copied, i) + ' '.repeat(end - i);
        copied = end;
        i = end;
        prevChar = '\n';
        prevWord = '';
        continue;
      }
      if (next === STAR) {
        const close = source.indexOf('*/', i + 2);
        // NEVER CLOSED ⇒ NOT A COMMENT. See the docblock: in a file that compiles
        // this is `video/*`, `image/*` or JSX prose, and blanking to EOF here is
        // how a guard loses two thirds of its subject without a sound.
        if (close === -1) {
          prevChar = '/';
          prevWord = '';
          i += 1;
          continue;
        }
        const end = close + 2;
        out += source.slice(copied, i) + source.slice(i, end).replace(/[^\n]+/g, (line) => ' '.repeat(line.length));
        copied = end;
        i = end;
        continue;
      }
      if (REGEX_MAY_FOLLOW_CHAR.has(prevChar) || REGEX_MAY_FOLLOW_WORD.has(prevWord)) {
        // Scan the literal to its unescaped closing `/`. A `/` inside a character
        // class does not close it: `/[/]/` is one pattern, not two.
        let k = i + 1;
        let inClass = false;
        let closed = false;
        for (; k < n; k += 1) {
          const d = source.charCodeAt(k);
          if (d === BACKSLASH) {
            k += 1;
            continue;
          }
          if (d === NEWLINE) break; // a pattern cannot span a line — this was division
          if (inClass) {
            if (d === CLOSE_BRACKET) inClass = false;
            continue;
          }
          if (d === OPEN_BRACKET) {
            inClass = true;
            continue;
          }
          if (d === SLASH) {
            closed = true;
            break;
          }
        }
        if (closed) {
          i = k + 1;
          while (i < n && source.charCodeAt(i) >= 97 && source.charCodeAt(i) <= 122) i += 1; // flags
          prevChar = '/';
          prevWord = '';
          continue;
        }
      }
    }
    if (c === NEWLINE) {
      prevChar = '\n';
      prevWord = '';
    } else if (!isSpaceChar(c)) {
      prevChar = source.charAt(i);
      prevWord = '';
    }
    i += 1;
  }
  return copied === 0 ? source : out + source.slice(copied);
}
