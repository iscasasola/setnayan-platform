import { redirect } from 'next/navigation';

/** Every QR code's one home: Shop › Promote, My QRs first. */
const MY_QRS_HOME = '/vendor-dashboard/shop/promote#my-qrs';

export const metadata = { title: 'My QRs · Shop · Supplier' };
export const dynamic = 'force-dynamic';

/**
 * 🔳 SHOP › MY QRs — every QR code the shop has (owner 23 Nov 2026, verbatim: *"this also means we have to get cloud
 * create a QR Page that will replace our current QR page."*; DECISION_LOG "STORE DRAWING v13→v18 RULINGS" (1); drawing
 * `Setnayan-specs/prototypes/supplier_store_graphs_badges_2026-11-23/`, frame "My QRs", v18).
 *
 * 📣 FIVE TABS (owner 1 Dec 2026): this page now FORWARDS to Shop › Promote, whose first part is this same list
 * (`MyQrsList`, with the booked one-use codes too). Each code's own page (`/shop/qrs/<code>`) is unchanged.
 *
 * It replaced Promote's QR part: the cover's QR sheet and the Promote page draw this same list (`MyQrsList`), and every
 * old `?mode=` link (Promote, Customers › QR codes, Today) lands on the code's own page here (`myQrHref`). Booked ·
 * one-use and Crew stay per event on Customers › QR codes.
 *
 * Reads: the shop (its web address and name), then its Toolkit layout — a QR design removed in the Toolkit is not
 * listed (Your page is built in). A refused shop read is said, with Try again — never an empty list; a refused layout
 * read hides nothing.
 */
export default function MyQrsPage(): never {
  // 📣 Five tabs (owner 1 Dec 2026): My QRs is Promote's first part — one home for every code.
  redirect(MY_QRS_HOME);
}
