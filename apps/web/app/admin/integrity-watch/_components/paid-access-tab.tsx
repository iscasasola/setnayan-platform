import { TryAgain } from '@/app/_components/states/try-again';
import { TemplateEmpty, TemplateRow, TemplateRows, TemplateSection } from '@/app/_components/template-rows';
import {
  PAID_ACCESS_PART_WORDS,
  PAID_ACCESS_PARTS,
  type PaidAccessFinding,
  type PaidAccessReport,
} from '@/lib/paid-access-watch';
import { formatPhp } from '@/lib/php';
import { ugatRecordHref } from '@/lib/ugat/record-href';

/**
 * Integrity watch › Paid access — paid features that are on with nothing real behind them, and paid orders whose
 * confirmed payments come up short. The rule is lib/paid-access-watch.ts.
 *
 * LOOK ONLY: a row opens the order, event or shop. There is no button here that takes access back or changes an order,
 * and no "dismiss": a row leaves when the thing behind it is put right.
 *
 * A part that could not be read is named first and is never drawn as clean: the "nothing to look at" line appears only
 * when every part was checked.
 */

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "supplier plans, supplier add-ons and photo credits" */
export function partsInWords(parts: PaidAccessReport['unchecked']): string {
  const words = parts.map((p) => PAID_ACCESS_PART_WORDS[p]);
  return words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

function hrefOf(subject: PaidAccessFinding['subject']): string {
  if (subject.type === 'shop') return `/admin/vendors/${encodeURIComponent(subject.vendorProfileId)}`;
  return subject.type === 'order'
    ? ugatRecordHref({ kind: 'order', publicId: subject.publicId })
    : ugatRecordHref({ kind: 'event', publicId: subject.publicId, slug: null });
}

function Finding({ finding: f }: { finding: PaidAccessFinding }) {
  return (
    <TemplateRow
      wrap
      data={`paid-access-${f.kind}`}
      href={hrefOf(f.subject)}
      title={f.subject.name}
      line={
        <>
          <span className="block">{f.what}</span>
          <span className="block">{f.why}</span>
          {f.money ? (
            <span className="block tabular-nums text-ink">
              Owed {formatPhp(f.money.owedPhp)} · confirmed {formatPhp(f.money.confirmedPhp)}
            </span>
          ) : null}
        </>
      }
    />
  );
}

export function PaidAccessTab({ report }: { report: PaidAccessReport }) {
  const { findings, unchecked } = report;
  const groups = PAID_ACCESS_PARTS.map((part) => ({ part, rows: findings.filter((f) => f.part === part) })).filter(
    (g) => g.rows.length > 0,
  );
  return (
    <div data-paid-access="">
      {unchecked.length > 0 ? (
        <div role="alert" data-read-failed="paid-access" className="sn-frame flex flex-wrap items-center gap-sn-3">
          <p className="min-w-0 basis-full text-sn-base text-ink tab:flex-1 tab:basis-0">
            We couldn’t check {partsInWords(unchecked)} right now.
            {findings.length > 0 ? ' What is below is not the full list.' : ' This does not mean all is well.'}
          </p>
          <TryAgain />
        </div>
      ) : null}
      {groups.map((g, i) => (
        <TemplateSection
          key={g.part}
          label={capital(PAID_ACCESS_PART_WORDS[g.part])}
          data={`paid-access-${g.part}`}
          first={i === 0 && unchecked.length === 0}
          right={<span className="tabular-nums">{g.rows.length} to look at</span>}
        >
          <TemplateRows label={capital(PAID_ACCESS_PART_WORDS[g.part])}>
            {g.rows.map((f) => (
              <Finding key={f.key} finding={f} />
            ))}
          </TemplateRows>
        </TemplateSection>
      ))}
      {findings.length === 0 && unchecked.length === 0 ? (
        <TemplateEmpty data="paid-access">
          Nothing to look at. Everything checked here has a payment, a gift or a free grant behind it: {partsInWords(PAID_ACCESS_PARTS)}.
        </TemplateEmpty>
      ) : null}
    </div>
  );
}
