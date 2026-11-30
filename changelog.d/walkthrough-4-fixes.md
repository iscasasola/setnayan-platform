### Fixed — walkthrough 4 (1 Dec 2026)

- **A guest's QR no longer says "Your camera's ready" when guest cameras are closed.** It now asks the same gate as the camera page, the upload route and Memories' "Guests' cameras open …", and gives the camera page's words (one copy: `lib/papic-guest-gate-words.ts`).
- **"Open my camera" from a guest's QR names the guest's event.** In a browser signed in as the host (or as another seat on the event), the camera page used its own doors instead of "Open your invitation first."
- **Skipping a tour just closes it.** It no longer shows the "You're set 🎉 · Done" card. The tick-box finale still opens on Skip.
- **One "Did you send …'s invitation?" at a time.** Arming the question in one invite cell (the list row or the guest card) disarms the other, so two copies no longer stack.
- **Admin › Studio › Facebook ads names itself in the header.** It read "Studio · Website".
- **An error the page prints itself no longer also gets the generic toast.** The page-flag bridge waits for a loading page to settle (3 s cap) before deciding.

SPEC IMPACT: None. Every change restores the intended behaviour. The new words are the camera page's own.
