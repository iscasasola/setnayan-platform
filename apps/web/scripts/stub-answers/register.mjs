// Stand `next/navigation` in for both loaders: ESM imports (the hook) and CommonJS requires (tsx compiles a .tsx page
// in a non-module package to CommonJS).
import Module, { register } from 'node:module';
import { fileURLToPath } from 'node:url';

register('./hooks.mjs', import.meta.url);
const stub = fileURLToPath(new URL('./next-navigation-stub.cjs', import.meta.url));
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return request === 'next/navigation' ? stub : resolve.call(this, request, ...rest);
};
