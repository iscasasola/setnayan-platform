/**
 * The empty slot's own loading boundary: its reset pages draw NOTHING, so while one streams the slot draws nothing too —
 * never the event's page skeleton, which would promise a page these routes never paint. Each panel keeps its own.
 */
export default function NoPanelYet() {
  return null;
}
