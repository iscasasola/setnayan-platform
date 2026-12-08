/**
 * A SIGN-IN THAT STILL OWES ITS TWO-STEP CODE LANDS WHERE IT WOULD AFTER THE CODE (follow-up 2 of #8900).
 *
 * With #8900 live, the database answers an `aal1` session of an account with a verified code factor with NO rows,
 * never an error (the restrictive `two_step_required` policy). `/auth/door` and `/auth/callback` run before the code
 * step, so on the session's own client:
 *   · the door read "no shop" and sent a supplier to the shop set-up (`/open-shop`);
 *   · the callback read no account type ("none") for a real account.
 * They now read the verified user's own rows on the server's key (`lib/auth/own-rows-reader.ts`).
 *
 * This runs the REAL route handlers against two stub clients: the session's, which answers every read with nothing
 * (what #8900 returns to an owed session), and the server key's, which holds the real rows.
 *
 * SABOTAGE (run red, restored): in either route, read with `supabase` instead of `ownRowsReader(supabase)` → RED.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { createRequire } from 'node:module';

type CjsModuleCtor = {
  _resolveFilename: (request: string, ...rest: unknown[]) => string;
  _cache: Record<string, unknown>;
  new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] };
};
const nodeRequire = createRequire(import.meta.url);
const CjsModule = (nodeRequire('node:module') as { Module: CjsModuleCtor }).Module;
const WEB = process.cwd();

function stubModule(filename: string, exports: unknown): void {
  const m = new CjsModule(filename);
  m.filename = filename;
  m.loaded = true;
  m.exports = exports;
  m.paths = [];
  CjsModule._cache[filename] = m;
}

const SERVER_ONLY_STUB = join(WEB, '__server_only_stub_owed_sign_in__.js');
stubModule(SERVER_ONLY_STUB, {});
{
  const original = CjsModule._resolveFilename;
  CjsModule._resolveFilename = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return SERVER_ONLY_STUB;
    return original.call(this, request, ...rest);
  };
}

const USER = { id: 'u-supplier', created_at: '2026-01-01T00:00:00.000Z', last_sign_in_at: '2026-12-08T00:00:00.000Z' };

/** The real rows of this supplier: a vendor account that owns one shop. */
const REAL_ROWS: Record<string, unknown> = {
  users: { account_type: 'vendor', is_internal: false, is_team_member: false },
  vendor_profiles: [{ vendor_profile_id: 'vp-1', business_name: 'Lumen Studio', logo_url: null, business_slug: 'lumen' }],
  vendor_team_members: [],
};

/** Every table read, by which client. */
const reads: string[] = [];

/** A query builder that answers `rowsOf(table)`: a list when awaited, one row from maybeSingle. */
function client(who: 'session' | 'server', rowsOf: (table: string) => unknown) {
  const chain = (table: string): unknown => {
    reads.push(`${who}:${table}`);
    const proxy: object = new Proxy(
      {},
      {
        get(_t, prop) {
          if (prop === 'then') {
            const rows = rowsOf(table);
            return (resolve: (v: unknown) => void) => resolve({ data: Array.isArray(rows) ? rows : [], error: null });
          }
          if (prop === 'maybeSingle' || prop === 'single') {
            const rows = rowsOf(table);
            return async () => ({ data: Array.isArray(rows) ? null : rows ?? null, error: null });
          }
          return () => proxy;
        },
      },
    );
    return proxy;
  };
  return {
    auth: {
      getUser: async () => ({ data: { user: USER }, error: null }),
      exchangeCodeForSession: async () => ({ data: { user: USER, session: null }, error: null }),
    },
    from: chain,
    rpc: async () => ({ data: null, error: null }),
  };
}

// The owed session: the database answers it with nothing (#8900). The server's key: the real rows.
const owedSession = () => client('session', (t) => (t === 'users' ? null : []));
stubModule(join(WEB, 'lib/supabase/server.ts'), { createClient: async () => owedSession() });
const serverKey = { createAdminClient: (): unknown => client('server', (t) => REAL_ROWS[t] ?? []) };
stubModule(join(WEB, 'lib/supabase/admin.ts'), serverKey);
stubModule(join(WEB, 'lib/login-activity.ts'), { stampLastLogin: async () => {} });

const ORIGIN = 'https://www.setnayan.com';

async function get(path: string, route: () => Promise<{ GET: (r: never) => Promise<Response> }>) {
  const { NextRequest } = await import('next/server');
  const { GET } = await route();
  const res = await GET(new NextRequest(`${ORIGIN}${path}`) as never);
  return new URL(res.headers.get('location') ?? '/', ORIGIN).pathname;
}

test('/auth/door: an owed supplier lands on their shop, not on the shop set-up', async () => {
  const { landingForAccount } = await import('@/lib/auth-confirm-link');
  const mine = landingForAccount('/', 'vendor', { door: 'supplier', hasShop: true });
  const none = landingForAccount('/', null, { door: 'supplier', hasShop: false });
  assert.notEqual(mine, none, 'the two landings are the same, so this test proves nothing');
  reads.length = 0;
  const landed = await get('/auth/door?door=supplier', () => import('@/app/auth/door/route'));
  assert.equal(landed, new URL(mine, ORIGIN).pathname);
  assert.ok(!reads.some((r) => r.startsWith('session:')), `the door read on the owed session: ${reads.join(', ')}`);
});

test('/auth/callback: an owed sign-in reads its account type on the server key, not as "none"', async () => {
  // Today `/` lands on the one Home for every account type (UNIHOME), and the branches that use the type (the You
  // card, the supplier promotion) are for a brand-new account, which cannot already owe a code. So this pins the READ,
  // not a landing: an owed sign-in must never be told it has no account type (e.g. the first-run resume, #8863).
  reads.length = 0;
  const landed = await get('/auth/callback?code=abc&next=%2F', () => import('@/app/auth/callback/route'));
  const { landingForAccount } = await import('@/lib/auth-confirm-link');
  assert.equal(landed, new URL(landingForAccount('/', 'vendor'), ORIGIN).pathname);
  assert.ok(reads.includes('server:users'), `the account type was not read on the server key: ${reads.join(', ')}`);
  assert.ok(!reads.includes('session:users'), 'the account type was read on the owed session, which answers nothing');
});

test('without the server key, the reader falls back to the session client (today’s behaviour)', async () => {
  const { ownRowsReader } = await import('@/lib/auth/own-rows-reader');
  const withKey = serverKey.createAdminClient;
  serverKey.createAdminClient = () => {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set');
  };
  try {
    const session = owedSession();
    assert.equal(ownRowsReader(session as never), session);
  } finally {
    serverKey.createAdminClient = withKey;
  }
});
