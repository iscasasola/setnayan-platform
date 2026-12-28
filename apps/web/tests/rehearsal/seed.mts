/**
 * RELEASE REHEARSAL — seeds the fixture into the throw-away stack.
 *
 *   1. The two ACCOUNTS (the host, and the supplier the control sweep signs in
 *      as) are created through GoTrue's own admin endpoint, so the real
 *      `on_auth_user_created` trigger provisions each profile row exactly as a
 *      real sign-up does. The passwords are made by the workflow for this run,
 *      handed in by env, and never printed.
 *   2. Everything else (the event, 39 guests in every reply state, 12
 *      suppliers — one of them the supplier account's own shop — and 3
 *      orders) is `seed.sql`, run as `postgres`.
 *   3. The cast of the whole-event walk (its own wedding, a couple, a supplier
 *      and a coordinator who share one throw-away password) is
 *      `whole-event-seed.sql`.
 *
 * ⛔ Both addresses must be this machine (`assertLocalUrl`).
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIXTURE, REPLY_STATE_GUESTS, TOURS_SEEN, WHOLE_EVENT, wholeEventSettingsSql } from './fixture';
import { assertLocalUrl } from './local-only';
import { TERMS_VERSION } from '../../lib/terms-agreement';

const HERE = path.dirname(fileURLToPath(import.meta.url));

async function main(): Promise<void> {
  const api = assertLocalUrl(process.env.REHEARSAL_API_URL ?? '', 'the rehearsal auth API');
  const db = assertLocalUrl(process.env.REHEARSAL_DB_URL ?? '', 'the rehearsal database');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  const password = process.env.REHEARSAL_HOST_PASSWORD ?? '';
  const supplierPassword = process.env.REHEARSAL_SUPPLIER_PASSWORD ?? '';
  const wholePassword = process.env.REHEARSAL_WHOLE_PASSWORD ?? '';
  if (!serviceKey || !password || !supplierPassword || !wholePassword) {
    throw new Error('seed: the local service key, the host, the supplier or the whole-event password is missing.');
  }

  const createAccount = async (email: string, pw: string, fullName: string, who: string): Promise<void> => {
    const res = await fetch(new URL('/auth/v1/admin/users', api), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: serviceKey,
        authorization: `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({
        email,
        password: pw,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      }),
    });
    if (!res.ok) {
      throw new Error(`seed: the auth server refused to create the ${who} (${res.status} ${await res.text()})`);
    }
  };
  await createAccount(FIXTURE.hostEmail, password, FIXTURE.groomName, 'host');
  await createAccount(FIXTURE.supplier.email, supplierPassword, FIXTURE.supplier.fullName, 'supplier');
  for (const [who, a] of Object.entries(WHOLE_EVENT.accounts)) await createAccount(a.email, wholePassword, a.fullName, `whole-event ${who}`);

  const env = {
    ...process.env,
    PGHOST: db.hostname,
    PGPORT: db.port || '5432',
    PGUSER: decodeURIComponent(db.username || 'postgres'),
    PGPASSWORD: decodeURIComponent(db.password || ''),
    PGDATABASE: db.pathname.replace(/^\//, '') || 'postgres',
  };
  const r = spawnSync(
    'psql',
    [
      '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-1',
      ...Object.entries({
        host_email: FIXTURE.hostEmail,
        event_id: FIXTURE.eventId,
        slug: FIXTURE.slug,
        event_name: FIXTURE.eventName,
        bride_name: FIXTURE.brideName,
        groom_name: FIXTURE.groomName,
        guest_id: FIXTURE.invitedGuest.id,
        guest_first: FIXTURE.invitedGuest.firstName,
        guest_last: FIXTURE.invitedGuest.lastName,
        guest_token: FIXTURE.invitedGuest.qrToken,
        other_guests: String(FIXTURE.otherGuests),
        attending: String(FIXTURE.attendingAtStart),
        supplier_email: FIXTURE.supplier.email,
        supplier_name: FIXTURE.supplier.fullName,
        supplier_shop: String(FIXTURE.supplier.shopNumber),
        tours_seen: `{${TOURS_SEEN.join(',')}}`,
        reply_states: JSON.stringify(REPLY_STATE_GUESTS),
        // The version the app asks for today, so neither account is met by the Terms re-ask.
        terms_version: TERMS_VERSION,
      }).flatMap(([k, v]) => ['-v', `${k}=${v}`]),
      '-f', path.join(HERE, 'seed.sql'),
    ],
    {
      env,
      encoding: 'utf8',
    },
  );
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.status !== 0) throw new Error(`seed.sql failed:\n${r.stderr}`);
  if (r.stderr) process.stderr.write(r.stderr);

  const w = spawnSync(
    'psql',
    ['-X', '-q', '-o', '/dev/null', '-v', 'ON_ERROR_STOP=1', '-1', '-c', wholeEventSettingsSql(TERMS_VERSION), '-f', path.join(HERE, 'whole-event-seed.sql')],
    { env, encoding: 'utf8' },
  );
  if (w.status !== 0) throw new Error(`whole-event-seed.sql failed:\n${w.stderr}`);
  process.stdout.write('whole event: one wedding, a couple, a supplier, a coordinator\n');
}

main().catch((e: unknown) => {
  console.error(`::error title=Rehearsal seed::${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
