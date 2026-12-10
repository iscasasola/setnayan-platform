'use client';

import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { restoreWithApple } from '@/lib/iap/native-store';
import { iapProductForServiceKey, iapProductIsRepeatable, iapProductLabel } from '@/lib/iap/products';
import type { IapRestoreResult } from '@/lib/iap/iap-outcome';

/** 🗑 A code no product on sale carries any more, still restorable (Setnayan AI left sale 2026-11-04) — its own name, never the raw code. */
const RETIRED_NAME: Readonly<Record<string, string>> = { SETNAYAN_AI: 'Setnayan AI' };

/** A restored product's name, its Papic size beside it ("Papic Small · 150 credits", `iapProductLabel`). */
function restoredName(serviceKey: string): string {
  const product = iapProductForServiceKey(serviceKey);
  return product ? iapProductLabel(product) : (RETIRED_NAME[serviceKey] ?? serviceKey);
}

/**
 * 🍎 PROFILE › RESTORE PURCHASES (Apple requires it; prototype
 * `in_app_purchase_screens_2026-10-17_fable.html` frame 12). Mounted by the
 * Profile page ONLY where the iPhone app may sell through Apple.
 *
 * Restore asks Apple for this Apple ID's transactions and hands each to our
 * server, which matches it to THIS account's purchases and switches on anything
 * not yet on — never twice. Event Pro and Live Watch are listed by event;
 * Papic credits are not "restored": they live on the event, never on the phone.
 */
export function RestorePurchasesRow({ className }: { className: string }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<IapRestoreResult | null>(null);
  const run = () => {
    if (busy) return;
    setBusy(true);
    setResult(null);
    void restoreWithApple().then((r) => {
      setBusy(false);
      setResult(r);
    });
  };
  const listed =
    result && result.ok
      ? // A pack (Papic credits) is never listed as "switched on" — like a Papic pack (2026-10-23).
        result.restored.filter((r) => !iapProductIsRepeatable(iapProductForServiceKey(r.serviceKey)))
      : [];
  return (
    <div data-restore-purchases="">
      <button type="button" onClick={run} disabled={busy} className={`${className} w-full text-left`}>
        <span className="inline-flex min-w-0 flex-col">
          <span className="inline-flex items-center gap-2">
            <RotateCcw aria-hidden className="h-4 w-4" strokeWidth={1.75} />
            Restore purchases
          </span>
          <span className="text-xs text-ink/60">Bought on another phone, or signed out</span>
        </span>
        <span className="text-sm font-semibold text-ink/70">{busy ? 'Restoring…' : 'Restore'}</span>
      </button>
      {result ? (
        <div className="space-y-2 px-4 pb-4 text-sm text-ink/75" role="status" data-restore-result="">
          {!result.ok ? (
            <p>The App Store couldn’t be reached. Nothing changed — try again in a moment.</p>
          ) : listed.length === 0 && result.pending === 0 ? (
            <p>Nothing to restore — anything you bought is already on your event.</p>
          ) : (
            <>
              {listed.length > 0 ? <p className="font-semibold text-ink">Restored</p> : null}
              <ul className="space-y-1">
                {listed.map((r) => (
                  <li key={`${r.eventId}:${r.serviceKey}`}>
                    ✓ {restoredName(r.serviceKey)}
                    {r.eventName ? ` · ${r.eventName}` : ''}
                  </li>
                ))}
              </ul>
              {result.pending > 0 ? (
                <p>
                  {result.pending === 1 ? 'One purchase is' : `${result.pending} purchases are`} still being switched on.
                  You will not be charged twice.
                </p>
              ) : null}
            </>
          )}
          {result.ok ? (
            <p className="text-xs text-ink/60">
              Papic credits don’t need restoring — they are kept on the event, never on the phone. Anything bought
              outside the app was already here.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
