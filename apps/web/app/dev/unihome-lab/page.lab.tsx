/**
 * /dev/unihome-lab — My Home, simpler: "Yours" (owner-approved 2 Dec 2026; drawing
 * `prototypes/my_home_simpler_2026-12-02/` frames 1 · 2 · 3 · 6) drawn with sample data inside the real signed-in shell,
 * so it can be walked and photographed beside the drawing's frames without a sign-in. Dev only (`.lab.tsx`).
 *
 *   ?who=shop     — frame 1: a shop owner who plans, helps and is invited — the photo, the shop row first, the rows.
 *   ?who=empty    — frame 6: the shop row, "Plan your first event", Your photos.
 *   ?who=new      — a brand-new account: only "Plan your first event".
 *   ?who=guest    — the drawing's guest (`event_hub_exit_and_leave_2026-12-03_fable` frames 3 and 5): a guest at Maria &
 *                   Jose's wedding and at Paolo's 30th, host of a family reunion, no shop. With `&left=1` the wedding they
 *                   left is GONE from the list (Home's list skips a hidden membership) and no other "Maria & Jose" exists.
 *   &fail=1       — the reads refused: each piece says it couldn't read, never a 0.
 *   &need=1       — sample "N need you" figures, to see the slot drawn (Home leaves it out until Q4's reader lands).
 *   &show=…&sort=…&q=… — open a Show & sort view, as the address does on /dashboard.
 *   &left=1       — Home after "Leave this event" (drawing `event_hub_exit_and_leave_2026-12-03_fable` frame 5): the closable
 *                   "You left Maria & Jose’s wedding." line on top (`LeftEventNotice`).
 *
 * The bottom bar is mounted here exactly as the layout mounts it: it shows on Home again.
 */
import { UnihomeGhost } from '@/app/dashboard/(launcher)/_components/unihome-ghost';
import { notFound } from 'next/navigation';
import '@/app/_components/frontdoor/front-door.css';
import { FrontDoorShell } from '@/app/_components/frontdoor/front-door-shell';
import { AccountSwitcher } from '@/app/_components/account-switcher/account-switcher';
import type { SwitcherData } from '@/app/_components/account-switcher/get-switcher-data';
import { AccountBottomNav } from '@/app/dashboard/(launcher)/_components/account-bottom-nav';
import { Unihome, type UnihomeViewProps } from '@/app/dashboard/(launcher)/_components/unihome';
import { LeftEventNotice } from '@/app/dashboard/(launcher)/_components/left-event-line';
import { parseYoursShow, parseYoursSort, type UnihomeEventCard, type YoursPhase } from '@/lib/unihome';

const LAB = '/dev/unihome-lab';
const photo = (key: string) => `/event-types/${key}.webp`;

function switcherFor(name: string, shop: boolean): SwitcherData {
  return {
    userId: '00000000-0000-4000-8000-0000000000ab',
    displayName: name,
    email: `${name.split(' ')[0]!.toLowerCase()}@example.com`,
    isAnonymous: false,
    photoUrl: null,
    events: [],
    eventsMeasured: true,
    context: {
      hasVendor: shop,
      vendorName: shop ? 'Liwayway Flowers & Styling' : null,
      isAdmin: false,
      canOpenShop: !shop,
      shops: shop ? [{ id: 'lab-shop', name: 'Liwayway Flowers & Styling', logoUrl: null, publicHref: '/liwayway', owned: true }] : [],
    },
    otherAccounts: [],
    canAddAccount: true,
  };
}

function card(
  over: Partial<UnihomeEventCard> & Pick<UnihomeEventCard, 'eventId' | 'stance' | 'title'> & { phase?: YoursPhase; dateISO?: string | null },
): UnihomeEventCard {
  const { phase = 'ahead', dateISO = '2026-12-12', ...rest } = over;
  return {
    key: over.eventId,
    kind: 'WEDDING',
    when: 'Dec 12 · Tagaytay',
    day: 'Dec 12',
    countdown: null,
    daysLeft: null,
    needYou: null,
    coming: null,
    facts: { key: over.eventId, title: over.title, stance: over.stance, phase, dateISO },
    dashboardHref: over.stance === 'invited' ? null : '#dashboard',
    hubUrl: '#hub',
    scene: { eventType: 'wedding', photoSrc: photo('wedding'), ownPhotoSrc: null, cover: null },
    archived: phase === 'putaway',
    menu:
      over.stance === 'invited'
        ? null
        : {
            hubHref: '#hub',
            chatHref: '#chat',
            memoriesHref: over.stance === 'helper' ? null : '#memories',
            story: over.stance === 'organiser' ? { href: '#story-publish', open: phase === 'celebrated' } : null,
            canPutAway: over.stance === 'organiser',
            canDelete: over.stance === 'organiser',
          },
    ...rest,
  };
}

const WORTH = [
  { key: 'w1', label: 'Your birthday, turning 40', day: '16 Dec', href: '/dashboard/create-event?event_type=birthday', celebrationISO: '2026-12-16', forSelf: true, age: 40 },
];

function rowsFor(fail: boolean, need = false): UnihomeEventCard[] {
  if (fail) return [];
  const rows = [
    card({ eventId: 'e1', stance: 'organiser', title: 'Maria & Jose', daysLeft: 10, day: 'Dec 12', coming: 28, needYou: null }),
    card({ eventId: 'e2', stance: 'organiser', title: 'Indalecio & Claire', daysLeft: 16, day: 'Dec 18', dateISO: '2026-12-18', scene: { eventType: 'wedding', photoSrc: photo('date'), ownPhotoSrc: null, cover: null } }),
    card({ eventId: 'e3', stance: 'helper', title: 'Rico & Tess', daysLeft: 40, day: 'Jan 11', dateISO: '2027-01-11' }),
    card({ eventId: 'e4', stance: 'invited', title: 'Ana & Miguel', day: 'Mar 13', dateISO: '2027-03-13', scene: { eventType: 'wedding', photoSrc: photo('celebration'), ownPhotoSrc: null, cover: null } }),
    card({ eventId: 'e5', stance: 'organiser', title: 'TEST shop walk', kind: 'BIRTHDAY', day: null, dateISO: null, scene: { eventType: 'birthday', photoSrc: photo('birthday'), ownPhotoSrc: null, cover: null } }),
    card({ eventId: 'e6', stance: 'organiser', title: 'Lola Nena at 80', kind: 'BIRTHDAY', day: 'Nov 14', dateISO: '2026-11-14', phase: 'celebrated', scene: { eventType: 'birthday', photoSrc: photo('birthday'), ownPhotoSrc: null, cover: null } }),
    card({ eventId: 'e7', stance: 'organiser', title: 'Office party draft', kind: 'CORPORATE', day: null, dateISO: null, phase: 'putaway', scene: { eventType: 'corporate', photoSrc: photo('corporate'), ownPhotoSrc: null, cover: null } }),
  ];
  const sample: Record<string, number> = { e1: 20, e2: 39, e3: 4 };
  return need ? rows.map((r) => ({ ...r, needYou: sample[r.eventId] ?? null })) : rows;
}

const OWNER_SHOP = (fail: boolean): UnihomeViewProps['shop'] => ({
  kind: 'owner',
  id: 'lab-shop',
  name: 'Liwayway Flowers & Styling',
  initials: 'LF',
  logoUrl: null,
  newCount: fail ? null : 6,
  cards: fail ? null : { cards: 3, online: 2 },
});

/** The drawing's guest. `left` drops the wedding they left, exactly as Home's own read does (`hidden_at`). */
function guestRows(left: boolean): UnihomeEventCard[] {
  const rows = [
    card({ eventId: 'g1', stance: 'invited', title: 'Maria & Jose', day: 'Dec 18', dateISO: '2026-12-18', when: 'Dec 18 · Quezon City' }),
    card({ eventId: 'g2', stance: 'invited', title: 'Paolo’s 30th birthday', kind: 'BIRTHDAY', day: 'Jan 9', dateISO: '2027-01-09', when: 'Jan 9 · Makati', scene: { eventType: 'birthday', photoSrc: photo('birthday'), ownPhotoSrc: null, cover: null } }),
    card({ eventId: 'g3', stance: 'organiser', title: 'Reyes family reunion', kind: 'REUNION', day: 'Feb 14', dateISO: '2027-02-14', when: 'Feb 14 · Batangas', scene: { eventType: 'reunion', photoSrc: photo('reunion'), ownPhotoSrc: null, cover: null } }),
  ];
  return left ? rows.filter((r) => r.eventId !== 'g1') : rows;
}

function propsFor(who: string, fail: boolean, need: boolean, initial: UnihomeViewProps['initial'], left = false): Omit<UnihomeViewProps, 'incoming'> {
  if (who === 'guest') {
    return {
      me: { name: 'Carmela Reyes' },
      switcher: switcherFor('Carmela Reyes', false),
      events: { rows: guestRows(left), counted: true, planning: 1, worth: [] },
      shop: { kind: 'create' },
      people: { asking: null },
      memories: 'none',
      initial,
    };
  }
  if (who === 'empty') {
    return {
      me: { name: 'Liza Santos' },
      switcher: switcherFor('Liza Santos', true),
      events: { rows: rowsFor(fail).filter((r) => r.facts.phase === 'celebrated'), counted: !fail, planning: 0, worth: fail ? 'unread' : WORTH },
      shop: OWNER_SHOP(fail),
      people: { asking: null },
      memories: fail ? null : { photoUrl: photo('reunion') },
      initial,
    };
  }
  if (who === 'new') {
    return {
      me: { name: 'Paolo Cruz' },
      switcher: switcherFor('Paolo Cruz', false),
      events: { rows: [], counted: true, planning: 0, worth: [] },
      shop: { kind: 'create' },
      people: { asking: null },
      memories: 'none',
      initial,
    };
  }
  return {
    me: { name: 'Liza Santos' },
    switcher: switcherFor('Liza Santos', true),
    events: { rows: rowsFor(fail, need), counted: !fail, planning: fail ? 0 : 4, worth: fail ? 'unread' : WORTH },
    shop: fail ? { kind: 'unread' } : OWNER_SHOP(false),
    people: { asking: fail ? null : 2 },
    memories: null,
    initial,
  };
}

export default async function UnihomeLab({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const q = await searchParams;
  const who = q.who ?? 'shop';
  const props = propsFor(who, q.fail === '1', q.need === '1', { show: parseYoursShow(q.show), sort: parseYoursSort(q.sort), q: q.q ?? '' }, q.left === '1');
  return (
    <div className="sn-ambient min-h-dvh">
      <FrontDoorShell
        variant="app"
        boundary="tab"
        homePath={LAB}
        account={{ signedIn: true, initials: who === 'guest' ? 'CR' : 'AR', shopName: who === 'new' || who === 'guest' ? null : 'Liwayway Flowers & Styling', isAdmin: false, canOpenShop: who === 'new' || who === 'guest', eventCount: who === 'guest' ? 3 : 2 }}
        navLabels={{}}
        topBarSlot={props.switcher ? <AccountSwitcher data={props.switcher} /> : null}
      >
        <main className="sn-vt-page">
          {/* 👻 `?loading=1` — Home's loading file as it draws (Phase 8 · Host 3, `(hub)/dashboard/loading.tsx`). */}
          {q.loading === '1' ? (
            <UnihomeGhost />
          ) : (
            <Unihome {...props} incoming={q.left === '1' ? <LeftEventNotice eventId="lab-left" called="Maria & Jose’s wedding" /> : undefined} />
          )}
        </main>
        <AccountBottomNav tabs={['home', 'discover']} boundary="tab" />
      </FrontDoorShell>
    </div>
  );
}
