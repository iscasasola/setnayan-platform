'use client';

/**
 * FACEBOOK ADS · SETTINGS — the money and limits, drawn with the house Field template
 * (TypedRow / SwitchRow). Every value posts under its own name to saveAdsSettings,
 * which re-checks each one; nothing here is a default the owner did not type except
 * what the migration ships (₱30,000 cap · 12% VAT · 50/30/20 · 3 at once · 2 test days).
 */
import { useState } from 'react';
import { FormRows, SwitchRow, TypedRow } from '@/app/_components/form-row';
import { SubmitButton } from '@/app/_components/submit-button';
import { ADMIN_FRAME } from '@/app/admin/_components/admin-frame';
import { saveAdsSettings } from '@/app/admin/social-queue/ads-actions';

export type SettingsValues = {
  ad_account_id: string;
  monthly_cap_php: string;
  vat_pct: string;
  max_running: string;
  test_days: string;
  split_supplier_pct: string;
  split_host_pct: string;
  split_did_well_pct: string;
  auto_daily_budget_php: string;
  auto_run_days: string;
  rule_supplier: boolean;
  rule_host: boolean;
  rule_did_well: boolean;
};

const whole = (t: string) => t.replace(/[^0-9]/g, '');
const decimal = (t: string) => t.replace(/[^0-9.]/g, '');

export function AdsSettingsForm({ initial }: { initial: SettingsValues }) {
  const [v, setV] = useState(initial);
  const set = (patch: Partial<SettingsValues>) => setV((x) => ({ ...x, ...patch }));
  const splitSum = Number(v.split_supplier_pct || 0) + Number(v.split_host_pct || 0) + Number(v.split_did_well_pct || 0);

  return (
    <form action={saveAdsSettings} className={`${ADMIN_FRAME} mb-5 grid gap-4 p-4`}>
      <h2 className="text-base font-semibold">Money and limits</h2>
      <input type="hidden" name="rule_supplier" value={v.rule_supplier ? 'on' : ''} />
      <input type="hidden" name="rule_host" value={v.rule_host ? 'on' : ''} />
      <input type="hidden" name="rule_did_well" value={v.rule_did_well ? 'on' : ''} />
      <FormRows width="wide">
        <TypedRow
          name="Ad account ID"
          value={v.ad_account_id}
          empty="Add"
          placeholder="act_1234567890"
          fieldName="ad_account_id"
          autoCapitalize="off"
          check={(t) => (t.trim() === '' || /^(act_)?[0-9]{5,25}$/.test(t.trim()) ? null : 'The number after act_ in Meta Ads Manager.')}
          onKeep={(t) => set({ ad_account_id: t.trim() })}
          data="ads-account"
        />
        <TypedRow name="Monthly cap" value={v.monthly_cap_php} amount centavos required fieldName="monthly_cap_php" onKeep={(t) => set({ monthly_cap_php: t })} data="ads-cap" />
        <TypedRow
          name="VAT added to Meta's spend (%)"
          value={v.vat_pct}
          inputMode="numeric"
          required
          fieldName="vat_pct"
          clean={decimal}
          onKeep={(t) => set({ vat_pct: t })}
          data="ads-vat"
        />
        <TypedRow name="Running at once" value={v.max_running} inputMode="numeric" required fieldName="max_running" clean={whole} note="1 to 10" onKeep={(t) => set({ max_running: t })} data="ads-max" />
        <TypedRow name="A/B test days" value={v.test_days} inputMode="numeric" required fieldName="test_days" clean={whole} note="0 to 7" onKeep={(t) => set({ test_days: t })} data="ads-test-days" />
        <TypedRow name="Supplier posts (% of the cap)" value={v.split_supplier_pct} inputMode="numeric" required fieldName="split_supplier_pct" clean={whole} onKeep={(t) => set({ split_supplier_pct: t })} data="ads-split-supplier" />
        <TypedRow name="Host posts (% of the cap)" value={v.split_host_pct} inputMode="numeric" required fieldName="split_host_pct" clean={whole} onKeep={(t) => set({ split_host_pct: t })} data="ads-split-host" />
        <TypedRow
          name="8 PM posts that did well (% of the cap)"
          value={v.split_did_well_pct}
          inputMode="numeric"
          required
          fieldName="split_did_well_pct"
          clean={whole}
          note={splitSum === 100 ? 'The three add up to 100.' : `The three add up to ${splitSum}. They must add up to 100.`}
          onKeep={(t) => set({ split_did_well_pct: t })}
          data="ads-split-did-well"
        />
        <TypedRow
          name="Each auto ad, per day"
          value={v.auto_daily_budget_php}
          amount
          centavos
          empty="You decide"
          fieldName="auto_daily_budget_php"
          onKeep={(t) => set({ auto_daily_budget_php: t })}
          data="ads-auto-daily"
        />
        <TypedRow
          name="Days per auto ad"
          value={v.auto_run_days}
          inputMode="numeric"
          empty="You decide"
          fieldName="auto_run_days"
          clean={whole}
          note="1 to 30"
          onKeep={(t) => set({ auto_run_days: t })}
          data="ads-auto-days"
        />
        <SwitchRow name="Auto boosts new supplier posts" on={v.rule_supplier} onChange={(on) => set({ rule_supplier: on })} data="ads-rule-supplier" />
        <SwitchRow name="Auto boosts host “Start an event” posts" on={v.rule_host} onChange={(on) => set({ rule_host: on })} data="ads-rule-host" />
        <SwitchRow name="Auto boosts the top 8 PM posts" on={v.rule_did_well} onChange={(on) => set({ rule_did_well: on })} data="ads-rule-did-well" />
      </FormRows>
      <div>
        <SubmitButton pendingLabel="Saving…" className="button-primary inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-semibold">
          Save
        </SubmitButton>
      </div>
    </form>
  );
}
