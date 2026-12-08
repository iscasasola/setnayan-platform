'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { claimCommandKey } from '@/lib/command-key-claim';
import {
  UGAT_TYPES,
  UGAT_TYPE_BY_ID,
  UGAT_TYPE_VOCAB,
  UGAT_ICON_PATHS,
  UGAT_FINDINGS,
  UGAT_FINDINGS_BY_ID,
  UGAT_JOINTS,
  UGAT_FINDING_STALE_AFTER_DAYS,
  platformEdges,
  findingsForType,
  findingForEdge,
  openUgatFindings,
  findingAgeDays,
  isFindingStale,
  jointsForEdge,
  type UgatTypeMeta,
  type UgatFinding,
  type UgatJoint,
  type UgatEntityType,
} from '@/lib/ugat/graph';
import type {
  UgatCounts,
  UgatSavedSearch,
  UgatTableKey,
  UgatTablePage,
  UgatSearchGroup,
} from '@/lib/ugat/data';
// VALUE import (the block above is type-only, and types are erased). It must come
// from data-pure: `@/lib/ugat/data` is `server-only`, and pulling a value from it
// into a 'use client' file fails the production build.
import { UGAT_TABLE_KEYS } from '@/lib/ugat/data-pure';
import {
  fetchUgatTable,
  fetchUgatSearch,
  fetchUgatSavedSearch,
  fetchUgatCounts,
} from '../actions';
import './ugat-console.css';
import type { JointVerdict } from '@/lib/interconnect/verdicts';
import { formatCount } from '@/lib/format-number';
import { onPressKeys } from '@/lib/press-keys';

/* ── inline icon helper (SVG innerHTML, no network — same set as the map) ── */
function Ico({ name, cls }: { name: string; cls?: string }) {
  return (
    <svg
      className={`ug-ico${cls ? ' ' + cls : ''}`}
      viewBox="0 0 24 24"
      aria-hidden
      dangerouslySetInnerHTML={{ __html: UGAT_ICON_PATHS[name] ?? UGAT_ICON_PATHS.tag ?? '' }}
    />
  );
}

type Control = 'map' | 'tables';
type Resolution = 'entities' | 'joints' | 'fields';

/** Nodes carry their live count once merged with UgatCounts. */
type LiveNode = UgatTypeMeta & { count: number | null; countLabel: string };

/**
 * Tab labels, keyed by table. A `Record<UgatTableKey, …>` on purpose: TypeScript
 * REFUSES TO COMPILE if a key is missing, so a new Ugat table cannot render a
 * nameless tab — or, as happened with Samahan, render a tab the server then
 * rejects. The tab ORDER comes from UGAT_TABLE_KEYS, the single source.
 */
const TABLE_LABELS: Record<UgatTableKey, { label: string; type: UgatEntityType }> = {
  users: { label: 'Users', type: 'user' },
  events: { label: 'Events', type: 'event' },
  guests: { label: 'Guests', type: 'guest' },
  vendors: { label: 'Suppliers', type: 'vendor' },
  services: { label: 'Service cards', type: 'service' },
  orders: { label: 'Orders', type: 'order' },
  threads: { label: 'Threads', type: 'thread' },
  billing: { label: 'Billing', type: 'billing' },
  communities: { label: 'Groups', type: 'community' },
};

const TABLE_META: Array<{ key: UgatTableKey; label: string; type: UgatEntityType }> =
  UGAT_TABLE_KEYS.map((key) => ({ key, ...TABLE_LABELS[key] }));

const TYPE_TO_TABLE: Partial<Record<UgatEntityType, UgatTableKey>> = {
  user: 'users',
  event: 'events',
  guest: 'guests',
  vendor: 'vendors',
  service: 'services',
  order: 'orders',
  thread: 'threads',
  billing: 'billing',
  community: 'communities',
};

/** A8·H-3: an unread count (null) draws "—", never 0. */
function fmtCount(n: number | null): string {
  return n == null ? '—' : n.toLocaleString('en-PH');
}

function relTime(ms: number): string {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  return `${m}m ago`;
}

/* ── finding roll-ups (the registry is static, so these are module constants) ──
   The overlay counts what still NEEDS ATTENTION, never the registry length.
   Until 2026-07-30 the badge read UGAT_FINDINGS.length and showed "9" while six
   were already fixed — the surface whose whole job is truth was crying wolf. */
const OPEN_FINDINGS = openUgatFindings();
const OPEN_FINDING_COUNT = OPEN_FINDINGS.length;
const FIXED_FINDING_COUNT = UGAT_FINDINGS.length - OPEN_FINDING_COUNT;
const LAST_VERIFIED_AT = UGAT_FINDINGS.reduce(
  (max, f) => (f.verifiedAt > max ? f.verifiedAt : max),
  '',
);

/* ═════════════════════════════════════════════════════════════════════════
   THE CONSOLE
   ═════════════════════════════════════════════════════════════════════════ */
/**
 * How often an open tab re-reads the counts.
 *
 * Deliberately SLOWER than the 60s `unstable_cache` window behind
 * `getUgatCounts`, so a poll usually lands on a freshly-revalidated entry
 * instead of racing one. Polling faster would not produce fresher numbers — it
 * would just re-serve the same cached value more often.
 */
const COUNT_POLL_MS = 75_000;

export function UgatConsole({
  counts: initialCounts,
  savedSearches,
  probeVerdicts,
  nowMs,
}: {
  counts: UgatCounts;
  savedSearches: UgatSavedSearch[];
  /**
   * Live verdict per MAPPED joint, keyed by joint id (`J7`).
   *
   * A joint that is ABSENT from this map has never been probed, and must render
   * unlit — not green. Far fewer probes exist than joints, so absence is the
   * overwhelmingly common case and painting it as health would turn silence
   * into a claim. Only a joint whose verdict SAYS `ok` gets lit.
   */
  probeVerdicts: Record<string, JointVerdict>;
  /**
   * Server-computed clock for finding staleness. Injected rather than read from
   * Date.now() in here: this is a client component, and a locally-read clock
   * renders a different staleness string on the server than on the client,
   * which React reports as a hydration mismatch.
   */
  nowMs: number;
}) {
  /**
   * Live counts. Seeded from the server render, then refreshed while the tab is
   * actually being looked at.
   *
   * The status line has always read "Counts are live (updated …)" while the
   * numbers were frozen at page load — a tab left open overnight showed a
   * stale figure under a label promising the opposite. This makes the existing
   * claim true.
   */
  const [counts, setCounts] = useState<UgatCounts>(initialCounts);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    const refresh = async () => {
      // Never poll a backgrounded tab: an admin with the map parked in a
      // background tab for a working day would otherwise generate a request
      // every 75s forever, for numbers nobody is reading.
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await fetchUgatCounts();
        if (!cancelled) setCounts(next);
      } catch {
        // A failed refresh keeps the last good numbers. The status line's
        // relative timestamp then ages visibly, which is the honest signal —
        // better than a spinner or a silently-frozen figure.
      }
    };

    const start = () => {
      if (timer) return;
      timer = setInterval(refresh, COUNT_POLL_MS);
    };
    const stop = () => {
      if (!timer) return;
      clearInterval(timer);
      timer = null;
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refresh(); // catch up immediately on return, then resume ticking
        start();
      } else {
        stop();
      }
    };

    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const [control, setControl] = useState<Control>('map');
  const [resolution, setResolution] = useState<Resolution>('entities');
  const [health, setHealth] = useState(false);
  const [openNode, setOpenNode] = useState<string | null>(null);
  const [openEdge, setOpenEdge] = useState<[string, string] | null>(null);
  const [openFinding, setOpenFinding] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);

  // cross-control table switching: the TablesView registers its setter here so
  // the omnibox + node cards can jump to a specific table when they switch to
  // the Tables control. `pendingTable` carries the target across the mount.
  const tableSetterRef = useRef<((t: UgatTableKey) => void) | null>(null);
  const [pendingTable, setPendingTable] = useState<UgatTableKey>('users');
  const goToTable = useCallback((t: UgatTableKey) => {
    setPendingTable(t);
    setControl('tables');
    // if the TablesView is already mounted, switch it immediately
    tableSetterRef.current?.(t);
  }, []);

  // merge live counts into the static type nodes
  const nodes: LiveNode[] = useMemo(() => {
    return UGAT_TYPES.map((t) => {
      const count = counts[t.countKey] ?? null;
      let countLabel = fmtCount(count);
      if (t.type === 'taxonomy') {
        countLabel = fmtCount(counts.detail.taxonomyLeaves);
      }
      return { ...t, count, countLabel };
    });
  }, [counts]);

  const nodeById = useMemo(() => {
    const m: Record<string, LiveNode> = {};
    for (const n of nodes) m[n.id] = n;
    return m;
  }, [nodes]);

  const edges = useMemo(() => platformEdges(), []);

  const findingCount = OPEN_FINDING_COUNT;

  const closePanels = useCallback(() => {
    setOpenNode(null);
    setOpenEdge(null);
    setOpenFinding(null);
  }, []);

  // Esc closes the panel
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePanels();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closePanels]);

  const openTypeNode = useCallback((id: string) => {
    setOpenEdge(null);
    setOpenFinding(null);
    setOpenNode(id);
    setHighlight(id);
  }, []);

  const panelOpen = openNode || openEdge || openFinding;

  return (
    <div className="ug-root">
      {/* ── header ── */}
      <div className="ug-topbar">
        <div className="ug-brand">
          <div className="ug-brand-t">
            <span className="ug-brand-dot" />
            Entity map
          </div>
          <div className="ug-brand-s">
            The live entity map — it shows what connects, and documents each binding.
          </div>
        </div>

        <div className="ug-toggle" role="group" aria-label="View">
          <button
            type="button"
            className={control === 'map' ? 'on' : ''}
            onClick={() => setControl('map')}
          >
            <Ico name="link" />
            Map
          </button>
          <button
            type="button"
            className={control === 'tables' ? 'on' : ''}
            onClick={() => setControl('tables')}
          >
            <Ico name="layers" />
            Tables
          </button>
        </div>

        <button
          type="button"
          className={`ug-healthbtn${health ? ' on' : ''}`}
          onClick={() => setHealth((h) => !h)}
          title={`Audit overlay — ${formatCount(OPEN_FINDING_COUNT)} open · ${formatCount(FIXED_FINDING_COUNT)} fixed · last re-verified ${LAST_VERIFIED_AT}`}
        >
          <span className="ug-hb-dot" />
          Health
          <span className="ug-hb-ct">{formatCount(findingCount)}</span>
        </button>

        <div className="ug-restoggle" role="group" aria-label="Resolution">
          {(['entities', 'joints', 'fields'] as Resolution[]).map((r) => (
            <button
              key={r}
              type="button"
              className={resolution === r ? 'on' : ''}
              onClick={() => setResolution(r)}
            >
              {r.charAt(0).toUpperCase() + r.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* ── omnibox ── */}
      <Omnibox savedSearches={savedSearches} onRunSaved={(table) => goToTable(table)} />

      {/* ── scope note ── */}
      <div className="ug-scopebar">
        <span className="ug-scope-lab">Scope</span>
        <span className="ug-schip on">
          <Ico name="link" />
          Platform <span className="ug-sub">type-level</span>
        </span>
        <span className="ug-scope-note">
          <Ico name="info" />
          Platform type-level only; per-event &amp; per-supplier row scopes are still to come. Counts
          are live (updated {relTime(counts.computedAt)}); joint cards are static schema
          documentation.{' '}
          <strong>
            {Object.keys(probeVerdicts).length} of {formatCount(UGAT_JOINTS.length)} joints are watched by a live
            probe
          </strong>{' '}
          — every other edge is <em>not checked</em>, not healthy. Green here is earned.
        </span>
      </div>

      {/* ── legend ── */}
      <div className="ug-legend">
        <span className="ug-li">
          <span className="ug-sw" style={{ background: 'var(--ug-edge-core)' }} /> connection —{' '}
          <strong>not checked</strong>
        </span>
        <span className="ug-li">
          <span className="ug-sw" style={{ background: 'var(--ug-ok)' }} /> checked, carrying
          traffic
        </span>
        <span className="ug-li">
          <span className="ug-sw" style={{ background: 'var(--ug-report)' }} /> broken
        </span>
        <span className="ug-li">
          <span className="ug-sw" style={{ background: 'var(--ug-wait)' }} /> drift risk
        </span>
        <span className="ug-li">
          <span className="ug-sw" style={{ background: 'var(--ug-gold)' }} /> a joint (the edge is a
          table too)
        </span>
      </div>

      {/* ── stage ── */}
      {control === 'map' ? (
        <MapCanvas
          nodes={nodes}
          nodeById={nodeById}
          edges={edges}
          probeVerdicts={probeVerdicts}
          resolution={resolution}
          health={health}
          highlight={highlight}
          nowMs={nowMs}
          onNodeClick={openTypeNode}
          onEdgeClick={(a, b) => {
            setOpenNode(null);
            setOpenFinding(null);
            setOpenEdge([a, b]);
          }}
          onFindingClick={(id) => {
            setOpenNode(null);
            setOpenEdge(null);
            setOpenFinding(id);
          }}
        />
      ) : (
        <TablesView
          registerSetTable={(fn) => {
            tableSetterRef.current = fn;
          }}
          onRowOpen={(typeNodeId) => {
            /* a row opens the type node card (record cards are slice-2 detail) */
            setControl('map');
            openTypeNode(typeNodeId);
          }}
          initialTable={pendingTable}
        />
      )}

      {/* ── side panel (card) ── */}
      <div
        className={`ug-scrim sn-popup-dark${panelOpen ? ' on' : ''}`}
        onClick={closePanels}
        aria-hidden
      />
      <aside className={`ug-card${panelOpen ? ' on' : ''}`} aria-hidden={!panelOpen}>
        {openNode && nodeById[openNode] && (
          <NodeCard
            node={nodeById[openNode]}
            counts={counts}
            nodeById={nodeById}
            onClose={closePanels}
            onOpenNode={openTypeNode}
            onOpenTable={(t) => {
              goToTable(t);
              closePanels();
            }}
            onOpenEdge={(a, b) => setOpenEdge([a, b])}
            onOpenFinding={(id) => {
              setHealth(true);
              setOpenFinding(id);
              setOpenNode(null);
            }}
          />
        )}
        {openEdge && (
          <EdgeCard
            a={openEdge[0]}
            b={openEdge[1]}
            nodeById={nodeById}
            onClose={closePanels}
            onOpenFinding={(id) => {
              setHealth(true);
              setOpenFinding(id);
              setOpenEdge(null);
            }}
          />
        )}
        {openFinding && UGAT_FINDINGS_BY_ID[openFinding] && (
          <FindingCard
            finding={UGAT_FINDINGS_BY_ID[openFinding]}
            onClose={closePanels}
            nowMs={nowMs}
          />
        )}
      </aside>
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   MAP CANVAS — inline SVG, pan/zoom, node + edge rendering. Vanilla math port.
   ═════════════════════════════════════════════════════════════════════════ */
/**
 * A joint's live verdict as a CSS severity class, or null when the joint has
 * never been probed.
 *
 * `lying` is red and outranks everything: it means service_role can see rows
 * this surface's own reader cannot — data withheld from someone entitled to it,
 * which renders in the product as a calm empty state. `denied` and `error` are
 * amber (a reader who should be in was refused / the probe itself broke). `ok`
 * returns 'lit' — the only case that adds colour for GOOD news, and the reason
 * an unprobed edge can stay plain without lying: on this map green is EARNED,
 * never assumed.
 *
 * `empty` deliberately returns null. "Permitted, and there is genuinely nothing
 * to show" is the normal state of a pre-launch database and says nothing about
 * whether the joint works.
 */
function verdictClass(v: JointVerdict | undefined): string | null {
  if (!v) return null;
  switch (v.verdict) {
    case 'lying':
      return 'red';
    case 'denied':
    case 'error':
      return 'amber';
    case 'ok':
      return 'lit';
    default:
      return null;
  }
}

function MapCanvas({
  nodes,
  nodeById,
  edges,
  probeVerdicts,
  resolution,
  health,
  highlight,
  nowMs,
  onNodeClick,
  onEdgeClick,
  onFindingClick,
}: {
  nodes: LiveNode[];
  nodeById: Record<string, LiveNode>;
  edges: ReturnType<typeof platformEdges>;
  /** Live verdict per mapped joint id; absent = never probed (renders unlit). */
  probeVerdicts: Record<string, JointVerdict>;
  resolution: Resolution;
  health: boolean;
  highlight: string | null;
  /** Server clock — see the note on UgatConsole's own nowMs prop. */
  nowMs: number;
  onNodeClick: (id: string) => void;
  onEdgeClick: (a: string, b: string) => void;
  onFindingClick: (id: string) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 40, y: 40, k: 0.92 });
  const panning = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);

  // Open findings nobody has re-checked inside the staleness window.
  const staleOpenCount = useMemo(
    () => OPEN_FINDINGS.filter((f) => isFindingStale(f, nowMs)).length,
    [nowMs],
  );

  // fit-to-view on mount
  const fit = useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const xs = nodes.map((n) => n.x);
    const ys = nodes.map((n) => n.y);
    const minX = Math.min(...xs) - 150;
    const maxX = Math.max(...xs) + 150;
    const minY = Math.min(...ys) - 100;
    const maxY = Math.max(...ys) + 100;
    const bw = maxX - minX;
    const bh = maxY - minY;
    const rect = wrap.getBoundingClientRect();
    const k = Math.min(rect.width / bw, rect.height / bh, 1.15);
    setView({
      x: (rect.width - bw * k) / 2 - minX * k,
      y: (rect.height - bh * k) / 2 - minY * k,
      k,
    });
  }, [nodes]);

  useEffect(() => {
    fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const wrap = wrapRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setView((v) => {
      const nk = Math.max(0.4, Math.min(2.4, v.k * factor));
      return {
        x: mx - (mx - v.x) * (nk / v.k),
        y: my - (my - v.y) * (nk / v.k),
        k: nk,
      };
    });
  }, []);

  const onMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.ug-node')) return;
    panning.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
    wrapRef.current?.classList.add('grabbing');
  };
  useEffect(() => {
    const move = (e: MouseEvent) => {
      if (!panning.current) return;
      setView((v) => ({
        ...v,
        x: panning.current!.vx + (e.clientX - panning.current!.x),
        y: panning.current!.vy + (e.clientY - panning.current!.y),
      }));
    };
    const up = () => {
      panning.current = null;
      wrapRef.current?.classList.remove('grabbing');
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    return () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
  }, []);

  const zoomBy = (f: number) => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const mx = rect.width / 2;
    const my = rect.height / 2;
    setView((v) => {
      const nk = Math.max(0.4, Math.min(2.4, v.k * f));
      return {
        x: mx - (mx - v.x) * (nk / v.k),
        y: my - (my - v.y) * (nk / v.k),
        k: nk,
      };
    });
  };

  const showJoints = resolution !== 'entities';
  const lodDetail = view.k > 0.85;

  const nodeWidth = (n: LiveNode) =>
    Math.max(112, Math.min(230, n.name.length * 7 + 78));

  return (
    <div className="ug-stage">
      <div
        ref={wrapRef}
        className="ug-mapwrap"
        onWheel={onWheel}
        onMouseDown={onMouseDown}
      >
        <svg className="ug-mapsvg">
          <defs>
            <filter id="ugNodeShadow" x="-40%" y="-40%" width="180%" height="200%">
              <feDropShadow dx="0" dy="2" stdDeviation="3.2" floodColor="#000" floodOpacity="0.42" />
            </filter>
          </defs>
          <g
            transform={`translate(${view.x},${view.y}) scale(${view.k})`}
            className={lodDetail ? 'ug-lod-detail' : ''}
          >
            {/* edges */}
            {edges.map((e, i) => {
              const a = nodeById[e.from];
              const b = nodeById[e.to];
              if (!a || !b) return null;
              const ax = a.x;
              const ay = a.y;
              const bx = b.x;
              const by = b.y;
              const mx = (ax + bx) / 2;
              const my = (ay + by) / 2;
              const dx = bx - ax;
              const dy = by - ay;
              const cx = mx - dy * 0.08;
              const cy = my + dx * 0.08;
              const c1x = ax + dx / 3 - dy * 0.08;
              const c1y = ay + dy / 3 + dx * 0.08;
              const c2x = ax + (2 * dx) / 3 - dy * 0.08;
              const c2y = ay + (2 * dy) / 3 + dx * 0.08;
              const d = `M${ax} ${ay} C${c1x} ${c1y} ${c2x} ${c2y} ${bx} ${by}`;
              const joints = jointsForEdge(e.from, e.to);
              const primary = joints[0];
              const finding =
                health && (findingForEdge(e.from, e.to) ??
                  (primary?.healthId ? UGAT_FINDINGS_BY_ID[primary.healthId] : undefined));
              // LIVE telemetry, distinct from the frozen 2026-07-05 registry
              // above. Any joint on this edge that a probe watches contributes
              // its current verdict; the WORST wins, because an edge carrying
              // one broken joint is not healthy on the strength of its others.
              const liveClass = joints.reduce<string | null>((worst, j) => {
                const c = verdictClass(probeVerdicts[j.id]);
                if (c === 'red' || worst === 'red') return 'red';
                if (c === 'amber' || worst === 'amber') return 'amber';
                return c ?? worst;
              }, null);
              // A frozen RED finding still outranks a live green — the audit
              // found something the probes do not yet look for.
              const edgeState = finding ? finding.sev : liveClass;
              const jointName = primary?.joint ?? (primary ? '(direct FK)' : null);
              const short =
                jointName && jointName.length > 18
                  ? jointName.slice(0, 17) + '…'
                  : jointName;
              const chW = short ? Math.max(58, short.length * 5.4 + 30) : 0;
              return (
                <g className="ug-edge-group" key={i}>
                  <path className="ug-edge-glow" d={d} />
                  <path
                    className={`ug-edge ug-clickable${edgeState ? ' ug-h-' + edgeState : ''}`}
                    d={d}
                    role="button"
                    data-press-none=""
                    tabIndex={0}
                    aria-label={`The link from ${e.from} to ${e.to}`}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      onEdgeClick(e.from, e.to);
                    }}
                    onKeyDown={onPressKeys(() => onEdgeClick(e.from, e.to))}
                  />
                  {/* joint chip at midpoint when at joints/fields resolution */}
                  {showJoints && primary && short && (
                    <g
                      className={`ug-jointmark${joints.length > 1 ? ' multi' : ''}${
                        primary.healthId
                          ? ' ug-h-' + (UGAT_FINDINGS_BY_ID[primary.healthId]?.sev ?? '')
                          : verdictClass(probeVerdicts[primary.id])
                            ? ' ug-h-' + verdictClass(probeVerdicts[primary.id])
                            : ''
                      }`}
                      transform={`translate(${cx - chW / 2},${cy - 9})`}
                      role="button"
                      data-press-none=""
                      tabIndex={0}
                      aria-label={`The joint ${jointName} (${e.from} to ${e.to})`}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onEdgeClick(e.from, e.to);
                      }}
                      onKeyDown={onPressKeys(() => onEdgeClick(e.from, e.to))}
                    >
                      <rect x={0} y={0} width={chW} height={18} rx={6} />
                      <svg
                        viewBox="0 0 24 24"
                        x={5}
                        y={3}
                        width={12}
                        height={12}
                        className="ug-jm-ic"
                        dangerouslySetInnerHTML={{
                          __html: (joints.length > 1 ? UGAT_ICON_PATHS.layers : UGAT_ICON_PATHS.link) ?? '',
                        }}
                      />
                      <text x={20} y={9} dominantBaseline="central">
                        {(joints.length > 1 ? `(${joints.length}) ` : '') + short}
                      </text>
                    </g>
                  )}
                  {/* verb label — LOD-gated + hover */}
                  <text className="ug-edge-lab" x={cx} y={cy - 6} textAnchor="middle">
                    {e.verb}
                  </text>
                  {/* health marker (only when no joint chip sits at the midpoint) */}
                  {finding && !(showJoints && primary) && (
                    <g
                      className={`ug-hmark ${finding.sev}`}
                      transform={`translate(${cx},${cy})`}
                      role="button"
                      data-press-none=""
                      tabIndex={0}
                      aria-label={`${finding.sev === 'red' ? 'Red' : 'Amber'} finding on the link from ${e.from} to ${e.to}`}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onFindingClick(finding.id);
                      }}
                      onKeyDown={onPressKeys(() => onFindingClick(finding.id))}
                    >
                      <circle r={8} />
                      <text>{finding.sev === 'red' ? '!' : '~'}</text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* nodes */}
            {nodes.map((n) => {
              const vocab = UGAT_TYPE_VOCAB[n.type];
              const w = nodeWidth(n);
              const h = 40;
              // OPEN findings only. findingsForType() returns fixed history too,
              // and painting that on the canvas is what made six closed findings
              // keep showing red markers for 25 days.
              const nodeFindings = health
                ? findingsForType(n.type).filter((f) => f.status !== 'fixed')
                : [];
              const worst = nodeFindings.some((f) => f.sev === 'red')
                ? 'red'
                : nodeFindings.some((f) => f.sev === 'amber')
                  ? 'amber'
                  : null;
              return (
                /* The node and its finding mark are SIBLINGS: two presses, never a button inside a button. */
                <g key={n.id}>
                <g
                  className={`ug-node${highlight === n.id ? ' sel' : ''}${
                    worst ? ' ug-h-' + worst : ''
                  }`}
                  transform={`translate(${n.x - w / 2},${n.y - h / 2})`}
                  data-press-none=""
                  role="button"
                  tabIndex={0}
                  aria-label={`${n.name}, ${n.countLabel}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onNodeClick(n.id);
                  }}
                  onKeyDown={onPressKeys(() => onNodeClick(n.id))}
                >
                  <rect
                    className="ug-chip-bg"
                    x={0}
                    y={0}
                    width={w}
                    height={h}
                    rx={12}
                    style={{ stroke: vocab.color }}
                    filter="url(#ugNodeShadow)"
                  />
                  <rect
                    x={10}
                    y={h / 2 - 11}
                    width={22}
                    height={22}
                    rx={6}
                    fill={vocab.colorBg}
                  />
                  <svg
                    viewBox="0 0 24 24"
                    x={14}
                    y={h / 2 - 7}
                    width={14}
                    height={14}
                    style={{ stroke: vocab.color, fill: 'none', strokeWidth: 1.75 }}
                    dangerouslySetInnerHTML={{ __html: UGAT_ICON_PATHS[n.icon] ?? '' }}
                  />
                  <text className="ug-chip-lab" x={40} y={h / 2 - 4} dominantBaseline="middle">
                    {n.name}
                  </text>
                  <text className="ug-chip-ct" x={40} y={h / 2 + 9} dominantBaseline="middle">
                    {n.countLabel}
                  </text>
                </g>
                  {/* health badge: drawn over the node's top-right corner, beside it in the tree */}
                  {worst && (
                    <g
                      className={`ug-hmark ${worst}`}
                      transform={`translate(${n.x - w / 2 + w - 6},${n.y - h / 2 + 6})`}
                      role="button"
                      data-press-none=""
                      tabIndex={0}
                      aria-label={`${worst === 'red' ? 'Red' : 'Amber'} finding on ${n.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        const f0 = nodeFindings[0];
                        if (f0) onFindingClick(f0.id);
                      }}
                      onKeyDown={onPressKeys(() => {
                        const f0 = nodeFindings[0];
                        if (f0) onFindingClick(f0.id);
                      })}
                    >
                      <circle r={8} />
                      <text>{worst === 'red' ? '!' : '~'}</text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        <div className="ug-maphint">
          <Ico name="link" />
          Drag to pan · scroll or ± to zoom · click a node
        </div>
        <div className="ug-mapctl">
          <button type="button" onClick={() => zoomBy(1.2)} aria-label="Zoom in">
            +
          </button>
          <button type="button" onClick={() => zoomBy(0.83)} aria-label="Zoom out">
            −
          </button>
          <button type="button" onClick={fit} aria-label="Fit to view">
            ⤢
          </button>
        </div>
        {health && (
          <div className="ug-healthnote">
            <Ico name="alert" />
            Health overlay — re-verified {LAST_VERIFIED_AT} · {formatCount(OPEN_FINDING_COUNT)} open ·{' '}
            {formatCount(FIXED_FINDING_COUNT)} fixed (kept as history).
            {staleOpenCount > 0 && (
              <span className="ug-stale">
                {formatCount(staleOpenCount)} unchecked &gt; {UGAT_FINDING_STALE_AFTER_DAYS}d — re-verify
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   NODE CARD — identity · status · connections rail (live counts + links)
   ═════════════════════════════════════════════════════════════════════════ */
function NodeCard({
  node,
  counts,
  nodeById,
  onClose,
  onOpenNode,
  onOpenTable,
  onOpenEdge,
  onOpenFinding,
}: {
  node: LiveNode;
  counts: UgatCounts;
  nodeById: Record<string, LiveNode>;
  onClose: () => void;
  onOpenNode: (id: string) => void;
  onOpenTable: (t: UgatTableKey) => void;
  onOpenEdge: (a: string, b: string) => void;
  onOpenFinding: (id: string) => void;
}) {
  const vocab = UGAT_TYPE_VOCAB[node.type];
  const findings = findingsForType(node.type);
  const tableKey = TYPE_TO_TABLE[node.type];

  // per-node kv extras from the live detail
  const kv: Array<[string, string]> = [['Total', node.countLabel]];
  if (node.type === 'vendor') {
    kv.push(['Verified (marketplace)', fmtCount(node.count)]);
    kv.push(['All orgs', fmtCount(counts.detail.vendorTotalOrgs)]);
  } else if (node.type === 'papic') {
    // Seats are the node number (the unit of entitlement); captures are volume.
    kv.push(['Captures', fmtCount(counts.detail.papicPhotos)]);
    kv.push(['Guest-side captures', fmtCount(counts.detail.papicGuestCaptures)]);
  } else if (node.type === 'billing') {
    kv.push(['Active subscriptions', fmtCount(counts.detail.billingActiveSubs)]);
    // F11: NO static price row here. A hardcoded "₱100 / token" survived two
    // owner decisions (the reprice to flat ₱200, then the outright retirement
    // of the pack sale on 2026-07-21) — this panel was committing the very
    // drift F2 exists to flag. Prices belong in the catalog, never in code.
    kv.push([
      'Tokens in circulation',
      `${fmtCount(counts.detail.billingTokensInCirculation)} (dormant — sale retired)`,
    ]);
    kv.push(['Commission', '0%']);
  } else if (node.type === 'order') {
    kv.push(['Pending payment', fmtCount(counts.detail.ordersPending)]);
  } else if (node.type === 'taxonomy') {
    kv.length = 0;
    kv.push(['Folders', fmtCount(counts.detail.taxonomyFolders)]);
    kv.push(['Tiles', fmtCount(counts.detail.taxonomyTiles)]);
    kv.push(['Leaves', fmtCount(counts.detail.taxonomyLeaves)]);
    kv.push(['Refinement sets', fmtCount(counts.detail.taxonomyRefinementSets)]);
  }

  return (
    <>
      <div className="ug-card-head">
        <div className="ug-av" style={{ background: vocab.colorBg, color: vocab.color }}>
          <Ico name={node.icon} />
        </div>
        <div className="ug-ti">
          <div className="ug-nm">{node.name}</div>
          <div className="ug-row2">
            <span className="ug-badge neutral">{vocab.label} · type node</span>
            <span className="ug-id">{node.id}</span>
          </div>
        </div>
        <button type="button" className="ug-card-x" onClick={onClose} aria-label="Close">
          <Ico name="x" />
        </button>
      </div>

      <div className="ug-status-line">
        <Ico name="check" />
        <span>
          <b>{node.countLabel}</b> · {node.blurb} ·{' '}
          {node.count == null ? <span>couldn&rsquo;t read</span> : <span className="ug-live-dot">live</span>}
        </span>
      </div>

      <div className="ug-card-body">
        {/* live key-values */}
        <div className="ug-sect">
          <div className="ug-lab">
            <Ico name="info" />
            At a glance <span className="ug-n">live</span>
          </div>
          <div className="ug-kv">
            {kv.map(([k, v]) => (
              <div className="ug-kv-r" key={k}>
                <span className="ug-k">{k}</span>
                <span className="ug-v">{v}</span>
              </div>
            ))}
          </div>
        </div>

        {/* documented fields */}
        <div className="ug-sect">
          <div className="ug-lab">
            <Ico name="layers" />
            Table &amp; columns
          </div>
          <div className="ug-kv">
            <div className="ug-kv-r">
              <span className="ug-k">Table</span>
              <span className="ug-v mono">{node.table}</span>
            </div>
            {node.fields.map((f) => (
              <div className="ug-kv-r" key={f.name}>
                <span className="ug-k mono">
                  {f.key ? <span className="ug-fkey">{f.key}</span> : null} {f.name}
                </span>
                <span className="ug-v">{f.note}</span>
              </div>
            ))}
          </div>
        </div>

        {/* connections rail — live counts / links to the other type nodes */}
        <div className="ug-sect">
          <div className="ug-lab">
            <Ico name="link" />
            Connections <span className="ug-n">{node.edges.length}</span>
          </div>
          <div className="ug-conn-list">
            {node.edges.map((eg) => {
              const other = nodeById[eg.to];
              if (!other) return null;
              const overt = UGAT_TYPE_VOCAB[other.type];
              return (
                <button
                  type="button"
                  className="ug-conn"
                  key={eg.to + eg.verb}
                  onClick={() => onOpenEdge(node.id, eg.to)}
                  title={`${node.name} ${eg.verb} ${other.name}`}
                >
                  <span
                    className="ug-cav"
                    style={{ background: overt.colorBg, color: overt.color }}
                  >
                    <Ico name={other.icon} />
                  </span>
                  <span className="ug-cb">
                    <span className="ug-cn">
                      {eg.verb} {other.name}
                    </span>
                    <span className="ug-cs">{other.countLabel} rows</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* health findings on this type (static registry) */}
        {findings.length > 0 && (
          <div className="ug-sect">
            <div className="ug-lab">
              <Ico name="alert" />
              Audit findings <span className="ug-n">{findings.length}</span>
            </div>
            {findings.map((f) => (
              <button
                type="button"
                key={f.id}
                className={`ug-finding-row ${f.sev}`}
                onClick={() => onOpenFinding(f.id)}
              >
                <span className="ug-fmark">{f.sev === 'red' ? '!' : '~'}</span>
                <span>
                  <b>{f.title}</b>
                  <span className="ug-fone">{f.oneliner}</span>
                </span>
              </button>
            ))}
          </div>
        )}

        {/* action rails are slice 3 — shown as the dashed-honesty pattern */}
        <div className="ug-sect">
          <div className="ug-lab">
            <Ico name="lock" />
            Actions
          </div>
          <div className="ug-actionrail">
            {tableKey && (
              <button type="button" className="ug-actbtn solid" onClick={() => onOpenTable(tableKey)}>
                <Ico name="layers" />
                Open {UGAT_TYPE_VOCAB[node.type].label} table
              </button>
            )}
            {node.href && (
              <Link className="ug-actbtn" href={node.href}>
                <Ico name="externalLink" />
                Open in admin
              </Link>
            )}
            <span className="ug-actbtn dashed" title="Action rails ship in slice 3">
              <Ico name="bolt" />
              Record actions — slice 3
            </span>
          </div>
        </div>
      </div>
    </>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   EDGE CARD — the joint(s) documenting a connection (static schema doc)
   ═════════════════════════════════════════════════════════════════════════ */
function EdgeCard({
  a,
  b,
  nodeById,
  onClose,
  onOpenFinding,
}: {
  a: string;
  b: string;
  nodeById: Record<string, LiveNode>;
  onClose: () => void;
  onOpenFinding: (id: string) => void;
}) {
  const na = nodeById[a];
  const nb = nodeById[b];
  const joints = jointsForEdge(a, b);
  const finding = findingForEdge(a, b);

  return (
    <>
      <div className="ug-card-head">
        <div className="ug-av" style={{ background: 'var(--ug-gold-soft)', color: 'var(--ug-lock-strong)' }}>
          <Ico name="link" />
        </div>
        <div className="ug-ti">
          <div className="ug-nm">
            {na?.name} ↔ {nb?.name}
          </div>
          <div className="ug-row2">
            <span className="ug-badge gold">Connection · {joints.length || 1} joint{joints.length === 1 ? '' : 's'}</span>
          </div>
        </div>
        <button type="button" className="ug-card-x" onClick={onClose} aria-label="Close">
          <Ico name="x" />
        </button>
      </div>

      <div className="ug-status-line">
        <Ico name="info" />
        <span>
          Static schema documentation — correct until the schema changes.
        </span>
      </div>

      <div className="ug-card-body">
        {joints.length === 0 && (
          <div className="ug-empty">
            <Ico name="info" /> This is a direct relationship with no dedicated joint table.
          </div>
        )}
        {joints.map((j) => (
          <div className="ug-jointblock" key={j.id}>
            <div className="ug-jb-head">
              <span className="ug-jb-chain">Chain #{j.chain}</span>
              <span className="ug-jb-title">{j.title}</span>
            </div>
            <div className="ug-edgekv">
              <EdgeRow k="Joint table" icon="layers">
                <span className="mono">{j.joint ?? '(direct FK — no joint table)'}</span>
              </EdgeRow>
              <EdgeRow k="Cardinality" icon="link">
                {j.cardinality}
              </EdgeRow>
              <EdgeRow k="Implemented by" icon="check">
                {j.implementedBy}
              </EdgeRow>
              <EdgeRow k="Written by" icon="bolt">
                {j.writtenBy}
              </EdgeRow>
              <EdgeRow k="Guarded by (RLS)" icon="shield">
                {j.guardedBy}
              </EdgeRow>
              <div className="ug-ekr trap">
                <div className="ug-ekk">
                  <Ico name="alert" />
                  Trap
                </div>
                <div className="ug-ekv">{j.traps}</div>
              </div>
              {j.healthId && UGAT_FINDINGS_BY_ID[j.healthId] && (
                <button
                  type="button"
                  className="ug-ekr health-row"
                  onClick={() => onOpenFinding(j.healthId!)}
                >
                  <div className="ug-ekk">
                    <Ico name="alert" />
                    Health finding {j.healthId} — open the binding trace
                  </div>
                  <div className="ug-ekv">{UGAT_FINDINGS_BY_ID[j.healthId!]?.title ?? ''}</div>
                </button>
              )}
            </div>
          </div>
        ))}
        {finding && !joints.some((j) => j.healthId === finding.id) && (
          <button
            type="button"
            className="ug-finding-row red"
            onClick={() => onOpenFinding(finding.id)}
          >
            <span className="ug-fmark">{finding.sev === 'red' ? '!' : '~'}</span>
            <span>
              <b>{finding.title}</b>
              <span className="ug-fone">{finding.oneliner}</span>
            </span>
          </button>
        )}
      </div>
    </>
  );
}

function EdgeRow({
  k,
  icon,
  children,
}: {
  k: string;
  icon: string;
  children: React.ReactNode;
}) {
  return (
    <div className="ug-ekr">
      <div className="ug-ekk">
        <Ico name={icon} />
        {k}
      </div>
      <div className="ug-ekv">{children}</div>
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   FINDING CARD — the 5-step binding trace (static 2026-07-05 audit)
   ═════════════════════════════════════════════════════════════════════════ */
function FindingCard({
  finding,
  onClose,
  nowMs,
}: {
  finding: UgatFinding;
  onClose: () => void;
  nowMs: number;
}) {
  const fixed = finding.status === 'fixed';
  const stale = isFindingStale(finding, nowMs);
  const ageDays = findingAgeDays(finding, nowMs);
  return (
    <>
      <div className="ug-card-head">
        <div
          className="ug-av"
          style={{
            background: fixed
              ? 'var(--ug-ok-bg)'
              : finding.sev === 'red'
                ? 'var(--ug-report-bg)'
                : 'var(--ug-wait-bg)',
            color: fixed
              ? 'var(--ug-ok)'
              : finding.sev === 'red'
                ? 'var(--ug-report)'
                : 'var(--ug-wait)',
          }}
        >
          <Ico name={fixed ? 'check' : 'alert'} />
        </div>
        <div className="ug-ti">
          <div className="ug-nm">{finding.title}</div>
          <div className="ug-row2">
            {/* Status leads. A closed finding must never wear "Confirmed broken". */}
            {fixed ? (
              <span className="ug-badge fixed">Fixed</span>
            ) : finding.status === 'mitigated' ? (
              <span className="ug-badge wait">Mitigated</span>
            ) : (
              <span className={`ug-badge ${finding.sev === 'red' ? 'report' : 'wait'}`}>
                {finding.sev === 'red' ? 'Confirmed broken' : 'Drift risk'}
              </span>
            )}
            <span className="ug-id">{finding.id}</span>
            {stale && (
              <span className="ug-stale" title={`Last verified ${ageDays} days ago`}>
                STALE — re-verify
              </span>
            )}
          </div>
        </div>
        <button type="button" className="ug-card-x" onClick={onClose} aria-label="Close">
          <Ico name="x" />
        </button>
      </div>

      <div className="ug-status-line">
        <Ico name="info" />
        <span>
          Verified {finding.verifiedAt} ({ageDays}d ago) · {finding.verifiedEvidence}
        </span>
      </div>

      {finding.guard && (
        <div className="ug-status-line">
          <Ico name="check" />
          <span>Guarded by {finding.guard}</span>
        </div>
      )}

      <div className="ug-card-body">
        <p className="ug-fbody">{finding.oneliner}</p>
        <div className="ug-sect">
          <div className="ug-lab">
            <Ico name="link" />
            Binding trace
          </div>
          {finding.trace.map(([label, val], i) => (
            <div className="ug-trace-step" key={label}>
              <span className="ug-trace-num">{i + 1}</span>
              <div className="ug-trace-b">
                <div className="ug-tt">{label}</div>
                <div className="ug-tv">{val}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="ug-sect">
          <span
            className={`ug-fix-chip ${
              finding.fix === 'done'
                ? 'done'
                : finding.fix === 'queued'
                  ? 'queued'
                  : 'needsowner'
            }`}
          >
            <Ico name={finding.fix === 'needsowner' ? 'alert' : 'check'} />
            {finding.fixLabel}
          </span>
        </div>
      </div>
    </>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   OMNIBOX — one bar: live search + saved-search Questions
   ═════════════════════════════════════════════════════════════════════════ */
function Omnibox({
  savedSearches,
  onRunSaved,
}: {
  savedSearches: UgatSavedSearch[];
  onRunSaved: (table: UgatTableKey) => void;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [groups, setGroups] = useState<UgatSearchGroup[]>([]);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const [strip, setStrip] = useState<string | null>(null);

  /*
    ⌘K IS OURS ON THIS PAGE (One top bar, 2026-08-14) — see
    `lib/command-key-claim.ts`. Both the admin palette and the shared top bar's
    palette also bind it; three listeners on one keystroke is two dialogs over
    a focused field, with nothing thrown.
  */
  useEffect(() => claimCommandKey(), []);

  // ⌘K focus
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // debounced live search
  useEffect(() => {
    if (q.trim().length < 2) {
      setGroups([]);
      return;
    }
    const t = setTimeout(() => {
      startTransition(async () => {
        const res = await fetchUgatSearch(q);
        setGroups(res);
      });
    }, 220);
    return () => clearTimeout(t);
  }, [q]);

  const runSaved = (s: UgatSavedSearch) => {
    setOpen(false);
    setStrip(s.summary);
    onRunSaved(s.table);
  };

  return (
    <>
      <div className="ug-navbar">
        <Ico name="sparkles" cls="ug-nav-ic" />
        <div className="ug-navwrap">
          <input
            ref={inputRef}
            className="ug-navinput"
            /*
              THE PLACEHOLDER IS THE ONLY PLACE THIS FEATURE ANNOUNCES ITSELF.
              A guest search nobody knows about is a fix nobody can reach —
              the third time that has cost this project — so "guests" is named
              here, and a guard fails if the search learns a record kind the
              bar never mentions.
            */
            placeholder="Search suppliers · events · guests · users · orders · taxonomy — ⌘K"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 160)}
            autoComplete="off"
          />
          {open && (
            <div className="ug-navdrop">
              {q.trim().length < 2 ? (
                <>
                  <div className="ug-nd-hd">
                    <Ico name="compass" />
                    Questions
                  </div>
                  {savedSearches.map((s) => (
                    <button
                      type="button"
                      key={s.key}
                      className="ug-nd-item"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => runSaved(s)}
                    >
                      <span className="ug-nd-ic">
                        <Ico name="compass" />
                      </span>
                      <div className="ug-nd-b">
                        <div className="ug-nd-t">{s.question}</div>
                        <div className="ug-nd-s">
                          {formatCount(s.count)} match{s.count === 1 ? '' : 'es'} · opens the {s.table} table
                        </div>
                      </div>
                      <span className="ug-nd-cat">Question</span>
                    </button>
                  ))}
                </>
              ) : pending && groups.length === 0 ? (
                <div className="ug-nd-hd">Searching…</div>
              ) : groups.length === 0 ? (
                <div className="ug-nd-hd">No matches for “{q}”.</div>
              ) : (
                // 🔦 Focus answers ("paid today") belong to the admin's search box; this console lists records.
                groups.filter((g) => !g.answer).map((g) => (
                  <div key={g.category}>
                    <div className="ug-nd-hd">{g.category}</div>
                    {/* A failed read is SAID — never drawn as "no matches". */}
                    {g.failed ? (
                      <div className="ug-nd-s" role="alert">
                        Couldn’t search {g.category} — not the same as no matches.
                      </div>
                    ) : null}
                    {g.hits.map((h) => (
                      /*
                        A REAL LINK, not a button that highlights a diagram.
                        `h.href` is the record's own admin page; it is required
                        on the type, so there is no arm here where a hit renders
                        without somewhere to go. A Link also restores the things
                        a button silently took away — middle-click, open-in-new-
                        tab, and the address on hover before you commit to it.
                      */
                      <Link
                        key={h.id + h.title}
                        href={h.href}
                        className="ug-nd-item"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setOpen(false)}
                      >
                        <span
                          className="ug-nd-ic"
                          style={{
                            background: UGAT_TYPE_VOCAB[h.type].colorBg,
                            color: UGAT_TYPE_VOCAB[h.type].color,
                          }}
                        >
                          <Ico name={UGAT_TYPE_VOCAB[h.type].icon} />
                        </span>
                        <div className="ug-nd-b">
                          <div className="ug-nd-t">{h.title}</div>
                          <div className="ug-nd-s">{h.sub}</div>
                        </div>
                        <span className="ug-nd-cat">{UGAT_TYPE_VOCAB[h.type].label}</span>
                      </Link>
                    ))}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
        <span className="ug-navhint">
          Live search · <kbd>⌘K</kbd>
        </span>
      </div>
      {strip && (
        <div className="ug-resultstrip">
          <Ico name="info" />
          <span>{strip}</span>
          <button type="button" className="ug-rs-x" onClick={() => setStrip(null)} aria-label="Dismiss">
            <Ico name="x" />
          </button>
        </div>
      )}
    </>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   TABLES VIEW — rail of the eight tables + a paginated live table (25/page)
   ═════════════════════════════════════════════════════════════════════════ */
function TablesView({
  registerSetTable,
  onRowOpen,
  initialTable,
}: {
  registerSetTable: (fn: (t: UgatTableKey) => void) => void;
  onRowOpen: (typeNodeId: string) => void;
  initialTable: UgatTableKey;
}) {
  const [active, setActive] = useState<UgatTableKey>(initialTable);
  const [page, setPage] = useState(0);
  const [data, setData] = useState<UgatTablePage | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  // let external callers (omnibox / cards) switch the table
  useEffect(() => {
    registerSetTable((t) => {
      setActive(t);
      setPage(0);
    });
  }, [registerSetTable]);

  useEffect(() => {
    startTransition(async () => {
      const res = await fetchUgatTable(active, page);
      setData(res);
    });
  }, [active, page]);

  const TYPE_NODE: Record<UgatEntityType, string> = {
    community: 'TYPE-SAMAHAN',
    papic: 'TYPE-PAPIC',
    user: 'TYPE-USERS',
    event: 'TYPE-EVENTS',
    guest: 'TYPE-GUESTS',
    vendor: 'TYPE-VENDORS',
    service: 'TYPE-SERVICES',
    order: 'TYPE-ORDERS',
    thread: 'TYPE-THREADS',
    billing: 'TYPE-BILLING',
    taxonomy: 'TYPE-TAXONOMY',
    person: 'TYPE-PERSON',
    package: 'TYPE-PACKAGE',
    proposal: 'TYPE-PROPOSAL',
    contract: 'TYPE-CONTRACT',
    availability: 'TYPE-AVAILABILITY',
    geography: 'TYPE-GEOGRAPHY',
    seatplan: 'TYPE-SEATPLAN',
    runofshow: 'TYPE-RUNOFSHOW',
    livestudio: 'TYPE-LIVESTUDIO',
    gallery: 'TYPE-GALLERY',
    signoff: 'TYPE-SIGNOFF',
    colourgrant: 'TYPE-COLOURGRANT',
    march: 'TYPE-MARCH',
    inspirationpart: 'TYPE-INSPIRATION-PARTS',
    supplierscan: 'TYPE-SUPPLIER-SCANS',
    makersub: 'TYPE-MAKER-SUBS',
    papicpending: 'TYPE-PAPIC-PENDING',
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="ug-tblstage">
      <nav className="ug-tblrail">
        <div className="ug-rail-title">Entity tables</div>
        {TABLE_META.map((t) => (
          <button
            type="button"
            key={t.key}
            className={`ug-tblfolder${active === t.key ? ' on' : ''}`}
            onClick={() => {
              setActive(t.key);
              setPage(0);
            }}
          >
            <span style={{ color: UGAT_TYPE_VOCAB[t.type].color }}>
              <Ico name={UGAT_TYPE_VOCAB[t.type].icon} />
            </span>
            <span className="ug-lbl">{t.label}</span>
          </button>
        ))}
      </nav>

      <main className="ug-tblmain">
        {data && (
          <>
            <div className="ug-tblhead">
              <div>
                <div className="ug-h">
                  <span style={{ color: UGAT_TYPE_VOCAB[data.rows[0]?.type ?? 'user'].color }}>
                    <Ico name={UGAT_TYPE_VOCAB[TABLE_META.find((t) => t.key === active)!.type].icon} />
                  </span>
                  {TABLE_META.find((t) => t.key === active)!.label}
                </div>
                <div className="ug-sub">
                  {data.readFailed ? (
                    <>Couldn&rsquo;t read this table &mdash; that is not the same as none.</>
                  ) : (
                    <>
                      {data.total.toLocaleString('en-PH')} row{data.total === 1 ? '' : 's'} · live · page{' '}
                      {formatCount(data.page + 1)} of {formatCount(totalPages)}
                    </>
                  )}
                </div>
              </div>
            </div>

            {data.note && (
              <div className="ug-tblnote">
                <Ico name="info" />
                {data.note}
              </div>
            )}

            {data.rows.length === 0 ? (
              <div className="ug-empty">
                <Ico name="info" /> No rows on this page.
              </div>
            ) : (
              <div className="ug-tblscroll">
                <table className="ug-etable">
                  <thead>
                    <tr>
                      {data.columns.map((c) => (
                        <th key={c}>{c}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r) => (
                      /*
                        THE ROW RENDERED ITS RECORD'S ID AND THREW IT AWAY ON
                        THE LINE ABOVE — every click opened the type card, so
                        clicking SetnaProd opened the word "Vendors". A row now
                        opens its own record when one has an admin page, and
                        only falls back to the type card for the three tables
                        that genuinely have none (services · threads · samahan).
                      */
                      <tr
                        key={r.id}
                        role="button"
                        data-press-none=""
                        tabIndex={0}
                        onClick={() => (r.href ? router.push(r.href) : onRowOpen(TYPE_NODE[r.type]))}
                        onKeyDown={onPressKeys(() => (r.href ? router.push(r.href) : onRowOpen(TYPE_NODE[r.type])))}
                      >
                        {r.cells.map((cell, ci) => (
                          <td key={ci}>
                            {ci === 0 ? (
                              <span className="ug-et-name">
                                <span
                                  className="ug-et-ic"
                                  style={{
                                    background: UGAT_TYPE_VOCAB[r.type].colorBg,
                                    color: UGAT_TYPE_VOCAB[r.type].color,
                                  }}
                                >
                                  <Ico name={UGAT_TYPE_VOCAB[r.type].icon} />
                                </span>
                                <span>
                                  <span className="ug-et-nm">{cell}</span>
                                  <span className="ug-et-id mono">{r.id}</span>
                                </span>
                              </span>
                            ) : r.status && ci === r.cells.length - 1 && statusColumnFor(active) ? (
                              <span className={`ug-badge ${r.status[1]}`}>{cell}</span>
                            ) : (
                              cell
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {totalPages > 1 && (
              <div className="ug-pager">
                <button
                  type="button"
                  disabled={data.page <= 0 || pending}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  ← Prev
                </button>
                <span>
                  Page {formatCount(data.page + 1)} / {formatCount(totalPages)}
                </span>
                <button
                  type="button"
                  disabled={data.page + 1 >= totalPages || pending}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next →
                </button>
              </div>
            )}
          </>
        )}
        {!data && (
          <div className="ug-empty">
            <Ico name="info" /> Loading…
          </div>
        )}
      </main>
    </div>
  );
}

/** Which tables render the last column as a status chip. */
function statusColumnFor(key: UgatTableKey): boolean {
  return key === 'vendors' || key === 'orders' || key === 'threads' || key === 'billing';
}
