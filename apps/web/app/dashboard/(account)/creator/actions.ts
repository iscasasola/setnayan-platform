'use server';

import { normalizePostingName, normalizeTags } from '@/lib/article-links';
import { articleRefusalLine } from '@/lib/article-refusals';
import { postingWaitWords } from '@/lib/article-posting-limit';
import { myPostingWait } from '@/lib/article-posting-limit.server';
import { articleHref } from '@/lib/journal-move';
import { after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import {
  canShareWithEvent,
  isChapterKind,
  isChapterStatus,
  normalizeChapterBody,
  normalizeEmbed,
  type ChapterKind,
} from '@/lib/creator-chapters';
import { buildChapterTeaserPlan, type TeaserPlan } from '@/lib/creator-teaser';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { R2_BUCKETS } from '@/lib/r2';
import { notifyFollowersOfNewChapter } from '@/lib/creator-notify';
import { resolveEventTie } from '@/lib/chapter-event-participation';
import { clearHomeShelf } from '@/lib/home-shelf-clear';

const SURFACE = '/dashboard/creator';

function fail(message: string, surface: string = SURFACE): never {
  redirect(`${surface}?error=${encodeURIComponent(message)}`);
}

/** The Write sheet (drawing v15 "Write a post") posts through createChapter too; its refusals come back to it. */
const WRITE_SHEET = '/articles/write';

/**
 * Turn a database refusal into a sentence a person can act on.
 *
 * `chapter_event_not_yours` is raised by the `set_chapter_host_inclusion`
 * trigger when a write names a celebration the account has no tie to. The
 * composer already checks that before writing, so in practice this fires only
 * for a request that did not come from our own form — but a raw
 * `chapter_event_not_yours` on screen would be the product speaking SQL to
 * somebody, and a legitimate race (the tie ending between the page load and the
 * save) lands here too.
 */
function failWithDbMessage(message: string): never {
  if (message.includes('chapter_event_not_yours')) {
    fail('You can only attach an event you host or worked on.');
  }
  fail(message);
}

/**
 * Resolve the signed-in user. Chapter authoring is USER-NATIVE (owner
 * 2026-07-16): ANY authenticated account may create + publish chapters — there
 * is no `is_creator` gate anymore. Writes go through the authenticated Supabase
 * client, whose RLS is pure Pattern A (`user_id = auth.uid()`), so a user only
 * ever touches THEIR OWN rows.
 */
async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  return { supabase, userId: user.id };
}

function readKind(formData: FormData): ChapterKind {
  const kind = formData.get('kind');
  if (!isChapterKind(kind)) fail('Pick a chapter type.');
  return kind;
}

function readTitle(formData: FormData): string {
  const raw = formData.get('title');
  const title = typeof raw === 'string' ? raw.trim().slice(0, 160) : '';
  if (title.length === 0) fail('A chapter needs a title.');
  return title;
}

/**
 * Resolve the embed field to a normalized {embed_url, embed_provider} pair, or
 * an explicit clear ({null, null}) when the field was submitted empty. Returns
 * `undefined` when the caller should leave the columns untouched.
 */
function readEmbed(
  formData: FormData,
  { allowEmpty }: { allowEmpty: boolean },
): { embed_url: string; embed_provider: string } | { embed_url: null; embed_provider: null } | undefined {
  if (!formData.has('embed_url')) return undefined;
  const raw = formData.get('embed_url');
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (value.length === 0) {
    if (allowEmpty) return { embed_url: null, embed_provider: null };
    fail('Paste a YouTube, Instagram, or TikTok link for the embed.');
  }
  const normalized = normalizeEmbed(value);
  if (!normalized) {
    fail('That link is not an embeddable YouTube, Instagram, or TikTok video.');
  }
  return { embed_url: normalized.embedUrl, embed_provider: normalized.provider };
}

/**
 * The chapter's EDITORIAL — the story itself. Returns `undefined` when the form
 * did not carry the field at all (leave the column alone), '' when it was
 * submitted empty (an explicit clear, legal on a draft).
 *
 * Formerly `substrate.itinerary`. See migration 20271140092009 for why the
 * value was renamed rather than documented around.
 */
function readBody(formData: FormData): string | undefined {
  if (!formData.has('body')) return undefined;
  return normalizeChapterBody(formData.get('body'));
}

/**
 * WHEN DID THIS HAPPEN? — the author's own answer, and the first thing the
 * chronicle asks (lib/creator-chronicle.chronicleDay).
 *
 * Returns `undefined` when the form did not carry the field (leave the column
 * alone), `null` when it was submitted empty (an explicit clear — the day then
 * falls back to the attached celebration, or to the publish date).
 *
 * 🔑 A DAY, NOT AN INSTANT. `<input type="date">` posts `YYYY-MM-DD` and it is
 * stored exactly as typed. Parsing it into a Date to "validate" it is how a
 * 12 December memory becomes the 11th for a reader west of Greenwich — the
 * 2026-08-04 sweep found that on 41 screens.
 */
function readHappenedOn(formData: FormData): string | null | undefined {
  if (!formData.has('happened_on')) return undefined;
  const raw = formData.get('happened_on');
  const day = typeof raw === 'string' ? raw.trim() : '';
  if (day.length === 0) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    fail('Give the day as a date, or leave it blank.');
  }
  // Tomorrow in Manila is the ceiling, matching the database CHECK: the servers
  // run in UTC and the person writing is eight hours ahead, so "today" here has
  // to mean their today, not Greenwich's.
  const manilaToday = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  if (day > manilaToday) {
    fail('A chapter is something that already happened — pick a day up to today.');
  }
  return day;
}

/**
 * Substrate = the raw moat behind the chapter (Papic gallery id / booked vendor
 * ids). Stored now, surfaced publicly in CP-3/CP-4. We keep a conservative,
 * explicit shape and drop anything else.
 *
 * ⚠ `itinerary` is GONE from this bag — it became the first-class `body` column
 * (the story), and leaving a second home for the same value is how the old
 * travel-shaped name comes back.
 */
function readSubstrate(
  formData: FormData,
  eventId: string | null | undefined,
): Record<string, unknown> | undefined {
  const vendorsRaw = formData.get('vendor_ids');
  const hasVendors = typeof vendorsRaw === 'string' && vendorsRaw.trim().length > 0;
  if (eventId === undefined && !hasVendors) return undefined;

  const substrate: Record<string, unknown> = {};

  // 🔑 ONE HOME FOR THE DAY, DERIVED — NEVER ASKED FOR TWICE.
  // `papic_gallery_id` used to be its own text box asking the author to paste a
  // raw event id. It is now WRITTEN FROM `event_id`, so the author answers the
  // question once, in a picker, and both consumers stay fed: the shoppable
  // vendor cards read the column, and the teaser generator reads this.
  // Two homes for one fact is exactly how the shipped feature ended up half
  // working — the box the author could fill drove "shop this event", while the
  // real column drove the cross-links and was never written at all.
  if (eventId) substrate.papic_gallery_id = eventId;

  if (hasVendors) {
    const ids = (vendorsRaw as string)
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 50);
    if (ids.length > 0) substrate.vendor_ids = ids;
  }
  return substrate;
}

/**
 * Which celebration is this chapter about?
 *
 * Returns the event id when the author picked one, `null` when they explicitly
 * chose "not about one of my celebrations", and `undefined` when the field was
 * not submitted at all (leave the column untouched).
 *
 * 🔑 THE PICKER REPLACED A BOX THAT ASKED FOR A MACHINE ID. To put a real day
 * behind their story an author previously had to paste a raw event id, and
 * comma-separated vendor ids beside it. Nobody ever did: the one published
 * chapter in production carries neither, so "the real event underneath" — the
 * whole reason a chapter beats a bare video link — was a door that opened for
 * nobody.
 *
 * 🔒 THE SUBMITTED VALUE IS NEVER TRUSTED. The form is a list, but a form can be
 * posted with anything, so the id is re-checked against the celebrations this
 * account actually HOSTS before it is stored. Attaching a chapter to a day
 * surfaces that day's name, date, venue and booked suppliers on a public page —
 * a stranger must not be able to hang their page off somebody else's wedding.
 *
 * ⚠ HOSTS ONLY, FOR NOW, AND DELIBERATELY. A guest or a booked supplier
 * legitimately wants to tell the story of a day they attended, but that needs
 * the couple's yes — a request-and-approve step that does not exist yet. Until
 * it does, the honest behaviour is that their list is empty rather than a
 * silent grant over somebody else's celebration.
 */
async function readEventLink(
  formData: FormData,
  supabase: Awaited<ReturnType<typeof requireUser>>['supabase'],
  userId: string,
): Promise<string | null | undefined> {
  if (!formData.has('event_id')) return undefined;
  const raw = formData.get('event_id');
  const picked = typeof raw === 'string' ? raw.trim() : '';
  if (!picked) return null; // "Not about one of my celebrations."

  // 🔒 The tie is proven server-side — a form can be posted with any id, and
  // attaching surfaces that day's name, date, venue and booked suppliers.
  const tie = await resolveEventTie(userId, picked);
  if (!tie) fail('You can only attach an event you host or worked on.');
  return picked;
}

/**
 * 📰 POST AN ARTICLE — the Write sheet's path through this same action (Build 2; no new server action).
 * Text and links only (the sheet has no video or teaser field and none is read). Goes live at once (Q6 ruled:
 * "new posts show at once"; Report takes one down) — as an ARTICLE, which is public at its own address under
 * the writer's posting name, so it never switches on their personal profile page. The first post asks for the
 * posting name; an account tied to a shop skips it, because it always posts as the shop (the database stamps
 * that, not this code).
 */
async function postArticle(formData: FormData, supabase: Awaited<ReturnType<typeof requireUser>>['supabase'], userId: string) {
  const rawTitle = formData.get('title');
  const title = typeof rawTitle === 'string' ? rawTitle.trim().slice(0, 160) : '';
  if (!title) fail('Your post needs a title.', WRITE_SHEET);
  const body = normalizeChapterBody(formData.get('body'));
  if (!body) fail('Write your post first.', WRITE_SHEET);
  const tags = normalizeTags(formData.getAll('tags').flatMap((t) => (typeof t === 'string' ? t.split(',') : [])));
  // Stage 3: every post sits in one of Setnayan's spaces (the foreign key refuses a made-up one).
  const rawSpace = formData.get('space_key');
  const spaceKey = typeof rawSpace === 'string' && /^[a-z][a-z-]{1,30}$/.test(rawSpace) ? rawSpace : null;
  if (!spaceKey) fail('Choose a space first.', WRITE_SHEET);
  // Stage 5: an optional poll — 2 to 4 choices, an optional question (the database holds the same limits).
  const poll = readArticlePoll(formData);
  // Stage 5b: "Add my event" posts only WHICH parts stay. The database stamps their values from the writer's own event
  // (`creator_chapters_event_line_stamp`): a non-null marker here is a "keep it", never a value a reader will see.
  const eventLine = formData.get('event_line') === '1';
  const keep = (part: string) => (eventLine && formData.get(`event_line_${part}`) === '1' ? 1 : null);

  // Stage 1 (5 Dec 2026): Anonymous or the posting name. The database refuses an anonymous post from a shop and
  // holds one that names a supplier — this only passes the writer's choice on.
  const anonymous = formData.get('posted_anonymously') === '1';
  const wantsName = formData.get('posting_name');
  if (!anonymous && typeof wantsName === 'string' && wantsName.trim()) {
    const name = normalizePostingName(wantsName);
    if (!name) fail('Pick a name of 3–30 letters, numbers, dots or underscores.', WRITE_SHEET);
    const { error: nameError } = await supabase.from('users').update({ posting_name: name }).eq('user_id', userId);
    if (nameError) {
      fail(/duplicate|unique/i.test(nameError.message) ? 'That name is taken — try another.' : 'We couldn’t save your name. Please try again.', WRITE_SHEET);
    }
  }

  const { data, error } = await supabase
    .from('creator_chapters')
    .insert({
      user_id: userId,
      title,
      kind: 'lifestyle',
      body,
      tags,
      status: 'published',
      published_at: new Date().toISOString(),
      posted_anonymously: anonymous,
      space_key: spaceKey,
      event_line_type: eventLine ? 'mine' : null,
      event_line_pax: keep('pax'),
      event_line_region: keep('region') === 1 ? 'mine' : null,
      event_line_month: keep('month'),
    })
    .select('slug, chapter_id')
    .single();
  // A refusal the writer can act on (slow down · posting paused · a shop speaks as the shop) is named; the words stay.
  if (error?.message.includes('articles_slow_down')) {
    // The real limit and the real time (Admin › Catalogue › Articles › Rules holds the numbers), never "wait a moment" for a day's window.
    const wait = await myPostingWait(supabase, userId);
    if (wait) {
      const said = postingWaitWords(wait);
      fail(`${said.lead} ${said.rest} Your words are kept.`, WRITE_SHEET);
    }
  }
  if (error || !data?.slug) fail(articleRefusalLine(error?.message) ?? 'That didn’t post. Please try again.', WRITE_SHEET);
  if (poll) {
    // Through the writer's own session (RLS: the post's writer, while it is open). A poll that will not save takes
    // its post back with it, so the writer never finds a post without the poll they asked for; the words stay.
    const { error: pollError } = await supabase
      .from('article_polls')
      .insert({ chapter_id: data.chapter_id as string, question: poll.question, choices: poll.choices });
    if (pollError) {
      const { error: undoError } = await supabase.from('creator_chapters').delete().eq('chapter_id', data.chapter_id as string).eq('user_id', userId);
      if (undoError) {
        // The post could not be taken back: it is up without its poll, and the writer is told so, not that nothing posted.
        console.error('[supabase-error] creator/actions.ts · from:creator_chapters.delete (poll undo)', undoError);
        fail('Your post is up, but its poll didn’t save.', WRITE_SHEET);
      }
      fail('Your poll didn’t save, so nothing was posted. Please try again.', WRITE_SHEET);
    }
  }
  clearHomeShelf('stories');
  revalidatePath('/articles');
  redirect(articleHref(data.slug as string));
}

/** The Write sheet's poll, or null when "Add a poll" is off. Blank choices are dropped; 2 to 4 must remain. */
function readArticlePoll(formData: FormData): { question: string | null; choices: string[] } | null {
  if (formData.get('poll') !== '1') return null;
  const choices = formData
    .getAll('poll_choice')
    .map((c) => (typeof c === 'string' ? c.trim().slice(0, 80) : ''))
    .filter(Boolean);
  if (choices.length < 2 || choices.length > 4) fail('A poll needs 2 to 4 choices.', WRITE_SHEET);
  if (new Set(choices.map((c) => c.toLowerCase())).size !== choices.length) fail('Each poll choice needs its own words.', WRITE_SHEET);
  const rawQuestion = formData.get('poll_question');
  const question = typeof rawQuestion === 'string' && rawQuestion.trim() ? rawQuestion.trim().slice(0, 140) : null;
  return { question, choices };
}

export async function createChapter(formData: FormData) {
  const { supabase, userId } = await requireUser();
  if (formData.get('surface') === 'articles') return postArticle(formData, supabase, userId);
  const title = readTitle(formData);
  const kind = readKind(formData);
  const eventId = await readEventLink(formData, supabase, userId);
  const substrate = readSubstrate(formData, eventId);

  const body = readBody(formData);

  // 📝 TEXT AND LINKS ONLY (owner 2026-11-17, DECISION_LOG "DISCOVER ARTICLES ARE OUR REDDIT"): a NEW post
  // carries no video and no teaser. `embed_url` is never read here, so a crafted form cannot add one either.
  const insert: Record<string, unknown> = { user_id: userId, title, kind };
  if (body !== undefined) insert.body = body;
  const happenedOn = readHappenedOn(formData);
  if (happenedOn !== undefined) insert.happened_on = happenedOn;
  // 🔴 THE WRITER THIS COLUMN NEVER HAD. `creator_chapters.event_id` was
  // selected, joined and commented about in three files, and set by NOTHING —
  // so the cross-links between a couple's own chapter and Setnayan's editorial
  // about the same day could never once appear. Production: one published
  // chapter, event_id NULL.
  if (eventId !== undefined) insert.event_id = eventId;
  if (substrate) insert.substrate = substrate;

  const { error } = await supabase.from('creator_chapters').insert(insert);
  if (error) failWithDbMessage(error.message);

  revalidatePath(SURFACE);
  redirect(`${SURFACE}?created=1`);
}

/**
 * ✏️ EDIT YOUR OWN ARTICLE from the article itself (supplier walk 4, 23 Dec 2026). Title and words only: its space, tags,
 * poll, byline and address stay, and it is not counted again toward the posting limit (the database keeps the day it went
 * out). An Anonymous post whose new words name a supplier is held again by the database, as a new one is.
 */
async function editArticle(
  formData: FormData,
  supabase: Awaited<ReturnType<typeof requireUser>>['supabase'],
  userId: string,
  chapterId: string,
): Promise<never> {
  const rawTitle = formData.get('title');
  const title = typeof rawTitle === 'string' ? rawTitle.trim().slice(0, 160) : '';
  if (!title) fail('Your post needs a title.');
  const body = normalizeChapterBody(formData.get('body'));
  if (!body) fail('Write your post first.');
  const { data, error } = await supabase
    .from('creator_chapters')
    .update({ title, body, updated_at: new Date().toISOString() })
    .eq('chapter_id', chapterId)
    .eq('user_id', userId)
    .select('chapter_id');
  if (error || !data?.length) {
    if (error) console.error('[supabase-error] creator/actions.ts · from:creator_chapters.update (article)', error);
    fail('That didn’t save. Please try again.');
  }
  clearHomeShelf('stories');
  revalidateArticles();
  redirect(`${SURFACE}?saved=1`);
}

/** An article changed or left: the feed, its page, and the two crawler files (as Admin's Hide does). */
function revalidateArticles() {
  revalidatePath('/articles');
  revalidatePath('/articles/[slug]', 'page');
  revalidatePath('/sitemap-articles.xml');
  revalidatePath('/llms.txt');
}

export async function updateChapter(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const chapterId = formData.get('chapter_id');
  if (typeof chapterId !== 'string' || !chapterId) fail('Missing chapter.');
  if (formData.get('surface') === 'articles') return editArticle(formData, supabase, userId, chapterId);

  const update: Record<string, unknown> = {
    title: readTitle(formData),
    kind: readKind(formData),
    updated_at: new Date().toISOString(),
  };
  const embed = readEmbed(formData, { allowEmpty: true });
  if (embed) {
    update.embed_url = embed.embed_url;
    update.embed_provider = embed.embed_provider;
  }
  // 📝 TEXT AND LINKS ONLY (2026-11-17): an older chapter that already carries a video keeps it — it may
  // be replaced or removed — but a chapter without one can no longer gain one. Held by the row filter
  // below, never by the form alone.
  const addsVideo = !!embed && embed.embed_url !== null;
  const body = readBody(formData);
  if (body !== undefined) update.body = body;
  // Clearing the day is a real answer, so `null` must be written, not skipped.
  const happenedOn = readHappenedOn(formData);
  if (happenedOn !== undefined) update.happened_on = happenedOn;
  const eventId = await readEventLink(formData, supabase, userId);
  // Unlinking is a real answer, so `null` must be written, not skipped —
  // `undefined` (field absent) is the only case that leaves the column alone.
  if (eventId !== undefined) update.event_id = eventId;
  const substrate = readSubstrate(formData, eventId);
  if (substrate) update.substrate = substrate;

  let write = supabase
    .from('creator_chapters')
    .update(update)
    .eq('chapter_id', chapterId)
    .eq('user_id', userId);
  if (addsVideo) write = write.not('embed_url', 'is', null);
  const { data: written, error } = await write.select('chapter_id');
  // The home page remembers this for 60 s — forget it now (lib/home-shelf-clear.ts).
  clearHomeShelf('stories');
  if (error) failWithDbMessage(error.message);
  if (addsVideo && (written ?? []).length === 0) {
    fail('Posts are text and links now — a video can only stay on a chapter that already had one.');
  }

  revalidatePath(SURFACE);
  redirect(`${SURFACE}?saved=1`);
}

/**
 * WHO READS THIS CHAPTER — one action for all three answers (owner 2026-08-20:
 * *"they also get to choose whether it is only me, private (all in that event
 * only), public"*).
 *
 * 🔑 ONE ACTION, NOT THREE. `publishChapter` + `unpublishChapter` were two
 * doors onto one decision, and a third would have made three places to forget a
 * check. The rules that differ between the answers are stated once, here:
 *
 *   only me   → no conditions at all. A draft is where an unfinished story lives.
 *   the day   → needs a story, and needs a celebration to share it with.
 *   everyone  → needs a story, a public address, and the public page switched on.
 *
 * ⚖ ONLY "EVERYONE" TOUCHES THE PUBLIC PAGE. Sharing with the people of a
 * celebration must never flip somebody's profile public as a side effect — that
 * is the opposite of what they just asked for.
 */
export async function setChapterAudience(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const chapterId = formData.get('chapter_id');
  if (typeof chapterId !== 'string' || !chapterId) fail('Missing chapter.');
  const audience = formData.get('audience');
  if (!isChapterStatus(audience)) fail('Pick who can read this chapter.');

  // Read the chapter's own state first: the conditions below are about THIS
  // chapter, and `status` also decides whether this is a first share (which
  // notifies followers) or a re-share (which must not).
  const { data: row, error: rowError } = await supabase
    .from('creator_chapters')
    .select('body, embed_url, status, event_id, public_id, title')
    .eq('chapter_id', chapterId)
    .eq('user_id', userId)
    .maybeSingle();
  // Fail CLOSED on a read error — deciding who may read somebody's story from
  // an unknown state is the one outcome worse than refusing.
  if (rowError) fail('We could not open that chapter just now. Please try again in a moment.');
  if (!row) fail('Chapter not found.');

  if (audience !== 'draft') {
    // THE GATE, AND IT IS THE WRITING. It used to be `if (!row.embed_url)` —
    // "Add the embedded edit before publishing" — which made an external video
    // account a precondition for telling your own story, and was the measured
    // reason prod held 0 chapters. A video is optional; the story is not.
    if (typeof row.body !== 'string' || row.body.trim().length === 0) {
      fail(
        'Write your story before you share it — a title and the story itself. The video is optional.',
      );
    }
  }

  if (audience === 'event' && !canShareWithEvent(row.event_id as string | null)) {
    fail(
      'Pick which event this chapter is about first — that is who you would be sharing it with.',
    );
  }

  let profile: { slug: string | null; public_profile_enabled: boolean } | null = null;
  if (audience === 'published') {
    // ⚠ PUBLISHING IS NOT ENOUGH ON ITS OWN, AND SILENCE HERE WOULD BE THE WHOLE
    // BUG AGAIN. A published chapter is only reachable when the author also has
    // (a) a public web address and (b) their public page switched on. Both are
    // OFF/absent by default and 8 of 9 prod accounts had no address at all
    // (measured 2026-08-12) — so a publish that ignored them would report
    // success and put the story precisely nowhere.
    const { data, error: profileError } = await supabase
      .from('users')
      .select('slug, public_profile_enabled')
      .eq('user_id', userId)
      .maybeSingle();
    if (profileError || !data) {
      fail('We could not check your public page just now. Please try again in a moment.');
    }
    profile = data as { slug: string | null; public_profile_enabled: boolean };
    if (!profile.slug) {
      // Deliberately NOT auto-minted. A person's handle is their permanent
      // public address — the forwarding ledger exists because renames break
      // links people have already printed — so it is chosen, never assigned by
      // a side effect.
      fail(
        'Pick your web address first (Profile → Your address), then share this with everyone. That address is where people will read your story.',
      );
    }
  }

  const wasPrivate = row.status === 'draft';
  const update: Record<string, unknown> = {
    status: audience,
    updated_at: new Date().toISOString(),
  };
  // `published_at` is the day it first went out, and it is the LAST fallback the
  // chronicle uses to place a chapter in a year. Stamp it when a chapter is
  // shared with anybody and it has none; never re-stamp, because re-stamping is
  // what moved a re-published chapter to the end of somebody's story.
  if (audience !== 'draft') update.published_at = new Date().toISOString();

  const { error } = await supabase
    .from('creator_chapters')
    .update(update)
    .eq('chapter_id', chapterId)
    .eq('user_id', userId);
  // The home page remembers this for 60 s — forget it now (lib/home-shelf-clear.ts).
  clearHomeShelf('stories');
  if (error) failWithDbMessage(error.message);

  if (audience === 'published' && profile && profile.public_profile_enabled !== true) {
    // ONE PRESS. Choosing "Everyone" IS the decision to be read, so it also
    // opens the public page rather than leaving the story stranded behind a
    // switch the author never knew about. The composer states this before the
    // press — a privacy-relevant change is never silent.
    const { error: openError } = await supabase
      .from('users')
      .update({ public_profile_enabled: true, updated_at: new Date().toISOString() })
      .eq('user_id', userId);
    // The home page remembers this for 60 s — forget it now (lib/home-shelf-clear.ts).
    clearHomeShelf('people');
    if (openError) fail(openError.message);
    revalidatePath('/u', 'layout');
  }

  // Notify followers only when a chapter first becomes PUBLIC. Sharing with the
  // people of one celebration is not an announcement to an audience, and a
  // re-share must not re-notify.
  if (audience === 'published' && wasPrivate) {
    after(() =>
      notifyFollowersOfNewChapter({
        authorUserId: userId,
        chapterPublicId: row.public_id as string,
        chapterTitle: (row.title as string) ?? '',
      }),
    );
  }

  revalidatePath(SURFACE);
  redirect(`${SURFACE}?audience=${audience}`);
}

// ---------------------------------------------------------------------------
// Owned-music TEASER (CP-2) — client-side render, server bookends the plan +
// the finalize write. See lib/creator-teaser.ts for the owned-music guarantee.
// ---------------------------------------------------------------------------

/**
 * Build the teaser render PLAN for a chapter (which photos, which owned track).
 * Returns the plan to the client — the encode itself runs in the browser. Never
 * redirects on the "can't build yet" case; it hands back `canRender:false` + a
 * reason so the client can show it inline.
 */
export async function prepareChapterTeaser(chapterId: string): Promise<TeaserPlan> {
  const { supabase, userId } = await requireUser();
  if (typeof chapterId !== 'string' || !chapterId) {
    return {
      canRender: false,
      reason: 'Missing chapter.',
      photos: [],
      musicUrl: null,
      beatGrid: null,
      musicLabel: null,
      targetSec: 0,
    };
  }

  const { data: row } = await supabase
    .from('creator_chapters')
    .select('substrate')
    .eq('chapter_id', chapterId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!row) {
    return {
      canRender: false,
      reason: 'Chapter not found.',
      photos: [],
      musicUrl: null,
      beatGrid: null,
      musicLabel: null,
      targetSec: 0,
    };
  }

  return buildChapterTeaserPlan(
    supabase,
    (row.substrate ?? null) as Record<string, unknown> | null,
  );
}

/**
 * Persist a rendered teaser: point the chapter's `teaser_r2_key` at the blob the
 * browser just PUT to R2 (via /api/creator/teaser-upload). Returns a presigned
 * GET so the client can preview/download the saved copy.
 */
export async function finalizeChapterTeaser(args: {
  chapterId: string;
  bucket: string;
  key: string;
}): Promise<{ downloadUrl: string | null }> {
  const { supabase, userId } = await requireUser();
  const { chapterId, bucket, key } = args;
  if (!chapterId || !bucket || !key) fail('Missing teaser upload result.');

  // SEC-1: `bucket` + `key` were trusted verbatim — ANY signed-in account (the
  // creator surface has no is_creator gate) could pass an arbitrary bucket/key
  // and get it signed. Worse, the ownership UPDATE below matches on
  // (chapter_id, user_id) but PostgREST returns NO error when it matches ZERO
  // rows, so the presign ran even for a chapter the caller does not own.
  //
  // Fix: derive the key exactly as /api/creator/teaser-upload mints it
  // (`creator/teasers/{chapterId}.{ext}`, media bucket) — taking only the file
  // extension from the client — and make the ownership write PROVE it matched.
  // chapterId is interpolated into an object key, so it must be a UUID — a
  // value with a `/` would escape the `creator/teasers/` prefix. (The UPDATE
  // below would also reject a non-uuid against the uuid column, but a key is
  // being built here, so guard it before that.)
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(chapterId)) {
    fail('Chapter not found.');
  }
  const ext = String(key).split('.').pop() ?? '';
  if (!/^[a-z0-9]{2,5}$/.test(ext)) fail('Missing teaser upload result.');
  const ref = `r2://${R2_BUCKETS.media}/creator/teasers/${chapterId}.${ext}`;

  const { data: updated, error } = await supabase
    .from('creator_chapters')
    .update({ teaser_r2_key: ref, updated_at: new Date().toISOString() })
    .eq('chapter_id', chapterId)
    .eq('user_id', userId)
    .select('chapter_id');
  if (error) fail(error.message);
  // Zero rows = not the caller's chapter (or no such chapter). Refuse BEFORE
  // presigning — this is the check the original `if (error)` never performed.
  if (!updated || updated.length === 0) fail('Chapter not found.');

  let downloadUrl: string | null = null;
  try {
    downloadUrl = await displayUrlForStoredAsset(ref);
  } catch {
    downloadUrl = null;
  }

  revalidatePath(SURFACE);
  return { downloadUrl };
}

export async function deleteChapter(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const chapterId = formData.get('chapter_id');
  if (typeof chapterId !== 'string' || !chapterId) fail('Missing chapter.');

  const { error } = await supabase
    .from('creator_chapters')
    .delete()
    .eq('chapter_id', chapterId)
    .eq('user_id', userId);
  // The home page remembers this for 60 s — forget it now (lib/home-shelf-clear.ts).
  clearHomeShelf('stories');
  if (formData.get('surface') === 'articles') {
    // Deleted from the article's own page: that page is gone, so the press goes to the feed.
    if (error) {
      console.error('[supabase-error] creator/actions.ts · from:creator_chapters.delete (article)', error);
      fail('That didn’t delete. Please try again.');
    }
    revalidateArticles();
    redirect('/articles');
  }
  if (error) fail(error.message);

  revalidatePath(SURFACE);
  redirect(`${SURFACE}?deleted=1`);
}
