/** Types for `lint-route-budget.mjs` (plain `.mjs` so CI runs it before `pnpm install`). */
export declare const VERCEL_LIMIT: number;
export declare const BUDGET: number;
export declare const BUILDER_AND_PLATFORM: number;
export declare const CONFIG_FIXED: number;
export declare function urlOf(relFromApp: string): string;
export declare function isDynamic(url: string): boolean;
export declare function isIntercept(relFromApp: string): boolean;
export declare function treeTerms(appDir?: string): { routeFiles: number; dynamic: number; dynamicUrls: string[]; intercepts: number };
export declare function configTerms(configPath?: string): { headers: number; redirects: number; rewrites: number };
export declare function estimate(): {
  total: number;
  parts: Record<string, number>;
  actions: { total: number; files: number };
  tree: { routeFiles: number; dynamic: number; dynamicUrls: string[]; intercepts: number };
  config: { headers: number; redirects: number; rewrites: number };
};
