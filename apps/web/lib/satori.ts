/**
 * The ONE door to satori. Every card, watermark and stamp renders through here, never `import 'satori'` directly
 * (held by `lib/satori-has-one-door.test.ts`).
 *
 * 🔑 WHY A DOOR (2026-11-29, the satori 0.26 → 0.49 security bump, GHSA-wx4j-mvgx-mqwp):
 * satori up to 0.40 laid every box out as `border-box` — an element's `width`/`height` INCLUDED its padding and
 * border. From the 0.4x line on, it follows CSS and defaults to `content-box`, so a fixed-size box with padding
 * grows past its size: the share card's 1200 × 630 root with `padding: 36px` became 1272 wide, its gold frame ran
 * off the right and bottom edges and every line moved 36 px. Every tree in lib/social was drawn (and approved) in
 * the old box model. `withBorderBox` restores it by giving each element `boxSizing: 'border-box'` unless the element
 * names its own — so the cards render as drawn, with no per-file restyle.
 *
 * Why 0.49 and not the advisory's 0.33.5 floor: 0.33.5–0.48 stopped adding `letter-spacing` after a SPACE, so
 * every spaced-out multi-word line (the eyebrows, "PAPER → DIGITAL → LIVING") lost one letter-space per word gap.
 * 0.49.1 is the first release that spaces words like a browser does again (measured against Chromium).
 */
import satoriImpl from 'satori';

type SatoriOptions = Parameters<typeof satoriImpl>[1];

type Node = {
  type: unknown;
  props?: { style?: Record<string, unknown>; children?: unknown; [k: string]: unknown };
  [k: string]: unknown;
};

function isElement(n: unknown): n is Node {
  return typeof n === 'object' && n !== null && !Array.isArray(n) && 'type' in n;
}

/** A copy of the tree with `boxSizing: 'border-box'` as every element's default. Never mutates (React elements are frozen). */
export function withBorderBox(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(withBorderBox);
  if (!isElement(node)) return node;
  const props = node.props ?? {};
  return {
    ...node,
    props: {
      ...props,
      style: { boxSizing: 'border-box', ...(props.style ?? {}) },
      ...('children' in props ? { children: withBorderBox(props.children) } : {}),
    },
  };
}

export default function satori(element: React.ReactNode, options: SatoriOptions): Promise<string> {
  return satoriImpl(withBorderBox(element) as React.ReactNode, options);
}
