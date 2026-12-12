'use client';

import { useEffect, useState } from 'react';
import { CountdownMaker } from '@/app/dashboard/[eventId]/memories/countdown/_components/countdown-maker';
import type { CountdownPhoto } from '@/lib/countdown-video-photos';
import { countdownGround } from '@/lib/countdown-video';

const LAB_EVENT = '00000000-0000-4000-8000-000000000000';

/** Drawn stand-in photos: soft gradients, numbered (a lab has no storage). */
function sample(i: number): string {
  const c = document.createElement('canvas');
  c.width = i % 3 === 0 ? 600 : 800;
  c.height = i % 3 === 0 ? 800 : 540;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, c.width, c.height);
  grad.addColorStop(0, `hsl(${(i * 37) % 360} 45% 62%)`);
  grad.addColorStop(1, `hsl(${(i * 37 + 60) % 360} 40% 38%)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.font = '600 160px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(i + 1), c.width / 2, c.height / 2);
  return c.toDataURL('image/jpeg', 0.85);
}

/** Real photos for the duplicate check (`?real=1`): two join the countdown, two sit in the Papic library. */
const REAL_IN_LIST = ['jack-jill-g1', 'john-jane-g3'];
const REAL_IN_LIBRARY = ['maria-juan-g2', 'peter-mary-g1'];
const realUrl = (name: string) => `/realstories/${name}.jpg`;

/**
 * `?file=` none · held · deleted, `?suppliers=` a count or `unread`, `?pot=` credits left or `unread`, `?real=1` real
 * photos in the list and the library (the duplicate check), `?library=unread` a library that could not be read — on
 * sample data.
 */
export function CountdownMakerLab({
  photos,
  file,
  suppliers,
  pot = '940',
  real = false,
  library = 'read',
}: {
  photos: number;
  file: string;
  suppliers: string;
  pot?: string;
  real?: boolean;
  library?: string;
}) {
  const [data, setData] = useState<{ list: CountdownPhoto[]; urls: Record<string, string> } | null>(null);
  useEffect(() => {
    const list: CountdownPhoto[] = [];
    const urls: Record<string, string> = {};
    for (let i = 0; i < photos; i++) {
      const ref = `r2://setnayan-media/papic/event-${LAB_EVENT}/seat-lab/countdown/sample-${i + 1}.jpg`;
      list.push({ ref, takenAt: new Date(Date.UTC(2019, 0, 1 + i * 20)).toISOString() });
      urls[ref] = sample(i);
    }
    if (real) {
      for (const name of REAL_IN_LIST) {
        const ref = `r2://setnayan-media/papic/event-${LAB_EVENT}/seat-lab/countdown/${name}.jpg`;
        list.push({ ref, takenAt: null });
        urls[ref] = realUrl(name);
      }
    }
    setData({ list, urls });
  }, [photos, real]);
  if (!data) return null;
  return (
    <CountdownMaker
      eventId={LAB_EVENT}
      initial={{ photos: data.list, orderedByHand: false, caption: null, shape: '16:9', saved: true }}
      photoUrls={data.urls}
      galleryRead
      ground={countdownGround(null)}
      names={['Ana', 'Ben']}
      file={
        file === 'held'
          ? { kind: 'held', shape: '16:9', bytes: 23_400_000, madeAt: null, downloadUrl: '#lab-download' }
          : file === 'deleted'
            ? { kind: 'deleted', deletedAt: '2026-12-01T00:00:00Z' }
            : { kind: 'none' }
      }
      suppliers={
        suppliers === 'unread'
          ? { rows: [], ok: false }
          : {
              ok: true,
              rows: Array.from({ length: Math.max(0, Math.min(3, Number(suppliers) || 0)) }, (_, i) => ({
                vendorProfileId: `lab-supplier-${i + 1}`,
                name: ['Liwanag Lights & Sounds', 'Tunog Events', 'Ilaw Productions'][i] ?? 'Lab supplier',
                sent: i === 1,
              })),
            }
      }
      lastDay="2026-12-20"
      storeShell={false}
      upload={{ token: 'lab-token', pot: pot === 'unread' ? null : Number(pot) || 0 }}
      library={
        library === 'unread'
          ? { ok: false, photos: [] }
          : {
              ok: true,
              photos: (real ? REAL_IN_LIBRARY : []).map((name) => ({
                ref: `r2://setnayan-media/papic/event-${LAB_EVENT}/seat-lab/${name}.jpg`,
                thumbUrl: realUrl(name),
                url: realUrl(name),
                takenAt: null,
              })),
            }
      }
      buy={<p className="text-sn-sm text-ink/70" data-lab-buy="">Get more credits (the lab’s stand-in door)</p>}
    />
  );
}
