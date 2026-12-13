'use client';

import { useEffect, useRef, useState } from 'react';
import { Film } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import {
  COUNTDOWN_VIDEO_BITRATE,
  COUNTDOWN_VIDEO_FPS,
  COUNTDOWN_VIDEO_SEC,
  cleanCaption,
  countdownGround,
  isCountdownShape,
  namesAtZero,
} from '@/lib/countdown-video';
import { createCountdownPainter, loadCountdownFonts } from '@/lib/countdown-video-painter';
import { renderPaintedVideo } from '@/lib/reel-render';
import { formatCount } from '@/lib/format-number';

/** 60 drawn stand-in photos (a lab has no storage): soft gradients, numbered, mixed portrait and landscape. */
function samplePhotos(n: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const c = document.createElement('canvas');
    c.width = i % 3 === 0 ? 900 : 1200;
    c.height = i % 3 === 0 ? 1200 : 800;
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, c.width, c.height);
    grad.addColorStop(0, `hsl(${(i * 37) % 360} 45% 62%)`);
    grad.addColorStop(1, `hsl(${(i * 37 + 60) % 360} 40% 38%)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.font = '600 220px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(i + 1), c.width / 2, c.height / 2);
    out.push(c.toDataURL('image/jpeg', 0.85));
  }
  return out;
}

export function CountdownVideoLab(props: {
  shape: string;
  t: number;
  caption: string;
  motif: string | null;
  photos: number;
  seconds: number | null;
}) {
  const shape = isCountdownShape(props.shape) ? props.shape : '16:9';
  const ref = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<string>('drawing');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const build = async () => {
    const family = await loadCountdownFonts();
    return createCountdownPainter({
      shape,
      photoUrls: samplePhotos(props.photos),
      ground: countdownGround(props.motif),
      caption: cleanCaption(props.caption),
      names: namesAtZero(['Maria', 'Jose']),
      family,
    });
  };

  useEffect(() => {
    let live = true;
    (async () => {
      const painter = await build();
      await painter.prepare(props.t);
      if (!live || !ref.current) return;
      ref.current.width = painter.width;
      ref.current.height = painter.height;
      painter.paint(ref.current.getContext('2d')!, props.t);
      painter.dispose();
      setState('drawn');
    })().catch((e) => setState(`failed: ${String(e)}`));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape, props.t]);

  const make = async () => {
    setBusy(true);
    setResult(null);
    const started = performance.now();
    try {
      const painter = await build();
      const durationSec = props.seconds ?? COUNTDOWN_VIDEO_SEC;
      const out = await renderPaintedVideo({
        width: painter.width,
        height: painter.height,
        durationSec,
        maxDurationSec: COUNTDOWN_VIDEO_SEC,
        fps: COUNTDOWN_VIDEO_FPS,
        bitrate: COUNTDOWN_VIDEO_BITRATE,
        prepareFrame: (t) => painter.prepare(t),
        paintFrame: (ctx, t) => painter.paint(ctx, t),
      });
      painter.dispose();
      const secs = ((performance.now() - started) / 1000).toFixed(1);
      setResult(`made ${out.mimeType} ${out.width}×${out.height} · ${formatCount(out.blob.size / 1e6, 1)} MB · ${secs}s`);
    } catch (e) {
      setResult(`failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="sn-frame flex flex-col gap-3 p-4" data-countdown-lab={state}>
      <canvas ref={ref} className="h-auto w-full" data-countdown-frame="" />
      <ActionButton tone="brand" icon={Film} label={busy ? 'Making…' : 'Make the MP4'} onClick={make} disabled={busy} />
      {result ? <p data-countdown-result="">{result}</p> : null}
    </section>
  );
}
