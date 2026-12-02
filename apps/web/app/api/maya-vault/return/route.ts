import { NextResponse, type NextRequest } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { resolveVendorRoleForProfile, canManageVendor } from '@/lib/vendor-role';
import { finishCardLink, shopOfCard, shopOfReference } from '@/lib/maya-vault.server';
import { isMakerStoreTool, type MakerStoreTool } from '@/lib/supplier-store';
import { settleMaya } from '@/app/admin/payments/maya';
import { routes } from '@/lib/routes';
import { siteOrigin } from '@/lib/site-origin';

/**
 * 💳 Where Maya sends a supplier back from its 3DS page for a saved card (owner 2026-12-01, DECISION_LOG 723109bc;
 * scope specs MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md §1 "Pay and Save"). Two steps come back here:
 *   step=link — the card's 3DS check: ask Maya whether it is verified, then (when it was saved to pay) charge the first
 *               period, which may send the shop to one more 3DS page;
 *   step=pay  — the charge's 3DS: settle it (the shipped Maya settle path, Vault keys).
 * The address is a HINT like `/pay/[reference]?maya=success`: nothing here believes it — Maya's API decides, and only
 * the shop's own manager (`canManageVendor`) can make it ask. The answer lands on the maker's page with `?card=`.
 */
export const dynamic = 'force-dynamic';

function back(tool: MakerStoreTool | null, card: string): NextResponse {
  const path = tool ? routes.vendorDashboard.shop.store.item('tools', tool) : routes.vendorDashboard.shop.store.index();
  return NextResponse.redirect(`${siteOrigin()}${path}?card=${encodeURIComponent(card)}`, 303);
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const toolRaw = q.get('tool') ?? '';
  const tool = isMakerStoreTool(toolRaw) ? toolRaw : null;
  const step = q.get('step');
  const outcome = q.get('outcome');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${siteOrigin()}/login`, 303);

  const shopId = step === 'link' ? await shopOfCard(q.get('card') ?? '') : step === 'pay' ? await shopOfReference(q.get('ref') ?? '') : null;
  if (!shopId) return back(tool, 'failed');
  const role = await resolveVendorRoleForProfile(supabase, user.id, shopId);
  if (!canManageVendor(role)) return back(tool, 'failed');

  const settle = async (hint: { mayaPaymentId?: string | null; reference: string }) => {
    const res = await settleMaya(hint);
    if (tool) revalidatePath(routes.vendorDashboard.shop.store.item('tools', tool));
    return res.outcome === 'approved' || res.outcome === 'already' ? 'paid' : res.outcome === 'closed' ? 'declined' : 'checking';
  };

  if (step === 'pay') return back(tool, await settle({ reference: q.get('ref') ?? '' }));

  // step=link. A cancelled or failed 3DS still asks Maya (its answer, not the address, decides) — it will say no.
  if (!tool) return back(null, 'failed');
  const next = await finishCardLink(q.get('card') ?? '', siteOrigin(), tool);
  if (next.kind === 'redirect') return NextResponse.redirect(next.url, 303);
  if (next.kind === 'failed') return back(tool, outcome === 'cancel' ? 'cancelled' : 'failed');
  if (next.kind === 'linked') return back(tool, 'saved');
  return back(tool, await settle({ mayaPaymentId: next.mayaPaymentId, reference: next.reference }));
}
