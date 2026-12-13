// Stand-in for `next/headers` in lib/guest-hub-speed.harness.ts (its own process only): the cookie jar the
// harness fills for each view, and the request headers of a phone.
function jar() {
  return globalThis.__guestHubSpeedJar;
}
module.exports = {
  cookies: async () => ({
    get: (n) => (jar().has(n) ? { name: n, value: jar().get(n) } : undefined),
    getAll: () => [...jar()].map(([name, value]) => ({ name, value })),
    has: (n) => jar().has(n),
    set: (a, b) => {
      if (typeof a === 'string') jar().set(a, b);
      else jar().set(a.name, a.value);
    },
    delete: (n) => jar().delete(typeof n === 'string' ? n : n.name),
  }),
  headers: async () => new Headers({ 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }),
  draftMode: async () => ({ isEnabled: false }),
};
