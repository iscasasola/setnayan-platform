/**
 * 🖥 WHAT BOTH FORMATS SHARE ON A SCREEN: the bar over the sheet (the A4 page drew it bare), and the paper on a phone.
 *
 * 📱 THE KEEPSAKE ON A SCREEN NARROWER THAN THE PAPER (guest walk, 27 Dec 2026: on a phone the sheet kept its print-size
 * type in a phone-wide box, so it ended after the first words of the title). The paper keeps its own 210 mm and everything
 * on it, and is drawn smaller as a whole, so what a guest sees is the page they will print. Both formats, screen only: the
 * printed page reads none of this.
 *
 * The steps are for a browser that cannot work the share out itself; the last rule is the exact one.
 */
/** 210 mm in CSS px. */
const PAPER_PX = 793.7;
/** `.keepsake-root`'s own padding, both sides. */
const SIDES_PX = 32;
const STEPS = [320, 360, 390, 430, 480, 540, 600, 680, 760] as const;

export const KEEPSAKE_SCREEN_CSS = `
@media screen {
  .keepsake-toolbar {
    position: sticky;
    top: 12px;
    z-index: 10;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    width: min(210mm, 100%);
    padding: 10px 14px;
    border-radius: 12px;
    background: rgba(250, 247, 242, 0.96);
    box-shadow: 0 8px 30px -12px rgba(0, 0, 0, 0.6);
    font-family: var(--k-mono);
    font-size: 13px;
    color: var(--k-ink);
  }
  .keepsake-toolbar-link,
  .keepsake-toolbar-print {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 13px;
    color: var(--k-ink);
    text-decoration: none;
  }
  .keepsake-toolbar-actions {
    display: inline-flex;
    align-items: center;
    gap: 16px;
  }
  .keepsake-toolbar-hint {
    font-size: 12px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: rgba(var(--color-ink), 0.55);
  }
  .keepsake-toolbar-print {
    cursor: pointer;
    border: 1px solid var(--k-ink);
    border-radius: 8px;
    padding: 6px 12px;
    background: var(--k-ink);
    color: var(--k-cream);
    font-family: var(--k-mono);
    letter-spacing: 0.04em;
  }
  .keepsake-toolbar-print:hover { opacity: 0.9; }
}
@media screen and (max-width: ${Math.ceil(PAPER_PX + SIDES_PX)}px) {
  .keepsake-sheet, .k4-page { width: 210mm; max-width: none; flex: none; zoom: ${((280 - SIDES_PX) / PAPER_PX).toFixed(3)}; }
${STEPS.map((w) => `  @media (min-width: ${w}px) { .keepsake-sheet, .k4-page { zoom: ${((w - SIDES_PX) / PAPER_PX).toFixed(3)}; } }`).join('\n')}
  @supports (zoom: tan(atan2(1px, 2px))) {
    .keepsake-sheet, .k4-page { zoom: tan(atan2(calc(100vw - ${SIDES_PX}px), ${PAPER_PX}px)); }
  }
}
@media screen and (max-width: 640px) {
  /* Two lines: the two links, then Print. It scrolls away with the page: on a phone it would cover the paper. */
  .keepsake-toolbar { position: static; flex-wrap: wrap; gap: 0 12px; padding: 4px 12px 10px; }
  .keepsake-toolbar-actions { display: contents; }
  .keepsake-toolbar-link { font-size: 12px; }
  .keepsake-toolbar-print { order: 1; width: 100%; justify-content: center; }
  .keepsake-toolbar-hint { order: 2; width: 100%; padding-top: 8px; text-align: center; }
  .keepsake-toolbar-link, .keepsake-toolbar-print { min-height: 44px; white-space: nowrap; }
}
`;
