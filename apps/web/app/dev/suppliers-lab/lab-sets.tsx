'use client';

/**
 * The lab's Sets ▾ (drawing S11 · S12): the REAL `SetsControl` over the build
 * fixtures, its three writes answered here — the lab has no session and no
 * database. The view is computed by the same pure functions the page calls
 * (`lib/suppliers-build.ts`), and a save goes through the same `planSaveAs`
 * the server action decides with, so twin detection behaves as it will live.
 *
 *   &build=garden   …"Garden build" open (the ★ match it)
 *   &build=none     …a new event: no ★, no saved sets
 *   &build=unread   …the saved sets could not be read
 */
import { useMemo, useRef, useState } from 'react';
import { SetsControl, SetWritesStandInCtx, type SetWrites } from '@/app/dashboard/[eventId]/vendors/_components/sets-sheet';
import { displayBuildTitle, planSaveAs, sortSavedBuilds } from '@/lib/named-builds';
import { buildLinesOf, buildViewOf } from '@/lib/suppliers-build';
import { teamMoney } from '@/lib/your-team';
import {
  LAB_BUILD_BLOCKED,
  LAB_BUILD_BUDGET_PHP,
  LAB_BUILD_DATE_FIT,
  LAB_BUILD_DAY,
  LAB_BUILD_INCLUSIONS,
  LAB_BUILD_PRICES,
  LAB_BUILD_TILES,
  LAB_SAVED_BUILDS,
  type LabSavedBuild,
} from './build-fixtures';

const ok = async () => ({ ok: true as const });
const row = (b: LabSavedBuild) => ({ build_id: b.id, label: null, title: b.title, created_at: String(b.created).padStart(6, '0'), picks: b.picks });

export function LabSets({ eventId, start }: { eventId: string; start: string | null }) {
  const [builds, setBuilds] = useState<LabSavedBuild[]>(start === 'none' ? [] : LAB_SAVED_BUILDS);
  // tile → the supplier starred there.
  const [picks, setPicks] = useState<Record<string, string>>(start === 'garden' ? { catering: 'v-luntian' } : {});
  const tiles = useMemo(() => LAB_BUILD_TILES.map((t) => ({ ...t, vendors: start === 'none' ? [] : t.vendors })), [start]);

  const view = useMemo(() => {
    const lines = buildLinesOf({
      tiles,
      priceOf: (id) => LAB_BUILD_PRICES[id] ?? null,
      inclusionsOf: (id) => LAB_BUILD_INCLUSIONS[id] ?? [],
      inBuild: new Set(Object.values(picks)),
      blocked: LAB_BUILD_BLOCKED,
    });
    const booked = lines.flatMap((l) => (l.booked && !l.booked.includedWith ? [l.booked] : []));
    const money = teamMoney({
      lockedCentavos: booked.reduce((sum, s) => sum + (s.pricePhp ?? 0), 0) * 100,
      lockedUnpricedCount: booked.filter((s) => s.pricePhp == null).length,
      candidateCostsPhp: lines.flatMap((l) => (l.pick && !l.booked && !l.pick.includedWith ? [l.pick.pricePhp] : [])),
      budgetPhp: LAB_BUILD_BUDGET_PHP,
    });
    const ordered = sortSavedBuilds(builds.map(row));
    return buildViewOf({
      lines,
      money,
      dateFit: LAB_BUILD_DATE_FIT,
      dateLabel: LAB_BUILD_DAY,
      saved: ordered.map((b, i) => ({ id: b.build_id, name: displayBuildTitle(b, i), title: b.title, budgetPhp: LAB_BUILD_BUDGET_PHP, picks: b.picks })),
      buildsMeasured: start !== 'unread',
      freeByBuildId: {},
    });
  }, [builds, picks, tiles, start]);

  // The saved sets as they are NOW — an Undo runs a write captured a render ago.
  const buildsNow = useRef(builds);
  buildsNow.current = builds;
  const writes = useMemo<SetWrites>(() => {
    const tileOf = (vendorId: string) => LAB_BUILD_TILES.find((t) => t.vendors.some((x) => x.vendorId === vendorId))?.tile ?? null;
    return {
      save: async ({ rawName, overwriteBuildId, snapshot }) => {
        const plan = planSaveAs({ rawName, overwriteBuildId: overwriteBuildId ?? null, existing: buildsNow.current.map(row), picks: snapshot.picks });
        if (plan.mode === 'twin') return { ok: false, error: `Already saved — exactly “${plan.twinTitle}”` };
        if (plan.mode === 'unchanged') return { ok: false, error: 'Nothing changed' };
        if (plan.mode === 'overwrite') {
          setBuilds((now) => now.map((b) => (b.id === plan.buildId ? { ...b, title: plan.title, picks: snapshot.picks } : b)));
        } else {
          setBuilds((now) => [
            ...now,
            { id: `b-${now.length + 1}-${snapshot.picks.length}`, title: plan.title, budgetPhp: snapshot.budgetPhp, created: Date.now(), picks: snapshot.picks },
          ]);
        }
        return ok();
      },
      remove: async ({ buildId }) => {
        setBuilds((now) => now.filter((b) => b.id !== buildId));
        return ok();
      },
      use: async ({ picks: next }) => {
        setPicks(Object.fromEntries(next.flatMap((x) => (tileOf(x.vendorId) ? [[tileOf(x.vendorId)!, x.vendorId] as const] : []))));
        return ok();
      },
    };
  }, []);

  return (
    <SetWritesStandInCtx.Provider value={writes}>
      <SetsControl eventId={eventId} view={view} budgetPhp={LAB_BUILD_BUDGET_PHP} dateLine="Dec 12 · Quezon City" />
    </SetWritesStandInCtx.Provider>
  );
}
