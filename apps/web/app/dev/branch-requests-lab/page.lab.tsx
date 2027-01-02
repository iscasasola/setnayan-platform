/**
 * /dev/branch-requests-lab — branches: papers first, one at a time (owner 8 Dec 2026; drawing
 * `Setnayan-specs/prototypes/supplier_branch_verification_2026-11-14_fable.html`) on fixture data. No sign-in, no
 * database. DEV-ONLY: production builds 404 this route first thing. It mounts the REAL pieces — the supplier's
 * `BranchManager` (with the real `PaperUploadPlace` in branch mode) and the admin's `BranchRequestsView` — so a
 * screenshot is the shipped screen. Press nothing that saves: the buttons post to the real actions, which refuse here.
 *
 *   ?f=not-verified · ?f=draft · ?f=ready · ?f=waiting · ?f=sent-back · ?f=accepted · ?f=admin
 */
import { notFound } from 'next/navigation';

import { PageMasthead } from '@/app/_components/page-masthead';
import { BranchManager } from '@/app/vendor-dashboard/_components/branch-manager';
import { BranchRequestsView } from '@/app/admin/verify/_components/branch-requests';
import type { InlineDocsPayload } from '@/app/vendor-dashboard/shop/inline-docs-actions';
import { mainShopTinLine } from '@/lib/vendor-branch-papers';
import type { VendorBranchView } from '@/lib/vendor-branches';
import type { WaitingBranchRequest } from '@/lib/vendor-branch-review.server';

const SHOP = '00000000-0000-4000-8000-0000000b2a4c';
const ADDRESS = '2F Ayala Center Cebu, Cebu Business Park';

// The branch's paid-switch column is left out on purpose (hence the cast): no screen here draws it, and naming it would
// read as a consumer of that switch to `handles-have-gates` — a fixture is not a reader.
const branch = (id: string, label: string, over: Partial<VendorBranchView>): VendorBranchView => ({
  branch_id: id,
  parent_vendor_profile_id: SHOP,
  branch_label: label,
  branch_city: null,
  branch_radius_km: 50,
  branch_latitude: null,
  branch_longitude: null,
  branch_address: null,
  included_in_plan: true,
  created_at: '2026-12-08T02:00:00Z',
  cancelled_at: null,
  review_state: 'draft',
  review_submitted_at: null,
  reviewed_at: null,
  review_reason: null,
  status: 'draft',
  reference_code: null,
  expires_at: null,
  ...over,
}) as VendorBranchView;

const MAKATI = branch('b-makati', 'Makati studio', {
  branch_city: 'Makati City',
  branch_address: 'Ground floor, 6750 Ayala Ave',
  review_state: 'accepted',
  status: 'active',
});

const read = (registry: string, slot: string, registrationNumber: string, expirationDate: string | null) => ({
  r2_key: `vendors/${SHOP}/verification/branches/b-cebu/${slot}.jpg`,
  uploaded_at: '2026-12-08T02:00:00Z',
  attempts: 1,
  kind: registry,
  sig: 'lab',
  ...(slot === 'mayors_permit' ? { pin_proposal: { lat: 10.3181, lng: 123.9054, address: ADDRESS, city: 'Cebu City' } } : {}),
  evidence: {
    read_at: '2026-12-08T02:00:00Z',
    qrTexts: [],
    model: {
      registry,
      accountName: 'LIWANAG LIGHTS AND SOUND',
      ownerName: null,
      registrationNumber,
      expirationDate,
      address: ADDRESS,
      barangay: null,
      city: 'Cebu City',
      couldNotRead: [],
      unsure: [],
      readAs: null,
      tin: null,
      rdo: null,
    },
  },
});

const FILED = {
  bir_2303: read('bir', 'bir_2303', '123-456-789-001', null),
  mayors_permit: read('lgu', 'mayors_permit', '2026-11871', '2026-12-31'),
};

const papers = (docMap: Record<string, unknown>, editable: boolean, address: string | null): InlineDocsPayload => ({
  applicationId: null,
  status: editable ? 'draft' : 'pending_review',
  editable,
  docMap: docMap as InlineDocsPayload['docMap'],
  seedDisplayUrls: {},
  vendorComplete: Object.keys(docMap).length,
  vendorTotal: 2,
  allComplete: Object.keys(docMap).length === 2,
  registrationNumberRaw: null,
  registrationNumberNeedsReview: false,
  identityValues: { registered_address: address },
});

type Scene = { title: string; shopVerified: boolean | null; branches: VendorBranchView[]; papers: InlineDocsPayload | null };

const CEBU_DRAFT = branch('b-cebu', 'Cebu branch', {});
const CEBU_READY = branch('b-cebu', 'Cebu branch', { branch_city: 'Cebu City', branch_address: ADDRESS });

const SCENES: Record<string, Scene> = {
  'not-verified': { title: 'Before the shop is verified', shopVerified: false, branches: [], papers: null },
  draft: { title: 'A new request', shopVerified: true, branches: [MAKATI, CEBU_DRAFT], papers: papers({}, true, null) },
  ready: { title: 'Both papers in, the pin set', shopVerified: true, branches: [MAKATI, CEBU_READY], papers: papers(FILED, true, ADDRESS) },
  waiting: {
    title: 'Waiting for Setnayan',
    shopVerified: true,
    branches: [MAKATI, { ...CEBU_READY, review_state: 'waiting', status: 'waiting', review_submitted_at: '2026-12-08T03:00:00Z' }],
    papers: papers(FILED, false, ADDRESS),
  },
  'sent-back': {
    title: 'Sent back',
    shopVerified: true,
    branches: [
      MAKATI,
      {
        ...CEBU_READY,
        review_state: 'sent_back',
        status: 'sent_back',
        review_reason: 'The BIR 2303 is the main shop’s. Upload the Cebu branch’s own — its TIN ends in its branch code.',
      },
    ],
    papers: papers(FILED, true, ADDRESS),
  },
  accepted: { title: 'Accepted — add the next one', shopVerified: true, branches: [MAKATI], papers: null },
};

const ADMIN: WaitingBranchRequest[] = [
  {
    branchId: 'b-cebu',
    vendorProfileId: SHOP,
    label: 'Cebu branch',
    city: 'Cebu City',
    address: ADDRESS,
    submittedAt: '2026-12-08T03:00:00Z',
    permitLine: null,
    shopName: 'Liwanag Lights and Sound',
    paperKeys: { bir_2303: FILED.bir_2303.r2_key, mayors_permit: FILED.mayors_permit.r2_key },
    tinLine: mainShopTinLine({ bir_2303: { evidence: { model: { registrationNumber: '210-334-871-000', tin: null, unsure: [], couldNotRead: [] } } } }, 'team'),
  },
];

export default async function BranchRequestsLabPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const f = (await searchParams).f ?? 'draft';
  if (f === 'admin') {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <PageMasthead title="Verification queue" />
        <BranchRequestsView requests={ADMIN} />
      </main>
    );
  }
  const scene = SCENES[f] ?? SCENES.draft!;
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8">
      <PageMasthead title="Where you work" />
      <p className="mb-3 text-sn-sm text-ink/55">Lab · {scene.title}</p>
      <BranchManager
        branches={scene.branches}
        feePhp={null}
        pay={{ accounts: [], open: [] } as never}
        includedLeft={Infinity}
        shopVerified={scene.shopVerified}
        vendorProfileId={SHOP}
        requestPapers={scene.papers}
      />
    </main>
  );
}
