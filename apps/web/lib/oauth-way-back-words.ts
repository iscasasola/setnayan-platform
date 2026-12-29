/** What a host reads when a connection did not finish because of who came back (`lib/oauth-way-back.server.ts`). */
export function hostWayBackWords(code: string | null | undefined, service: string): string | null {
  if (code === 'signed_out') return 'You were signed out on the way, so nothing was connected. Press Connect again.';
  if (code === 'someone_else') return 'Somebody else started this, so nothing was connected. Press Connect to start it yourself.';
  if (code === 'not_a_host') return `Only the hosts can connect ${service}, so nothing was connected.`;
  return null;
}
