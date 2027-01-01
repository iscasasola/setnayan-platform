/**
 * /dev/budget-lab — the Budget page's own components on the approved
 * prototype's figures (`prototypes/budget_page_2026-10-08_fable.html`): no
 * sign-in, no database, nothing written. DEV-ONLY: production builds 404 this
 * route, the same kill-switch as `/dev/home-lab` and `/dev/guests-lab`.
 *
 * It draws the REAL `BudgetScreen` over a ledger computed by the REAL
 * `computeEventMoney` (`fixture.ts`) and listed by the REAL `buildBudgetList`,
 * so what it shows is what the page shows. The sheets open by tapping, exactly
 * as on the page; their writes go to server actions that refuse without a
 * session, so nothing can be saved from here.
 *
 *   ?state=summary   the whole screen (default)
 *   ?late=1          the clock 73 days past the Oct 5 payment: it reads Overdue, never Next
 *   ?state=failed    "Bought on Setnayan" could not be read — unknown, never ₱0 or empty
 *   ?state=unread    nothing could be read at all (also what the kill-switch draws)
 *   ?state=view      a delegate who may read but not write: no Target field, no verbs
 *   ?state=coordinator  the booked coordinator: view-only, Due next carries "Remind the hosts"
 *   ?state=refused   a payment the supplier says never arrived: shown, struck, and NOT counted as Paid (3 Dec)
 *   ?state=overpaid  one supplier paid past what was agreed: "₱X paid past what was agreed" under Paid
 *   ?state=over      agreed runs past the target (the meter's red tail)
 *   ?state=empty     a new event: no target, nothing agreed, nothing added
 *   ?state=setnayan  the first supplier is ON Setnayan: Chat opens their thread,
 *                    Record a payment goes to Amount to pay
 *   ?state=traditions a Muslim + Chinese event: the Target's ⓘ carries both notes
 *   ?state=film      🎬 the front page's Budget clip: INVENTED suppliers only (`labFilmMoney`), and the ledger after its one
 *                    "Add expense" swapped in when the film script says the save answered (`lab-budget-film.tsx`)
 *
 * The page's file actions (📤 Share · spreadsheet · calendar — `BudgetFileActions`) sit on top, as on the page; their
 * files come from `/dev/budget-lab/file` (the REAL PDF / CSV builders over this fixture), never from a route that reads
 * the database. `?state=failed` → Share says the route's own refusal.
 */
import { LabShell } from '@/app/dev/_components/lab-shell';
import { notFound } from 'next/navigation';
import { BudgetScreen, type DueNextView, type SupplierExtras } from '@/app/dashboard/[eventId]/budget/_components/budget-screen';
import { knownMoneyTotals, unreadEventMoney, computeEventMoney, moneyReadsAllOk, type EventMoney } from '@/lib/budget-truth';
import { buildBudgetList, categoryBars, pickDueNext } from '@/lib/budget-page-view';
import { buildBudgetLedger } from '@/lib/budget-ledger';
import { TRIGGER_THRESHOLDS } from '@/lib/setnayan-ai-triggers';
import { ShareBudgetBandToggle } from '@/app/dashboard/[eventId]/budget/_components/share-budget-band-toggle';
import { costCategoryOptions } from '@/lib/event-costs';
import { depositStepHref } from '@/lib/deposit-pay-step';
import { TraditionNotes } from '@/app/dashboard/[eventId]/budget/_components/tradition-notes';
import { BudgetFileActions } from '@/app/dashboard/[eventId]/budget/_components/budget-file-actions';
import { LabBudgetFiles } from './lab-budget-files';
import { labMoney, labFilmMoney, LAB_NOW, LAB_PAYMENTS, LAB_SHARES } from './fixture';
import { LabBudgetFilm } from './lab-budget-film';
import { LabPageSpotlight } from '@/app/dev/_components/lab-page-spotlight';
import { TOURS } from '@/lib/tours';
import { HOST_PAGE_TOURS } from '@/lib/host-page-tours';

export const dynamic = 'force-dynamic';

const E = '00000000-0000-4000-8000-000000000000';

export default async function BudgetLabPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; shell?: string; spot?: string; late?: string }>;
}) {
  if (process.env.NODE_ENV === 'production') notFound();
  const q = await searchParams;
  const state = q.state ?? 'summary';

  const money =
    state === 'failed'
      ? labMoney({ suppliers: 'ok', orders: 'failed', costs: 'ok' })
      : state === 'empty'
        ? computeEventMoney({
            targetCentavos: null,
            vendors: [],
            lineItems: [],
            payments: [],
            orders: [],
            costs: [],
            pricing: new Map(),
            packageLockedCentavos: new Map(),
            benchmarks: [],
            now: LAB_NOW,
          })
        : state === 'unread'
          ? unreadEventMoney()
          : // `?late=1`: the clock 73 days past the Oct 5 payment — the summary reads "Overdue · since", never "Next" (L5 · C9).
            labMoney(undefined, q.late === '1' ? new Date('2026-12-17T04:00:00Z') : LAB_NOW, {
              refused: state === 'refused',
              overpaid: state === 'overpaid',
            });
  const known = knownMoneyTotals(money);
  const list = buildBudgetList(money);
  // `?state=over` lowers the target under what is agreed; nothing else changes.
  const targetPhp = state === 'over' ? 1_000_000 : money.targetPhp;
  const allOk = moneyReadsAllOk(money);

  const supplierExtras: Record<string, SupplierExtras> = {};
  for (const [i, row] of (list.suppliers ?? []).entries()) {
    const onSetnayan = state === 'setnayan' && i === 0;
    const refusedRow =
      state === 'refused' && row.vendorId === 'sv'
        ? [{ paymentId: 'p3', paidAt: '2026-09-28', amountPhp: 528_000, method: 'GCash', standing: 'refused' as const, receiptHref: null, asksTheSupplier: false }]
        : [];
    supplierExtras[row.vendorId] = {
      payments: [
        ...(LAB_PAYMENTS[row.vendorId] ?? []).map((p) => (onSetnayan ? { ...p, standing: 'waiting' as const, asksTheSupplier: true } : p)),
        ...refusedRow,
      ],
      door: onSetnayan ? 'amount_to_pay' : 'log',
      amountToPayHref: depositStepHref(E, row.vendorId),
      chat: onSetnayan ? { kind: 'thread' } : { kind: 'link', href: `/dashboard/${E}/messages` },
      pricedForGuests: null,
    };
  }

  /* 🎬 `?state=film` — the same real screen, built twice over the invented ledger: before and after the clip's one add. */
  if (state === 'film') {
    const filmProps = (added: boolean) => {
      const film = labFilmMoney(added);
      const filmKnown = knownMoneyTotals(film);
      return {
        eventId: E,
        canEdit: true,
        summary: {
          targetPhp: film.targetPhp,
          agreedPhp: filmKnown.agreedPhp,
          paidPhp: filmKnown.paidPhp,
          owedPhp: filmKnown.owedAtLeastPhp,
          overpaidPhp: film.overpaid,
          partial: false,
        },
        due: labDue(film),
        bars: labBars(film),
        list: buildBudgetList(film),
        supplierExtras: Object.fromEntries(
          (buildBudgetList(film).suppliers ?? []).map((row) => [
            row.vendorId,
            { payments: [], door: 'log' as const, amountToPayHref: depositStepHref(E, row.vendorId), chat: { kind: 'link' as const, href: `/dashboard/${E}/messages` }, pricedForGuests: null },
          ]),
        ),
        categories: costCategoryOptions('wedding'),
      };
    };
    const film = (
      <main className={q.shell === '1' ? 'sn-col max-w-none' : 'sn-col'} style={q.shell === '1' ? undefined : { maxWidth: 720, margin: '0 auto', padding: '8px 16px 96px' }} data-budget-lab="film">
        <LabBudgetFilm before={filmProps(false)} after={filmProps(true)} />
      </main>
    );
    return q.shell === '1' ? <LabShell eventId={E}>{film}</LabShell> : film;
  }

  const body = (
    /* With `&shell=1` the column is the real page's (`budget/page.tsx`: `sn-col max-w-none` = the full body since 3 Dec,
       inside the layout's gutter that LabShell draws). Without the shell it stays the phone stand-in it always was. */
    <main
      className={q.shell === '1' ? 'sn-col max-w-none' : 'sn-col'}
      style={q.shell === '1' ? undefined : { maxWidth: 720, margin: '0 auto', padding: '8px 16px 96px' }}
      data-budget-lab={state}
    >
      <BudgetScreen
        eventId={E}
        canEdit={state !== 'view' && state !== 'coordinator'}
        remind={state === 'coordinator'}
        summary={{
          targetPhp: state === 'empty' ? null : targetPhp,
          agreedPhp: known.agreedPhp,
          paidPhp: known.paidPhp,
          owedPhp: known.partial ? null : known.owedAtLeastPhp,
          overpaidPhp: money.overpaid,
          partial: known.partial,
        }}
        due={allOk ? labDue(money) : null}
        bars={allOk ? labBars(money) : null}
        /* ⋯ Budget's REAL file actions (Share · spreadsheet · calendar), their files answered by the lab's stand-in. */
        more={
          <LabBudgetFiles state={state}>
            <div className="flex flex-col gap-sn-4">
              <BudgetFileActions eventId={E} fileSlug="mara-jun" moneyAnswered={state !== 'unread'} />
              {state === 'view' || state === 'coordinator' ? null : <ShareBudgetBandToggle eventId={E} initialShare={false} />}
            </div>
          </LabBudgetFiles>
        }
        list={list}
        supplierExtras={supplierExtras}
        categories={costCategoryOptions('wedding')}
        targetNote={
          state === 'traditions' ? (
            <TraditionNotes muslim mahrDescription="Gold and a Qur'an" chinese pax={180} />
          ) : undefined
        }
      />
      {/* 🔦 `&spot=1` — the Budget's first-visit spotlight (owner 2026-10-22), first run. */}
      {q.spot === '1' && TOURS[HOST_PAGE_TOURS.budget].spotlight ? (
        <LabPageSpotlight tourKey={HOST_PAGE_TOURS.budget} script={TOURS[HOST_PAGE_TOURS.budget].spotlight!} />
      ) : null}
    </main>
  );
  /* `&shell=1` — the REAL One Shell (rail + bar, `boundary="tab"`) around the ledger. */
  return q.shell === '1' ? <LabShell eventId={E}>{body}</LabShell> : body;
}

/** Due next, as the page builds it (`pickDueNext` over the lab's ledger). */
function labDue(money: EventMoney): DueNextView {
  return {
    rows: pickDueNext(money.lines),
    overduePhp: money.due.overduePhp,
    dueSoonPhp: money.due.dueSoonPhp,
    windowDays: TRIGGER_THRESHOLDS.paymentDueWindowDays,
  };
}

/** By category, as the page builds it (`buildBudgetLedger` → `categoryBars`), with the lab's sample shares. */
function labBars(money: EventMoney) {
  const ledger = buildBudgetLedger({ money, savedPlanPhp: LAB_SHARES });
  return categoryBars(ledger.rows, money.lines);
}
