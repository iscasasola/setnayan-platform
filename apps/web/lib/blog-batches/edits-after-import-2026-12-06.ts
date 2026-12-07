/**
 * 📰 6 DEC 2026: THE ARTICLES DROP "HOSTS PAY 0% COMMISSION."
 *
 * Owner, verbatim: "Exactly. So saying 0% commission for hosts is wrong." then "Change that and never use those lines"
 * (specs DECISION_LOG 6 Dec 2026). Other booking sites charge hosts nothing either, and hosts do pay for event plans,
 * so the line sold nothing and could read as "free". Six posts carried it once each (measured in production 6 Dec).
 *
 * Same mechanism as the edits beside this file: `from` is what production holds, `to` is what the source says now;
 * migration 20271380512189_articles_drop_the_hosts_pay_0_commission_line.sql makes the same edits in production. Listed through
 * `JOURNAL_EDITS_AFTER_IMPORT` (lib/journal-edits-after-import.ts).
 */
import type { JournalEditAfterImport } from '@/lib/journal-edits-after-import';

export const JOURNAL_EDITS_2026_12_06: readonly JournalEditAfterImport[] = [
  {
    slug: "how-to-budget-a-philippine-wedding-step-by-step",
    from: "one plain rule protects you. Hosts pay 0% commission. The price",
    to: "one plain rule protects you. The price",
    migration: "20271380512189_articles_drop_the_hosts_pay_0_commission_line.sql",
  },
  {
    slug: "garden-vs-ballroom-vs-beach-wedding",
    from: "side by side. Hosts pay 0% commission. You deal",
    to: "side by side. You deal",
    migration: "20271380512189_articles_drop_the_hosts_pay_0_commission_line.sql",
  },
  {
    slug: "what-zero-commission-means-for-couples",
    from: "the answer for hosts is short. Hosts pay 0% commission. Here is what",
    to: "the answer for hosts is short: you pay your suppliers directly, and Setnayan adds nothing to the price. Here is what",
    migration: "20271380512189_articles_drop_the_hosts_pay_0_commission_line.sql",
  },
  {
    slug: "wedding-payment-schedule-deposits-explained",
    from: "the week it lands. Hosts pay 0% commission. The only amounts",
    to: "the week it lands. The only amounts",
    migration: "20271380512189_articles_drop_the_hosts_pay_0_commission_line.sql",
  },
  {
    slug: "how-to-save-money-on-your-wedding-philippines",
    from: "Hosts pay 0% commission. The price you agree is the price you pay.",
    to: "Pay your suppliers directly. The price you agree is the price you pay.",
    migration: "20271380512189_articles_drop_the_hosts_pay_0_commission_line.sql",
  },
  {
    slug: "how-to-set-a-wedding-budget-philippines",
    from: "at the start. Hosts pay 0% commission. The price you agree with a supplier is the price you pay.",
    to: "at the start. The price you agree with a supplier is the price you pay.",
    migration: "20271380512189_articles_drop_the_hosts_pay_0_commission_line.sql",
  },
];
