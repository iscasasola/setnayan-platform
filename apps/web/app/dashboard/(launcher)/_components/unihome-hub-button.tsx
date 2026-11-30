'use client';

import { Eye } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { openOwnEventHub } from '@/lib/open-external';

/**
 * The event card's "Event Hub" button (Unihome v5). Drawn only when guests can open the hub (Public, or Unlisted with
 * its link — the shipped rule, read once by Home). Every card on Home is an event the viewer BELONGS to (organiser,
 * helper, or "You're invited"), so it opens through `openOwnEventHub`: in the app, the app's own view, which carries
 * the session, so the hub greets them as themselves; a new tab on the web (live fault 2026-12-01 — the in-app browser
 * sheet has no session and showed a listed guest the stranger's page).
 */
export function UnihomeHubButton({ href, eventName, small = false }: { href: string; eventName: string; small?: boolean }) {
  return (
    <ActionButton
      tone="neutral"
      quiet={!small}
      icon={Eye}
      label="Event Hub"
      name={`Event Hub for ${eventName}`}
      href={href}
      target="_blank"
      data-unihome-hub=""
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        openOwnEventHub(href);
      }}
    />
  );
}
