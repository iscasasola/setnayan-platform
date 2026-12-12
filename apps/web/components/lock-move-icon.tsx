'use client';

import { useState, type SVGProps } from 'react';

/**
 * 🔒 THE LOCK THAT MOVES (owner 11 Dec 2026, Guests settings: *"make sure the lock and unlock icon animates"*).
 *
 * lucide's `Lock` as two parts, so its shackle can travel: `shut={false}` stands lifted and swung out, `shut` sits in the
 * body. Keep it MOUNTED and change `shut`: the shackle then drops in with one small click of the body, or springs up and
 * swings out. The first paint never moves. The motion is `.sn-lock-move` in `components/lock-move-icon.css` (loaded by the event layout), on the one timing table;
 * the global reduced-motion rule makes it a plain swap.
 */
export function LockMoveIcon({ shut, strokeWidth = 1.9, ...rest }: { shut: boolean } & SVGProps<SVGSVGElement>) {
  const [start] = useState(shut);
  const [moved, setMoved] = useState(false);
  if (!moved && shut !== start) setMoved(true);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
      className={`sn-lock-move ${rest.className ?? ''}`}
      data-shut={shut ? 'yes' : 'no'}
      data-moved={moved ? '' : undefined}
    >
      <path data-lock-shackle="" d="M7 11V7a5 5 0 0 1 10 0v4" />
      <rect data-lock-body="" width="18" height="11" x="3" y="11" rx="2" ry="2" />
    </svg>
  );
}
