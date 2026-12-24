import 'server-only';

/**
 * THE RECEIVING-ACCOUNT CHANGE a second admin runs from Approvals, and the one writer of the accounts list.
 *
 * A plain server module, NOT a "use server" file (24 Dec 2026): every export of one of those is a door the browser can
 * knock on, and only server code runs this. Moved here as it was, word for word.
 */

import { revalidatePath, revalidateTag } from 'next/cache';
import { GLOBAL_SETTINGS_TAGS } from '@/lib/global-settings-tags';
import { createAdminClient } from '@/lib/supabase/admin';
import { deletePublicAsset } from '@/lib/storage';
import { PAYMENT_DESTINATION_FIELDS } from '@/lib/payment-destination';
import { fetchPlatformSettingsMeasured } from '@/lib/platform-settings';
import {
  PAY_CHANNELS,
  isPayChannel,
  receivingAccounts,
  serializeReceivingAccounts,
  type ReceivingAccount,
} from '@/lib/payment-channels';
import { plainRefusal } from '@/lib/admin/plain-refusal';

/**
 * Where every payment-methods action lands afterwards. One spelling, so an
 * error, a saved notice and a "needs a second admin" notice all reach the same
 * page.
 */
export const PAYMENT_METHODS_PATH = '/admin/settings/payment-methods';

/**
 * Write the receiving-accounts LIST — the only place it is written outside the
 * § 9.1 executor below.
 *
 * 🔑 THE TWO MIGRATED RAILS ARE MIRRORED INTO THEIR OLD SWITCHES. The fixed
 * `gcash_enabled` / `bdo_enabled` columns are the fallback checkout uses when
 * the list cannot be read (lib/payment-channels.ts · receivingAccounts). If they
 * kept saying ON after the owner switched GCash off in the list, a refused read
 * would quietly re-open an account at its cap. A removed rail mirrors as OFF for
 * the same reason.
 */
export async function writeAccountList(
  admin: ReturnType<typeof createAdminClient>,
  list: readonly ReceivingAccount[],
  extra: Record<string, unknown> = {},
) {
  // Spelled out by name, not built from `${id}_enabled`: these two columns are
  // switches, and tests/db/gates-have-handles must be able to see what flips them.
  const mirrored = (id: (typeof PAY_CHANNELS)[number]) =>
    list.find((a) => a.id === id)?.enabled ?? false;
  return admin
    .from('platform_settings')
    .update({
      receiving_accounts: serializeReceivingAccounts(list),
      gcash_enabled: mirrored('gcash'),
      bdo_enabled: mirrored('bdo'),
      ...extra,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);
  revalidateTag(GLOBAL_SETTINGS_TAGS.platformSettings);
}

/** The two migrated rails' own QR columns — kept in step with the list. */
export function qrColumn(kind: (typeof PAY_CHANNELS)[number]): 'bdo_qr_url' | 'gcash_qr_url' {
  return kind === 'bdo' ? 'bdo_qr_url' : 'gcash_qr_url';
}

export function qrPayloadColumn(kind: (typeof PAY_CHANNELS)[number]): 'bdo_qr_payload' | 'gcash_qr_payload' {
  return kind === 'bdo' ? 'bdo_qr_payload' : 'gcash_qr_payload';
}

export function isLegacyRail(id: string): id is (typeof PAY_CHANNELS)[number] {
  return (PAY_CHANNELS as readonly string[]).includes(id);
}

/**
 * executePaymentAccountChange — the § 9.1 receiving-account change, run by the
 * SECOND admin.
 *
 * Called only from the approvals dispatcher, which has already claimed the row
 * atomically and enforced `decided_by <> initiated_by` (the DB constraint
 * `admin_approval_four_eyes` enforces it again).
 *
 * 🔒 THE VALUES COME FROM THE PAYLOAD, NEVER RE-READ FROM A FORM. The second
 * admin is approving the exact account number or QR image the first one
 * proposed. Re-deriving anything here would mean the two admins could be
 * agreeing to different destinations — which is the whole failure this gate
 * exists to prevent.
 *
 * Three payload kinds:
 *   • 'account' — one entry of the receiving-accounts LIST (owner 2026-10-01):
 *                 a new account, or a new name/number for an existing one.
 *   • 'qr'      — a new QR image for one account in the list.
 *   • 'fields'  — the pre-list shape (the fixed BDO/GCash columns). Kept so a
 *                 request opened before the list shipped still executes — and
 *                 it now updates the matching list entry too, or approving it
 *                 would change a column checkout no longer reads.
 */
export async function executePaymentAccountChange(
  admin: ReturnType<typeof createAdminClient>,
  params: {
    payload: unknown;
    initiatedByAdminId: string;
    confirmingAdminId: string;
  },
): Promise<void> {
  const body = (params.payload ?? {}) as {
    kind?: string;
    fields?: Record<string, string | null>;
    account?: Record<string, unknown>;
    rail?: string;
    url?: string;
    qr_payload?: string | null;
    replaces_url?: string | null;
  };

  /** The list as it stands NOW — the approval patches one entry of it. */
  const readList = async (): Promise<ReceivingAccount[]> => {
    const { settings, readFailed, accountsReadFailed } = await fetchPlatformSettingsMeasured(admin);
    if (readFailed || accountsReadFailed) {
      throw new Error('Could not read the receiving accounts — nothing was changed. Try again.');
    }
    return receivingAccounts(settings);
  };

  /**
   * ⚠ THIS ROW IS THE ONLY PLACE TWO ADMINS ARE RECORDED TOGETHER. Four eyes
   * that leaves no trace of the second pair is a control nobody can audit
   * afterwards, so the failure is loud even though it is not fatal — the
   * money change itself has already succeeded and must not be undone because a
   * log write did not land.
   */
  const recordBothAdmins = async (action: string, metadata: Record<string, unknown>) => {
    const { error: auditErr } = await admin.from('admin_audit_log').insert({
      action,
      actor_user_id: params.confirmingAdminId,
      metadata: {
        ...metadata,
        initiated_by: params.initiatedByAdminId,
        confirmed_by: params.confirmingAdminId,
      },
    });
    if (auditErr) {
      console.error(
        `[executePaymentAccountChange] ${action} audit insert FAILED — the change is live but unrecorded:`,
        auditErr,
      );
    }
  };

  if (body.kind === 'account') {
    const acc = body.account ?? {};
    // Only ever the fields an account change may carry. A payload is data, and
    // data that names its own target is a write primitive.
    const allowed = new Set(['id', 'label', 'kind', 'account_name', 'number', 'is_new']);
    const bad = Object.keys(acc).filter((k) => !allowed.has(k));
    if (bad.length > 0) {
      throw new Error(`Payment approval names non-destination column(s): ${bad.join(', ')}`);
    }
    const id = typeof acc.id === 'string' ? acc.id : '';
    if (!isPayChannel(id)) throw new Error('Payment approval has no valid account id');
    const accountName = typeof acc.account_name === 'string' ? acc.account_name : null;
    const number = typeof acc.number === 'string' ? acc.number : null;

    const list = await readList();
    const at = list.findIndex((a) => a.id === id);
    let next: ReceivingAccount[];
    if (acc.is_new === true) {
      if (at >= 0) throw new Error('That account was already added.');
      const label = typeof acc.label === 'string' && acc.label.trim() ? acc.label.trim().slice(0, 40) : null;
      if (!label) throw new Error('Payment approval has no account label');
      next = [
        ...list,
        {
          id,
          label,
          kind: acc.kind === 'bank' ? 'bank' : 'ewallet',
          accountName,
          number,
          qrUrl: null,
          qrPayload: null,
          enabled: true,
        },
      ];
    } else {
      if (at < 0) throw new Error('That account is no longer in the list.');
      next = list.map((a, i) => (i === at ? { ...a, accountName, number } : a));
    }

    // The two migrated rails keep their fixed columns in step — the fallback
    // checkout reads when the list cannot be.
    const legacy: Record<string, string | null> =
      id === 'gcash'
        ? { gcash_account_name: accountName, gcash_number: number }
        : id === 'bdo'
          ? { bdo_account_name: accountName, bdo_account_number: number }
          : {};
    const { error } = await writeAccountList(admin, next, legacy);
    if (error) throw new Error(plainRefusal('AdminSettingsActions (payment accounts)', error, 'update the payment accounts'));

    await recordBothAdmins('payment_account_changed', { account: acc });
    revalidatePath(PAYMENT_METHODS_PATH);
    revalidatePath('/receipts', 'layout');
    return;
  }

  if (body.kind === 'fields') {
    const fields = body.fields ?? {};
    const keys = Object.keys(fields);
    if (keys.length === 0) throw new Error('Payment approval carries no fields');
    // Only ever write columns the rule module names as destinations. A payload
    // is data, and data that names its own target column is a write primitive.
    const allowed = new Set<string>(PAYMENT_DESTINATION_FIELDS);
    const bad = keys.filter((k) => !allowed.has(k));
    if (bad.length > 0) {
      throw new Error(`Payment approval names non-destination column(s): ${bad.join(', ')}`);
    }

    // The list entry for each rail named, so the approval changes what
    // checkout actually reads.
    const list = await readList();
    const patch = (id: 'gcash' | 'bdo', nameKey: string, numberKey: string) => (a: ReceivingAccount) =>
      a.id !== id
        ? a
        : {
            ...a,
            ...(nameKey in fields ? { accountName: fields[nameKey] ?? null } : {}),
            ...(numberKey in fields ? { number: fields[numberKey] ?? null } : {}),
          };
    const next = list
      .map(patch('gcash', 'gcash_account_name', 'gcash_number'))
      .map(patch('bdo', 'bdo_account_name', 'bdo_account_number'));

    const { error } = await writeAccountList(admin, next, { ...fields });
    if (error) throw new Error(plainRefusal('AdminSettingsActions (payment accounts)', error, 'update the payment accounts'));

    await recordBothAdmins('payment_account_changed', { fields });
    revalidatePath(PAYMENT_METHODS_PATH);
    revalidatePath('/receipts', 'layout');
    return;
  }

  if (body.kind === 'qr') {
    const rail = typeof body.rail === 'string' ? body.rail : '';
    if (!isPayChannel(rail)) throw new Error('QR approval has no valid rail');
    if (!body.url) throw new Error('QR approval has no uploaded image');

    const list = await readList();
    if (!list.some((a) => a.id === rail)) throw new Error('QR approval names an account that is no longer in the list');
    const { error } = await writeAccountList(
      admin,
      list.map((a) => (a.id === rail ? { ...a, qrUrl: body.url ?? null, qrPayload: body.qr_payload ?? null } : a)),
      isLegacyRail(rail)
        ? { [qrColumn(rail)]: body.url, [qrPayloadColumn(rail)]: body.qr_payload ?? null }
        : {},
    );
    if (error) throw new Error(plainRefusal('AdminSettingsActions (payment QR)', error, 'update the payment QR'));

    // Clean up the superseded image only AFTER the row points at the new one,
    // so a failure above can never leave the page with no QR at all.
    if (body.replaces_url) {
      await deletePublicAsset({ publicUrl: body.replaces_url });
    }

    await recordBothAdmins('payment_qr_changed', { rail, url: body.url });
    revalidatePath(PAYMENT_METHODS_PATH);
    return;
  }

  throw new Error(`Payment approval has an unknown kind: ${String(body.kind)}`);
}
