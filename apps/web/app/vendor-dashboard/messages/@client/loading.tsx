/**
 * The `client` slot on the Chats address draws nothing (`default.tsx` beside this), so its loading state draws nothing
 * too. Without this file the slot borrowed `app/vendor-dashboard/messages/loading.tsx`, and opening Chats drew the list's
 * skeleton TWICE — two "Chats" headings, one under the other (Walkthrough 5 S2, 1 Dec 2026). Same fix as the Clients
 * slot (`customers/@client/loading.tsx`).
 */
export default function NoPickedClientLoading() {
  return null;
}
