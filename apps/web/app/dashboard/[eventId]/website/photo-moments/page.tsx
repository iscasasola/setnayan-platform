import { PartClosed } from '@/app/dashboard/[eventId]/_components/part-closed';
import { partIsClosed } from '@/lib/part-closed.server';
import { InfoTip } from '@/app/_components/info-tip';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth';
import { parsePhotoMomentsConfig } from './config';
import { PhotoMomentsEditor } from './_components/photo-moments-editor';
import { PageMasthead } from '@/app/_components/page-masthead';

export const metadata = { title: 'Camera cues' };

/**
 * /dashboard/[eventId]/website/photo-moments — Photo Moments editor.
 *
 * Host edits the phone-down moments list shown on their public landing
 * page at /[slug]. Replaces the previously-hardcoded sample list
 * (Ceremony · The Bridal Walk · etc.) baked into PhotoMomentsWidget on
 * apps/web/app/[slug]/page.tsx.
 *
 * One row per moment (up to 8): time label · title · note · mode. Mode
 * picks one of three visual treatments on the landing page —
 *   • camera_ok: guests welcome to shoot
 *   • phone_down: please put phones down
 *   • papic_only: reserved for the Papic team (iteration 0012)
 *
 * Server-side WHY: the JSONB column on events.photo_moments_config is
 * the storage; this page renders the current shape via
 * parsePhotoMomentsConfig (which degrades gracefully to empty defaults
 * on a malformed row). The client component PhotoMomentsEditor owns
 * the interactive list state — add row, remove row, reorder, save.
 *
 * Entry points (orphan-prevention per memory rule):
 *   • /dashboard/[eventId]/website hub Quick Actions tile (Edit photo
 *     moments) → routes here.
 *   • Direct URL only — no other surface points at this route.
 */
export default async function PhotoMomentsEditorPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  if (await partIsClosed(eventId, 'invitations')) return <PartClosed part="invitations" />;

  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const supabase = await createClient();
  const { data: event, error: eventReadError } = await supabase
    .from('events')
    .select('event_id, display_name, slug, photo_moments_config')
    .eq('event_id', eventId)
    .maybeSingle();

  // E-16 (final check): a refused read used to bounce the couple to Home as if the page did not exist. It is a
  // failure: the error page says so and offers Try again.
  if (eventReadError) throw new Error("Couldn't read this event just now.");
  if (!event) redirect(`/dashboard/${eventId}`);

  const config = parsePhotoMomentsConfig(event.photo_moments_config);

  return (
    <section className="space-y-6">
      <PageMasthead
        titleNode={<>{event.display_name}</>}
      />
      {/* 📐 DESIGN TEMPLATE (14 Nov 2026, rules 2 · 7): the explaining paragraph sits behind the ⓘ; the closing note is one
          plain line, not a tile. */}
      <div className="mt-3">
        <InfoTip label="Camera cues" labelAs="h2" labelClassName="text-xs font-semibold uppercase tracking-[0.06em] text-ink/70" align="start">
          Tell guests when to enjoy the moment phone-down · when to capture freely · and
          which beats your <span data-web-only="">Papic</span>
          {/* 🍎 the iPhone app names no paid extra (lib/store-shell.ts) */}
          <span data-app-only="">photo</span> team will own. Up to 8 entries, displayed in order on
          your landing page.
        </InfoTip>
      </div>

      <PhotoMomentsEditor eventId={eventId} initial={config} />

      <footer className="border-t border-ink/10 pt-3 text-sm text-ink/75">
        Changes go live the moment you save. Guests will see the new list on their next
        visit to your wedding URL.
      </footer>
    </section>
  );
}
