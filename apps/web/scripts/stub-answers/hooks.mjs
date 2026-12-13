const STUB = new URL('./next-navigation-stub.mjs', import.meta.url).href;
export async function resolve(specifier, context, next) {
  if (specifier === 'next/navigation') return { url: STUB, shortCircuit: true };
  return next(specifier, context);
}
