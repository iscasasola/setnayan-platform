'use client';

/**
 * ⏳ ONE FRAME OF THE COUNTDOWN VIDEO, DRAWN BY THE SAME PAINTER THE MP4 IS MADE WITH (owner, planning session 7 Dec
 * 2026): the Polaroid board on the event's ground, the Fraunces clock, the last-10-seconds numeral or the names — so the
 * still on this page and the file the couple sends can never disagree.
 *
 * Honest states: until the frame is drawn the box is the house skeleton (`Sk`), and a photo that will not load says
 * which one, in place of the frame — never a blank that looks finished.
 */
import { useEffect, useRef, useState } from 'react';
import { Sk } from '@/components/skeletons';
import { COUNTDOWN_SHAPES, type CountdownShape } from '@/lib/countdown-video';
import { createCountdownPainter, loadCountdownFonts, CountdownPhotoError } from '@/lib/countdown-video-painter';

export type CountdownStillProps = {
  shape: CountdownShape;
  photoUrls: readonly string[];
  ground: string;
  caption: string | null;
  names: readonly string[];
  /** The moment drawn, in seconds from the start (the clock reads 5:00 − t). */
  at: number;
};

export function CountdownStill({ shape, photoUrls, ground, caption, names, at }: CountdownStillProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [state, setState] = useState<'drawing' | 'drawn' | { failed: string }>('drawing');
  const spec = COUNTDOWN_SHAPES[shape];
  const urlsKey = photoUrls.join('\n');
  const namesKey = names.join('\n');

  useEffect(() => {
    let live = true;
    setState('drawing');
    // A short wait, so a run of quick changes (a drag, typing the line) draws once.
    const timer = window.setTimeout(async () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      const painter = createCountdownPainter({
        shape,
        photoUrls: urlsKey ? urlsKey.split('\n') : [],
        ground,
        caption,
        names: namesKey ? namesKey.split('\n') : [],
        family: await loadCountdownFonts(),
      });
      try {
        await painter.prepare(at);
        if (!live) return;
        canvas.width = painter.width;
        canvas.height = painter.height;
        painter.paint(ctx, at);
        setState('drawn');
      } catch (err) {
        if (!live) return;
        setState({
          failed: err instanceof CountdownPhotoError ? err.message : "We couldn't draw the preview. Refresh to try again.",
        });
      } finally {
        painter.dispose();
      }
    }, 350);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [shape, urlsKey, ground, caption, namesKey, at]);

  const failed = typeof state === 'object' ? state.failed : null;
  return (
    <div
      className={`sn-frame sn-frame-flush relative mx-auto w-full ${shape === '9:16' ? 'max-w-xs' : ''}`}
      style={{ aspectRatio: `${spec.width} / ${spec.height}` }}
      data-countdown-still={typeof state === 'string' ? state : 'failed'}
    >
      <canvas
        ref={canvasRef}
        className={`h-full w-full object-contain ${state === 'drawn' ? 'opacity-100' : 'opacity-0'}`}
        aria-label={`A still of your countdown video, ${spec.label}`}
        role="img"
      />
      {state === 'drawing' ? <Sk className="absolute inset-0 h-full w-full" /> : null}
      {failed ? (
        <p role="alert" className="absolute inset-0 flex items-center justify-center p-4 text-center text-sn-md text-ink/70">
          {failed}
        </p>
      ) : null}
    </div>
  );
}
