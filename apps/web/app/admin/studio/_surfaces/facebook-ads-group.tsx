'use client';

/**
 * NEW AD GROUP (owner 2026-12-01) — several ads in ONE campaign and ONE ad set for one
 * audience, under one daily amount, so Meta's learning pools the results instead of
 * splitting them over an ad set per ad. Four steps on the Create ad pattern: Who ·
 * Ads · Budget · Check. Only the open step is drawn; every value lives in state and
 * posts through the hidden inputs, so one form sends it all to createAdGroupAction, which re-checks every number and the monthly cap.
 *
 * Photos and videos go straight to storage through the shared presign route
 * (`/api/upload`, media bucket, the admin-only `ad-media/<draft id>/` folder); the
 * form keeps only each file's KEY and the server makes the URL Meta fetches.
 */
import { useId, useMemo, useState, type ChangeEvent } from 'react';
import { ImagePlus, Plus, Trash2, Video } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { SubmitButton } from '@/app/_components/submit-button';
import { ChosenRow, FormRows, TypedRow } from '@/app/_components/form-row';
import { ADMIN_FRAME } from '@/app/admin/_components/admin-frame';
import { createAdGroupAction } from '@/app/admin/social-queue/ads-actions';
import { budgetFor, capVerdict, peso } from '@/lib/social/meta-ads/money';
import { formatCount } from '@/lib/format-number';
import { GOAL_LABEL, audienceProblem, type AdAudience, type AdGoal } from '@/lib/social/meta-ads/plan';
import {
  CAROUSEL_MAX,
  CAROUSEL_MIN,
  GROUP_FORMATS,
  GROUP_FORMAT_LABEL,
  GROUP_GOALS,
  MAX_GROUP_ADS,
  MAX_HEADLINES,
  MAX_TEXTS,
  VIDEO_RATIO_LABEL,
  groupProblem,
  metaAdsFor,
  parseGroupAds,
  videoRatioOf,
  type GroupFormat,
  type VideoRatio,
} from '@/lib/social/meta-ads/group';
import { AudiencePicker, EMPTY_AUDIENCE } from './facebook-ads-audience';
import { typedPesos } from '@/lib/read-pesos';

type Draft = {
  name: string;
  format: GroupFormat;
  texts: string[];
  headlines: string[];
  link: string;
  media_key: string;
  cards: Array<{ media_key: string; link: string; headline: string }>;
  videos: Array<{ ratio: VideoRatio; media_key: string }>;
};

const STEPS = ['Who sees it', 'Ads', 'Budget', 'Check'] as const;
const PHOTO_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const VIDEO_TYPES: Record<string, string> = { 'video/mp4': 'mp4', 'video/quicktime': 'mov' };
const linkCheck = (t: string) => (t.trim() === '' || /^https:\/\/(www\.)?setnayan\.com(\/|$)/i.test(t.trim()) ? null : 'The link must go to setnayan.com.');
const option = 'flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-ink/10 p-3 has-[:checked]:border-ink'; // no-card-ok: a pressable radio choice (a <label> around its <input>), not a box
const sub = 'text-sm font-semibold';

const GOAL_HELP: Partial<Record<AdGoal, string>> = {
  traffic: 'People tap through to setnayan.com.',
  awareness: 'As many people as possible see it.',
};

const blankCard = () => ({ media_key: '', link: 'https://setnayan.com/', headline: '' });
const blankAd = (n: number): Draft => ({
  name: `Ad ${n}`,
  format: 'image',
  texts: [''],
  headlines: [''],
  link: 'https://setnayan.com/',
  media_key: '',
  cards: [blankCard(), blankCard(), blankCard()],
  videos: [],
});

/** Upload one file to the group's draft folder; returns its storage key. */
async function uploadFile(file: File, draftId: string, ext: string): Promise<string> {
  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bucket: 'media', pathPrefix: `ad-media/${draftId}`, filename: `file.${ext}`, contentType: file.type, sizeBytes: file.size }),
  });
  const j = (await res.json().catch(() => ({}))) as { uploadUrl?: string; r2Key?: string; error?: string };
  if (!res.ok || !j.uploadUrl || !j.r2Key) throw new Error(j.error || `Upload failed (${res.status})`);
  const put = await fetch(j.uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
  if (!put.ok) throw new Error(`Storage refused the file (${put.status})`);
  return j.r2Key;
}

/** A video's pixel size, read in the browser before anything is uploaded. */
function videoSize(file: File): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => {
      resolve({ w: v.videoWidth, h: v.videoHeight });
      URL.revokeObjectURL(url);
    };
    v.onerror = () => {
      resolve({ w: 0, h: 0 });
      URL.revokeObjectURL(url);
    };
    v.src = url;
  });
}

/** One upload control: a button, a "busy" line and the problem in words. */
function UploadButton({
  label,
  kind,
  draftId,
  onDone,
}: {
  label: string;
  kind: 'photo' | 'video';
  draftId: string;
  onDone: (key: string, preview: string, ratio: VideoRatio | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const id = `ad-up-${useId().replace(/:/g, '')}`;

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    setError('');
    try {
      setBusy(true);
      if (kind === 'photo') {
        const { compressImageForWeb } = await import('@/lib/image-compress');
        const file = await compressImageForWeb(picked);
        const ext = PHOTO_TYPES[file.type];
        if (!ext) throw new Error('Facebook takes JPG, PNG or WebP photos.');
        const key = await uploadFile(file, draftId, ext);
        onDone(key, URL.createObjectURL(file), null);
      } else {
        const ext = VIDEO_TYPES[picked.type];
        if (!ext) throw new Error('Use an MP4 or MOV video.');
        const { w, h } = await videoSize(picked);
        const ratio = videoRatioOf(w, h);
        if (!ratio) throw new Error(`That video is ${w}×${h}. Use a 4:5 (e.g. 1080×1350) or 9:16 (1080×1920) video.`);
        const key = await uploadFile(picked, draftId, ext);
        onDone(key, URL.createObjectURL(picked), ratio);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The file did not upload.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-1">
      <ActionButton
        tone="neutral"
        icon={kind === 'photo' ? ImagePlus : Video}
        label={busy ? 'Uploading…' : label}
        disabled={busy}
        onClick={() => document.getElementById(id)?.click()}
      />
      {error ? (
        <p role="alert" className="text-sm text-danger-700">
          {error}
        </p>
      ) : null}
      <input
        id={id}
        type="file"
        accept={kind === 'photo' ? 'image/jpeg,image/png,image/webp' : 'video/mp4,video/quicktime'}
        onChange={onPick}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
      />
    </div>
  );
}

/** Up to five lines of one kind (texts or headlines), each its own row, with add and remove. */
function Lines({
  what,
  values,
  max,
  long,
  data,
  onChange,
}: {
  what: string;
  values: string[];
  max: number;
  long?: boolean;
  data: string;
  onChange: (next: string[]) => void;
}) {
  return (
    <div className="grid gap-2">
      <FormRows width="wide">
        {values.map((v, i) => (
          <TypedRow
            key={i}
            name={`${what} ${i + 1}`}
            value={v}
            long={long}
            maxLength={long ? 2000 : 255}
            onType={(t) => onChange(values.map((x, j) => (j === i ? t : x)))}
            onKeep={(t) => onChange(values.map((x, j) => (j === i ? t : x)))}
            data={`${data}-${i + 1}`}
          />
        ))}
      </FormRows>
      <div className="flex flex-wrap gap-2">
        {values.length < max ? (
          <ActionButton tone="neutral" icon={Plus} label={`Add a ${what.toLowerCase()}`} onClick={() => onChange([...values, ''])} />
        ) : null}
        {values.length > 1 ? (
          <ActionButton tone="neutral" icon={Trash2} label={`Remove ${what.toLowerCase()} ${values.length}`} onClick={() => onChange(values.slice(0, -1))} />
        ) : null}
      </div>
    </div>
  );
}

export function CreateAdGroupSheet({
  presets,
  money,
  onHold,
}: {
  presets: { supplier: AdAudience | null; host: AdAudience | null };
  money: { cap: number; committed: number; vatRate: number };
  onHold: boolean;
}) {
  const [draftId] = useState(() => crypto.randomUUID());
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [bucket, setBucket] = useState<'supplier' | 'host'>('supplier');
  const [goal, setGoal] = useState<AdGoal>('traffic');
  const [audience, setAudience] = useState<AdAudience>(presets.supplier ?? EMPTY_AUDIENCE);
  const [ads, setAds] = useState<Draft[]>([blankAd(1)]);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [kind, setKind] = useState<'boost' | 'always_on'>('boost');
  const [daily, setDaily] = useState('');
  const [days, setDays] = useState('7');

  const dailyN = typedPesos(daily);
  const daysN = Math.trunc(Number(days));
  const plan = useMemo(
    () => (dailyN > 0 && daysN >= 1 ? budgetFor({ perDayPhp: dailyN, testDays: 0, runDays: daysN, vatRate: money.vatRate }) : null),
    [dailyN, daysN, money.vatRate],
  );
  const verdict = plan ? capVerdict(money.cap, money.committed, plan.reservedPhp) : null;
  const parsed = useMemo(() => parseGroupAds(ads), [ads]);
  const metaAds = parsed.reduce((n, a) => n + metaAdsFor(a), 0);

  const problems: Array<string | null> = [
    name.trim() ? null : 'Name the group.',
    audienceProblem(audience),
    groupProblem(parsed),
    !(dailyN > 0) ? 'Type a daily amount.' : !(daysN >= 1 && daysN <= 30) ? 'A group runs 1 to 30 days.' : null,
    verdict && !verdict.ok ? 'This is more than is left this month.' : null,
  ];

  const edit = (i: number, patch: Partial<Draft>) => setAds((list) => list.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  const seen = (key: string, url: string) => setPreviews((p) => ({ ...p, [key]: url }));

  function pickBucket(b: 'supplier' | 'host') {
    setBucket(b);
    const preset = presets[b];
    if (preset) setAudience(preset);
  }

  return (
    <form action={createAdGroupAction} className="grid max-w-2xl gap-5">
      <ol className="flex flex-wrap gap-2" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s}>
            <ActionButton tone="neutral" main={step === i} icon={<span aria-hidden>{i + 1}</span>} label={s} aria-pressed={step === i} onClick={() => setStep(i)} />
          </li>
        ))}
      </ol>

      {/* Values the server reads */}
      <input type="hidden" name="group_name" value={name.trim()} />
      <input type="hidden" name="bucket" value={bucket} />
      <input type="hidden" name="goal" value={goal} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="audience" value={JSON.stringify(audience)} />
      <input type="hidden" name="ads" value={JSON.stringify(ads)} />
      <input type="hidden" name="daily_budget_php" value={daily} />
      <input type="hidden" name="run_days" value={days} />

      {/* 1 · Who sees it */}
      {step === 0 ? (
        <section className="grid gap-3">
        <h2 className="text-base font-semibold">Who is this group for?</h2>
        <p className="text-sm text-ink/70">
          One group is one ad set on Meta. Every ad in it shares the audience and the daily amount, so Meta learns from all of them together and shows the better ones more.
        </p>
        <FormRows width="wide">
          <TypedRow name="Group name" value={name} maxLength={80} onType={setName} onKeep={(t) => setName(t.trim())} data="ad-group-name" />
          <ChosenRow
            name="Audience"
            value={bucket}
            options={[
              { key: 'supplier', label: 'Suppliers' },
              { key: 'host', label: 'Hosts' },
            ]}
            onPick={(k) => pickBucket(k as 'supplier' | 'host')}
            data="ad-group-bucket"
          />
        </FormRows>
        <ul className="grid gap-2">
          {GROUP_GOALS.map((g) => (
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
        <AudiencePicker value={audience} onChange={setAudience} />
      </section>
      ) : null}

      {/* 2 · Ads */}
      {step === 1 ? (
        <section className="grid gap-4">
        <h2 className="text-base font-semibold">The ads in this group</h2>
        <p className="text-sm text-ink/70">
          Up to {MAX_GROUP_ADS} ads. Give each one up to {MAX_TEXTS} texts and {MAX_HEADLINES} headlines: Meta tries them and shows each person the mix that works.
        </p>
        {ads.map((ad, i) => (
          <div key={i} className={`${ADMIN_FRAME} grid gap-3 p-4`}>
            <FormRows width="wide">
              <TypedRow name="Ad name" value={ad.name} maxLength={80} onType={(t) => edit(i, { name: t })} onKeep={(t) => edit(i, { name: t.trim() })} data={`ad-group-${i + 1}-name`} />
              <ChosenRow
                name="Kind"
                value={ad.format}
                options={GROUP_FORMATS.map((f) => ({ key: f, label: GROUP_FORMAT_LABEL[f] }))}
                onPick={(k) => edit(i, { format: k as GroupFormat })}
                data={`ad-group-${i + 1}-format`}
              />
              <TypedRow
                name="Link"
                value={ad.link}
                inputMode="url"
                autoCapitalize="off"
                check={linkCheck}
                onType={(t) => edit(i, { link: t })}
                onKeep={(t) => edit(i, { link: t.trim() })}
                data={`ad-group-${i + 1}-link`}
              />
            </FormRows>

            <p className={sub}>Texts</p>
            <Lines what="Text" values={ad.texts} max={MAX_TEXTS} long data={`ad-group-${i + 1}-text`} onChange={(texts) => edit(i, { texts })} />
            {ad.format === 'carousel' ? (
              <p className="text-sm text-ink/70">Each text goes out as its own ad in the same ad set. Each card has its own headline below.</p>
            ) : (
              <>
                <p className={sub}>Headlines</p>
                <Lines what="Headline" values={ad.headlines} max={MAX_HEADLINES} data={`ad-group-${i + 1}-headline`} onChange={(headlines) => edit(i, { headlines })} />
              </>
            )}

            {ad.format === 'image' ? (
              <div className="flex flex-wrap items-center gap-3">
                {ad.media_key && previews[ad.media_key] ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a local preview of the file just uploaded
                  <img src={previews[ad.media_key]} alt="" width={80} height={80} className="size-20 rounded object-cover" />
                ) : null}
                <UploadButton
                  label={ad.media_key ? 'Change photo' : 'Add photo'}
                  kind="photo"
                  draftId={draftId}
                  onDone={(key, url) => {
                    seen(key, url);
                    edit(i, { media_key: key });
                  }}
                />
              </div>
            ) : null}

            {ad.format === 'carousel' ? (
              <div className="grid gap-3">
                {ad.cards.map((c, ci) => (
                  <div key={ci} className="grid gap-2 border-t border-ink/10 pt-3">
                    <p className={sub}>Card {ci + 1}</p>
                    <div className="flex flex-wrap items-center gap-3">
                      {c.media_key && previews[c.media_key] ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a local preview of the file just uploaded
                        <img src={previews[c.media_key]} alt="" width={64} height={64} className="size-16 rounded object-cover" />
                      ) : null}
                      <UploadButton
                        label={c.media_key ? 'Change photo' : 'Add photo'}
                        kind="photo"
                        draftId={draftId}
                        onDone={(key, url) => {
                          seen(key, url);
                          edit(i, { cards: ad.cards.map((x, j) => (j === ci ? { ...x, media_key: key } : x)) });
                        }}
                      />
                    </div>
                    <FormRows width="wide">
                      <TypedRow
                        name="Headline"
                        value={c.headline}
                        maxLength={255}
                        onType={(t) => edit(i, { cards: ad.cards.map((x, j) => (j === ci ? { ...x, headline: t } : x)) })}
                        onKeep={(t) => edit(i, { cards: ad.cards.map((x, j) => (j === ci ? { ...x, headline: t.trim() } : x)) })}
                        data={`ad-group-${i + 1}-card-${ci + 1}-headline`}
                      />
                      <TypedRow
                        name="Link"
                        value={c.link}
                        inputMode="url"
                        autoCapitalize="off"
                        check={linkCheck}
                        onType={(t) => edit(i, { cards: ad.cards.map((x, j) => (j === ci ? { ...x, link: t } : x)) })}
                        onKeep={(t) => edit(i, { cards: ad.cards.map((x, j) => (j === ci ? { ...x, link: t.trim() } : x)) })}
                        data={`ad-group-${i + 1}-card-${ci + 1}-link`}
                      />
                    </FormRows>
                  </div>
                ))}
                <div className="flex flex-wrap gap-2">
                  {ad.cards.length < CAROUSEL_MAX ? (
                    <ActionButton tone="neutral" icon={Plus} label="Add a card" onClick={() => edit(i, { cards: [...ad.cards, blankCard()] })} />
                  ) : null}
                  {ad.cards.length > CAROUSEL_MIN ? (
                    <ActionButton tone="neutral" icon={Trash2} label={`Remove card ${ad.cards.length}`} onClick={() => edit(i, { cards: ad.cards.slice(0, -1) })} />
                  ) : null}
                </div>
              </div>
            ) : null}

            {ad.format === 'video' ? (
              <div className="grid gap-2">
                <p className="text-sm text-ink/70">A 4:5 video for the feed, a 9:16 one for Stories and Reels, or both. Each file is its own ad in the same ad set.</p>
                {ad.videos.length ? (
                  <ul className="flex flex-wrap gap-2 text-sm">
                    {ad.videos.map((v) => (
                      <li key={v.ratio} className="rounded-full bg-ink/[0.06] px-3 py-1">
                        {VIDEO_RATIO_LABEL[v.ratio]} uploaded
                      </li>
                    ))}
                  </ul>
                ) : null}
                <UploadButton
                  label="Add a video"
                  kind="video"
                  draftId={draftId}
                  onDone={(key, _url, ratio) => {
                    if (!ratio) return;
                    edit(i, { videos: [...ad.videos.filter((v) => v.ratio !== ratio), { ratio, media_key: key }] });
                  }}
                />
              </div>
            ) : null}

            {ads.length > 1 ? (
              <div>
                <ActionButton tone="danger" icon={Trash2} label={`Remove ${ad.name || `ad ${i + 1}`}`} onClick={() => setAds((list) => list.filter((_, j) => j !== i))} />
              </div>
            ) : null}
          </div>
        ))}
        {ads.length < MAX_GROUP_ADS ? (
          <div>
            <ActionButton tone="neutral" icon={Plus} label="Add another ad" onClick={() => setAds((list) => [...list, blankAd(list.length + 1)])} />
          </div>
        ) : null}
      </section>
      ) : null}

      {/* 3 · Budget */}
      {step === 2 ? (
        <section className="grid gap-4">
        <h2 className="text-base font-semibold">How much, how long?</h2>
        <p className="text-sm text-ink/70">One daily amount for the whole group. Meta gets it as one budget for all the days, so it can never spend more.</p>
        <div className="flex flex-wrap gap-2">
          <ActionButton
            tone="neutral"
            main={kind === 'boost'}
            icon={<span aria-hidden>·</span>}
            label="A boost"
            onClick={() => {
              setKind('boost');
              if (daysN === 30) setDays('7');
            }}
          />
          <ActionButton
            tone="neutral"
            main={kind === 'always_on'}
            icon={<span aria-hidden>·</span>}
            label="Always on (up to 30 days)"
            onClick={() => {
              setKind('always_on');
              setDays('30');
            }}
          />
        </div>
        <FormRows width="wide">
          <TypedRow name="Per day for the group, before VAT" value={daily} amount centavos onType={setDaily} onKeep={(t) => setDaily(t)} data="ad-group-daily" />
          <TypedRow name="Days" value={days} inputMode="numeric" note="1 to 30" clean={(t) => t.replace(/[^0-9]/g, '')} onType={setDays} onKeep={(t) => setDays(t)} data="ad-group-days" />
        </FormRows>
        <p className="text-sm text-ink/70">No 2-day test for a group: a second ad set would restart Meta&rsquo;s learning, and Meta already favours the better ads inside the set.</p>
        {plan ? (
          <p className="text-sm">
            Meta gets {peso(plan.netPhp)} for {daysN} days. With VAT this holds {peso(plan.reservedPhp)} of the cap.
          </p>
        ) : null}
      </section>
      ) : null}

      {/* 4 · Check */}
      {step === 3 ? (
        <section className="grid gap-3">
        <h2 className="text-base font-semibold">Check it</h2>
        <dl className={`${ADMIN_FRAME} grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 p-4 text-sm`}>
          <dt className="text-ink/70">Group</dt>
          <dd>{name || '—'}</dd>
          <dt className="text-ink/70">Audience</dt>
          <dd>
            {bucket === 'supplier' ? 'Suppliers' : 'Hosts'} · {audience.locations.map((l) => l.name).join(', ') || '—'} · {audience.age_min}–{audience.age_max}
          </dd>
          <dt className="text-ink/70">Goal</dt>
          <dd>{GOAL_LABEL[goal]}</dd>
          <dt className="text-ink/70">Ads</dt>
          <dd>
            {parsed.map((a) => `${a.name || a.key} (${GROUP_FORMAT_LABEL[a.format]}, ${formatCount(a.texts.length)} text${a.texts.length === 1 ? '' : 's'})`).join(' · ') || '—'}
            {metaAds ? ` — ${formatCount(metaAds)} ads on Meta, one ad set` : ''}
          </dd>
          <dt className="text-ink/70">Money</dt>
          <dd>{plan ? `${peso(plan.reservedPhp)} with VAT, ${daysN} days` : '—'}</dd>
        </dl>
        {verdict ? (
          verdict.ok ? (
            <p className="text-sm text-ink/70">{peso(verdict.remainingAfter)} will be left this month after this group.</p>
          ) : (
            <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-700">
              This group costs more than is left this month. {peso(verdict.remaining)} is left, so it is {peso(verdict.over)} over. Lower the amount or the days.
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
      ) : null}

      <div className="flex flex-wrap gap-2">
        {step > 0 ? <ActionButton tone="neutral" icon={<span aria-hidden>‹</span>} label="Back" onClick={() => setStep(step - 1)} /> : null}
        {step < STEPS.length - 1 ? (
          <ActionButton tone="brand" main icon={<span aria-hidden>›</span>} label="Next" onClick={() => setStep(step + 1)} />
        ) : (
          <SubmitButton pendingLabel="Creating…" disabled={onHold || problems.some(Boolean)} className="inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-semibold button-primary">
            Create group
          </SubmitButton>
        )}
      </div>
    </form>
  );
}
