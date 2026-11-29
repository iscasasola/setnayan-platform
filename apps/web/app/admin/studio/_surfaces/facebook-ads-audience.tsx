'use client';

/**
 * WHO SEES IT — the audience picker for Facebook ads. Places and interests come
 * from Meta's own search (searchMetaAudience), never typed IDs, so every key we
 * send is one Meta gave us. Ages are Meta's 18–65.
 */
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { SubmitButton } from '@/app/_components/submit-button';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { FormRows, TypedRow } from '@/app/_components/form-row';
import { saveAudiencePreset, searchMetaAudience } from '@/app/admin/social-queue/ads-actions';
import { META_AGE_MAX, META_AGE_MIN, audienceProblem, type AdAudience } from '@/lib/social/meta-ads/plan';

const label = 'text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70';
const input = 'min-h-11 w-full rounded-md border border-ink/15 bg-transparent px-3 text-[16px]';
const chip = 'inline-flex min-h-9 items-center gap-1 rounded-full bg-ink/[0.06] pl-3 pr-1 text-sm';

export const EMPTY_AUDIENCE: AdAudience = { locations: [], interests: [], age_min: 21, age_max: 55 };

const RADIUS_OPTIONS = [10, 25, 40, 80].map((km) => ({ key: String(km), label: `+${km} km` }));

type Item = { id: string; name: string; type?: 'region' | 'city' };

function useMetaSearch(kind: 'interest' | 'place') {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setItems([]);
      setError(null);
      return;
    }
    const mine = ++seq.current;
    setBusy(true);
    const t = setTimeout(async () => {
      const r = await searchMetaAudience(kind, query).catch(() => ({ ok: false as const, error: 'Search failed. Try again.' }));
      if (mine !== seq.current) return;
      setBusy(false);
      if (r.ok) {
        setItems(r.items);
        setError(null);
      } else {
        setItems([]);
        setError(r.error);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [kind, q]);
  return { q, setQ, items, error, busy, clear: () => setQ('') };
}

export function AudiencePicker({ value, onChange }: { value: AdAudience; onChange: (a: AdAudience) => void }) {
  const places = useMetaSearch('place');
  const interests = useMetaSearch('interest');

  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <span className={label}>Places</span>
        {value.locations.length ? (
          <ul className="flex flex-wrap gap-2">
            {value.locations.map((l) => (
              <li key={l.key} className={chip}>
                {l.name}
                {l.type === 'city' ? (
                  <PickMenu
                    label={`Distance around ${l.name}`}
                    value={String(l.radius_km ?? 10)}
                    options={RADIUS_OPTIONS}
                    onPick={(k) =>
                      onChange({ ...value, locations: value.locations.map((x) => (x.key === l.key ? { ...x, radius_km: Number(k) } : x)) })
                    }
                    dataAttr="data-ad-radius"
                    compact
                  />
                ) : null}
                <button
                  type="button"
                  aria-label={`Remove ${l.name}`}
                  onClick={() => onChange({ ...value, locations: value.locations.filter((x) => x.key !== l.key) })}
                  className="inline-flex size-9 items-center justify-center rounded-full"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <input // field-ok: a search box into Meta's place list — what is typed is a query, never the saved answer
          value={places.q}
          onChange={(e) => places.setQ(e.target.value)}
          placeholder="Search a region or city"
          aria-label="Search a place"
          className={input}
        />
        {places.error ? <p className="text-sm text-danger-700">{places.error}</p> : null}
        {places.items.length ? (
          <ul className="grid gap-1 rounded-md border border-ink/10 p-1">
            {places.items.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center justify-between rounded px-3 text-left text-sm hover:bg-ink/[0.06]"
                  onClick={() => {
                    if (!value.locations.some((l) => l.key === i.id)) {
                      onChange({
                        ...value,
                        locations: [...value.locations, { key: i.id, name: i.name, type: i.type === 'city' ? 'city' : 'region', ...(i.type === 'city' ? { radius_km: 25 } : {}) }],
                      });
                    }
                    places.clear();
                  }}
                >
                  {i.name}
                  <span className="text-[12px] text-ink/70">{i.type === 'city' ? 'City' : 'Region'}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : places.busy ? (
          <p className="text-sm text-ink/70">Searching…</p>
        ) : null}
      </div>

      <FormRows width="wide">
        <TypedRow
          name="Youngest"
          value={String(value.age_min)}
          inputMode="numeric"
          clean={(t) => t.replace(/[^0-9]/g, '')}
          check={(t) => (Number(t) >= META_AGE_MIN && Number(t) <= META_AGE_MAX ? null : `${META_AGE_MIN} to ${META_AGE_MAX}`)}
          onKeep={(t) => onChange({ ...value, age_min: Math.trunc(Number(t) || META_AGE_MIN) })}
          data="ad-age-min"
        />
        <TypedRow
          name="Oldest"
          value={String(value.age_max)}
          inputMode="numeric"
          clean={(t) => t.replace(/[^0-9]/g, '')}
          check={(t) => (Number(t) >= META_AGE_MIN && Number(t) <= META_AGE_MAX ? null : `${META_AGE_MIN} to ${META_AGE_MAX}`)}
          onKeep={(t) => onChange({ ...value, age_max: Math.trunc(Number(t) || META_AGE_MAX) })}
          data="ad-age-max"
        />
      </FormRows>

      <div className="grid gap-1.5">
        <span className={label}>Interests (optional)</span>
        {value.interests.length ? (
          <ul className="flex flex-wrap gap-2">
            {value.interests.map((i) => (
              <li key={i.id} className={chip}>
                {i.name}
                <button
                  type="button"
                  aria-label={`Remove ${i.name}`}
                  onClick={() => onChange({ ...value, interests: value.interests.filter((x) => x.id !== i.id) })}
                  className="inline-flex size-9 items-center justify-center rounded-full"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <input // field-ok: a search box into Meta's interest list — what is typed is a query, never the saved answer
          value={interests.q}
          onChange={(e) => interests.setQ(e.target.value)}
          placeholder="Search an interest, like Weddings"
          aria-label="Search an interest"
          className={input}
        />
        {interests.error ? <p className="text-sm text-danger-700">{interests.error}</p> : null}
        {interests.items.length ? (
          <ul className="grid gap-1 rounded-md border border-ink/10 p-1">
            {interests.items.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center rounded px-3 text-left text-sm hover:bg-ink/[0.06]"
                  onClick={() => {
                    if (!value.interests.some((x) => x.id === i.id)) onChange({ ...value, interests: [...value.interests, { id: i.id, name: i.name }] });
                    interests.clear();
                  }}
                >
                  {i.name}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="text-[12px] text-ink/70">Meta may show the ad a little wider than this when it finds people likely to tap.</p>
      </div>
    </div>
  );
}

/** One saved audience (Suppliers or Hosts) on the Settings view. Auto ads use these. */
export function AudiencePresetForm({ preset, title, initial }: { preset: 'supplier' | 'host'; title: string; initial: AdAudience | null }) {
  const [a, setA] = useState<AdAudience>(initial ?? EMPTY_AUDIENCE);
  const problem = audienceProblem(a);
  return (
    <form action={saveAudiencePreset} className="grid content-start gap-3">
      <h3 className="font-semibold">{title}</h3>
      <input type="hidden" name="preset" value={preset} />
      <input type="hidden" name="audience" value={JSON.stringify(a)} />
      <AudiencePicker value={a} onChange={setA} />
      {problem ? <p className="text-sm text-ink/70">{problem}</p> : null}
      <div>
        <SubmitButton pendingLabel="Saving…" disabled={Boolean(problem)} className="inline-flex min-h-11 items-center justify-center rounded-md bg-ink/[0.06] px-4 text-sm font-semibold text-ink hover:bg-ink/10">
          Save {title.toLowerCase()}
        </SubmitButton>
      </div>
    </form>
  );
}
