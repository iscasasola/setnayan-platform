import type { Config } from 'tailwindcss';
import full from './tailwind.config';
import { publicPageFiles } from './lib/public-page-files';
import { readFileSync } from 'node:fs';

/**
 * The public pages' stylesheet: the same design tokens, generated only from the code those pages reach. The list is
 * worked out at build time, so it cannot go stale. `next dev` reads everything, as the full sheet does.
 */
const config: Config = {
  ...full,
  content:
    process.env.NODE_ENV === 'production'
      ? publicPageFiles(__dirname).map((f) => ({ raw: readFileSync(f, 'utf8'), extension: 'tsx' }))
      : full.content,
};

export default config;
