/**
 * /dev/papic-camera-lab — the REAL guest camera (`PapicGuestCapture`) and the REAL
 * supplier camera (`PapicCaptureController`) on fixture props, with no sign-in and
 * no database. DEV-ONLY: production builds 404 this route.
 *
 * Why it exists (2026-10-23, Papic "save first, send later"): the walk proves the
 * uploader in WebKit + Chromium — shoot offline, reconnect, everything lands once
 * — against an intercepted server (the walk script answers sign / record /
 * attach and the presigned PUTs itself), so nothing here reaches a real bucket or
 * the production database. The camera is the page's fake stream (the walk script
 * draws a real photograph into it).
 *
 *   (default)       the guest camera
 *   &face=a         the guest camera on a mode_a event (the on-device face pass runs; needs NEXT_PUBLIC_FACE_MODEL_URL)
 *   ?lane=vendor    the supplier camera
 *   ?pro=1          the guest camera on a PRO event (owner 2026-10-24 ruling)
 *   ?lane=seat      a seat on the ONE camera (`PapicGuestCapture` in seat mode) on fixture props
 *   &buy=1          the real floating "Add credits" doorway over the camera (one fixture rung)
 *   ?lane=challenges the REAL Challenges-page rows on fixture missions — a couple's own deletes by its swipe (2026-11-03)
 *   ?lane=host-tiles 🏆 the host's ten challenge slots as board tiles (prototype v10) — a tile opens the real sheet
 *   &chapter=1      📷 the camera shoots into a chapter ("Meeting with caterer", owner 2026-11-01) — named on it
 *   &moments=1      📸 the hosts' photo moments — the small door over the picture and its sheet (day template § 6)
 *   &ceiling=0      🔒 the host gave this guest NO shots (a ceiling of 0) — "The host hasn't opened your camera yet"
 *   &phone=1        📲 the guest holds a camera of their own → My shots draws "Add from your phone" (guest upload v2)
 *   ?lane=phone-review 📲 the couple's side on fixtures — "Photos from guests' phones" choice + the Recap's check
 *   ?lane=seat&challenges=1  🏆 a seat camera with its event's board (live fault 1 Dec 2026) — the pill, as prompts
 *   &share=ask|yes|no  🔒 the guest's saved "feature your shots?" answer (ask = never answered: the question first)
 *   &fake=1&look=MONO|fail  📸 the host's CURRENT look the open camera re-reads (`window.__labLook` changes it mid-session)
 *   &fake=1         🧪 a drawn camera + the prototype's ten challenges (lab-fakes.ts; &paused=1, &up=hang|off|memory|bad|lost)
 *   ?lane=seat-closed&gate=not_started|closed|put_away  📷 the door a seat camera draws instead of a shutter
 *   ?lane=hub&fake=1&up=hang|ok|fail  📤 the Event Hub's one sending line (`PapicSendLine`), a sender only (6 Dec 2026)
 *   (the "Not sent · Try again" chip: the walk answers /api/papic/seat-capture with a fault and hands `__lab.saveShot` a shot)
 */
import { LabPageSpotlight } from '@/app/dev/_components/lab-page-spotlight';
import { TOURS } from '@/lib/tours';
import { notFound } from 'next/navigation';
import { LabCamera } from './lab-camera';
import { LabChallenges, LabHostTiles } from './lab-challenges';
import { LabPhoneReview } from './lab-phone-review';
import { LabHubLine } from './lab-hub-line';
import { SeatCameraClosed } from '@/app/papic/seat/[token]/_components/seat-camera-closed';
import { seatGateWords } from '@/lib/papic-guest-gate-words';
import '@/app/papic/guest/_components/papic-challenges.css';

export default async function PapicCameraLabPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV === 'production') notFound();
  const sp = await searchParams;
  if (sp.lane === 'challenges') return <LabChallenges />;
  if (sp.lane === 'host-tiles') return <LabHostTiles />;
  if (sp.lane === 'phone-review') return <LabPhoneReview />;
  if (sp.lane === 'hub') return <LabHubLine shots={2} />;
  if (sp.lane === 'seat-closed') {
    const gate = sp.gate === 'closed' ? 'closed' : sp.gate === 'put_away' ? 'put_away' : 'not_started';
    return <SeatCameraClosed words={seatGateWords(gate, '2026-12-18', 'Indalecio & Claire')} hubSlug="lab" />;
  }
  const lane = sp.lane === 'vendor' ? 'vendor' : sp.lane === 'seat' ? 'seat' : 'guest';
  // ?pro=1 — a Pro event's camera: the logo on the shutter, the theme colour, the monogram on the copies.
  // &spot=1 — the camera's first-visit spotlight (guest_papic_camera_v2), first run, nothing recorded.
  return (
    <>
      <LabCamera lane={lane} pro={sp.pro === '1'} buy={sp.buy === '1'} chapter={sp.chapter === '1'} ceilingZero={sp.ceiling === '0'} phone={sp.phone === '1'} challenges={sp.challenges === '1'} faceA={sp.face === 'a'} moments={sp.moments === '1'} share={sp.share === 'ask' ? null : sp.share === 'yes' ? true : false} />
      {/* &cam=real is for filming on a phone: the dev badge would sit on the camera's thumb, so it hides. */}
      {sp.cam === 'real' ? <style>{'nextjs-portal{display:none!important}'}</style> : null}
      {sp.spot === '1' && lane === 'guest' ? <LabPageSpotlight tourKey="guest_papic_camera_v2" script={TOURS.guest_papic_camera_v2.spotlight!} /> : null}
    </>
  );
}
