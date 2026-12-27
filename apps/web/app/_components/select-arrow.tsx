import { ChevronDown } from 'lucide-react';

/** ▾ The arrow of a dropdown whose own one is taken away (`appearance-none`). Stands after the field, in a `relative` box with it. */
export function SelectArrow() {
  return <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/60" strokeWidth={1.75} />;
}
