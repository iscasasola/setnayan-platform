// A stand-in for `next/navigation` while a stub page runs outside Next: each call throws a tagged answer, the way
// Next's own `redirect()` throws NEXT_REDIRECT. 307 for `redirect()` in a page, 308 for `permanentRedirect()` — the
// statuses Next gives them (RedirectStatusCode.TemporaryRedirect / PermanentRedirect).
export function redirect(url) {
  throw Object.assign(new Error('NEXT_REDIRECT'), { stubAnswer: { status: 307, to: url } });
}
export function permanentRedirect(url) {
  throw Object.assign(new Error('NEXT_REDIRECT'), { stubAnswer: { status: 308, to: url } });
}
export function notFound() {
  throw Object.assign(new Error('NEXT_NOT_FOUND'), { stubAnswer: { status: 404, to: null } });
}
