/**
 * What a fake CacheStorage keeps: the BYTES of an answer, never a live `Response`.
 *
 * A browser's cache builds a new `Response` on every `match`. The service-worker tests used to keep one `Response` and
 * hand out `kept.clone()`. In Node (seen on v22.18) that is not the same: when an unread clone is garbage collected,
 * its stream is cancelled and the ORIGINAL turns into "Body has already been consumed" — the next `match` throws, and
 * the worker looks as if it had lost a file that is still in its store. It struck only when the collector happened to
 * run (29 Dec 2026, `sw-offline-copies.test.ts`). `stored-response.test.ts` forces a collection.
 */
export class StoredResponse {
  readonly #body: ArrayBuffer | string;
  readonly #status: number;
  readonly #headers: Headers;

  constructor(body: ArrayBuffer | string, init: { status?: number; headers?: HeadersInit } = {}) {
    this.#body = body;
    this.#status = init.status ?? 200;
    this.#headers = new Headers(init.headers);
  }

  /** A new `Response` of the kept bytes, sharing nothing with any other. */
  clone(): Response {
    return new Response(this.#body, { status: this.#status, headers: this.#headers });
  }
}
