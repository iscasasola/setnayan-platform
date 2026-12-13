import { COPY_VIEWER_ATTR } from '@/lib/offline-copies';

/**
 * 🔒 THE SEAL, DRAWN BY THE SERVER (walk fault B3, 9 Dec 2026). The worker keeps a guest's page only when the page's
 * OWN HTML names the viewer saving it (`copyViewerIn` in `public/sw.js`). `HubSavedMark` draws the seal too, but it is
 * a client component: when its part of the page is drawn only in the browser (a client-rendering bailout above it) the
 * HTML the worker fetches has no seal, the save answers `unsealed`, and nothing is kept. This plain element is a SERVER
 * component with no hooks and nothing to wait for, so it is in the HTML whenever the page around it is.
 * 🛡 app/[slug]/the-hub-body-never-bails-out.test.ts
 */
export function CopySeal({ viewer }: { viewer: string }) {
  return <div hidden data-sn-copy-seal="" {...{ [COPY_VIEWER_ATTR]: viewer }} />;
}
