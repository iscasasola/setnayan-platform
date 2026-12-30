/**
 * The code a host pays a supplier with carries exactly the amount on the pay card, or no amount. Read back from the
 * picture itself: the payment's step, the card's amount, the minted code, drawn, scanned, decoded.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { acceptedQuoteTerms, moneyStep, pesoFromCentavos, type AcceptedQuoteRow } from './accepted-quote-terms';
import { mintOrderQr, parseTlv, verifyCrc } from './emv-qr';
import { payCardAmount } from './pay-card-amount';

/** The reusable code of the other QR tests (emv-qr.test.ts): no amount in it. */
const SHOP = '00020101021127590012com.p2pqrpay0111BNORPHMMXXX02089996440304120065400279655204601653036085802PH5903BDO6011Makati City6304EA14';

const part = (seq: number, label: string, centavos: number, first = false) => ({
  due: first ? 'on_lock' : 'before_event', seq, kind: 'fixed', label, offset_days: 30 - seq * 10, percent_bps: null, raw_centavos: centavos,
  is_downpayment: first, amount_centavos: centavos, is_auto_balance: false, credit_applied_centavos: 0,
});
const terms = (first: number, second: number, last: number) => {
  const total = first + second + last;
  return acceptedQuoteTerms([{
    public_id: 'S89L-TEST', status: 'accepted', total_centavos: total,
    line_items: [{ label: 'Coverage', detail: null, amount_centavos: total }],
    payment_schedule: { version: 1, balances: true, installments: [part(0, 'First payment', first, true), part(1, 'Second payment', second), part(2, 'Final balance', last)], base_centavos: total, total_centavos: total, credit_centavos: 0, over_by_centavos: 0, credit_over_centavos: 0 },
  } as AcceptedQuoteRow], '2027-03-13')!;
};

/** What the card shows and what its code says, once `paid` centavos came in. */
async function card(t: ReturnType<typeof terms> | null, paid: number, today: string) {
  const step = moneyStep({
    terms: t, booked: true, today,
    deposit: paid > 0 ? { recordedAt: '2026-09-20T02:00:00Z', acknowledgedAt: '2026-09-20T03:00:00Z', declinedAt: null } : { recordedAt: null, acknowledgedAt: null, declinedAt: null },
    ledger: { count: paid > 0 ? 1 : 0, paidCentavos: paid, recordedFirstCentavos: paid || null },
  });
  const amount = payCardAmount({ step, firstDue: paid === 0, firstCentavos: t?.firstPaymentCentavos });
  const minted = amount === null ? null : mintOrderQr(SHOP, amount / 100);
  return { kind: step.kind, amount, inCode: minted ? await scanned(minted) : null };
}

/** Draws the code as the sheet does and reads the amount off the picture. */
async function scanned(payload: string): Promise<string> {
  const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
  const scale = 4, quiet = 4, n = qr.modules.size, w = (n + quiet * 2) * scale;
  const px = new Uint8ClampedArray(w * w * 4).fill(255);
  for (let y = 0; y < n * scale; y += 1) {
    for (let x = 0; x < n * scale; x += 1) {
      if (!qr.modules.get(Math.floor(y / scale), Math.floor(x / scale))) continue;
      const at = ((y + quiet * scale) * w + x + quiet * scale) * 4;
      px[at] = px[at + 1] = px[at + 2] = 0;
    }
  }
  const read = jsQR(px, w, w);
  assert.ok(read, 'the picture scans');
  assert.ok(verifyCrc(read.data).ok);
  return new Map(parseTlv(read.data).map((f) => [f.id, f.value])).get('54')!;
}

const T = terms(335_000, 500_000, 840_000);

test('the first, the second and the last payment each carry their own amount', async () => {
  assert.deepEqual(await card(T, 0, '2027-01-10'), { kind: 'first_payment_due', amount: 335_000, inCode: '3350.00' });
  assert.deepEqual(await card(T, 335_000, '2027-02-21'), { kind: 'installment_due', amount: 500_000, inCode: '5000.00' });
  assert.deepEqual(await card(T, 835_000, '2027-03-05'), { kind: 'installment_due', amount: 840_000, inCode: '8400.00' });
});

test('paid early, it is that payment’s amount; paid in part, what is left of it', async () => {
  assert.deepEqual(await card(T, 335_000, '2027-01-10'), { kind: 'installment_not_due_yet', amount: 500_000, inCode: '5000.00' });
  assert.deepEqual(await card(T, 335_000 + 120_000, '2027-02-21'), { kind: 'installment_due', amount: 380_000, inCode: '3800.00' });
});

test('an odd centavo amount is on the card and in the code to the centavo', async () => {
  const odd = await card(terms(111_111, 233_333, 77_777), 111_111, '2027-02-21');
  assert.deepEqual(odd, { kind: 'installment_due', amount: 233_333, inCode: '2333.33' });
  assert.equal(pesoFromCentavos(odd.amount!), '₱2,333.33');
});

test('no amount on the card is none in the code: no quote, an estimated plan, everything paid', async () => {
  assert.deepEqual(await card(null, 0, '2027-01-10'), { kind: 'first_payment_due', amount: null, inCode: null });
  assert.deepEqual(await card(null, 335_000, '2027-02-21'), { kind: 'installment_due', amount: null, inCode: null });
  assert.deepEqual(await card(T, 1_675_000, '2027-03-05'), { kind: 'paid_in_full', amount: null, inCode: null });
});

test('the card hands its own amount to the code, on every screen that mounts it', () => {
  const src = readFileSync('app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/deposit-reservation.tsx', 'utf8');
  assert.match(src, /const heroCentavos = payCardAmount\(/);
  assert.match(src, /amountPhp=\{heroCentavos === null \? null : heroCentavos \/ 100\}/);
  assert.match(src, /data-amount-to-pay=\{heroCentavos\}/);
});
