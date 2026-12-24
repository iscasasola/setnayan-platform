/**
 * 🚪 AN EXECUTOR IS NOT A DOOR (admin phone walk, 24 Dec 2026).
 *
 * Every export of a "use server" file is an action the browser can call by itself. The helpers that approve a payment,
 * refund, comp, ban, change a price or change a receiving account are run by server code only, after the caller's own
 * checks, so they live in `server-only` modules. A new one exported from an action file turns this red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const WEB = process.cwd();
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

const EXECUTORS: Record<string, string> = {
  approvePaymentCore: 'app/admin/payments/approve-payment.server.ts',
  executeLargeRefund: 'app/admin/payments/apply-refund.server.ts',
  executeRetailPriceChange: 'app/admin/pricing/apply-price-change.server.ts',
  executePaymentAccountChange: 'app/admin/settings/apply-account-change.server.ts',
  executeFraudWipeBan: 'app/admin/fraud/apply-wipe-ban.server.ts',
  executeVendorSkuComp: 'app/admin/vendors/apply-sku-comp.server.ts',
};

test('each executor lives in a server-only module that is not an action file', () => {
  for (const [name, file] of Object.entries(EXECUTORS)) {
    const src = code(file).trimStart();
    assert.match(src, /^import 'server-only';/, `${file} is not server-only`);
    assert.doesNotMatch(src, /['"]use server['"]/, `${file} is an action file`);
    assert.match(src, new RegExp(`^export async function ${name}\\(`, 'm'), `${name} is not in ${file}`);
  }
});

test('no "use server" file exports or re-exports one', () => {
  let actionFiles = 0;
  const hits: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(join(WEB, dir))) {
      if (e === 'node_modules' || e.startsWith('.')) continue;
      const rel = `${dir}/${e}`;
      if (statSync(join(WEB, rel)).isDirectory()) walk(rel);
      else if (/\.tsx?$/.test(e) && !e.includes('.test.')) {
        const src = code(rel);
        if (!/^\s*['"]use server['"]/.test(src)) continue;
        actionFiles += 1;
        if (/export\s+(?:async\s+function|const)\s+(?:execute[A-Z]\w*|approvePaymentCore)\b/.test(src)) hits.push(rel);
        if (/export\s*\{[^}]*\b(?:execute[A-Z]\w*|approvePaymentCore)\b/.test(src)) hits.push(rel);
      }
    }
  };
  walk('app');
  walk('lib');
  assert.ok(actionFiles >= 300, `only ${actionFiles} action files scanned`);
  assert.deepEqual(hits, [], 'these are callable from the browser; move them to a server-only module');
});
