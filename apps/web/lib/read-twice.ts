/** A failure slower than this was already waited out: the database client asks again by itself before it gives up. */
export const SLOW_FAILURE_MS = 2_000;

/**
 * One blip should not stop a booking: a read that fails QUICKLY is asked once more, and only then is it a failure. One that
 * failed slowly is a failure at once, so nobody waits twice. The second ask costs the failed case only. For reads, and for
 * calls that may be repeated without a second effect.
 */
export async function readTwice<T extends { error: unknown }>(ask: () => PromiseLike<T>): Promise<T> {
  return askTwice(ask, (answer) => Boolean(answer.error));
}

/** The same, for an answer that says it failed in another way. */
export async function askTwice<T>(ask: () => PromiseLike<T>, failed: (answer: T) => boolean): Promise<T> {
  const start = performance.now();
  const first = await ask();
  return failed(first) && performance.now() - start < SLOW_FAILURE_MS ? await ask() : first;
}
