'use client';

/**
 * ⚡ EVERY LANE-C CARD IS A LAZY CHUNK (Supplier Build 3 · lane C).
 *
 * The shared client bundle has almost no headroom, so nothing a card needs is in any page's first load. Every chunk id
 * is an entry in the webpack runtime's chunk map, which IS in the shared bundle (the same fix as `picked-pages`,
 * e95da7ee91) — so the cards add NO chunk of their own: they ride `thread-parts`, the chunk the conversation's own
 * stream and send box already load on demand (`vendor-dashboard/messages/[threadId]/_components/on-demand.tsx`).
 * Two named chunks of their own measured over the 202.3KB budget on CI once lane B's round 3 was in. The chat files
 * import from HERE only — never a card module directly. Guard: `lane-c-cards.test.ts`.
 */
import dynamic from 'next/dynamic';

const wait = () => null;

export const QuoteStepCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './quote-step-card').then((m) => m.QuoteStepCard), { ssr: false, loading: wait });
export const PaymentStepCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './payment-step-card').then((m) => m.PaymentStepCard), { ssr: false, loading: wait });
export const LogPaymentCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './log-payment-card').then((m) => m.LogPaymentCard), { ssr: false, loading: wait });
export const FormStepCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './form-step-card').then((m) => m.FormStepCard), { ssr: false, loading: wait });
export const FormAnswerCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './form-step-card').then((m) => m.FormAnswerCard), { ssr: false, loading: wait });
export const FilesStepCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './files-step-card').then((m) => m.FilesStepCard), { ssr: false, loading: wait });
export const AccessStepCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './access-step-card').then((m) => m.AccessStepCard), { ssr: false, loading: wait });
export const PollStepCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './poll-card').then((m) => m.PollStepCard), { ssr: false, loading: wait });
export const DecisionStepCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './decision-step-card').then((m) => m.DecisionStepCard), { ssr: false, loading: wait });
export const AskChangeDoor = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './ask-change-card').then((m) => m.AskChangeDoor), { ssr: false, loading: wait });
export const StreamLineCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './stream-line-card').then((m) => m.StreamLineCard), { ssr: false, loading: wait });
export const NegotiateDraft = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './negotiate-cards').then((m) => m.NegotiateDraft), { ssr: false, loading: wait });
// 🏷 The offer card (PR-4, owner 2026-11-12) — reachable since 19 Nov 2026: the (+)'s "Drop an offer" row and the card a drop draws in the stream.
export const OfferDropCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './offer-card').then((m) => m.OfferDropCard), { ssr: false, loading: wait });
export const DroppedOfferCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './offer-card').then((m) => m.DroppedOfferCard), { ssr: false, loading: wait });
// 💬 One chat that holds everything (19 Nov 2026): the first inquiry as a card, and Every version with their ask beside it.
export const InquiryCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './inquiry-card').then((m) => m.InquiryCard), { ssr: false, loading: wait });
export const DealSheet = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './deal-sheet').then((m) => m.DealSheet), { ssr: false, loading: wait });
// 🎂 A couple's "Cake design" (Cake Maker, DECISION_LOG 2026-11-21) — in the chat where it lands, and on the order.
export const CakeDesignCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './cake-design-card').then((m) => m.CakeDesignCard), { ssr: false, loading: wait });
export const GownDesignCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './gown-design-card').then((m) => m.GownDesignCard), { ssr: false, loading: wait });
// 👗 The shop's shared look, "From the shop" (drawing gown_maker_way_in_2026-12-03, C6), and its invite (A1).
export const GownLookCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './gown-design-card').then((m) => m.GownLookCard), { ssr: false, loading: wait });
export const GownInviteCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './gown-invite-card').then((m) => m.GownInviteCard), { ssr: false, loading: wait });
// 👜 A bride's "Bag design" and the shop's "Design your bag with us" invite (Bag Maker, plan §3).
export const BagDesignCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './bag-design-card').then((m) => m.BagDesignCard), { ssr: false, loading: wait });
export const BagInviteCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './bag-invite-card').then((m) => m.BagInviteCard), { ssr: false, loading: wait });
// 💐 A bride's "Bouquet design" and the florist's "Design your bouquet with us" invite (Bouquet Maker B2).
export const BouquetDesignCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './bouquet-design-card').then((m) => m.BouquetDesignCard), { ssr: false, loading: wait });
export const BouquetInviteCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './bouquet-invite-card').then((m) => m.BouquetInviteCard), { ssr: false, loading: wait });
// 🎂 The shop's "Design your cake for us" invite (Cake Maker v6) — Design your cake opens the designer.
export const CakeInviteCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './cake-invite-card').then((m) => m.CakeInviteCard), { ssr: false, loading: wait });
// 💍 A couple's "Ring design" and the jeweller's "Design your rings with us" invite (RING_MAKER_PLAN R2).
export const RingDesignCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './ring-design-card').then((m) => m.RingDesignCard), { ssr: false, loading: wait });
export const RingInviteCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './ring-invite-card').then((m) => m.RingInviteCard), { ssr: false, loading: wait });
// 🧰 A supplier's "Share from your widgets" (DECISION_LOG 2026-11-23 dee66686) — the five tool cards, Open · Approve.
export const ToolShareCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './tool-share-card').then((m) => m.ToolShareCard), { ssr: false, loading: wait });
// 👟 The shop's Shoe Maker invite (owner 21 Dec 2026, "make ring maker and other makers live").
export const ShoeDesignCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './shoe-design-card').then((m) => m.ShoeDesignCard), { ssr: false, loading: wait });
export const ShoeInviteCard = dynamic(() => import(/* webpackChunkName: "thread-parts" */ './shoe-invite-card').then((m) => m.ShoeInviteCard), { ssr: false, loading: wait });
