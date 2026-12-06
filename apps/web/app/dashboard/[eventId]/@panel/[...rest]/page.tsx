/**
 * Any other event page reached by a soft navigation clears the slot (a tab tap, a link inside a panel to a page that
 * does not open on top). The intercepts beside it take precedence for the panels (`lib/event-panels.ts`).
 */
export default function NoPanelThere() {
  return null;
}
