/**
 * lab-challenges.tsx — `/dev/papic-camera-lab?lane=challenges`: the REAL Challenges-page rows (`ChallengeRow` from
 * studio/papic/couple-challenges-manager.tsx) on fixture missions — a couple's own (swipe-to-delete, owner 2026-11-03
 * "SWIPE LEFT TO DELETE ON EVERY LIST ROW"), a hidden couple's own, and a Setnayan one (no delete). No sign-in, no
 * database: a Delete here reaches the real in-place door after the Undo window and is REFUSED — the row comes back.
 */
import { ChallengeRow, type MissionRow } from '@/app/dashboard/[eventId]/studio/papic/couple-challenges-manager';
import { ChallengeCardRow } from '@/app/dashboard/[eventId]/studio/papic/_components/challenge-card-row';
import { UndoToastHost } from '@/app/dashboard/[eventId]/guests/_components/undo-toast';

const ROWS: MissionRow[] = [
  { mission_id: 'lab-m1', source: 'couple', prompt: 'Catch the lola dancing', is_active: true, board_slot: 1, capture_kind: 'photo' },
  { mission_id: 'lab-m2', source: 'setnayan', prompt: 'The first look at the cake', is_active: true, board_slot: 2, capture_kind: 'photo' },
  { mission_id: 'lab-m3', source: 'couple', prompt: 'Tell us how you met the couple', is_active: false, board_slot: null, capture_kind: 'clip' },
];

export function LabChallenges() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl bg-cream px-4 pb-24 pt-4" data-lab="papic-challenges">
      <UndoToastHost />
      <ul className="space-y-2">
        {ROWS.map((m) => (
          <ChallengeRow key={m.mission_id} m={m} eventId="lab" armed={{ measured: true, armed: null }} timeZone="Asia/Manila" />
        ))}
      </ul>
    </main>
  );
}

/** `?lane=host-tiles` — 🏆 the host's ten slots as board tiles (prototype v10 host page) on fixtures: six filled (one
 *  off), four to choose. A tile opens the real sheet; "Write a challenge" opens the real form. */
const HOST_SLOTS = [
  { mission_id: 'lab-h1', prompt: 'Your best move, on the floor, no warning.', title: 'Bust your best move', mission_type: 'prompt' as const, capture_kind: 'clip', clip_seconds: 10, is_active: true },
  { mission_id: 'lab-h2', prompt: 'Ten seconds to camera: your message for the couple.', title: 'Message for the couple', mission_type: 'video_greeting' as const, capture_kind: 'clip', clip_seconds: 10, is_active: true },
  { mission_id: 'lab-h3', prompt: 'Get a photo at Seda Vertis North’s booth', title: null, vendor_name: 'Seda Vertis North', mission_type: 'vendor_booth' as const, capture_kind: 'photo', clip_seconds: null, is_active: true },
  { mission_id: 'lab-h4', prompt: 'Sneak onto the floor and dance with the bride or groom. Now. Go.', title: 'Dance with the newlyweds', mission_type: 'toast_or_dance' as const, capture_kind: 'clip', clip_seconds: 10, is_active: true },
  { mission_id: 'lab-h5', prompt: 'Five seconds to camera: your wish for them.', title: 'One wish, five seconds', mission_type: 'video_greeting' as const, capture_kind: 'clip', clip_seconds: 5, is_active: false },
  { mission_id: 'lab-h6', prompt: 'Catch the newlyweds mid-kiss.', title: 'Catch the kiss', mission_type: 'prompt' as const, capture_kind: 'photo', clip_seconds: null, is_active: true },
];

export function LabHostTiles() {
  const slots = [...HOST_SLOTS, null, null, null, null];
  return (
    <main className="mx-auto min-h-screen w-full max-w-md bg-page px-4 pb-24 pt-4 text-ink" data-lab="papic-host-tiles">
      <h1 className="mb-2 text-sn-xl font-semibold">Challenges · 5 of 10 challenges on</h1>
      <ul className="pc-host pc-tiles" data-papic-challenges-running="">
        {slots.map((m, i) => (
          <ChallengeCardRow key={m?.mission_id ?? `slot-${i}`} eventId="lab" eventType="wedding" taken={[]} mission={m} full={false} />
        ))}
      </ul>
    </main>
  );
}
