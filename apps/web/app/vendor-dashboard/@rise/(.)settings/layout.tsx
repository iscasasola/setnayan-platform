import type { ReactNode } from 'react';
// The exit in the upper-left corner on a computer too, like the Shop's other tiles (supplier-panel.css).
import '../../_components/supplier-panel.css';
import { RiseRoute } from '@/app/_components/rise/rise-route';
import { avatarRowWords } from '../../_components/supplier-avatar-rows';

/**
 * ⤴ The avatar sheet's "Settings" row, RISEN over the page you were on (build-sessions/RISE-AUDIT-2026-11-13.md § H, batch 3).
 * The screen is this LAYOUT, so it stands — and rises out of the row — the moment the tap lands; the page (and its own
 * loading skeleton) streams into it. Headed by the row's own words. A hard load of /vendor-dashboard/settings is not
 * intercepted and draws the full page.
 */
export default function RisenSettingsLayout({ children }: { children: ReactNode }) {
  const { label, sub } = avatarRowWords('settings');
  return (
    <RiseRoute title={label} line={sub} data="avatar-settings" kind="stack">
      {children}
    </RiseRoute>
  );
}
