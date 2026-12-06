/**
 * A soft navigation to the event's Today clears the slot — an unmatched parallel slot would otherwise KEEP an open
 * panel up after a tab tap (the supplier console's `@rise/page.tsx`).
 */
export default function NoPanelOnToday() {
  return null;
}
