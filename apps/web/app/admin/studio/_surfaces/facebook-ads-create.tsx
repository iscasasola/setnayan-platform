'use client';

/**
 * CREATE AD — the five steps of the approved drawing: Post · Goal · Who sees it ·
 * Budget · Preview. Every step stays mounted (only hidden — by class too, since a `grid`
 * class beats the bare hidden attribute), so one form posts it
 * all to createAdAction, which re-checks every number and the cap on the server.
 * The cap preview here is a courtesy; the server's check is the one that counts.
 */
import { useMemo, useState } from 'react';
import { SubmitButton } from '@/app/_components/submit-button';
import { ChosenRow, FormRows, TypedRow } from '@/app/_components/form-row';
import { ADMIN_FRAME } from '@/app/admin/_components/admin-frame';
import { createAdAction } from '@/app/admin/social-queue/ads-actions';
import { budgetFor, capVerdict, peso, type AdBucket } from '@/lib/social/meta-ads/money';
import { AD_GOALS, BUCKET_LABEL, GOAL_LABEL, audienceProblem, postBucket, type AdAudience, type AdGoal } from '@/lib/social/meta-ads/plan';
import { AudiencePicker, EMPTY_AUDIENCE } from './facebook-ads-audience';
import { typedPesos } from '@/lib/read-pesos';

export type PickablePost = {
  post_id: string;
  title: string;
  body: string;
  link_url: string | null;
  photo: string | null;
  scheduled_for: string | null;
  source_type: string | null;
};

const btn = 'inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-semibold transition-transform active:scale-[0.97]';
const quiet = `${btn} bg-ink/[0.06] text-ink hover:bg-ink/10`;
const linkCheck = (t: string) => (t.trim() === '' || /^https:\/\/(www\.)?setnayan\.com(\/|$)/i.test(t.trim()) ? null : 'The link must go to setnayan.com.');
const option = 'flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-ink/10 p-3 has-[:checked]:border-ink'; // no-card-ok: a pressable radio choice (a <label> around its <input>), not a box

const STEPS = ['Post', 'Goal', 'Who sees it', 'Budget', 'Preview'] as const;

const GOAL_HELP: Record<AdGoal, string> = {
  traffic: 'People tap through to setnayan.com.',
  engagement: 'More reactions, comments and shares on the post.',
  page_followers: 'More people follow the Setnayan page.',
  awareness: 'As many people as possible see it.',
};

export function CreateAdSheet({
  posts,
  startPostId,
  presets,
  money,
  onHold,
}: {
  posts: PickablePost[];
  startPostId: string | null;
  presets: { supplier: AdAudience | null; host: AdAudience | null };
  money: { cap: number; committed: number; vatRate: number; testDays: number; shares: Record<AdBucket, number>; usedByBucket: Record<AdBucket, number> };
  onHold: boolean;
}) {
  const [step, setStep] = useState(0);
  const [postId, setPostId] = useState<string>(startPostId && posts.some((p) => p.post_id === startPostId) ? startPostId : '');
  const [isNew, setIsNew] = useState(false);
  const post = posts.find((p) => p.post_id === postId) ?? null;
  const [message, setMessage] = useState('');
  const [link, setLink] = useState('https://setnayan.com/');
  const [imageUrl, setImageUrl] = useState('');
  const [goal, setGoal] = useState<AdGoal>('traffic');
  const [bucket, setBucket] = useState<AdBucket>('supplier');
  const [kind, setKind] = useState<'boost' | 'always_on'>('boost');
  const [audience, setAudience] = useState<AdAudience>(presets.supplier ?? EMPTY_AUDIENCE);
  const [daily, setDaily] = useState('');
  const [days, setDays] = useState('7');
  const [test, setTest] = useState(false);
  const [bMessage, setBMessage] = useState('');

  const dailyN = typedPesos(daily);
  const daysN = Math.trunc(Number(days));
  const wantsTest = test && bMessage.trim().length > 0;
  const testDays = wantsTest ? money.testDays : 0;
  const plan = useMemo(
    () => (dailyN > 0 && daysN >= 1 ? budgetFor({ perDayPhp: dailyN, testDays, runDays: daysN, vatRate: money.vatRate }) : null),
    [dailyN, daysN, testDays, money.vatRate],
  );
  const verdict = plan ? capVerdict(money.cap, money.committed, plan.reservedPhp) : null;

  function pickPost(p: PickablePost) {
    setIsNew(false);
    setPostId(p.post_id);
    const b = postBucket({ source_type: p.source_type ?? '', link_url: p.link_url });
    if (b) {
      setBucket(b);
      const preset = presets[b];
      if (preset) setAudience(preset);
    }
    if (p.link_url) setLink(p.link_url);
  }

  const problems: Array<string | null> = [
    !isNew && !post ? 'Pick a post, or make a new one.' : isNew && (!message.trim() || !link.trim()) ? 'A new ad needs text and a link.' : null,
    goal === 'traffic' && !link.trim() ? 'Traffic ads need a link to setnayan.com.' : null,
    audienceProblem(audience),
    !(dailyN > 0) ? 'Type a daily amount.' : !(daysN >= 1 && daysN <= 30) ? 'An ad runs 1 to 30 days.' : null,
    verdict && !verdict.ok ? 'This is more than is left this month.' : null,
  ];

  return (
    <form action={createAdAction} className="grid max-w-2xl gap-5">
      <ol className="flex flex-wrap gap-2" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              onClick={() => setStep(i)}
              aria-current={step === i ? 'step' : undefined}
              className={`inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold ${step === i ? 'bg-ink text-white dark:bg-white dark:text-ink' : 'bg-ink/[0.06] text-ink/70'}`}
            >
              {i + 1}. {s}
            </button>
          </li>
        ))}
      </ol>

      {/* Values the server reads */}
      <input type="hidden" name="post_id" value={isNew ? '' : postId} />
      <input type="hidden" name="goal" value={goal} />
      <input type="hidden" name="bucket" value={bucket} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="audience" value={JSON.stringify(audience)} />
      <input type="hidden" name="link" value={link.trim()} />
      <input type="hidden" name="message" value={isNew ? message : ''} />
      <input type="hidden" name="image_url" value={isNew ? imageUrl.trim() : ''} />
      <input type="hidden" name="test" value={wantsTest ? 'on' : ''} />
      <input type="hidden" name="b_message" value={wantsTest ? bMessage : ''} />

      {/* 1 · Post */}
      <section hidden={step !== 0} className={step !== 0 ? 'hidden' : 'grid gap-3'}>
        <h2 className="text-base font-semibold">Which post?</h2>
        <div className="flex gap-2">
          <button type="button" className={!isNew ? `${btn} button-primary` : quiet} onClick={() => setIsNew(false)}>
            Boost a published post
          </button>
          <button type="button" className={isNew ? `${btn} button-primary` : quiet} onClick={() => setIsNew(true)}>
            Make a new ad
          </button>
        </div>
        {!isNew ? (
          posts.length ? (
            <ul className="grid gap-2">
              {posts.map((p) => (
                <li key={p.post_id}>
                  <label className={option}>
                    <input type="radio" checked={postId === p.post_id} onChange={() => pickPost(p)} className="mt-1" />
                    {p.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element -- remote post art, already public on Facebook
                      <img src={p.photo} alt="" width={56} height={56} className="size-14 flex-none rounded object-cover" />
                    ) : null}
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{p.title || p.body.slice(0, 60)}</span>
                      <span className="line-clamp-2 text-sm text-ink/70">{p.body}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink/70">No post from the last 30 days is on Facebook yet.</p>
          )
        ) : (
          <div className="grid gap-3">
            <FormRows width="wide">
              <TypedRow name="Text" value={message} long maxLength={2000} onType={setMessage} onKeep={(t) => setMessage(t)} data="ad-new-text" />
              <TypedRow name="Link" value={link} inputMode="url" autoCapitalize="off" check={linkCheck} onType={setLink} onKeep={(t) => setLink(t.trim())} data="ad-new-link" />
              <TypedRow name="Photo link" value={imageUrl} empty="None" inputMode="url" autoCapitalize="off" onKeep={(t) => setImageUrl(t.trim())} data="ad-new-photo" />
            </FormRows>
          </div>
        )}
      </section>

      {/* 2 · Goal */}
      <section hidden={step !== 1} className={step !== 1 ? 'hidden' : 'grid gap-3'}>
        <h2 className="text-base font-semibold">What should it do?</h2>
        <ul className="grid gap-2">
          {AD_GOALS.map((g) => (
            <li key={g}>
              <label className={option}>
                <input type="radio" checked={goal === g} onChange={() => setGoal(g)} className="mt-1" />
                <span>
                  <span className="block font-semibold">{GOAL_LABEL[g]}</span>
                  <span className="text-sm text-ink/70">{GOAL_HELP[g]}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <FormRows width="wide">
          <ChosenRow
            name="Counts against"
            value={bucket}
            options={(['supplier', 'host', 'did_well'] as AdBucket[]).map((b) => ({ key: b, label: BUCKET_LABEL[b] }))}
            onPick={(k) => setBucket(k as AdBucket)}
            data="ad-bucket"
          />
        </FormRows>
      </section>

      {/* 3 · Who sees it */}
      <section hidden={step !== 2} className={step !== 2 ? 'hidden' : 'grid gap-3'}>
        <h2 className="text-base font-semibold">Who sees it?</h2>
        <div className="flex flex-wrap gap-2">
          {presets.supplier ? (
            <button type="button" className={quiet} onClick={() => setAudience(presets.supplier!)}>
              Use Suppliers
            </button>
          ) : null}
          {presets.host ? (
            <button type="button" className={quiet} onClick={() => setAudience(presets.host!)}>
              Use Hosts
            </button>
          ) : null}
        </div>
        <AudiencePicker value={audience} onChange={setAudience} />
      </section>

      {/* 4 · Budget */}
      <section hidden={step !== 3} className={step !== 3 ? 'hidden' : 'grid gap-4'}>
        <h2 className="text-base font-semibold">How much, how long?</h2>
        <div className="flex gap-2">
          <button
            type="button"
            className={kind === 'boost' ? `${btn} button-primary` : quiet}
            onClick={() => {
              setKind('boost');
              if (daysN === 30) setDays('7');
            }}
          >
            A boost
          </button>
          <button
            type="button"
            className={kind === 'always_on' ? `${btn} button-primary` : quiet}
            onClick={() => {
              setKind('always_on');
              setDays('30');
            }}
          >
            Always on (up to 30 days)
          </button>
        </div>
        <input type="hidden" name="daily_budget_php" value={daily} />
        <input type="hidden" name="run_days" value={days} />
        <FormRows width="wide">
          <TypedRow name="Per day, before VAT" value={daily} amount centavos onType={setDaily} onKeep={(t) => setDaily(t)} data="ad-daily" />
          <TypedRow name="Days" value={days} inputMode="numeric" note="1 to 30" clean={(t) => t.replace(/[^0-9]/g, '')} onType={setDays} onKeep={(t) => setDays(t)} data="ad-days" />
        </FormRows>
        <label className="inline-flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={test} onChange={(e) => setTest(e.target.checked)} />
          Test two versions for {money.testDays} days first, then run the winner
        </label>
        {test ? (
          <FormRows width="wide">
            <TypedRow
              name="Version B text"
              value={bMessage}
              long
              maxLength={2000}
              note={`Version A is the post as it is. B uses the same link${link ? '' : ' (add one in step 1)'}.`}
              onType={setBMessage}
              onKeep={(t) => setBMessage(t)}
              data="ad-b-text"
            />
          </FormRows>
        ) : null}
        {plan ? (
          <p className="text-sm">
            Meta gets {peso(plan.netPhp)} for {testDays + daysN} days. With VAT this holds {peso(plan.reservedPhp)} of the cap.
          </p>
        ) : null}
      </section>

      {/* 5 · Preview */}
      <section hidden={step !== 4} className={step !== 4 ? 'hidden' : 'grid gap-3'}>
        <h2 className="text-base font-semibold">Check it</h2>
        <dl className={`${ADMIN_FRAME} grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 p-4 text-sm`}>
          <dt className="text-ink/70">Post</dt>
          <dd>{isNew ? message.slice(0, 80) || '—' : post ? post.title || post.body.slice(0, 80) : '—'}</dd>
          <dt className="text-ink/70">Goal</dt>
          <dd>{GOAL_LABEL[goal]}</dd>
          <dt className="text-ink/70">Counts against</dt>
          <dd>{BUCKET_LABEL[bucket]}</dd>
          <dt className="text-ink/70">Where</dt>
          <dd>{audience.locations.map((l) => l.name).join(', ') || '—'} · {audience.age_min}–{audience.age_max}</dd>
          <dt className="text-ink/70">Money</dt>
          <dd>{plan ? `${peso(plan.reservedPhp)} with VAT, ${testDays + daysN} days` : '—'}</dd>
        </dl>
        {verdict ? (
          verdict.ok ? (
            <p className="text-sm text-ink/70">{peso(verdict.remainingAfter)} will be left this month after this ad.</p>
          ) : (
            <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-700">
              This ad costs more than is left this month. {peso(verdict.remaining)} is left, so it is {peso(verdict.over)} over. Lower the amount or the days.
            </p>
          )
        ) : null}
        {problems.filter(Boolean).length ? (
          <ul className="grid gap-1 text-sm text-ink/70">
            {problems.filter(Boolean).map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        ) : null}
        {onHold ? <p className="text-sm text-ink/70">Ads are on hold, so this cannot be created yet.</p> : null}
      </section>

      <div className="flex flex-wrap gap-2">
        {step > 0 ? (
          <button type="button" className={quiet} onClick={() => setStep(step - 1)}>
            Back
          </button>
        ) : null}
        {step < STEPS.length - 1 ? (
          <button type="button" className={`${btn} button-primary`} onClick={() => setStep(step + 1)}>
            Next
          </button>
        ) : (
          <SubmitButton pendingLabel="Creating…" disabled={onHold || problems.some(Boolean)} className={`${btn} button-primary`}>
            Create ad
          </SubmitButton>
        )}
      </div>
    </form>
  );
}
