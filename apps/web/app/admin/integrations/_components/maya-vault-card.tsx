import { CreditCard, ShieldAlert } from 'lucide-react';
import { saveMayaConfig } from '../actions';
import { SubmitButton } from '@/app/_components/submit-button';
import { SwitchTrack, SWITCH_BUTTON } from '@/app/_components/switch-track';
import { PasswordField } from '@/app/_components/password-field';
import { ADMIN_FRAME } from '@/app/admin/_components/admin-frame';
import { actionButtonClass } from '@/components/action-button-class';

/**
 * 💳 Maya Vault — saved cards (owner 2026-12-01, DECISION_LOG 723109bc; scope specs
 * MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md §2.6). The sibling of the Maya checkout card: its own key pair
 * (Maya Manager 1.0 issues it) and its own switch, "Suppliers can keep a maker by card". Every press is an `intent` on
 * `saveMayaConfig` — no new server action. Keys are encrypted and never shown back (blank = keep).
 *
 * The switch stays OFF until the production Vault keys arrive and the sandbox walk passes (scope go-live 3–5). While
 * it is off the Keep-it sheet offers only GCash or BDO, and no saved card is ever charged.
 */
export function MayaVaultCard({
  publicInDb,
  secretInDb,
  publicInEnv,
  secretInEnv,
  enabled,
  unread,
}: {
  publicInDb: boolean;
  secretInDb: boolean;
  publicInEnv: boolean;
  secretInEnv: boolean;
  /** `platform_settings.maya_vault_enabled`. */
  enabled: boolean;
  /** TRUE when the switch could not be read — said, and the switch is not pressable. */
  unread: boolean;
}) {
  const keysReady = (publicInDb || publicInEnv) && (secretInDb || secretInEnv);
  return (
    <section className={`${ADMIN_FRAME} space-y-4 p-5`} data-maya-vault-card="">
      <div className="flex items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-1.5 text-sn-lg font-semibold tracking-tight">
          <CreditCard aria-hidden className="h-5 w-5 text-sn-accent" strokeWidth={1.75} />
          Maya Vault — saved cards
        </h3>
        <span className="text-sn-sm font-semibold text-[color:var(--m-slate-2)]">{keysReady ? 'Keys set' : 'No keys'}</span>
      </div>

      <form action={saveMayaConfig} className="flex items-center justify-between gap-3 border-b border-[color:var(--sn-hair)] pb-4" data-maya-vault-switch="">
        <input type="hidden" name="intent" value="vault_switch" />
        <input type="hidden" name="enabled" value={enabled ? '0' : '1'} />
        <div className="min-w-0">
          <p className="text-sn-base font-semibold text-ink">Suppliers can keep a maker by card</p>
          <p className="text-sn-sm text-[color:var(--m-slate-2)]">
            {unread
              ? 'Couldn’t read this switch just now — refresh to see it.'
              : enabled
                ? keysReady
                  ? 'On — the Keep-it sheet offers Card. It renews by itself.'
                  : 'On, but hidden — a Vault key is missing. Suppliers pay by GCash or BDO.'
                : 'Off — suppliers pay by GCash or BDO. No saved card is charged.'}
          </p>
        </div>
        <SubmitButton role="switch" aria-checked={enabled} aria-label="Suppliers can keep a maker by card" pendingLabel="" overlay={false} disabled={unread} className={SWITCH_BUTTON}>
          <SwitchTrack on={enabled} />
        </SubmitButton>
      </form>

      <form action={saveMayaConfig} className="space-y-3" data-maya-vault-keys="">
        <input type="hidden" name="intent" value="vault_keys" />
        <label className="block">
          <span className="text-sn-sm font-semibold text-[color:var(--m-slate-2)]">
            Vault public key · {publicInDb ? 'saved here (leave blank to keep)' : publicInEnv ? 'from env' : 'not set'}
          </span>
          <PasswordField wrapperClassName="mt-1" name="maya_vault_public_key" autoComplete="off" placeholder={publicInDb ? '••••••••••••••••' : 'pk-...'} className="input-field w-full font-mono" />
        </label>
        <label className="block">
          <span className="text-sn-sm font-semibold text-[color:var(--m-slate-2)]">
            Vault secret key · {secretInDb ? 'saved here (leave blank to keep)' : secretInEnv ? 'from env' : 'not set'}
          </span>
          <PasswordField wrapperClassName="mt-1" name="maya_vault_secret_key" autoComplete="off" placeholder={secretInDb ? '••••••••••••••••' : 'sk-...'} className="input-field w-full font-mono" />
        </label>
        <SubmitButton pendingLabel="Saving…" className={actionButtonClass('brand', { main: true })}>
          Save Vault keys
        </SubmitButton>
      </form>

      {publicInDb || secretInDb ? (
        <form action={saveMayaConfig}>
          <input type="hidden" name="intent" value="vault_clear" />
          <SubmitButton pendingLabel="Clearing…" className={actionButtonClass('neutral', {})}>
            Clear Vault keys
          </SubmitButton>
        </form>
      ) : null}

      <p className="inline-flex items-start gap-2 text-sn-sm text-[color:var(--m-slate-2)]">
        <ShieldAlert aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
        <span>The public key goes to the supplier’s browser — Maya’s design: the card is tokenised there and never reaches our server. Same host and endpoint as Maya checkout.</span>
      </p>
    </section>
  );
}
