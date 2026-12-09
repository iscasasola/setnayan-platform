'use client';

/**
 * ✍ WRITE A CHALLENGE — the host's own challenge (owner 2026-12-05, approved prototype
 * `papic_challenges_fun_2026-12-05_fable.html` v10, state "Write a challenge"): a Title (≤ 30), the Challenge (≤ 90),
 * what it Needs (Photo · 5s clip · 10s clip), and two live previews — the tile "On the board" and the LIVE banner
 * "On the camera" — drawn by the guest camera's own pieces, so the preview is the real thing. Cancel · Save; Save
 * waits for both words. No placeholder or "Required" copy (owner: no guidance copy) — the empty box and its n/max
 * counter are the drawing.
 *
 * It is the second state of the add sheet (never a pop-up on a pop-up) and posts the SHIPPED
 * `createCoupleChallengeAction`, which stores `title`, `capture_kind` and `clip_seconds` beside the prompt.
 */

import { useId, useState, type ReactNode } from 'react';
import { Camera, Video } from 'lucide-react';
import { SubmitButton } from '@/app/_components/submit-button';
import { TypedRow } from '@/app/_components/form-row';
import { ChallengeBannerCard, ChallengeTile } from '@/app/papic/guest/_components/papic-challenge-panel';
import { CHALLENGE_PROMPT_MAX, CHALLENGE_TITLE_MAX, needWords, type ChallengeNeed } from '@/lib/papic-missions';
import { createCoupleChallengeAction } from '../actions';
import { PapicStayForm } from './papic-stay-form';

type Need = 'photo' | 'clip5' | 'clip10';
const NEEDS: Record<Need, ChallengeNeed> = {
  photo: { kind: 'photo' },
  clip5: { kind: 'clip', seconds: 5 },
  clip10: { kind: 'clip', seconds: 10 },
};

export function WriteChallengeForm({
  eventId,
  hidden,
  onCancel,
}: {
  eventId: string;
  /** The return_to / replace_mission_id inputs the add sheet carries. */
  hidden: ReactNode;
  onCancel: () => void;
}) {
  const needLab = useId();
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [need, setNeed] = useState<Need>('photo');
  const n = NEEDS[need];
  const ready = title.trim().length > 0 && prompt.trim().length > 0;
  return (
    <PapicStayForm door="createCoupleChallengeAction" action={createCoupleChallengeAction} className="pc-write" data-papic-challenge-own="">
      <input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="need" value={need} />
      {hidden}
      <TypedRow
        name="Title"
        value={title}
        empty=""
        placeholder=""
        boxed
        counts
        countsAt="name"
        maxLength={CHALLENGE_TITLE_MAX}
        fieldName="title"
        onType={setTitle}
        onKeep={(t) => setTitle(t)}
        data="papic-write-title"
      />
      <TypedRow
        name="Challenge"
        value={prompt}
        empty=""
        placeholder=""
        long
        boxed
        counts
        countsAt="name"
        maxLength={CHALLENGE_PROMPT_MAX}
        fieldName="prompt"
        onType={setPrompt}
        onKeep={(t) => setPrompt(t)}
        data="papic-write-prompt"
      />
      <div>
        <div className="pc-lab" id={needLab}>
          Needs
        </div>
        <div className="pc-seg" role="group" aria-labelledby={needLab}>
          {(Object.keys(NEEDS) as Need[]).map((k) => (
            <button key={k} type="button" aria-pressed={need === k} onClick={() => setNeed(k)}>
              {NEEDS[k].kind === 'clip' ? <Video aria-hidden strokeWidth={2.2} /> : <Camera aria-hidden strokeWidth={2.2} />}
              {needWords(NEEDS[k])}
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="pc-lab">Preview</div>
        <div className="pc-pv">
          <figure>
            <ChallengeTile plain type="prompt" title={title.trim()} need={{ words: needWords(n), need: n }} />
            <figcaption>On the board</figcaption>
          </figure>
          <figure>
            <div className="pc-pvcam">
              <ChallengeBannerCard a={{ title: title.trim(), prompt: prompt.trim(), type: 'prompt', need: n }} />
            </div>
            <figcaption>On the camera</figcaption>
          </figure>
        </div>
      </div>
      <div className="flex gap-2">
        <button type="button" className="pc-btn" data-tone="quiet" onClick={onCancel}>
          Cancel
        </button>
        <SubmitButton className="pc-btn pc-btn-main" disabled={!ready}>
          Save
        </SubmitButton>
      </div>
    </PapicStayForm>
  );
}
