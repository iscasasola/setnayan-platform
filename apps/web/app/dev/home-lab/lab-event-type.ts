/**
 * 🎂 THE LABS' EVENT TYPE — DEV-ONLY.
 *   ?type=birthday|gender_reveal|christening|debut|wake|corporate|gala_night|grand_opening
 *   [&name=<who it is for>] [&age=<n>] [&title=<the event's whole name>]
 *
 * The labs drew one wedding fixture. With `type`, a lab is handed an EVENT ROW of that type (its stored name, its date,
 * its type's profile row, its starting needs, its seeded plan tasks) and the page feeds that row to the SAME production
 * functions the dashboard runs — `homeCoverWords`, `eventNoun`, `defaultPresetFor`, `checklistDefForEventType`,
 * `taskItemsFrom`, `planningProgress`, `firstRunHomeRows`, `eventWordsFromProfile`. No word is swapped on the screen.
 *
 * `wedding` (or no `type`, or a type not listed) answers null: the lab stays exactly as it was.
 *
 * No database. Pure, so the guard beside it (`lab-event-type.test.ts`) can run it.
 */
import { buildSeedRows, checklistItemAllowedForProfile, type ChecklistItemRow } from '@/lib/checklist';
import { checklistDefForEventType, GENERIC_EVENT_CHECKLIST_DEF } from '@/lib/checklist-event-type-defs';
import { defaultPresetFor, needsColumns, needsForPreset, readEventNeeds, type NeedPreset } from '@/lib/event-needs';
import { toProfile, type EventTypeProfile, type ProfileRow } from '@/lib/event-type-profile';
import { homeCoverWords } from '@/lib/home-cover-words';
import { otherRunEventName } from '@/lib/onboarding/asked-once';
import { assemblePlanningList, planningProgress, taskItemsFrom } from '@/lib/preparation';
import { slugify } from '@/lib/slugs';

/** The types a lab can be asked for — the app's own stored keys (`events.event_type`). */
export const LAB_EVENT_TYPES = ['birthday', 'gender_reveal', 'christening', 'debut', 'wake', 'corporate', 'gala_night', 'grand_opening'] as const;
export type LabEventType = (typeof LAB_EVENT_TYPES)[number];

type SeededRow = { terminology: Record<string, unknown> | null; role_set_key: string | null };
const words = (organizer_noun: string, event_word: string, vip_tier_label: string): Record<string, unknown> => ({
  organizer_noun,
  seat_word: 'table',
  event_word,
  vip_tier_label,
});

/**
 * Each type's `event_type_profiles` row AS THE MIGRATIONS SEED IT (the words: `seed_nonwedding_event_type_profiles`,
 * `event_type_profiles_backfill_gala_date_hangout`, `concert_open_house_grand_opening`; the role set:
 * `event_type_profiles_carry_the_setup`), read through the real `toProfile`. A lab has no database, and the code
 * fallback alone would call a birthday's celebrant "the host". The wake's row is the code's own `WAKE_PROFILE`
 * (terminology null → that fallback). An admin's later edit to a row is not in a lab.
 */
const SEEDED_ROW: Record<LabEventType, SeededRow> = {
  birthday: { terminology: words('celebrant', 'birthday', 'Guests of honor'), role_set_key: 'birthday' },
  gender_reveal: { terminology: words('host', 'gender reveal', 'Guests of honor'), role_set_key: 'generic' },
  christening: { terminology: words('host', 'christening', 'Godparents'), role_set_key: 'generic' },
  debut: { terminology: words('celebrant', 'debut', 'Court of honor'), role_set_key: 'generic' },
  wake: { terminology: null, role_set_key: null },
  corporate: { terminology: words('organizer', 'event', 'VIP guests'), role_set_key: 'generic' },
  gala_night: { terminology: words('organizer', 'gala', 'VIP guests'), role_set_key: 'generic' },
  grand_opening: { terminology: words('organizer', 'grand opening', 'VIP guests'), role_set_key: 'generic' },
};

/**
 * Each sample event when the URL names nobody — the labs' own sample people and a made-up shop, nobody real. A type
 * with `who` is named by the guided run's namer; a business type has a typed name (its sign-up asks the name).
 */
const SAMPLE: Record<LabEventType, { who: string; age?: number; title?: string }> = {
  birthday: { who: 'Lola Rosa', age: 80 },
  gender_reveal: { who: 'Bea' },
  christening: { who: 'Mateo' },
  debut: { who: 'Sofia' },
  wake: { who: 'Lolo Ben' },
  corporate: { who: 'SetnaProd', title: 'SetnaProd Year-End Party' },
  gala_night: { who: 'SetnaProd', title: 'SetnaProd Awards Night' },
  grand_opening: { who: 'SetnaProd', title: 'SetnaProd Grand Opening' },
};

/** How far off the sample event is — the countdown is then counted by the real `homeFacts`, never typed. */
const DAYS_OUT = 60;
const DAY = 86_400_000;

export function labEventType(v: string | undefined): LabEventType | null {
  return (LAB_EVENT_TYPES as readonly string[]).includes(v ?? '') ? (v as LabEventType) : null;
}

/** The type's profile, as `resolveProfile` builds it from the seeded row. */
export function labTypeProfile(type: LabEventType): EventTypeProfile {
  const seed = SEEDED_ROW[type];
  return toProfile({
    event_type: type,
    terminology: seed.terminology,
    enabled_surfaces: null,
    marketplace_enabled: null,
    role_set_key: seed.role_set_key,
  } as unknown as ProfileRow);
}

export type LabTypedEvent = {
  type: LabEventType;
  /** The type's name as the cover prints it ("Gender Reveal") — `homeCoverWords`' own rule. */
  label: string;
  /** Who it is for, as typed at sign-up ("Mateo"). */
  who: string;
  /** `events.display_name` — written by the guided run's own namer (`otherRunEventName`), or `&title=`. */
  displayName: string;
  /** `events.event_date`, a calendar day. */
  eventDate: string;
  createdAt: string;
  profile: EventTypeProfile;
  /** The type's starting preset (`DEFAULT_PRESET_BY_TYPE`). */
  preset: NeedPreset;
  /** The Event Hub's address for that name (`slugify`, the event's own rule). */
  slug: string;
};

/** The lab's event row for `?type=` — null for a wedding / no type (the lab is unchanged). */
export function labTypedEvent(
  typeParam: string | undefined,
  o: { name?: string; age?: string; title?: string; now?: Date } = {},
): LabTypedEvent | null {
  const type = labEventType(typeParam);
  if (!type) return null;
  const now = o.now ?? new Date();
  const sample = SAMPLE[type];
  const named = (o.name ?? '').trim();
  const who = named || sample.who;
  const ageN = Number(o.age);
  // A typed name with no age is a plain "<Name>’s birthday"; the sample person keeps their sample age.
  const age = o.age !== undefined ? (Number.isInteger(ageN) && ageN > 0 ? ageN : null) : named ? null : sample.age ?? null;
  const label = homeCoverWords({ event_type: type }).eyebrow;
  const displayName =
    (o.title ?? '').trim() ||
    (named ? null : sample.title) ||
    otherRunEventName({ eventType: type, label, who, age }) ||
    `Our ${label}`;
  return {
    type,
    label,
    who,
    displayName,
    eventDate: manilaDay(now.getTime() + DAYS_OUT * DAY),
    createdAt: new Date(now.getTime() - DAY).toISOString(),
    profile: labTypeProfile(type),
    preset: defaultPresetFor(type),
    slug: slugify(displayName),
  };
}

/** A calendar day on Manila's clock (yyyy-mm-dd). */
function manilaDay(ms: number): string {
  return new Date(ms + 8 * 3_600_000).toISOString().slice(0, 10);
}

/** What the event needs, read back exactly as the dashboard reads the columns (`readEventNeeds`). */
export function labTypeNeeds(event: LabTypedEvent, preset: NeedPreset = event.preset) {
  return readEventNeeds(needsColumns(needsForPreset(preset, { marketplace: event.profile.marketplaceEnabled === true })));
}

/**
 * The event's plan tasks as its creation seeds them (`ensureChecklistSeeded`'s per-type branch: the type's own
 * template — the generic one where it has none — gated by its profile, through `buildSeedRows`), every one still
 * open, as on a new event.
 */
export function labTypeTaskRows(event: LabTypedEvent): ChecklistItemRow[] {
  const def = checklistDefForEventType(event.type) ?? GENERIC_EVENT_CHECKLIST_DEF;
  const template = def.template.filter((t) => checklistItemAllowedForProfile(t.category, t.key, event.profile));
  return buildSeedRows('lab', template, null).map((r, i) => ({
    ...r,
    item_id: `lab-task-${r.template_key}`,
    public_id: `S89K-LAB${i}`,
    status: 'pending' as const,
    completed_at: null,
    created_at: event.createdAt,
    due_date_set: null,
  }));
}

/** Home's To do facts for that event — `readHomeChecklist`'s own count (`planningProgress`, four ahead) and ticks. */
export function labTypeTodo(event: LabTypedEvent, now: Date = new Date()) {
  const tasks = taskItemsFrom(labTypeTaskRows(event), {
    eventId: 'lab',
    event: { event_type: event.type, event_date: event.eventDate, created_at: event.createdAt },
    profile: event.profile,
    now,
  });
  const p = planningProgress(assemblePlanningList(tasks).items, 4);
  const next = p.next.map((t) => ({ ...t, tick: { kind: 'task' as const, id: t.id } }));
  return { done: p.done, total: p.total, open: p.open, next, dueThisWeek: p.dueThisWeek };
}
