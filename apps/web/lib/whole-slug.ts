/**
 * lib/whole-slug.ts — AN ADDRESS (`/maria-and-juan`) IS COMPARED WHOLE.
 *
 * An event, a shop or a person is found by address in any capitals, through `ilike`. That comparison also reads signs: `_`
 * is any one letter, `%` any run of them, and `*` is read as `%` on the way to the database. So every read by address
 * passes the address through here first: `.ilike('slug', wholeSlug(slug))`.
 *
 * An event's or a person's address holds only a-z, 0-9 and "-" (`events_slug_format`, `users_slug_format`). A shop's has
 * no such check, so nothing is refused for its looks: `_`, `%` and `\` are escaped and mean themselves. `*` cannot be
 * escaped on that road, so an address holding one is asked as `/`, which no address in a path can be: the read runs as
 * always and finds nothing, and the answer is the one an unknown address gets.
 *
 * Capitals and everything else pass untouched. 🛡 `lib/an-event-address-is-whole.test.ts`.
 */
export function wholeSlug(slug: string): string {
  return slug.includes('*') ? '/' : slug.replace(/[\\%_]/g, '\\$&');
}
