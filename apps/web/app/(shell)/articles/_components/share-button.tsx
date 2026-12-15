'use client';

import { Share } from 'lucide-react';
import { useToast } from '@/app/_components/toast/toast-provider';

/**
 * Share — copies the post's link (drawing 5 Dec 2026: "Share copies the link"). The phone's own share sheet first
 * where there is one; a cancelled sheet does nothing. A blocked clipboard says so, never a false "copied".
 */
export function ShareButton({ path, title }: { path: string; title: string }) {
  const toast = useToast();
  async function share() {
    const url = `${window.location.origin}${path}`;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied');
    } catch {
      toast.error('Couldn’t copy the link. Copy it from the address bar.');
    }
  }
  return (
    <button
      type="button"
      onClick={share}
      aria-label="Share"
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-ink/75 transition-colors duration-sn-control hover:bg-ink/[0.06] hover:text-ink"
    >
      <Share aria-hidden className="h-5 w-5" strokeWidth={1.75} />
    </button>
  );
}
