import { LockKeyhole, Printer, QrCode } from 'lucide-react';
import { TemplateRow, TemplateRows } from '@/app/_components/template-rows';
import { ToolSection } from '@/app/vendor-dashboard/_components/tool-page';
import { RowIcon } from '@/app/vendor-dashboard/_components/row-icon';
import { MY_QRS_SHOP_ORDER, MY_QR_WORDS, myQrHref, printWithQrHref, type PromoteQrMode } from '@/lib/supplier-qr-codes';

/**
 * 🔳 MY QRs — the list (drawing `supplier_store_graphs_badges_2026-11-23`, frame "My QRs", v18). ONE list, drawn in three
 * places, so the shop's codes are never listed twice in two ways:
 *
 *   · the My QRs page itself (`shop/qrs/page.tsx`)
 *   · Shop's QR sheet (`PromoteBody part="qr"` — the sheet the cover's QR button opens, and Promote's "My QRs" tab)
 *   · the Promote page's first section (`PromoteBody part="all"`)
 *
 *   Your shop      Your page · Reviews · Shortlist · Check a date   → each opens its own page ("One QR, opened")
 *   QR designs     Print your QR on a card, a sticker or a poster   → the Toolkit's QR designs shelf; until that shelf
 *                                                                     ships, Shop › Promote's Prints (never a dead link)
 *
 * The drawing's "From your widgets" group (a saved widget's code, Date check's code) needs Save to My QRs, which is not
 * built — so it is NOT drawn: no empty group. The rows show no small code: the drawing draws the QR mark, and each code is
 * made only on its own page.
 *
 * 📣 FIVE TABS (owner 1 Dec 2026, brief § 11.1 "Promote … ALL QRs (shortlist + booked one-use)"): this list is Promote's
 * My QRs and holds EVERY code — the booked one-use codes too, as one door into their ledger (the shipped `/invite`
 * Booked · one-use, every code issued · claimed · pending · void). The standalone `/shop/qrs` page forwards here.
 *
 * Server-safe: no hooks, no reads — the caller says whether the shop has a web address yet (every code is built on it).
 */
/** The booked one-use codes and their ledger — the shipped `/invite` Booked · one-use, its Issued fold open. */
export const BOOKED_QRS_HREF = '/vendor-dashboard/invite?mode=locked&open=1';

export function MyQrsList({
  canShare,
  setupHref,
  embedded = false,
  hide = [],
}: {
  canShare: boolean;
  setupHref: string;
  embedded?: boolean;
  /** 🧩 Toolkit v19: the QR designs the shop removed in the Toolkit — not listed (Your page is built in, never hidden). The code still works. */
  hide?: readonly PromoteQrMode[];
}) {
  return (
    <div id="my-qrs" className="scroll-mt-24" data-my-qrs={embedded ? 'embedded' : 'page'}>
      {embedded ? <ToolSection label="My QRs" data="my-qrs" /> : null}
      <ToolSection label="Your shop" data="my-qrs-shop">
        {canShare ? (
          <TemplateRows label="Your shop’s codes">
            {MY_QRS_SHOP_ORDER.map((code) => {
              if (code !== 'page' && hide.includes(code)) return null;
              const w = MY_QR_WORDS[code];
              return (
                <TemplateRow
                  key={code}
                  lead={<RowIcon icon={QrCode} />}
                  title={
                    <>
                      {w.name}
                      {w.sub ? <span className="font-normal text-[color:var(--m-slate-2)]"> · {w.sub}</span> : null}
                    </>
                  }
                  line={w.line}
                  href={myQrHref(code)}
                  data={`my-qr-${code}`}
                />
              );
            })}
          </TemplateRows>
        ) : (
          <TemplateRows label="Your shop’s codes">
            <TemplateRow title="Name your shop first" line="Your codes are built from your shop’s web address" href={setupHref} data="my-qr-no-address" />
          </TemplateRows>
        )}
      </ToolSection>
      <ToolSection label="Booked · one-use" data="my-qrs-booked">
        <TemplateRows label="Booked · one-use codes">
          <TemplateRow
            lead={<RowIcon icon={LockKeyhole} />}
            title="Booked · one-use"
            line="One code per deal — scanned once, it locks the booking · every code you issued"
            href={BOOKED_QRS_HREF}
            data="my-qr-booked"
          />
        </TemplateRows>
      </ToolSection>
      <ToolSection label="QR designs" data="my-qrs-designs">
        <TemplateRows label="QR designs">
          <TemplateRow
            lead={<RowIcon icon={Printer} />}
            title="Print your QR"
            line="On a card, a sticker or a poster, from your Prints"
            href={printWithQrHref(null)}
            data="my-qr-designs"
          />
        </TemplateRows>
      </ToolSection>
    </div>
  );
}
