/**
 * One blip should not stop a booking: a read that fails is asked once more, and only then is it a failure. The second ask
 * costs the failed case only. For reads, and for calls that may be repeated without a second effect.
 */
export async function readTwice<T extends { error: unknown }>(ask: () => PromiseLike<T>): Promise<T> {
  const first = await ask();
  return first.error ? await ask() : first;
}
