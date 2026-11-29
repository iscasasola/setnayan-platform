/**
 * /dev/social-queue-lab — Studio › Social queue's one-post view on fixtures: no sign-in, no database. DEV-ONLY:
 * production builds 404 it, the same kill-switch as every `/dev/*` lab.
 *
 * Owner 29 Nov 2026, on the prototype `social-queue-proto` (Option A): "OK, build it". Draws the REAL component
 * (`app/admin/studio/_surfaces/social-queue-one-post.tsx`) so a walk can screenshot it at 375 and 1280:
 *
 *   ?v=off       Autopublish OFF, a failed post, posts with and without photos (default)
 *   ?v=on        Autopublish ON, the week held by Facebook
 *   ?v=fail      the queue read failed
 *
 * The buttons post to the real server actions, which refuse without an admin session — a lab press changes nothing.
 */
import { notFound } from 'next/navigation';
import { SocialQueueOnePost } from '@/app/admin/studio/_surfaces/social-queue-one-post';
import { addPhDays, phDayKey, slotInstant, type SocialSlot } from '@/lib/social/governor';
import type { QueuePost } from '@/lib/social/queue-view';

const IMAGES = [
  '/realstories/jack-jill-g1.jpg',
  '/realstories/jack-jill-g2.jpg',
  '/realstories/jack-jill-g3.jpg',
  '/realstories/john-jane-g1.jpg',
  '/realstories/john-jane-g2.jpg',
  '/realstories/john-jane-g3.jpg',
  '/realstories/sofia-reyes-c2.jpg',
  '/realstories/maria-juan-g1.jpg',
  '/realstories/jack-rose-v2.jpg',
  '/realstories/peter-mary-v1.jpg',
  '/realstories/sofia-reyes-makati.jpg',
  '/realstories/sofia-reyes-c3.jpg',
  '/realstories/sofia-reyes-c1.jpg',
  '/realstories/maria-juan-g3.jpg',
  '/realstories/maria-juan-g2.jpg',
  '/realstories/jack-rose-v1.jpg',
  '/realstories/peter-mary-tagaytay.jpg',
  '/realstories/peter-mary-v2.jpg',
  '/realstories/jack-jill-cebu.jpg',
  '/realstories/jack-jill-v2.jpg',];
const PHOTO = (seed: number) => IMAGES[seed % IMAGES.length] as string;

const BODIES = [
  "Years from now, someone will ask: 'May picture ka pa ba nung kasal?' ⤵\n\nOn Setnayan, the memories stay home:\n• every guest's Papic photos land in one album\n• every photo is kept for life: full size for 3 months (6 on Event Pro, 12 on Event Pro+), then a lighter copy forever\n• one link to share with Lola, Tita and the whole barkada\n\nPlan free at setnayan.com",
  'Ninang in Dubai. No signal at the venue. A long line at the door. ⤵\n\nOn the day, Setnayan keeps everyone on one page.',
  'Seat plan or bahala na? Tell us in the comments 👇',
  'Spaghetti, jello or hotdog on a stick — what did your kids’ party always have?',
  'The gift you still remember — what was it?',
];

function fixtures(autopublish: boolean): QueuePost[] {
  const today = phDayKey(new Date());
  const out: QueuePost[] = [];
  let n = 0;
  for (let d = 0; d < 21; d += 1) {
    const day = addPhDays(today, d);
    for (const slot of ['morning', 'evening'] as SocialSlot[]) {
      n += 1;
      if (d === 0 && slot === 'morning') continue;
      const photos = n % 7 === 0 ? 0 : n % 3 === 0 ? 1 : (n % 5) + 2;
      const held = autopublish && d < 7;
      out.push({
        post_id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
        title: `Library · ${slot === 'morning' ? 'Keep it, for life' : 'Ask the barkada'} ${n}`,
        body: BODIES[n % BODIES.length] ?? '',
        status: held ? 'scheduled_on_fb' : 'scheduled',
        scheduled_for: slotInstant(day, slot).toISOString(),
        slot,
        publish_after: null,
        hold_until: null,
        media: Array.from({ length: photos }, (_, i) => PHOTO(n * 10 + i)),
        error: null,
        source: 'Library',
      });
    }
    if (d % 4 === 1) {
      n += 1;
      out.push({
        post_id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
        title: 'New shop · Lumiere Photo',
        body: 'Welcome to Setnayan, Lumiere Photo! 📸 Weddings and debuts across Metro Manila.',
        status: autopublish && d < 7 ? 'scheduled_on_fb' : 'scheduled',
        scheduled_for: slotInstant(day, 'afternoon').toISOString(),
        slot: 'afternoon',
        publish_after: null,
        hold_until: null,
        media: [],
        error: null,
        source: 'Supplier feature',
      });
    }
  }
  out.push({
    post_id: '00000000-0000-4000-8000-999999999999',
    title: 'Introduce Setnayan · Live it, together',
    body: BODIES[1] ?? '',
    status: 'failed',
    scheduled_for: slotInstant(addPhDays(today, -1), 'afternoon').toISOString(),
    slot: 'afternoon',
    publish_after: null,
    hold_until: null,
    media: [PHOTO(1), PHOTO(2), PHOTO(3)],
    error: '(#200) The user hasn’t authorized the application to perform this action',
    source: 'Library',
  });
  out.push({
    post_id: '00000000-0000-4000-8000-888888888888',
    title: 'Morning post',
    body: BODIES[0] ?? '',
    status: 'published',
    scheduled_for: slotInstant(today, 'morning').toISOString(),
    slot: 'morning',
    publish_after: null,
    hold_until: null,
    media: [PHOTO(99)],
    error: null,
    source: 'Library',
  });
  return out;
}

export default async function SocialQueueLab({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const v = (await searchParams).v ?? 'off';
  const on = v === 'on';
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 lg:pl-72">
      <h1 className="mb-4 text-2xl font-bold text-ink">Social queue</h1>
      <SocialQueueOnePost
        posts={fixtures(on)}
        settings={{ autopublish: on, facebook: true, instagram: false, tiktok: false }}
        channels={['Facebook']}
        startDay={phDayKey(new Date())}
        nowIso={new Date().toISOString()}
        openOn={null}
        loadFailed={v === 'fail'}
        pullWindowHours={48}
        gateDays={7}
      />
    </main>
  );
}
