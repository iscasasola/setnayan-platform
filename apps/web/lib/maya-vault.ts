/**
 * lib/maya-vault.ts — 💳 Maya Vault: save a supplier's card and charge it later (maker auto-renew).
 *
 * Owner 2026-12-01, DECISION_LOG 723109bc "NO CARD TO START THE TRIAL; CARD IS ASKED ONLY WHEN THE TRIAL ENDS" and
 * f22db349 "STANDARD SUBSCRIPTION PRACTICE". Scope: specs MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md rev 3 §1.
 *
 * Maya has no subscription product (*"you'll need to develop your own scheduler"*, developers.maya.ph/docs/maya-vault).
 * Saving a card is Vault, read 1 Dec 2026:
 *   · tokenise IN THE BROWSER, Vault PUBLIC key — POST /payments/v1/payment-tokens
 *     (developers.maya.ph/reference/createv1paymenttoken: "Card tokenization… MUST be client-side");
 *   · a customer per shop — POST /payments/v1/customers (secret key; reference/save-a-card-only);
 *   · link the token to the customer — POST /payments/v1/customers/{id}/cards → `verificationUrl` (3DS, the shop is
 *     present) (reference/createv1customercard);
 *   · charge it — POST /payments/v1/customers/{id}/cards/{cardToken}/payments (reference/createv1customerpayments);
 *   · remove it — DELETE /payments/v1/customers/{id}/cards/{cardToken}.
 *
 * ⚠ NOT VERIFIED against the sandbox (Maya's Vault keys are not issued yet — owner Q1): the exact Pay-and-Save call
 * order, whether Maya rejects a repeated requestReferenceNumber, and whether 3DS stays off for renewals. The calls are
 * written from the reference pages above; the switch `maya_vault_enabled` stays OFF until a sandbox walk proves them.
 *
 * Pure: no database, no stored secret, no `server-only` — the browser imports `tokenizeMayaCard` from here, and the
 * server's calls live in lib/maya-api.ts (keys arrive as arguments).
 */
import { mayaApiBase, mayaBasicAuth } from '@/lib/maya-checkout';

/** The paths, in one place (each cited above). */
export const MAYA_VAULT_PATHS = {
  paymentTokens: '/payments/v1/payment-tokens',
  customers: '/payments/v1/customers',
  cards: (customerId: string) => `/payments/v1/customers/${encodeURIComponent(customerId)}/cards`,
  card: (customerId: string, cardToken: string) =>
    `/payments/v1/customers/${encodeURIComponent(customerId)}/cards/${encodeURIComponent(cardToken)}`,
  cardPayments: (customerId: string, cardToken: string) =>
    `/payments/v1/customers/${encodeURIComponent(customerId)}/cards/${encodeURIComponent(cardToken)}/payments`,
} as const;

/** The hosts the browser talks to for tokenisation — the CSP's `connect-src` (next.config) lists exactly these. */
export const MAYA_VAULT_BROWSER_HOSTS = ['https://pg-sandbox.paymaya.com', 'https://pg.paymaya.com'] as const;

// ── The card as Maya reports it ─────────────────────────────────────────────

/** Maya's card states (createv1customercard): PREVERIFICATION until 3DS passes, then VERIFIED. */
export type MayaCardLike = {
  cardTokenId?: unknown;
  cardType?: unknown;
  maskedPan?: unknown;
  state?: unknown;
  verificationUrl?: unknown;
};

export type VaultCardVerdict = 'verified' | 'verifying' | 'failed';

/** Our three words for Maya's card state. Anything not plainly VERIFIED or PREVERIFICATION is a failure. */
export function judgeMayaCard(card: MayaCardLike | null): VaultCardVerdict {
  const s = typeof card?.state === 'string' ? card.state.toUpperCase() : '';
  if (s === 'VERIFIED') return 'verified';
  if (s === 'PREVERIFICATION' || s === 'PENDING') return 'verifying';
  return 'failed';
}

/** "Visa ·· 4242" — the card as the page and the receipt name it. Maya gives `maskedPan` (last four) and `cardType`. */
export function cardWords(cardType: string | null | undefined, maskedPan: string | null | undefined): string {
  const last4 = (maskedPan ?? '').replace(/\D/g, '').slice(-4);
  const raw = (cardType ?? '').trim().toLowerCase();
  const type = raw === 'visa' ? 'Visa' : raw === 'master-card' || raw === 'mastercard' ? 'Mastercard' : raw === 'jcb' ? 'JCB' : raw === 'amex' ? 'Amex' : raw ? raw[0]!.toUpperCase() + raw.slice(1) : 'Card';
  return last4 ? `${type} ·· ${last4}` : type;
}

/** Only an https Maya page may receive the shop (a 3DS page). */
export function safeMayaRedirect(url: unknown): string | null {
  if (typeof url !== 'string' || !url.trim()) return null;
  try {
    return new URL(url.trim()).protocol === 'https:' ? url.trim() : null;
  } catch {
    return null;
  }
}

// ── The bodies ──────────────────────────────────────────────────────────────

export function vaultRedirectUrls(origin: string, path: string): { success: string; failure: string; cancel: string } {
  const at = (outcome: string) => `${origin}${path}${path.includes('?') ? '&' : '?'}outcome=${outcome}`;
  return { success: at('success'), failure: at('failure'), cancel: at('cancel') };
}

export function vaultCustomerBody(shop: { name: string; email: string | null }): Record<string, unknown> {
  // Maya asks for a first and last name; a shop has one name, so it is the first name and "Shop" the last.
  const name = shop.name.trim().slice(0, 60) || 'Setnayan supplier';
  return {
    firstName: name,
    lastName: 'Shop',
    ...(shop.email ? { contact: { email: shop.email } } : {}),
    customerSince: new Date().toISOString().slice(0, 10),
  };
}

export function vaultLinkCardBody(args: { paymentTokenId: string; reference: string; redirectUrl: { success: string; failure: string; cancel: string } }): Record<string, unknown> {
  return { paymentTokenId: args.paymentTokenId, isDefault: true, requestReferenceNumber: args.reference, redirectUrl: args.redirectUrl };
}

export function vaultChargeBody(args: {
  amountPhp: number;
  reference: string;
  redirectUrl: { success: string; failure: string; cancel: string };
  metadata?: Record<string, string>;
}): Record<string, unknown> {
  return {
    totalAmount: { amount: Math.round(args.amountPhp * 100) / 100, currency: 'PHP' },
    requestReferenceNumber: args.reference,
    redirectUrl: args.redirectUrl,
    ...(args.metadata ? { metadata: args.metadata } : {}),
  };
}

// ── The browser's one call ──────────────────────────────────────────────────

export type CardInput = { number: string; expMonth: string; expYear: string; cvc: string };

/** Light checks before Maya sees the card — Maya is the judge; this only catches a mistyped box early. */
export function cardInputProblem(c: CardInput): string | null {
  const n = c.number.replace(/\s+/g, '');
  if (!/^\d{12,19}$/.test(n)) return 'Check the card number.';
  if (!/^(0[1-9]|1[0-2])$/.test(c.expMonth)) return 'Check the expiry month.';
  if (!/^\d{4}$/.test(c.expYear)) return 'Check the expiry year.';
  if (!/^\d{3,4}$/.test(c.cvc)) return 'Check the CVC.';
  return null;
}

/** "MM / YY" typed in one box → month and four-digit year. */
export function splitExpiry(raw: string): { expMonth: string; expYear: string } {
  const d = raw.replace(/\D/g, '');
  const mm = d.slice(0, 2);
  const yy = d.slice(2, 6);
  return { expMonth: mm, expYear: yy.length === 2 ? `20${yy}` : yy };
}

/**
 * Tokenise a card in the browser, straight at Maya with the Vault PUBLIC key (Maya's design — the number never reaches
 * our server). Returns Maya's one-time `paymentTokenId`, or a plain reason. Never throws.
 */
export async function tokenizeMayaCard(
  args: { endpoint: string; publicKey: string; card: CardInput },
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; paymentTokenId: string } | { ok: false; reason: string }> {
  const base = mayaApiBase(args.endpoint);
  if (!base || !args.publicKey) return { ok: false, reason: 'Card payments are not open just now. Nothing was charged.' };
  try {
    const res = await fetchImpl(`${base}${MAYA_VAULT_PATHS.paymentTokens}`, {
      method: 'POST',
      headers: { Authorization: mayaBasicAuth(args.publicKey), 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        card: { number: args.card.number.replace(/\s+/g, ''), expMonth: args.card.expMonth, expYear: args.card.expYear, cvc: args.card.cvc },
      }),
    });
    const j = (await res.json().catch(() => ({}))) as { paymentTokenId?: unknown };
    if (!res.ok || typeof j.paymentTokenId !== 'string' || !j.paymentTokenId) {
      return { ok: false, reason: 'Maya could not read that card. Check it and try again — nothing was charged.' };
    }
    return { ok: true, paymentTokenId: j.paymentTokenId };
  } catch {
    return { ok: false, reason: 'Maya did not answer. Try again — nothing was charged.' };
  }
}
