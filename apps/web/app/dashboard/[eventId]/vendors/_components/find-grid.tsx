'use client';

/**
 * FindGrid — SUPPLIERS › FIND, the shop (owner 3 Dec 2026, "Approve it"; DECISION_LOG 2026-12-03 "OWNER APPROVED";
 * drawing `prototypes/suppliers_simplest_2026-12-02/` S1 · S2 · S3 · E2 · E3).
 *
 *   [🔍 Search suppliers or a name            ]
 *   [All categories ▾]          142 service cards · free on Jun 12      (▾ opens the 8 folders — S13 · S14)
 *   Still need [📷 Photo & Video 23] …   or, under a typed word, Category [🎨 Florist 11]   (S1 · S15)
 *   (with a category: Your florist inspiration · See all ›)
 *   ┌card┐ ┌card┐        the ONE service card face (`ServiceFace layout="mall"`) — never a card of Find's own
 *   ＋ Add to list / ✓ In your list
 *   ＋ Add "Rosas" yourself — a supplier you already know (the shipped walk)
 *
 * Every rule is `lib/find-grid.ts`; the read is `lib/find-grid.server.ts` (server-rendered — search and the category
 * are the address, `?q=` and `?c=`, so a search is a link you can come back to and no server action is added).
 * A press on a card opens THE shipped grown card (`detailsHref`, the shop page's `?service=` door).
 * ＋ Add to list is the shipped `saveVendorToPicks` (the card's own service, under the card's own category); it
 * answers at once — "In your list" and a toast with View list — with no reload.
 */
// S6 · the card opens on THIS event's list (`?event=` is checked by the shop page against the viewer's own events).
import { withQuery } from '@/lib/papic-home-href';
import { useEffect, useState, useTransition, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Check, MessageCircle, Plus, RotateCw, UserPlus } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { ServiceFace } from '@/app/_components/service-face';
import { SearchBox } from '@/app/_components/search-box';
import { ErrorState } from '@/app/_components/states/error-state';
import { PeekToast } from '@/app/_components/toast/peek-toast';
import { SetnayanGiftLine } from '@/app/_components/setnayan-gift-line';
import { saveVendorToPicks } from '@/app/(shell)/explore/actions';
import { mallPrice } from '@/lib/mall-card';
import { routes } from '@/lib/routes';
import { PRICE_ON_REQUEST } from '@/lib/bench-service-card';
import { ADD_OWN_EVENT, ADD_OWN_PARAM, ADD_OWN_VALUE, LIST_ADDED_EVENT, addToCategoryWords, addYourselfWords, findCountWords, findSearchPlaceholder, type FindGridItem, type FindGridRead, type FindScopeTile } from '@/lib/find-grid';
import { goToBuildTab } from '@/lib/budget-build';
import { SUPPLIERS_MODE_TAB } from '@/lib/suppliers-shell';
import { FIND_NOBODY_LISTED, FIND_NOBODY_LISTED_NEXT, findGridEmptyWords, findWordIsCategoryWords } from '@/lib/supplier-find-empty';
import { useClosedReason } from '@/app/dashboard/[eventId]/_components/closed-controls';
import { INLINE_MORE_NOT_YOUR_EVENT } from '@/lib/explore-info-copy';
import { CategoriesButton, FindChipRow, WordChips } from './find-categories';
import { FIND_CATEGORY_WORDS, allCategoriesOf, categoryTheWordIs, type FindCategoryModel } from '@/lib/find-categories';
import { AddYourOwnWalk, type AddOwnCategory, type AddOwnQuotedShop } from '../../_components/add-your-own-walk';

export function FindGrid({
  eventId,
  read,
  scope,
  categories = null,
  tile,
  query,
  inspiration = null,
  guests = null,
  addOwn,
}: {
  eventId: string;
  /** Null = the read failed: "Couldn't read suppliers", never an empty grid. */
  read: FindGridRead | null;
  scope: readonly FindScopeTile[];
  /** S1 · S13 · S14 · S15 — Still need chips, the 8 folders, the words a category answers to. Null = unread: the sheet says so. */
  categories?: FindCategoryModel | null;
  tile: string | null;
  query: string;
  /** S2 — the couple's inspiration for the category, on top (`FindInspirationStrip`, server-drawn). */
  inspiration?: ReactNode;
  /** The event's guest count — a per-guest card shows the total for it (`mallPrice`). */
  guests?: number | null;
  addOwn: { categories: readonly AddOwnCategory[]; quotedShops: readonly AddOwnQuotedShop[] };
}) {
  const router = useRouter();
  // Somebody who only looks at the suppliers reads why, once, and is offered no button that would be refused.
  const closed = useClosedReason('vendors');
  const pathname = usePathname();
  const params = useSearchParams();
  const [added, setAdded] = useState<ReadonlySet<string>>(() => new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'ok' | 'bad'; words: string; retry?: () => void } | null>(null);
  const [walk, setWalk] = useState(false);
  const [, startTransition] = useTransition();

  const keepWithout = (key: string) => {
    const sp = new URLSearchParams(params.toString());
    sp.delete(key);
    sp.delete('open');
    return sp.toString();
  };
  const pickCategory = (key: string | null) => {
    const sp = new URLSearchParams(params.toString());
    sp.delete('open');
    if (key == null) sp.delete('c');
    else sp.set('c', key);
    sp.set('tab', SUPPLIERS_MODE_TAB.find);
    router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
  };

  const add = (item: FindGridItem) => {
    setBusy(item.key);
    const fd = new FormData();
    fd.set('vendor_profile_id', item.profileId);
    fd.set('event_id', eventId);
    fd.set('tile', item.tile);
    if (item.serviceId) fd.set('service_id', item.serviceId);
    startTransition(async () => {
      try {
        const res = await saveVendorToPicks(fd);
        if (res.status === 'ok' || res.status === 'already_saved') {
          setAdded((s) => new Set(s).add(item.profileId));
          if (res.status === 'ok') window.dispatchEvent(new CustomEvent(LIST_ADDED_EVENT));
          setToast({ tone: 'ok', words: `${item.shop.name} added to ${item.tileLabel}` });
          // My list is drawn from the page's own read: `saveVendorToPicks` revalidates this page, so its answer carries
          // the new list — no second render here.
        } else if (res.status === 'not_your_event') {
          // The one refusal a couple can act on: never the catch-all, which reads as a database failure.
          setToast({ tone: 'bad', words: INLINE_MORE_NOT_YOUR_EVENT });
        } else if (res.status === 'error') {
          setToast({ tone: 'bad', words: `Couldn't add ${item.shop.name}. ${res.message}`, retry: () => add(item) });
        } else {
          setToast({ tone: 'bad', words: `Couldn't add ${item.shop.name}.`, retry: () => add(item) });
        }
      } catch {
        setToast({ tone: 'bad', words: `Couldn't add ${item.shop.name}.`, retry: () => add(item) });
      } finally {
        setBusy(null);
      }
    });
  };

  // My list's and Budget's "Add a supplier yourself" open the walk here — one walk, one place.
  const askedToAdd = params.get(ADD_OWN_PARAM) === ADD_OWN_VALUE;
  const mayAdd = read !== null && !closed;
  useEffect(() => {
    const onAsk = () => setWalk(true);
    window.addEventListener(ADD_OWN_EVENT, onAsk);
    return () => window.removeEventListener(ADD_OWN_EVENT, onAsk);
  }, []);
  useEffect(() => {
    if (!askedToAdd) return;
    setWalk(true);
    const url = new URL(window.location.href);
    url.searchParams.delete(ADD_OWN_PARAM);
    window.history.replaceState(window.history.state, '', url);
  }, [askedToAdd]);

  /** The typed word is a category ("cake"), and nobody is called that. */
  const wordCategory = tile == null && query.trim() && categories && read?.items.length === 0 ? categoryTheWordIs(allCategoriesOf(categories), query) : null;
  const walkTile = tile ?? wordCategory?.tile ?? null;
  const noneListed = read?.noneListed === true;
  const tileLabel = tile ? (scope.find((t) => t.tile === tile)?.label ?? null) : null;

  return (
    <div data-find-grid="" className="space-y-3">
      <SearchBox
        placeholder={findSearchPlaceholder(tileLabel)}
        defaultValue={query}
        keep={keepWithout('q')}
        data="find-grid"
        tour="suppliers-find"
      />
      <div className="flex items-center gap-3">
        <CategoriesButton model={categories} tileLabel={tileLabel} onPick={pickCategory} />
        {read && !noneListed && !wordCategory ? (
          <p className="ml-auto text-right text-sn-sm text-ink/70" data-find-count="">
            {findCountWords(read)}
          </p>
        ) : null}
      </div>

      {closed ? (
        <p role="status" className="text-sn-sm text-ink/70" data-closed-controls="">
          {closed}
        </p>
      ) : null}

      {/* S1 — up to 6 categories not booked yet; S15 — the categories a typed word found. Neither once one is chosen. */}
      {tile == null && !query.trim() && categories ? (
        <FindChipRow label={FIND_CATEGORY_WORDS.stillNeed} chips={categories.stillNeed} onPick={pickCategory} data="still-need" />
      ) : null}
      {tile == null && query.trim() ? <WordChips model={categories} query={query} onPick={pickCategory} /> : null}

      {tile && inspiration ? <div data-find-inspiration="">{inspiration}</div> : null}

      {read === null ? (
        <CouldntRead
          what="suppliers"
          // one-render: keep (retry) — Try again on a failed read re-asks the page; nothing was written.
          onRetry={() => router.refresh()}
        />
      ) : noneListed ? (
        <div className="space-y-3 py-6 text-center" data-find-nobody-listed="">
          <p className="text-sn-base text-ink/70">
            {FIND_NOBODY_LISTED}
            {closed ? null : ` ${FIND_NOBODY_LISTED_NEXT}`}
          </p>
          {closed ? null : (
            <ActionButton tone="brand" main icon={UserPlus} label={addYourselfWords('')} data-tour="suppliers-add-own" onClick={() => setWalk(true)} />
          )}
        </div>
      ) : read.items.length === 0 && wordCategory ? (
        <p className="py-6 text-center text-sn-base text-ink/70" data-find-word-is-category="">
          {findWordIsCategoryWords(wordCategory.label)}
        </p>
      ) : read.items.length === 0 ? (
        <p className="py-6 text-center text-sn-base text-ink/70" data-find-none="">
          {findGridEmptyWords(query)}
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3" data-find-cards="">
          {read.items.map((item) => {
            const inList = item.inList || added.has(item.profileId);
            const c = item.card;
            return (
              <li key={item.key} className="min-w-0" data-find-card={item.key}>
                <ServiceFace
                  layout="mall"
                  name={c.name || item.tileLabel}
                  coverUrl={c.coverUrl ?? c.photos?.[0] ?? null}
                  photos={c.photos ?? null}
                  path={item.tileLabel}
                  shop={{ name: item.shop.name, href: null, logoUrl: null, verified: item.shop.verified }}
                  city={item.shop.city}
                  rating={item.shop.rating != null ? { avg: item.shop.rating, count: item.shop.reviewCount } : null}
                  discount={c.discountBadge}
                  mallPrice={c.priceText ? mallPrice({ perGuest: c.perGuest ?? null, guests, price: c.priceText, priceNote: null }) : null}
                  price={c.priceText}
                  priceMissing={PRICE_ON_REQUEST}
                  includes={c.includesLine}
                  notIncluded={c.notIncluded}
                  gift={c.givesSetnayanGift ? <SetnayanGiftLine className="sc-gift" /> : null}
                  door={c.detailsHref ? { href: withQuery(c.detailsHref, `event=${encodeURIComponent(eventId)}`), label: `View ${c.name || item.shop.name}` } : undefined}
                  footer={
                    <div className="px-2 pb-2">
                      {inList ? (
                        <ActionButton
                          tone="neutral"
                          icon={Check}
                          label="In your list"
                          className="w-full"
                          data-find-in-list=""
                          onClick={() => goToBuildTab(SUPPLIERS_MODE_TAB.list)}
                        />
                      ) : item.saidNoThreadId ? (
                        <>
                          <p className="pb-1 text-center text-sn-sm text-ink/70" data-find-said-no="">
                            They said no to this event
                          </p>
                          <ActionButton tone="neutral" icon={MessageCircle} label="See the chat" className="w-full" href={routes.dashboard.messages.detail(eventId, item.saidNoThreadId)} />
                        </>
                      ) : closed ? null : (
                        <ActionButton
                          tone="neutral"
                          icon={Plus}
                          label="Add to list"
                          className="w-full"
                          busy={busy === item.key ? 'Adding…' : null}
                          disabled={busy != null}
                          data-find-add=""
                          onClick={() => add(item)}
                        />
                      )}
                    </div>
                  }
                />
              </li>
            );
          })}
        </ul>
      )}

      {/* S3 — the last row of every search: a supplier they already know, through the shipped walk. */}
      {mayAdd && !noneListed ? (
        <button
          type="button"
          className="sn-frame sn-row flex w-full items-center gap-3 px-4 py-3 text-left"
          data-tour="suppliers-add-own"
          data-find-add-yourself=""
          onClick={() => setWalk(true)}
        >
          <UserPlus className="h-5 w-5 shrink-0 text-ink/70" strokeWidth={1.75} aria-hidden />
          <span className="min-w-0">
            <span className="block text-sn-base font-semibold text-ink">{wordCategory ? addToCategoryWords(wordCategory.label) : addYourselfWords(query)}</span>
            <span className="block text-sn-sm text-ink/70">A supplier you already know</span>
          </span>
        </button>
      ) : null}

      {walk && mayAdd ? (
        <AddYourOwnWalk
          eventId={eventId}
          category={(addOwn.categories.find((c) => c.tile === walkTile) ?? addOwn.categories[0])?.category ?? 'misc'}
          tile={walkTile ?? addOwn.categories[0]?.tile ?? null}
          categoryLabel={(addOwn.categories.find((c) => c.tile === walkTile) ?? addOwn.categories[0])?.label ?? 'Supplier'}
          categoryGuessed={!walkTile}
          categories={addOwn.categories}
          initialName={wordCategory ? '' : query}
          quotedShops={addOwn.quotedShops}
          onClose={() => setWalk(false)}
          // one-render: keep (no-revalidate) — the add-your-own walk files the card in place (`ANSWER_IN_PLACE_FIELD`): `addManualSupplier` revalidates nothing.
          onRecorded={() => router.refresh()}
          onDone={(outcome) => {
            setWalk(false);
            setToast({ tone: outcome.whole ? 'ok' : 'bad', words: outcome.said });
          }}
        />
      ) : null}

      {toast ? (
        <PeekToast
          tone={toast.tone}
          data="find-grid"
          onGone={() => setToast(null)}
          onRetry={toast.retry}
          action={toast.tone === 'ok' ? { label: 'View list', onPress: () => goToBuildTab(SUPPLIERS_MODE_TAB.list) } : undefined}
        >
          {toast.words}
        </PeekToast>
      ) : null}
    </div>
  );
}

/** E3 — a failed read never looks empty: the fact, that nothing changed, and Try again (the shipped `ErrorState`). */
export function CouldntRead({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div data-couldnt-read={what}>
      <ErrorState
        title={`Couldn't read ${what}`}
        broke="The list did not load."
        survived="Nothing was changed."
        todo="Check your connection, then try again."
        actions={<ActionButton tone="brand" icon={RotateCw} label="Try again" onClick={onRetry} />}
      />
    </div>
  );
}
