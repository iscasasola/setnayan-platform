/**
 * 📶 THE NO-SIGNAL LINE BY A FORM'S SAVE BUTTON (supplier forms, 19 Dec 2026). A form that says its refusals in a
 * toast still keeps THIS one in place: a toast is gone in seconds, and a supplier with no signal needs to see why
 * nothing happened next to the button they will press again. Draws nothing for any other message.
 * 🛡 app/vendor-dashboard/a-dropped-request-never-breaks-a-supplier-screen.test.ts
 */
import { isNotThrough } from '@/lib/not-through';

export function NotThroughLine({ said, className = 'mt-2' }: { said: string | null | undefined; className?: string }) {
  if (!isNotThrough(said)) return null;
  return (
    <p role="alert" data-not-through="" className={`${className} text-sn-base font-semibold text-danger-700`}>
      {said}
    </p>
  );
}
