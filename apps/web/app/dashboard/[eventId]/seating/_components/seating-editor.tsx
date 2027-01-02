'use client';

import { manilaDayKey, manilaStamp, manilaTime } from '@/lib/manila-clock';
import { seatPlacedShort, type SeatPlacedBy } from '@/lib/seat-why';
import { plusOneMark, plusOneSeatIndexes } from '@/lib/plus-one-of';
import { boothCardFromRow, boothHasSupplier } from '@/lib/booth-card-from-row';
import { BoothVendorCard } from '@/app/_components/plan3d/booth-vendor-card';
import { assessSeatMove, seatMoveDoneWords, type MoveAssessment, type MoveGuest } from '@/lib/seat-move-assess';
import { MERGE_BASE_FIELD } from '@/lib/merge-base-field';
import { floorPlanFieldsOf } from '@/lib/floor-plan-row';
import { Fragment, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useOptimistic, useRef, useState, useTransition } from 'react';
import { roomOverviewZoom } from '@/lib/seat-plan-overview';
import { planGestureStep, planTouchIsPinch } from '@/lib/plan-pinch';
import {
  applySeatOp,
  changedChairKeys,
  changedTableIds,
  changesWords,
  doneTally,
  doneWords,
  draftLine,
  draftOutcome,
  fieldsOf,
  overlayChairs,
  overlaySeatChanges,
  overlaySeats,
  parseSeatDraft,
  pendingForm,
  planOps,
  readPlanId,
  savedSeatsStamp,
  seatChangeCount,
  foldSeatChange,
  seatDraftKey,
  writePlanId,
  SEAT_DRAFT_VERSION,
  type PendingCallName,
  type PendingChairOp,
  type PendingSeatChange,
  type PendingSeatOp,
  type SeatDraft,
} from '@/lib/seat-plan-pending';
import { guestsNotComing, notComingOf, notComingWords, settleSeatChanges, tablesNamed } from '@/lib/seat-plan-settle';
import { GLIDE_OUT_TOTAL_MS, SEAT_GLIDE_LANDED_EVENT, requestSeatGlide, seatGlide } from '@/lib/seat-plan-glide';

// useLayoutEffect on the server is a no-op + warns; fall back to useEffect there.
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
import {
  Armchair,
  ArrowLeftRight,
  Eraser,
  CakeSlice,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  CircleDot,
  GripVertical,
  Lock,
  LockOpen,
  ClipboardList,
  DoorOpen,
  Eye,
  EyeOff,
  FileDown,
  Footprints,
  Gift,
  HelpCircle,
  Link2,
  List,
  Martini,
  Maximize2,
  Minus,
  MoreHorizontal,
  Navigation,
  Pencil,
  Package,
  Plus,
  Printer,
  RotateCcw,
  RotateCw,
  FlipHorizontal2,
  Ruler,
  Scan,
  Search,
  Signpost,
  Sparkles,
  Store,
  Trash2,
  Truck,
  Ungroup,
  UserMinus,
  UserPlus,
  X,
  Music,
  ChefHat,
  Mic,
  Speaker,
  Users,
  Wand2,
  Video,
  AlertTriangle,
  ListOrdered,
  Scale,
  LayoutGrid,
  Shapes,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCloseOutside } from './close-outside';
import { ChairGlyph, ChairMark, ContextDock, ShapeGlyph, ShapePicker, styleWord, type DockEdge } from './seating-context-dock';
import { DayOfEditingBanner } from './day-of-editing-banner';
import { theDayIsOpenAt, theDayWhenKey, type TheDayInstants, type TheDayWhen } from '@/lib/event-clock';
import {
  SeatingFrame,
  CommandBar,
  BannerSlot,
  FrameBody,
  BarMenu,
  MenuRow,
  MenuCaption,
  MenuDivider,
  SaveStatusChip,
  SeatingViewSegment,
  type SaveState,
} from './seating-frame';
import { ActionButton, EqualRow } from '@/components/action-button';
import { LeaveAskSheet, useLeaveAsk } from '@/components/leave-ask';
import { chipClass } from '@/app/_components/chip-classes';
import { SwipeToDelete } from '@/app/_components/swipe-to-delete';
import { deleteWithUndo } from '@/app/_components/undo/delete-with-undo';
import { UndoToastHost } from '../../guests/_components/undo-toast';
import { pushUndo } from '../../guests/_components/undo-store';
import { GuestConfirmActions, GuestPopup } from '../../guests/_components/guest-popup';
import { ChosenRow, FormRows, SwitchRow, TypedRow } from '@/app/_components/form-row';
import { GUEST_SEAT_VIEWS, GUEST_SEAT_VIEW_LABEL, GUEST_SEAT_VIEW_SHORT, parseGuestSeatView, type GuestSeatView } from '@/lib/guest-seat-view';
import { StatusLine } from '@/app/_components/status-line';
import { Counter } from '@/app/_components/counter';
import { centreOfShape, dragPartPct, movePartInside, obstaclesFromZones, partsOverlap, resizePartPct, type ResizeAnchor } from '@/lib/room-parts-stay-inside';
import { boxSizeWords, canStepPartSize, keepPartInRoom, partHasLength, partSizeOf, partSizeWords, stepPartSize, type SizedPart } from '@/lib/seat-plan-part-size';
import { seatCounter, seatStepWords } from '@/lib/seat-counter';
import { maxSeatsOfType, squareCounter } from '@/lib/seat-plan-square';
import {
  BOOTH_CATALOG,
  SIDE_COLORS,
  boothTypeForVendorCategory,
  boothPresenceLabel,
  boothPerimeterSlots,
  clampBoothToPerimeter,
  solveAutoLayout,
  freeBoothSlots,
  defaultPriorityOrder,
  autoArrangeNewTableKey,
  autoArrangeSummary,
  autoSeatRoom,
  tablesToAddForAutoSeat,
  groupTablesIntoUnits,
  guestTier,
  roleTier,
  nextTableName,
  obbOf,
  checkPlacement,
  firstDropViolation,
  zoneDropViolation,
  zoneDisplayName,
  layoutViolations,
  legalJoinPose,
  isLegalJoint,
  atLegalJoint,
  chainableShapes,
  stageZone,
  tableNumberEndsInFour,
  relaxLowestPriorityRule,
  type BoothType,
  type EventTableRow,
  parseTableKind,
  type TableKind,
  type TableDisplayUnit,
  type PriorityOrder,
  type KeepApartRule,
  type AutoSeatGuest,
  type FloorBoothRow,
  type FloorPlanRow,
  sanitizeCapacity,
  weldCommitBatch,
  type FloorSignRow,
  type WorldPose,
  type OracleZone,
  type DropHit,
  DRAFT_ROUND_TYPE,
  VIP_PLUS_ONE_OPTIONS,
  cannotFitWords,
  parseVipPlusOneSeating,
  type VipPlusOneSeating,
  countSeated,
  countStillToSeat,
} from '@/lib/seating';
import { TABLE_KIND_CHOICES, tableKindButtonWords, tableKindCardLine } from '@/lib/seat-table-kinds';
// 🪑⚙ Tables, chairs, the room box and the wall rule come from the ONE seat-plan engine the supplier's Spaces uses too
// (DECISION_LOG 2026-11-20, "ONE SEAT-PLAN ENGINE FOR THE COUPLE AND THE SUPPLIER").
import {
  CHAIR_BOX_M,
  CHAIR_PX,
  M_PER_PX,
  defaultTablePosition,
  effectiveCapacity,
  removedSeatSet,
  rotatePoint,
  chairBackDeg,
  TABLE_TYPE_CATALOG,
  TABLE_TYPE_LABEL,
  TABLE_SHAPE_WORD,
  shapeHintFor,
  tableGeometry,
  rowGeometry,
  rowFootprintM,
  venuePickFor,
  lineUpPlan,
  snapDoor,
  venueRowWords,
  VENUE_TABLE_PICKS,
  PLAN_TABLE_SHAPES,
  clampChairs,
  PLAN_MAX_CHAIRS,
  type PlanTableShape,
  DEFAULT_ROOM_M,
  type TableShapeHint,
  type TableType,
  nearestWall,
  fitRoom,
  planRoomWords,
  seatingBoxPct,
  relayJoinedSets,
  seatingJoinRow,
  snapToLines,
  type SeatingFloor,
  evenSeats,
  joinCapRefusal,
  growEndOfFirst,
  orderUnitMembers,
  parseSerpentineSides,
  seatCapRefusal,
  serpentineBendOf,
  serpentineChainPoses,
  serpentineFlipPoses,
  serpentineFitProblem,
  serpentineGrowPoses,
  serpentineIsWhole,
  turnToFit,
  turnsToFit,
  serpentinePiecesFor,
  unitKindOf,
  type PiecePose,
  type SerpentineBend,
  type SerpentineSides,
} from '@/lib/seat-plan-engine';
import { chairsShowAt, openRoom, TABLE_COUNT_M, TABLE_NUMBER_M, tableLabelPlace } from '@/lib/seat-plan-engine/open-room';
import { serpentineMend, setTurnBreaksSerpentine } from '@/lib/seat-plan-engine/serpentine-mend';
import { layoutBackAskWords, type LayoutBackAnswer, type LayoutBackAsk, type LayoutBackSpot, type LayoutBackUndo } from '@/lib/seat-plan-engine/hall-to-event';
import { newTunnelOverlap, tunnelDragTo, tunnelOnTunnel } from '@/lib/seat-plan-engine/tunnels-stand-apart';
import { nearestPick, nextPickUnder, PICK_AGAIN_PX, pickStackAt, pressIsDrag, splitPick, stackPlace, type PickBox } from '@/lib/seat-plan-engine/pick-under';
import { unitSeats } from '@/lib/seat-plan-engine/sets';
import { chairNumberOf, partyChairs, unitChairs, type UnitChair } from '@/lib/seat-plan-engine/chair-order';
import { resolveRoleSet, type RoleSet } from '@/lib/role-sets';
import {
  roleSeatingChoice,
  roleSeatingSetOf,
  roleSeatingSetsFor,
  type RoleSeating,
  type RoleSeatingKey,
} from '@/lib/role-seating';
import { VENDOR_CATEGORY_LABEL, type BoothVendorOption } from '@/lib/vendors';
// Feature C (2D booth footprint + facing): reuse the 3D booth dims + facing
// derivation so the 2D editor and the 3D venue walk agree (no magic numbers,
// one source for "which wall a booth backs onto").
import { BOOTH_FOOTPRINT_M, boothFacingDeg2D } from '@/lib/seating-3d';
import { useSeatingStore, type SeatingSource } from './seating-store';
import { useSeatingWrites } from './seating-writes';
import { acceptArrange, dryRun as askDryRun, previewArrange } from '../seat-plan-calls';
import { SeatArrangePreview, type ArrangePreviewState } from './seat-arrange-preview';
/** What an Accept answers with — named through the calls, so the editor imports no action (it shadows its own writes). */
type AutoArrangeResult = Awaited<ReturnType<typeof acceptArrange>>;
import type { SeatRepair } from '@/lib/seat-plan-preview';
import { SEAT_PLAN_SHOW_VIEW_EVENT } from '@/lib/seat-plan-views';
import { PLAN3D_BOOTH_ADS_ENABLED } from '@/lib/ghost-booths';
import { useSeatingPresence } from './use-seating-presence';
import { editPressAsks, lockSaysViewOnly, touchAsksAgain, useSeatingLock } from './use-seating-lock';
import { useSeatingLiveRefresh } from './use-seating-live-refresh';
import { SeatingLockError } from '../seating-lock-error';
import { usePrefersReducedMotion } from '@/lib/use-responsive';
import { SEAT_WRITE_MAX, fixAllWords, seatCheckFromView, type SeatCheckState, type SeatDryRunFeed, type SeatProblem } from '@/lib/seat-check';
import { SeatCheckLine, SeatCheckSheet } from './seat-check';
import { EASE_SETTLE, QUICK_MS, SHEEN_MS } from '@/lib/motion-table';
import { LIFT_HOLD_MS } from '@/lib/lift';
import { formatCount } from '@/lib/format-number';
import { planTableBadges } from '@/lib/plan-table-badges';
import { hostNameClash, isDefaultTableLabel, renameWrites, tableDisplayNames, withDisplayNames } from '@/lib/table-auto-name';
import { TableNameSheet } from './table-name-row';
import { TableSheetBoundary } from './table-sheet-boundary';
import { guestsViewHref } from '@/lib/guests-views';
import {
  moveTargets,
  nextUnseatedGuest,
  parseSeatPlanPiece,
  planMaxZoom,
  planPress,
  PLAN_ZOOM_MAX_FLOOR,
  resizeFromCorner,
  SEAT_PICK_HINT,
  seatAtChoices,
  seatPlanGuestSections,
  seatPlanHeadline,
  seatPlanPieceKey,
  seatPlanPlaceRows,
  seatPlanPlaceUnits,
  seatPlanRoomName,
  SEAT_NAME_PX,
  SEAT_PLAN_MAP_PIECE,
  starterDraftHint,
  type SeatPlanGuestOptions,
} from '@/lib/seat-plan-details';
import { SeatFaceTray, type FloorDrop, type TrayItem } from './seat-face-tray';
import { FloorStartButtons, FloorStartCard, FloorStartTitle, OverThumbRow, type FloorHall } from './seat-floor-start';
import { AddTableBar, DEFAULT_TABLE_TYPE, type TableDraft } from './seat-floor-add';
import { SeatZoomPill } from './seat-floor-zoom';
import { SeatTapMenu, tapActionLook, type TapMenuButton, type TapMenuHere } from './seat-tap-menu';
import { SeatMiniMap } from './seat-mini-map';
import { findMatches, findPlaceholderOf, rankFound, supplierPickRows, tapMenuFor, type FoundKind, type TapAction, type TapKind } from '@/lib/seat-plan-tap-menu';
import { SeatPlanSteps } from './seat-plan-steps';
import {
  SEAT_EDITING_ELSEWHERE,
  SEAT_EDITING_STARTED,
  SEAT_PLAN_NOT_OPENED,
  SEAT_PLAN_VIEW_ONLY_DENIED,
  seatLockWords,
  seatUnsavedDroppedElsewhere,
  chapterLine,
  editOpensOn,
  notSeatedWords,
  planLanding,
  seatStopOf,
  type SeatStop,
  wrongStepWords,
  type SeatPressKind,
  type SeatStep,
} from '@/lib/seat-plan-steps';
import { SpotChip, SupplierSpotsLegend, supplierSpots } from './seat-floor-spots';
import { SeatRoomLinkContext, type SeatRoomLink, type SeatRoomView } from './seat-room-link';
import { useSeatFloorWrites } from './seat-floor-writes';
import { MoveGuestSheet, SeatToast, type SeatToastSay, PeopleSheet, PhoneSeatPlanFoot, PhoneSeatPlanHead, PhoneTableDock, SeatPlanToolRounds, StudioSeatPlanHead, StudioSeatPlanTools } from './seat-plan-phone';
import { Sheet } from '@/app/_components/sheet';
import { PillSelector } from '@/app/_components/pill-selector';
import { PART_TABLE_GAP_M, RoomSizeSheet, stepWalkway, walkwayMetres, WALKWAY_DEFAULT_M, WALKWAY_MAX_M, WALKWAY_MIN_M } from './room-size-sheet';
import { SEAT_LIST_UNSEATED, type SeatListGuest, type SeatListUnit } from './seat-list';
import { SeatTableBar, type SeatBarAsk } from './seat-table-bar';
import { SeatTablePicker, type PickerRow } from './seat-table-picker';
import { peopleTwoColumns, roomHost, toggleOpenTable, useCardMapOpen, type RoomHost } from '@/lib/seat-plan-room-host';
import { OpenTableMapPicture, SeatOpenTable, type OpenChair, type OpenTableMap } from './seat-open-table';
import type { SeatingRows } from '../../guests/_components/seating-rows-context';
import { setSeatCardPlan } from '../../guests/_components/seat-card-store';
import { KindMark, VipMark } from './vip-mark';
import type { RestoreSeat, SeatScope } from '@/lib/seat-plan-scope';
import {
  SEAT_LOCKED_WORDS,
  isSeatLockedRefusal,
  planSeatDrop,
  seatAllDoneWords,
  seatDropRefusalWords,
  seatDropUnit,
  type SeatAllPlan,
  type SeatDropTarget,
} from '@/lib/seat-list-drop';
import { GuestCardSheet, SHIPPED_GUEST_CARD } from '../../guests/_components/guest-card-sheet';
import { PickMenu as SeatPickMenu } from '../../website/editor/_components/pick-menu';
import { SeatGuestPick, type SeatPickListed } from './seat-guest-pick';
import { GuestAddDoorContext } from '../../guests/_components/guest-add-door';
import { SeatRoomGrid, type RoomGridTable } from './seat-room-grid';
import { seatGridBlock, seatGridRoom } from '@/lib/seat-plan-engine/seat-grid';
import { quickAddGuest } from '../../guests/quick-add-actions';
import { parsePersonName } from '@/lib/person-name-parse';
import { NOT_THROUGH, notThrough } from '@/lib/not-through';
import { SaveNeverAnswered, answerOrGiveUp, answerWithin } from '@/lib/seat-save-gives-up';
import { roomNameStep } from '@/lib/room-name-clears-the-switch';
import { PinCountDoor } from '../../guests/_components/view-summary-cards';
import { useGuestsLens } from '../../guests/_components/guests-lens';
import { guestsFilterMenu } from '../../guests/_components/guests-filter-menu';
import { SEARCH_WAIT_MS, replyFilterMatches } from '@/lib/guest-roster-view';
import type { GuestRow } from '@/lib/guests';
import { createPortal } from 'react-dom';
import type { PickOption } from '../../website/editor/_components/pick-menu-types';
import { BlueprintStudio } from '../../studio/indoor-blueprint/_components/blueprint-studio';
import { InfoTip } from '@/app/_components/info-tip';
import { Badge } from '@/app/_components/badge';
import { resolvePlan3dFacts } from '@/lib/plan3d-control';
import { SeatPlanFacts } from './seat-plan-facts';
import { PillButton, PillTrack } from '@/app/_components/pill-track';
import { DetailsPieceButton, useDetailsEditorOpener, useDetailsPiece } from '../../launch/_components/details-go';
import { useMaker } from '../../launch/_components/maker-context';
import { PickMenu } from '../../website/editor/_components/pick-menu';
import { VenuePartsLayer, type VenuePartSel } from './venue-parts-layer';
import { VenuePartsDock, venuePartName, type VenueDockGroup } from './venue-parts-dock';
import {
  addDivider,
  addVenueDoor,
  doorIsShared,
  freeDoorSpots,
  legacyDoorColumns,
  moveDivider,
  doorsClash,
  removeDivider,
  DANCE_HEIGHT_M,
  sectionBounds,
  roomRectOf,
  floorPieceOf,
  floorPieceUnmoved,
  storedTunnelOf,
  keepFloorPieceInRoom,
  TRUSS_STANDARD_M,
  TUNNEL_M,
  tunnelMaxLengthM,
  tunnelPlaceOf,
  venuePartsChanged,
  venuePartsPostFields,
  venuePartsStateOf,
  venuePartZonesPct,
  venueRoomsOf,
  type VenuePartsState,
  type VenueDoor,
  type VenueRooms,
  BOOTHS_AT_CAP_WORDS,
  FLOOR_BOOTHS_MAX,
  FLOOR_SIGNS_MAX,
  FloorSaveRefused,
  SIGNS_AT_CAP_WORDS,
  serpentineUnitSeats,
  withUnitSeats,
  type PieceSeats,
} from '@/lib/seat-plan-engine';
import { SeatPlanPortal } from './seat-plan-slots';
import { useOneOpen, useOneOpenAnnounce, useOneOpenTakeover } from '@/lib/one-open';
import { SWITCH_BUTTON, SwitchTrack } from '@/app/_components/switch-track';
import { SheetGroup } from '@/app/_components/sheet-groups';

// True when a thrown error is the server lock-guard's "you no longer hold the
// editor lock" signal (SeatingLockError · code 'seating_lock_not_held'). Server
// actions don't preserve the class instance across the RSC boundary, so we
// match defensively: instanceof first (client-thrown / preserved), then the
// error's code, then its message text (dev) — covering prod digests too, where
// the message is replaced but the original copy is unique enough to match.
function isSeatingLockLost(err: unknown): boolean {
  if (err instanceof SeatingLockError) return true;
  if (typeof err !== 'object' || err === null) return false;
  const e = err as { code?: unknown; message?: unknown };
  if (e.code === 'seating_lock_not_held') return true;
  return typeof e.message === 'string' && e.message.includes('locked by someone else on this event');
}

/** 📵 What the plan's notice strip says when a press's request never answered or was refused. */
const SEAT_PLAN_NOT_SAVED = 'Couldn’t save that — please try again.';
/** ⚡ A table drawn before its save answers (walk fault 7): its id until the saved row replaces it. Never sent to a write. */
const PENDING_TABLE = 'saving:';
const isPendingTable = (id: string) => id.startsWith(PENDING_TABLE);
/** 🪑 D · a preview or an Accept that did not go through (seat plan § 4.6): nothing changed, and it says so. */
const ARRANGE_FAILED_WORDS = 'Couldn’t make a plan. Nothing changed.';
/** 🚇 A change that would stand one tunnel on another (review of #8829). */
const TUNNEL_ON_TUNNEL = 'That would put one tunnel on another. Move its door along the wall first.';
/** 🪪 Show ⇅ › On the cards — the keys its two choices wear in the menu, and where this device remembers the pick. */
/** 🏛 The Tables step's "Put the venue’s layout back" row (approved drawing, 20 Nov) — its key among the step's picks. */
const LAYOUT_BACK_KEY = 'hallback';

/** 🧭 How far a dropped table may slide to keep the walkway (the 2 Dec drawing's `settle(list, 1.5)`), metres. Further
 *  than that, the drop is refused with the reason instead. */
const SLIDE_MAX_M = 1.5;
/** 🫥 How long a part's bar takes no press after a new pick: the browser's click that follows the picking tap lands
 *  ~300 ms later on whatever rose under the finger (the 8 Dec wall menu). One beat longer than that. */
const PART_BAR_ARM_MS = 400;
/** ✋ A table's press at the least, whatever the zoom — the venue parts' own (`venue-parts-layer.tsx` `PRESS`), over
 *  the table's own to-scale factor too (`tableScale`: a table is drawn at its true footprint, ~0.12 on a 375 phone). */
const tablePressSize = (tableScale: number) => `calc(44px / (var(--seat-zoom, 1) * ${tableScale}))`;
/** ✋ The same 44 px for a part drawn on the world layer itself (the Stage, the Foyer's label): over the plan's zoom. */
const PLAN_PRESS = 'calc(44px / var(--seat-zoom, 1))';
/** 🪑 A serpentine piece is checked for room at its fullest (6 chairs, both sides), so a later seat never crowds it. */
const SERPENTINE_FIT_CAP = 6;
/** 👁 How light a thing outside the step's focus is drawn (Room · Tables · People — owner 6 Dec 2026). */
const STEP_FADE = 0.35;
/** The same lightness for every room part at once — one class on the world layer, so no part can be missed: the
 *  editor's own parts carry `data-room-part`; the six venue parts carry `data-venue-part` on their presses, and the
 *  pieces drawn BESIDE a press (a standing table's disc, a door's bar on the wall, a section's name) their own marks. */
const ROOM_PARTS_FADED =
  '[&_[data-room-part]]:opacity-[0.35] [&_[data-venue-part]]:opacity-[0.35] [&_[data-venue-standing]]:opacity-[0.35] [&_[data-venue-door-bar]]:opacity-[0.35] [&_[data-venue-section]]:opacity-[0.35]';

// The phone's Type ▾ groups the catalog by kind, in plain words.
const TABLE_KIND_WORD: Record<TableShapeHint, string> = {
  round: 'Round',
  square: 'Square',
  long_banquet: 'Long banquet',
  family_head: 'Family head',
  sweetheart: 'Sweetheart',
  serpentine: 'Serpentine',
};

// Room-size presets: ROOM_PRESETS (lib/seat-plan-details.ts, picked in ./room-size-sheet.tsx) — the phone's status
// line and the A3 print name the room from the same list.

export type SeatingGuest = {
  guest_id: string;
  name: string;
  /** The guest who brought this one (`guests.plus_one_of_guest_id`) — a +1 moves with them. */
  plus_one_of?: string | null;
  /** The short name a Seats › List Names chip wears ("Maria C.", "Tita Odette" — `seatShortName`). */
  short_name?: string | null;
  initials: string;
  photo_url: string | null;
  side: 'bride' | 'groom' | 'both';
  group_id: string | null;
  /** 🪑 Every group the guest is in (`guest_group_memberships`) — what a table's auto name counts (lib/table-auto-name.ts). */
  group_ids?: string[];
  rsvp_status: string;
  seated_table_id: string | null;
  seat_number: number | null;
  // Smart seat-plan Phase 4: this guest's seat is locked (pinned) — lock-and-fill
  // keeps it fixed and seats everyone else around it.
  seat_locked: boolean;
  /** 🪑 Who placed this seat (lib/seat-why.ts) — absent / null = not recorded. */
  seat_placed_by?: SeatPlacedBy | null;
  seat_placed_at?: string | null;
  // Role taxonomy (0001) — drives the popup's "Role" picker tab via roleTier().
  role: string;
  /** 🪑 The role in this couple's words ("Principal Sponsor", "Bride's Crew") — the People step's Role filter. */
  role_label?: string | null;
  group_category: string;
  // Catering data (0001 RSVP) — surfaced on the picker rows + list view; the
  // caterer report aggregates it per table unit.
  meal_preference: string | null;
  dietary_restrictions: string | null;
  // Explicit priority-tier override (1–4); null = derived from role/group.
  seating_priority: number | null;
};

export type SeatingGroup = {
  group_id: string;
  label: string;
  color: string;
  member_count: number;
};

type Props = {
  eventId: string;
  // Iteration 0053 P4 Unit 6: the event's role-set key (string, RSC-serializable).
  // The editor re-resolves it client-side to tier/label by the event type.
  roleSetKey: string;
  /** The Auto Arrange "sit together" switch labels, already in the couple's own
   *  role words (built on the server by lib/role-seating-labels.ts, so this lazy
   *  chunk never imports the role-word modules). Absent = the set's key. */
  roleSeatingLabels?: Partial<Record<RoleSeatingKey, string>> | null;
  // Chinese (Tsinoy) tradition avoids table number 4 (四 ≈ 死). ADVISORY ONLY:
  // when true, a manual "Table 4" (ones-digit-4) shows a gentle notice but the
  // save still proceeds. Derived from isChineseWedding() in the page (primary OR
  // secondary Chinese rite). Optional → non-Chinese events behave identically.
  chineseTradition?: boolean;
  tables: EventTableRow[];
  guests: SeatingGuest[];
  groups: SeatingGroup[];
  floorPlan: FloorPlanRow;
  /** The booked venue's OWN stated room size, or null. Present only when the
   *  couple has not sized their room yet — the page decides that, so this
   *  component never has to reason about whose number wins. */
  suggestedRoomSize?: { widthM: number; lengthM: number; vendorName: string } | null;
  booths: FloorBoothRow[];
  signs: FloorSignRow[];
  // Booth picker (decision #9): the event's BOOKED vendors — the only vendors
  // the couple may drop as a booth. Empty when nothing's booked yet.
  bookedVendors: BoothVendorOption[];
  // Keep-apart rules (smart seat-plan Phase 3) — couple-private guest pairs.
  constraints: KeepApartRule[];
  // Who I am, for live presence (cursors + "editing Table N" rings).
  me: { id: string; name: string };
  // ── Scroll-less frame (council verdict 2026-07-15): the page header's stats,
  // the two seating policies, the walkthrough link, and the day-of / walima /
  // capacity banners moved into the editor's command bar + banner slot, so the
  // data they need arrives as props. ─────────────────────────────────────────
  eventDate: string | null;
  /** ⏱ The Day's two instants from the server's one clock (lib/event-clock.ts). Absent → `eventDate`, read on the
   *  venue fallback zone (never the browser's). */
  theDay?: TheDayInstants | null;
  /** 🪑 Has the event's day begun (Manila)? From then guests always see their
   *  seats — `seatDayHasCome` in lib/guests-may-see-seats.ts, read server-side. */
  seatDayHasCome?: boolean;
  /**
   * 🧊 The 3D Plan's facts that the plan itself does not hold (owner 2026-10-29, *"put it behind (i)"*) — read by the
   * page: the event's link and time zone, whether that read succeeded, and how many guests made an avatar (`null` =
   * that count was not read, so the fact says "—", never 0). Omitted (a lab): the same honest "—".
   */
  plan3d?: { slug: string | null; timezone: string | null; eventMeasured: boolean; withAvatar: number | null };
  /** Walima gender-separation advisory (null when not requested). */
  genderSeparationNote: string | null;
  /** How many non-declined guests exceed total effective seats (0 = enough). */
  /** 🏛 The booked venue's hall, when it drew one on its Spaces and it is not on this floor yet — "Start from this hall"
   *  comes first then (owner 2026-11-20, pick 2). ⚠ NO PAGE HANDS THIS YET: an event has no link to a shop's hall
   *  (`vendor_units`) and a couple cannot read one. Until that path exists it is null and the floor starts without it. */
  venueHall?: FloorHall | null;
  seatShortfall: number;
  nonDeclinedCount: number;
  totalSeats: number;
  autoplaceEnabled: boolean;
  adjacencyEnabled: boolean;
  /** RSVP-confirmed guests (stats chip "reserved" framing). */
  reservedCount: number;
  /** Reserved guests still without a chair (stats chip "to seat"). */
  toSeatReserved: number;
  /** The two policy toggles are plain server-action forms, passed down verbatim. */
  setSeatingAutoplace: (formData: FormData) => void | Promise<void>;
  setSeatingGroupAdjacency: (formData: FormData) => void | Promise<void>;
  /**
   * 🏷 "Show supplier suggestions in 3D" (the dashed ghost booths, flag `NEXT_PUBLIC_PLAN3D_BOOTH_ADS`). Its switch left
   * the 3D room when the room became view-only (owner 2026-10-30) and lives here with the other seat settings. Absent
   * (undefined) = the flag is off or the page did not read it — no switch is drawn.
   */
  ghostBoothsEnabled?: boolean;
  /**
   * 🏷 The suggestions the room draws (not booked, not "Not needed"), each with its own "Not needed" under the switch —
   * owner-locked 2026-07-08, "per-booth dismissible". null = the booking list was not read (or not by somebody who
   * reads all of it): nothing is listed, because a list from an unread booking list would offer what they booked.
   */
  ghostBoothSuggestions?: { category: string; label: string }[] | null;
  /** How many the couple marked "Not needed" that "Show the N you hid" would bring back — never one they booked since. */
  ghostBoothsHidden?: number;
  /** Initial view — 'list' when the lab's mirrored segment links here (?view=list). */
  initialView?: 'plan' | 'list';
  /** 🪜 The seated chapter's own name ("Reception") — the steps strip's "For the Reception". Null: no chapter named. */
  seatChapter?: string | null;
  /**
   * 🪑 DETAILS › YOUR EVENT › SEAT PLAN (owner 2026-09-28, DECISION_LOG "THE
   * SEAT PLAN MOVES INTO DETAILS AND WEARS THE THREE COLUMNS"). Present only
   * when the Maker draws this editor: the SAME component, the same state and
   * the same saves — only its shell is re-split into the Maker's three parts
   * (the place's elements left, the plan middle, the guests right). Absent,
   * the standalone page is exactly as it was.
   */
  details?: SeatingDetailsShell | null;
  /** 🏛 Whose plan this is: an event (the default) or a venue's own hall in Spaces (seat plan PR2, option B). */
  source?: SeatingSource | null;
  /**
   * ✦ Seat plan S — the engine's DRY RUN (L11, `DryRunView`): suggestions for cards with empty seats and the seat check's
   * problems. `first` = the page's own read (the first paint asks nothing); after every change the editor asks again
   * through `load` (default: `dryRun(eventId)` in seat-plan-calls.ts, an intent of `autoArrange`). Absent → the smart
   * layer draws NOTHING: no strip, no line, no switch — never a false "All good". A failed view or a rejection is the
   * honest "Couldn't check seats · Try again".
   */
  dryRun?: SeatDryRunFeed | null;
  /**
   * 🪑 The preview's two engine calls (seat plan § 4.6 · D). Absent: the shipped `previewArrange` / `acceptArrange`
   * (seat-plan-calls.ts, intents of the existing `autoArrange` action). The lab passes stand-ins (plain client data).
   */
  arrangeCalls?: { preview?: typeof previewArrange; accept?: typeof acceptArrange } | null;
};

export type SeatingDetailsShell = {
  /** The 3D lab page, streamed in — present only while 3D is the view (`?seat=3d`). */
  lab: React.ReactNode | null;
  /** The sides in the event type's own words and order; null → the seated are listed by group. */
  sides: SeatPlanGuestOptions['sides'];
  /** Open on the Guests' map (the Indoor Blueprint's old address lands here, `?seat=map`). */
  part?: 'map' | null;
  /** 📐 F · the address's own `seat=` (`3d` · `map` · `room` · `tables`), read by `planLanding`: view or Edit, and where. */
  seat?: string | null;
  /**
   * 🗂 R4 · Guests › Seats: the 3D room is streamed WITH the page (`lab`, always) and opened here, in place — a client
   * switch, no new request (owner 2026-10-29, *"fastest load and fewest requests"*). `open3d`: the address asked for it
   * (`?seat=3d`). Its code loads the first time it is opened, and it stays mounted after.
   */
  open3d?: boolean;
  /**
   * 🗂 R4 (owner 2026-10-27/28, "GUESTS = LIST · MAP · SEATS · MARCH"): `guests` — drawn by Guests › Seats, not the
   * Maker. The SAME editor and the same three parts; only who holds the columns changes: Guests' own Seats view draws
   * the two slots (`seat-plan-in-guests.tsx`), the plan is always on screen there, and a phone gets the Studio's phone
   * seat plan (the map the screen, the people a pull-up sheet) — the shipped approved frames, never a new layout.
   */
  host?: 'maker' | 'guests';
};

const NEUTRAL = '#B7B1A6';

// The booth picker's "Stations" section — the NON-vendor fixtures the couple
// places directly (Front Desk + a generic custom booth). Every OTHER booth type
// is now driven by a booked vendor's category (chosen from "Your booked
// vendors"), so it is deliberately omitted from the manual station list.
const STATION_BOOTHS = BOOTH_CATALOG.filter(
  (c) => c.type === 'registration_desk' || c.type === 'custom',
);

// Chinese (Tsinoy) tradition avoids the number 4 (四 sounds like 死, "death").
// ADVISORY copy only — surfaced via setNotice when a Chinese-wedding couple names
// a table with a ones-digit-4 number. We never block the save; the couple may
// keep "Table 4" if they insist.
const TABLE_FOUR_ADVISORY =
  'Heads up: many Chinese families avoid table number 4 (四 sounds like 死). You can still use it.';

type LocalPos = { x: number; y: number };

// Optimistic seating ops — applied instantly client-side, then reconciled when
// the server action's revalidation lands (so seating/unseating feels instant).
type GuestSeatOp =
  | { type: 'seat'; guestId: string; tableId: string; seat: number | null }
  | { type: 'unseat'; guestId: string }
  | { type: 'seatGroup'; ids: string[]; tableId: string }
  | { type: 'priority'; guestId: string; value: number | null }
  | { type: 'lock'; guestId: string; locked: boolean };

// Default placement for an un-positioned table — shared with the PDF + day-of
// map (lib/seating) so the layout matches everywhere.
const defaultGrid = defaultTablePosition;

/**
 * 📐 A box in LAYOUT pixels. Inside a full screen still zooming open (a hall's floor plan, risen from its Spaces sheet)
 * `getBoundingClientRect` is the scaled first frame: tables placed or framed against it land metres apart and stay
 * there. Each axis is brought back by the painted ÷ layout ratio of `ref` (the canvas); unscaled — the couple's page —
 * the box comes back exactly as painted.
 */
function layoutRectOf(el: HTMLElement, ref: HTMLElement = el): { left: number; top: number; width: number; height: number } {
  const r = el.getBoundingClientRect();
  const p = ref === el ? r : ref.getBoundingClientRect();
  const kx = ref.offsetWidth > 0 && Math.abs(p.width - ref.offsetWidth) >= 1 ? p.width / ref.offsetWidth : 1;
  const ky = ref.offsetHeight > 0 && Math.abs(p.height - ref.offsetHeight) >= 1 ? p.height / ref.offsetHeight : 1;
  return { left: r.left / kx, top: r.top / ky, width: r.width / kx, height: r.height / ky };
}

/** 🏛 What a venue's own hall can place (seat plan PR2): tables and its doors. Booths, signs, the dance floor and a
 * cocktail room belong to an event. */
const VENUE_ADD_KINDS: ReadonlySet<string> = new Set(['table', 'entrance', 'service']);
/** 🏛 The Room step's rows for the six venue parts (drawing 5 Dec: "In the room" then "On the walls"). */
const VENUE_PART_ROWS: ReadonlyArray<{ key: 'standing' | 'coffee' | 'chair' | 'tunnel' | 'truss' | 'door' | 'divider'; label: string }> = [
  { key: 'standing', label: 'Standing table' },
  // 🛋 Owner 6 Dec 2026 ("allow to add … chairs, stand tables, coffee table (for hotels)" → the couple's seat plan,
  // Room step): the same free-standing part as a standing table, another kind (`FLOOR_PIECES`). Never a seat.
  { key: 'coffee', label: 'Coffee table' },
  { key: 'chair', label: 'Chair' },
  { key: 'tunnel', label: 'Tunnel' },
  { key: 'truss', label: 'Truss · ceiling design' },
  { key: 'door', label: 'Door' },
  { key: 'divider', label: 'Section divider' },
];

export function SeatingEditor({
  eventId,
  roleSetKey,
  roleSeatingLabels = null,
  chineseTradition = false,
  tables: tablesProp,
  guests: guestsProp,
  groups,
  floorPlan,
  suggestedRoomSize = null,
  booths: boothsProp,
  signs: signsProp,
  bookedVendors,
  constraints: constraintsProp,
  me,
  eventDate,
  theDay = null,
  seatDayHasCome = false,
  plan3d,
  genderSeparationNote,
  venueHall = null,
  nonDeclinedCount,
  autoplaceEnabled,
  adjacencyEnabled,
  reservedCount,
  toSeatReserved,
  setSeatingAutoplace,
  setSeatingGroupAdjacency,
  ghostBoothsEnabled,
  ghostBoothSuggestions = null,
  ghostBoothsHidden = 0,
  initialView = 'plan',
  seatChapter = null,
  details = null,
  source = null,
  dryRun = null,
  arrangeCalls = null,
}: Props) {
  // 🏛 A venue's own hall (Spaces): no guests, no lock, no live presence, no publish/print/3D — the same editor otherwise.
  const isVenue = source?.kind === 'venue';
  /* 🔒 ROOMS ARE LOCKED BY THE VENUE (owner 6 Dec 2026, on the Cale-Ice plan after the Foyer was dragged off its spot:
     *"they keep getting misplaced. rooms are locked by venue."*). A room — the hall and the second room (the cocktail
     area, "Foyer") — is never moved or resized by a drag here: no drag on the room's label, no resize grip, no wall grips,
     no "With entrance" re-dock. Its size is typed in the Room size sheet. Only the venue's own editor drags rooms. The
     PARTS in a room still move, and move freely from one room to the other (`inRooms`). */
  const roomsLocked = !isVenue;
  // 🪑 Every save goes through the seat plan's store (`seating-store.ts`): a venue host's writes, else the event's
  // shipped actions (the app never provides a store under app/dashboard, so an event runs exactly as before).
  const venueStore = useSeatingStore();
  // Every write by its call's own name, from the ONE resolver (`seating-writes.ts`): the hall's store, else the event's
  // shipped action. `venueStore` stays for the hall-only call (`venueTable`).
  const {
    addSeatingConstraint,
    assignGroup,
    assignGuest,
    swapSeats,
    autoArrange,
    buildSeatingDraft,
    createTable,
    deleteTable,
    lockAndFill,
    removeSeatingConstraint,
    toggleSeatLock,
    publishSeating,
    unpublishSeating,
    stampTableSigns,
    saveBooths,
    saveFloorPlan,
    savePriorityOrder,
    commitWeld,
    saveSigns,
    saveVenuePhotoVisibility,
    seatRoleAtTable,
    setGuestSeatingPriority,
    setTableSeat,
    unassignGuest,
    linkTables,
    unlinkTable,
    updateTableLabel,
    updateTablePosition,
    updateTableRotation,
    updateTableType,
    swapTableOccupants,
    setGhostBoothsEnabled,
    guestSeatView,
    saveEntrance,
  } = useSeatingWrites();
  // Iteration 0053 P4 Unit 6: the event's role set drives seating tiers + labels.
  // Pure client-safe lookup; wedding → WEDDING_ROLE_SET (byte-identical). Declared
  // first so the priority-order useState initializer below can read it.
  const roleSet = useMemo(() => resolveRoleSet(roleSetKey), [roleSetKey]);
  // Optimistic overlays: a seat/unseat/delete shows immediately, then the
  // server action revalidates and these reconcile to the authoritative data.
  /* ↩ Tables deleted by a swipe (or a Delete), waiting out the Undo window (owner 2026-11-03, "SWIPE LEFT TO DELETE ON
     EVERY LIST ROW"): gone from the plan at once, and everyone at them shown unseated — exactly what the delete's
     ON DELETE CASCADE will do when it is written. Undo brings them back with nothing written. */
  const [heldTables, setHeldTables] = useState<ReadonlySet<string>>(() => new Set());
  /* 🪑 SEAT CHANGES WAIT FOR DONE (owner 10 Dec 2026, DECISION_LOG 2026-12-10; drawing PR #8958): every seat change —
     seat, move, swap, remove, seat a group, lock, Auto arrange, Fill the rest, Seat everyone again, Clear all seats, Clear
     this table, a chair taken away — goes into ONE waiting list (`lib/seat-plan-pending.ts`) and NOTHING is written until
     Done (or Save in the leave question, or ⌘S). The plan draws the saved seats with the list laid over them; Discard
     changes drops the list. Undo is gone from the seat plan: nothing is saved yet, so there is nothing to undo.
     🔒 seating/_components/a-seat-change-writes-nothing-before-done.test.ts */
  const [waitingAll, setWaiting] = useState<PendingSeatChange[]>([]);
  /** The SAVED seats (a held table delete already counted out) — what the net count and the dashed rings compare with. */
  const guestsSaved = useMemo(
    () =>
      heldTables.size === 0
        ? guestsProp
        : guestsProp.map((g) => (g.seated_table_id && heldTables.has(g.seated_table_id) ? { ...g, seated_table_id: null, seat_number: null } : g)),
    [guestsProp, heldTables],
  );
  const tablesSaved = useMemo(
    () => (heldTables.size === 0 ? tablesProp : tablesProp.filter((t) => !heldTables.has(t.table_id))),
    [tablesProp, heldTables],
  );
  /* 🗑 A TABLE DELETED WITH CHANGES STILL WAITING (26 Dec 2026): the list kept naming it, the server refused, and Done was
     blocked every time after. `waiting` is the list SETTLED on the plan as it is now (`settleSeatChanges`): its people go
     back to "To seat", its chairs are dropped, and a guest who declined meanwhile takes no seat. Derived, never stored, so
     Undo on the table brings its changes back. Gone = held for deletion, or on the plan before and not now: a table just
     made and not read back yet is NOT gone. 🔒 lib/seat-plan-settle.test.ts */
  const seenTables = useRef<Set<string>>(new Set());
  for (const t of tablesProp) seenTables.current.add(t.table_id);
  const waiting = useMemo(() => {
    const here = new Set(tablesSaved.map((t) => t.table_id));
    const gone = new Set([...heldTables, ...seenTables.current].filter((id) => !here.has(id)));
    return settleSeatChanges(waitingAll, guestsSaved, tablesSaved, gone, guestsNotComing(guestsSaved));
  }, [waitingAll, guestsSaved, tablesSaved, heldTables]);
  const waitingRef = useRef(waiting);
  waitingRef.current = waiting;
  const guestsBase = useMemo(() => overlaySeatChanges(guestsSaved, waiting), [guestsSaved, waiting]);
  const tablesBase = useMemo(() => overlayChairs(tablesSaved, waiting), [tablesSaved, waiting]);
  const [guests, applyGuestOpt] = useOptimistic(guestsBase, (state: SeatingGuest[], op: GuestSeatOp) =>
    // The seat ops are the waiting list's own reducer (`applySeatOp`), a priority included (seat plan 2a).
    applySeatOp(state, op),
  );
  const guestsNowRef = useRef(guests);
  guestsNowRef.current = guests;
  const [tables, applyTableOpt] = useOptimistic(
    tablesBase,
    (
      state: EventTableRow[],
      op: { type: 'delete'; id: string } | { type: 'chair'; id: string; seat: number; removed: boolean } | { type: 'kind'; id: string; kind: TableKind } | { type: 'capacity'; id: string; capacity: number } | { type: 'add'; row: EventTableRow },
    ) =>
      op.type === 'add'
        ? [...state, op.row]
        : op.type === 'delete'
        ? state.filter((t) => t.table_id !== op.id)
        : op.type === 'capacity'
          ? state.map((t) => (t.table_id === op.id ? { ...t, capacity: op.capacity, removed_seats: [] } : t))
        : op.type === 'kind'
          ? state.map((t) => (t.table_id === op.id ? { ...t, table_kind: op.kind, is_vip: op.kind === 'vip' } : t))
          : state.map((t) => {
            if (t.table_id !== op.id) return t;
            const next = removedSeatSet(t.removed_seats, t.capacity);
            if (op.removed) next.add(op.seat);
            else next.delete(op.seat);
            return { ...t, removed_seats: [...next].sort((a, b) => a - b) };
          }),
  );
  /* 🪑 A JOINED SET'S SEAT COUNT MOVES AT THE PRESS (live fault 4 Dec, RAGE_TAP "One seat less" ×3): a set or serpentine
     saved its new count in one server round and the number stood still until it came back, so the − was pressed again
     and again. The pressed count shows at once and the unit's − and + wait, grey, until the save answers; a refused or
     failed save drops it (the transition ends) and the count is the saved one again. Keyed by the unit's key. */
  const [unitSeatsOpt, applyUnitSeatsOpt] = useOptimistic(
    {} as Record<string, number>,
    (state: Record<string, number>, op: { key: string; seats: number }) => ({ ...state, [op.key]: op.seats }),
  );
  /* 🪑 THE NAME EACH TABLE SHOWS (owner R6, seat plan § 4.3) — read live from who sits there through the ONE reader,
     `tableDisplayNames` (lib/table-auto-name.ts), so it follows every seat, unseat, move and auto arrange at once. */
  const nameInputs = useMemo(
    () => ({
      seated: guests.flatMap((g) => (g.seated_table_id ? [{ guest_id: g.guest_id, table_id: g.seated_table_id }] : [])),
      groups: {
        labels: groups.map((g) => ({ group_id: g.group_id, label: g.label })),
        members: guests.flatMap((g) => (g.group_ids ?? (g.group_id ? [g.group_id] : [])).map((group_id) => ({ guest_id: g.guest_id, group_id }))),
        broughtBy: guests.map((g) => ({ guest_id: g.guest_id, plus_one_of_guest_id: g.plus_one_of ?? null })),
      },
    }),
    [guests, groups],
  );
  const shownNames = useMemo(() => tableDisplayNames(tables, nameInputs.seated, nameInputs.groups), [tables, nameInputs]);
  /** The name a table SHOWS (its auto name, or the host's) — every word on this screen that names a table reads this. */
  const nameOf = (t: { table_id: string; table_label: string }): string => shownNames.get(t.table_id) ?? t.table_label;
  const [nameSheetFor, setNameSheetFor] = useState<string | null>(null);
  // 🪑 Each table's short name on the plan, unique across the room: its number, else its initials (lib/plan-table-badges) —
  // taken from the name the table SHOWS, so the badges stay unique on the auto names too.
  // 🪑 A serpentine of many pieces wears ONE badge (on its first piece), so it reads as one table, never "9A · 9B · 9C".
  const planBadges = useMemo(() => {
    const serpUnits = new Map<string, EventTableRow[]>();
    for (const t of tables) if (t.link_group_id) serpUnits.set(t.link_group_id, [...(serpUnits.get(t.link_group_id) ?? []), t]);
    const quiet = new Set<string>();
    for (const members of serpUnits.values()) {
      if (members.length > 1 && unitKindOf(members) === 'serpentine') members.slice(1).forEach((m) => quiet.add(m.table_id));
    }
    return planTableBadges(withDisplayNames(tables.filter((t) => !quiet.has(t.table_id)), shownNames));
  }, [tables, shownNames]);

  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    kind: 'table' | 'stage' | 'entrance' | 'service' | 'speakers' | 'dance' | 'cocktail' | 'booth' | 'sign' | 'vpart';
    id: string;
    sx: number;
    sy: number;
    moved: boolean;
  } | null>(null);
  // SNAP-BACK DROP RULE (owner 2026-07-17 · "undroppable when overlap"). The
  // dragged table (or linked unit) follows the pointer FREELY; enforcement is at
  // RELEASE — an invalid drop is NO drop and returns to the drag-START pose.
  //  · `dragStartRef` — the moved unit's start pose(s), captured once per gesture
  //    (the shared #3358 baseline pattern, extended to carry the full pose set),
  //    so the release can restore exactly where the drag began.
  //  · `dragInvalid` — per-frame legality of the current drag pose; drives the
  //    warm-red ring/tint so refusal is legible BEFORE release (gold when valid).
  //  · `snapBackIds` — tables mid-return; they get the kit-ease left/top
  //    transition (~280 ms) instead of the usual 140 ms so the bounce-back reads
  //    as a deliberate refusal (instant under reduced motion).
  const dragStartRef = useRef<Record<string, LocalPos> | null>(null);
  /* 🔄 THE TURN A DRAG GAVE (owner 6 Dec 2026: *"when a long,serpentine or any table is being drag, it should be able to
     auto rotate to fit in spaces"*). Taken once per drag: the angle the table was picked up at (`from`), each member's
     angle before the drag (`prev`, so a refused or cancelled drop puts every one back), a joined set's layout at the
     start (`snap`, so a set turns round its own middle), and the turn shown now (`rot` — an angle for one table, a turn
     for a set; null = none). `turnToFit` (lib/seat-plan-engine) picks it: none while the table fits as it is. */
  const dragTurnRef = useRef<{
    id: string;
    from: number;
    rot: number | null;
    prev: Record<string, number | undefined>;
    snap: GroupSnap | null;
  } | null>(null);
  const [dragInvalid, setDragInvalid] = useState(false);
  const [snapBackIds, setSnapBackIds] = useState<ReadonlySet<string>>(() => new Set());
  // `markerStartRef` is the zone/marker/booth/sign twin of dragStartRef — the start pose an invalid release returns to.
  const lastPointerRef = useRef<{ cx: number; cy: number }>({ cx: 0, cy: 0 });
  const markerStartRef = useRef<{ kind: string; pos: { x: number; y: number } } | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [isPending, startTransition] = useTransition();

  // Floor-plan kit (all coords/sizes are percent of the canvas): a resizable
  // stage, the main entrance, an optional service door, and a resizable
  // dance-floor zone that tables can't be dropped inside.
  const [stage, setStage] = useState({
    x: floorPlan.stage_x,
    y: floorPlan.stage_y,
    w: floorPlan.stage_w,
    h: floorPlan.stage_h,
  });
  const [entrance, setEntrance] = useState({
    enabled: floorPlan.entrance_enabled,
    x: floorPlan.entrance_x,
    y: floorPlan.entrance_y,
    // Door (shallow) vs walk-through (deeper, back flush to the nearest wall).
    // Schema value stays 'tunnel'; the UI labels it "Walk-through".
    kind: floorPlan.entrance_kind,
    depthM: floorPlan.entrance_depth_m,
  });
  const [serviceDoor, setServiceDoor] = useState({
    enabled: floorPlan.service_entrance_enabled,
    x: floorPlan.service_entrance_x,
    y: floorPlan.service_entrance_y,
  });
  /* 🔊 SPEAKERS (seat plan § 4.7 · E): placed like the Service door; the engine keeps Elders tables away from it
     (`seatRoomPoints` › `elderTableOrder`). Saved with the floor, but only when it changed here (`speakersSaved`), so an
     editor that never touched the speakers can't put another host's back (`seatPlanSettingsFrom` writes only what's sent). */
  const [speakers, setSpeakers] = useState({
    enabled: floorPlan.speakers_enabled,
    x: floorPlan.speakers_x,
    y: floorPlan.speakers_y,
  });
  const speakersSaved = useRef(speakers);
  /* 📐 EVERY PART HAS A SIZE (Room step, owner 2 Dec "Yes, both"): the floor row's part sizes, metres or null (the
     default footprint). Saved with the floor, only when changed here (`floorSizesSaved`, the speakers' pattern). Booths
     and signs carry theirs on their own rows. */
  const [floorSizes, setFloorSizes] = useState({
    speakers: { w: floorPlan.speakers_width_m, l: floorPlan.speakers_length_m },
    entrance: { w: floorPlan.entrance_width_m, l: null as number | null },
    service: { w: floorPlan.service_entrance_width_m, l: null as number | null },
  });
  const floorSizesSaved = useRef(floorSizes);
  const [dance, setDance] = useState({
    enabled: floorPlan.dance_enabled,
    x: floorPlan.dance_x,
    y: floorPlan.dance_y,
    w: floorPlan.dance_w,
    h: floorPlan.dance_h,
  });
  // Cocktail / waiting-area room — a SECOND room on the same canvas (sits
  // outside the reception walls). Booths place inside; tables/chairs blocked.
  const [cocktail, setCocktail] = useState({
    enabled: floorPlan.cocktail_enabled,
    x: floorPlan.cocktail_x,
    y: floorPlan.cocktail_y,
    w: floorPlan.cocktail_w,
    h: floorPlan.cocktail_h,
    label: floorPlan.cocktail_label,
    vendorEdit: floorPlan.cocktail_vendor_edit,
    // Dock mode: when linked, the room docks beside the reception at the
    // entrance door with a drawn doorway (arrive→register→enter).
    linked: floorPlan.cocktail_linked,
  });
  /* 🏛 THE SIX VENUE PARTS (owner 5 Dec 2026, drawing `seat_plan_venue_parts_2026-12-05`): sections, doors, standing
     tables, round / raised dance floor, tunnels, truss — read once through the engine (`venuePartsStateOf`; a plan that
     never saved them reads its Entrance + Service door and Walk-through as they were). Saved with the floor, only what
     changed here (`venuePartsChanged` against `vpartsBase`). The couple's plan only: a venue's own hall keeps its doors
     in Spaces' storage. */
  const [vparts, setVparts] = useState<VenuePartsState>(() => venuePartsStateOf(floorPlan));
  const vpartsBase = useRef(vparts);
  const vpartsRef = useRef(vparts);
  vpartsRef.current = vparts;
  const vpartsDragStart = useRef<VenuePartsState | null>(null);
  // True when a booth centre sits inside the cocktail room (used to tag the
  // booth's zone on save — geometry is the source of truth).
  const inCocktail = (bx: number, by: number) =>
    cocktail.enabled &&
    Math.abs(bx - cocktail.x) <= cocktail.w / 2 &&
    Math.abs(by - cocktail.y) <= cocktail.h / 2;
  // Vendor booths (Photo Booth, Mobile Bar, …) — perimeter-anchored markers.
  // New booths get a tmp- id until the next save returns real rows; the prop
  // re-syncs local state whenever there's nothing unsaved (boothsDirty=false),
  // so a server revalidation can't clobber an in-flight drag.
  const [booths, setBooths] = useState<FloorBoothRow[]>(boothsProp);
  const [boothsDirty, setBoothsDirty] = useState(false);
  const boothsDirtyRef = useRef(false);
  boothsDirtyRef.current = boothsDirty;
  const tmpBoothSeq = useRef(0);
  /* 👥 The booths (and signs, and floor) this editor STARTED FROM — sent as each save's base, so only what it changed
     is written and a booth the other host added is never deleted here (owner 2026-10-18, two hosts never overwrite). */
  const boothsBase = useRef(boothsProp);
  useEffect(() => {
    if (!boothsDirtyRef.current) {
      setBooths(boothsProp);
      boothsBase.current = boothsProp;
    }
  }, [boothsProp]);
  // Wayfinding signs (rotatable arrow + label) — same local-state-then-save
  // model as booths: tmp- ids until the next save returns real rows.
  const [signs, setSigns] = useState<FloorSignRow[]>(signsProp);
  const [signsDirty, setSignsDirty] = useState(false);
  const signsDirtyRef = useRef(false);
  signsDirtyRef.current = signsDirty;
  const tmpSignSeq = useRef(0);
  const signsBase = useRef(signsProp);
  useEffect(() => {
    if (!signsDirtyRef.current) {
      setSigns(signsProp);
      signsBase.current = signsProp;
    }
  }, [signsProp]);
  // Dock the cocktail room beside the reception at the entrance door: cross-axis
  // aligned to the door, out-axis pushed GAP + half-extent outside the wall
  // nearest the entrance. Coordinates may exceed 0–100 (the room lives OUTSIDE
  // the reception; the server clamp is widened to match).
  const dockCocktail = (
    c: { x: number; y: number; w: number; h: number },
    en: { x: number; y: number },
  ): { x: number; y: number } => {
    const GAP = 6;
    const dTop = en.y;
    const dRight = 100 - en.x;
    const dBottom = 100 - en.y;
    const dLeft = en.x;
    const min = Math.min(dTop, dRight, dBottom, dLeft);
    if (min === dTop) return { x: en.x, y: en.y - (GAP + c.h / 2) };
    if (min === dRight) return { x: en.x + (GAP + c.w / 2), y: en.y };
    if (min === dBottom) return { x: en.x, y: en.y + (GAP + c.h / 2) };
    return { x: en.x - (GAP + c.w / 2), y: en.y };
  };
  // Live floor-plan geometry for the booth perimeter rules (lib/seating).
  const boothFp = () => ({
    stage_x: stage.x,
    stage_y: stage.y,
    stage_w: stage.w,
    stage_h: stage.h,
    entrance_enabled: entrance.enabled,
    entrance_x: entrance.x,
    entrance_y: entrance.y,
    service_entrance_enabled: serviceDoor.enabled,
    service_entrance_x: serviceDoor.x,
    service_entrance_y: serviceDoor.y,
  });
  // Feature A — stage / dance-floor WALL-SNAP. Booths already hug the perimeter
  // (clampBoothToPerimeter); the stage + dance rects moved freely. When a rect's
  // nearest edge comes within WALL_SNAP_TOL of a room wall (0 / 100 %), snap that
  // EDGE flush to the wall — axis-independent, using the rect's own width/height.
  // Percent units + a small tolerance mirror the booth perimeter clamp's
  // wall-hug convention (lib/seating), so it reads consistently. These rects
  // have no facing, so there is no rotation — only an x/y translate. Away from a
  // wall the rect keeps following the cursor untouched.
  const WALL_SNAP_TOL = 4; // percent of the canvas (≈ the booth WALL_INSET feel)
  const snapRectToWalls = (cx: number, cy: number, w: number, h: number) => {
    let x = cx;
    let y = cy;
    const halfW = w / 2;
    const halfH = h / 2;
    if (Math.abs(cx - halfW) <= WALL_SNAP_TOL) x = halfW; // left edge → wall 0
    else if (Math.abs(100 - (cx + halfW)) <= WALL_SNAP_TOL) x = 100 - halfW; // right edge → wall 100
    if (Math.abs(cy - halfH) <= WALL_SNAP_TOL) y = halfH; // top edge → wall 0
    else if (Math.abs(100 - (cy + halfH)) <= WALL_SNAP_TOL) y = 100 - halfH; // bottom edge → wall 100
    return { x, y };
  };
  // Drag-resize of the stage / dance-floor (SE grip, NW corner anchored) and
  // of the venue walls. Self-contained pointer handlers on the grips; the
  // pxPerMeter is FROZEN at wall-grab so the canvas resizing mid-drag can't
  // feed back into the drag math.
  const rectDragRef = useRef<{
    kind: 'stage' | 'dance' | 'cocktail';
    startX: number;
    startY: number;
    startW: number;
    startH: number;
    sx: number;
    sy: number;
  } | null>(null);
  const wallDragRef = useRef<{
    edge: 'e' | 's' | 'se';
    startW: number;
    startL: number;
    sx: number;
    sy: number;
    ppm: number;
  } | null>(null);
  const [wallSettled, setWallSettled] = useState(0);
  // Live alignment guides while dragging a table: when the dragged centre
  // lines up with another table's centre (or the room centreline) we snap to
  // it and draw a hairline. Ref (not state) — the drag already re-renders per
  // move via setPositions, so the render below just reads the latest value.
  const guidesRef = useRef<{ x: number | null; y: number | null }>({ x: null, y: null });
  /** The table a dragged table is lined up with right now (`snapToLines`) — named beside it while the drag runs. */
  const linedWithRef = useRef<string | null>(null);
  // Venue dimensions (metres) → render the room + tables to scale.
  // The couple's own room wins; the booked venue's stated size is the fallback,
  // and the historical 20×30 is the fallback of last resort.
  //
  // ⚠ `suggestedRoomSize` is non-null ONLY when the page already established the
  // couple has not sized their room — so there is no precedence to re-decide
  // here, and no way for this component to overwrite work in progress.
  const [venue, setVenue] = useState({
    enabled:
      (floorPlan.venue_width_m !== null && floorPlan.venue_length_m !== null) ||
      suggestedRoomSize !== null,
    width: floorPlan.venue_width_m ?? suggestedRoomSize?.widthM ?? 20,
    length: floorPlan.venue_length_m ?? suggestedRoomSize?.lengthM ?? 30,
  });
  const [showRoomPanel, setShowRoomPanel] = useState(false);
  // Guest-photo visibility in the public 3D venue walk (owner 2026-07-03).
  // Optimistic local mirror of floorPlan.venue_photo_visibility so the choice
  // reflects instantly; the server persist reconciles on revalidation. (The
  // open/close boolean is gone — the Share & print ▾ menu manages its own.)
  const [photoVis, setPhotoVis] = useState<'table' | 'all' | 'none'>(floorPlan.venue_photo_visibility);
  // Context Dock (verdict §1.4) — markers/booths/signs join the same selection
  // model as tables: tap = select (ring) → the object's verbs render in the dock.
  // Singleton markers carry id=null; booths/signs carry their row id. Mutually
  // exclusive with a selected TABLE (highlightId) — selecting one clears the other.
  type MarkerKind = 'stage' | 'entrance' | 'service' | 'speakers' | 'dance' | 'cocktail' | 'booth' | 'sign' | 'vpart';
  const [selMarker, setSelMarker] = useState<{ kind: MarkerKind; id: string | null } | null>(null);
  const [canvasW, setCanvasW] = useState(0);
  const [floorDirty, setFloorDirty] = useState(false);
  // 🪑 Details: the plan can change in the 3D lab beside this editor (Details ›
  // Seat plan › 3D). Coming back re-reads the page, and the floor's own pieces
  // follow the new props — only while nothing here is unsaved, the rule the
  // booths and signs above already follow. The standalone page never needs it
  // (its 3D is another page, and coming back mounts this editor afresh).
  const floorDirtyRef = useRef(false);
  floorDirtyRef.current = floorDirty;
  const floorSeen = useRef(floorPlan);
  const floorBase = useRef(floorPlanFieldsOf(floorPlan));
  useEffect(() => {
    if (!details || floorSeen.current === floorPlan) return;
    floorSeen.current = floorPlan;
    if (floorDirtyRef.current) return;
    floorBase.current = floorPlanFieldsOf(floorPlan);
    // 🏛 The venue parts follow the fresh floor too (a second host's door or truss shows here).
    const freshParts = venuePartsStateOf(floorPlan);
    vpartsBase.current = freshParts;
    setVparts(freshParts);
    setStage({ x: floorPlan.stage_x, y: floorPlan.stage_y, w: floorPlan.stage_w, h: floorPlan.stage_h });
    setEntrance({
      enabled: floorPlan.entrance_enabled,
      x: floorPlan.entrance_x,
      y: floorPlan.entrance_y,
      kind: floorPlan.entrance_kind,
      depthM: floorPlan.entrance_depth_m,
    });
    setServiceDoor({ enabled: floorPlan.service_entrance_enabled, x: floorPlan.service_entrance_x, y: floorPlan.service_entrance_y });
    speakersSaved.current = { enabled: floorPlan.speakers_enabled, x: floorPlan.speakers_x, y: floorPlan.speakers_y };
    setSpeakers(speakersSaved.current);
    setDance({ enabled: floorPlan.dance_enabled, x: floorPlan.dance_x, y: floorPlan.dance_y, w: floorPlan.dance_w, h: floorPlan.dance_h });
    setCocktail({
      enabled: floorPlan.cocktail_enabled,
      x: floorPlan.cocktail_x,
      y: floorPlan.cocktail_y,
      w: floorPlan.cocktail_w,
      h: floorPlan.cocktail_h,
      label: floorPlan.cocktail_label,
      vendorEdit: floorPlan.cocktail_vendor_edit,
      linked: floorPlan.cocktail_linked,
    });
    if (floorPlan.venue_width_m !== null && floorPlan.venue_length_m !== null) {
      setVenue({ enabled: true, width: floorPlan.venue_width_m, length: floorPlan.venue_length_m });
    }
    setPhotoVis(floorPlan.venue_photo_visibility);
  }, [details, floorPlan]);

  const venueScaled = venue.enabled && venue.width > 0 && venue.length > 0;
  // The COORDINATE room box (contract v2 · § 2 · GUN B): the venue metres when
  // sized, else the default 20×30 board. ALWAYS defined — it's the coordinate
  // denominator, and the canvas letterboxes to its aspect so a percent is
  // isotropic on the free board exactly like a sized room.
  const roomM = venueScaled ? { w: venue.width, d: venue.length } : DEFAULT_ROOM_M;
  // Pixels-per-metre at zoom 1 (the world layer width === canvas width). Tables
  // multiply this by their real footprint to render at true scale. The canvas
  // preserves the room aspect ratio, so px-per-metre is isotropic (x === y).
  // `pxPerMeter` stays SIZED-ROOM-only (it still gates the metric aisle/grid/
  // scale-bar/oracle — those are meaningless without a real venue); `metricPpm`
  // is the ALWAYS-defined table-render scale (GUN B: the free board renders at
  // true metric size against the 20×30 box, no more `scale : 1`).
  const pxPerMeter = venueScaled && canvasW > 0 ? canvasW / venue.width : null;
  const metricPpm = canvasW > 0 ? canvasW / roomM.w : null;

  // Feature B — metre-aware dot grid. The free board keeps its fixed 22px dots;
  // a sized room coarsens the dot spacing to a "nice" number of metres kept
  // ≥ ~16px, so a 200 m field doesn't smear into a dense speckle. Isotropic, so
  // one spacing drives both axes (square dots).
  const gridPx = (() => {
    if (!pxPerMeter) return 22;
    for (const m of [0.5, 1, 2, 5, 10, 20, 50, 100]) {
      if (m * pxPerMeter >= 16) return m * pxPerMeter;
    }
    return 100 * pxPerMeter;
  })();

  // Feature B — adaptive scale bar. Pick a "nice" metre length so the bar reads
  // ~95px (in the ~80–110px band) at the current px-per-metre, keeping big rooms
  // legible. null on the free board (no metre scale to show).
  const scaleBar = (() => {
    if (!pxPerMeter) return null;
    const NICE = [1, 2, 5, 10, 20, 50, 100];
    let metres = NICE[0]!;
    let bestErr = Infinity;
    for (const m of NICE) {
      const err = Math.abs(m * pxPerMeter - 95);
      if (err < bestErr) {
        bestErr = err;
        metres = m;
      }
    }
    return { metres, px: metres * pxPerMeter };
  })();

  // Positions are owned by the auto-place layout-effect below (it resolves a
  // non-overlapping home for every table before paint). Until it runs, the
  // render falls back to defaultGrid, which keeps SSR + first paint stable.
  // 🪑 …but a table with a SAVED spot starts there (walk small fault, 5 Dec 2026): left to the default grid until the
  // canvas was measured, every saved table was drawn in the wrong place for about a second, then jumped home.
  /* 📏 A joined set saved before the one scale (owner 5 Dec 2026) runs into itself at the new sizes: the engine lays it
     again with its own joins (`relayJoinedSets`). Drawn at once for everyone; marked unsaved like a drag (below) once
     this person may edit, so Save, Done or leaving writes it. Never written on load. */
  const relaidIdsRef = useRef<string[]>([]);
  const [positions, setPositions] = useState<Record<string, LocalPos>>(() => {
    const saved: Record<string, LocalPos> = {};
    for (const t of tablesProp) if (t.x_pos != null && t.y_pos != null) saved[t.table_id] = { x: Number(t.x_pos), y: Number(t.y_pos) };
    const relaid = relayJoinedSets(tablesProp, roomM);
    relaidIdsRef.current = Object.keys(relaid);
    return { ...saved, ...relaid };
  });
  const [dragId, setDragId] = useState<string | null>(null);
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [pickedId, setPickedId] = useState<string | null>(null);
  // A picked group (bulk-seat flow) is mutually exclusive with a picked guest —
  // the effect below clears one when the other is set. `notice` carries the
  // seat-what-fits message after a group overflows a table.
  const [pickedGroupId, setPickedGroupId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** 📐 A notice that is a refusal (a part size that would cover a table): the Guests toast draws it as a failure, not a ✓. */
  const [refusedNotice, setRefusedNotice] = useState<string | null>(null);
  const sayRefused = (text: string) => {
    setRefusedNotice(text);
    setNotice(text);
    // 🚫 The refusal is the newest line: an older move's or the floor's line (drawn before a notice) gives way to it.
    setMoveNote(null);
    setFloorNote(null);
  };
  /* 🔔 The floor's own one-line results — "Table 2 added beside Table 1 · Undo", "8 guests seated at 2 tables · Undo"
     (owner 2026-11-20: one line with Undo, clear of the zoom). In Guests it is the thumb row's toast (`seatToast`). */
  /** `named`: the line names a table by its id, read at render (`nameOf`) — a new "Table 2" that the seater fills with
   *  the Barkada is "Barkada added", the name every other surface shows (walk small fault, 5 Dec 2026). */
  const [floorNote, setFloorNote] = useState<{ text: string; undo: (() => void) | null; named?: { tableId: string; beside: string | null }; lasting?: boolean } | null>(null);
  /** ＋ The Add box is open (Guests): shape and seats one row above it, the floor showing where the table lands. */
  const [addingTable, setAddingTable] = useState(false);
  const [addDraft, setAddDraft] = useState<{ type: TableType; capacity: number }>({ type: DEFAULT_TABLE_TYPE, capacity: 10 });
  useEffect(() => {
    if (pickedId) setPickedGroupId(null);
  }, [pickedId]);
  // Optimistic rotation override so a rotate tap is instant (the server action
  // revalidates + the prop catches up). Keyed by table_id; falls back to the row.
  const [rotById, setRotById] = useState<Record<string, number>>({});

  // Council verdict § 3 — the one global "Walkway width" (metric), the clear
  // space kept between any two table footprints (chair-back to chair-back).
  // 🪑 Opens at 0.1 m, the smallest (owner 6 Dec 2026: "let us just set the gaps to almost 0.05m for tables", then
  // "okay 0.1m" — chairs sit half-way in once guests are seated, and the plan is an estimate). It was 0.6 m; a smaller
  // gap only ever clears a saved room, never turns one red. Raising it enforces a wider aisle live. Session-scoped in V1
  // (persisting needs an additive event_floor_plan.aisle_m column — owner-open). A room PART keeps its own, smaller gap
  // from a table (`PART_TABLE_GAP_M`, stamped on every zone in `zonesFor`), not this one.
  const [aisleM, setAisleM] = useState(WALKWAY_DEFAULT_M);
  // Read-only mount audit (§ 6): tables with persisted overlaps at load — surfaced
  // as a dismissible pill, never auto-rearranged. { tableId → worst grade }.
  const [mountAudit, setMountAudit] = useState<Map<string, 'overlap' | 'tight'>>(new Map());
  const [auditDismissed, setAuditDismissed] = useState(false);
  // A drag that welded a compatible neighbour → link the two on release (§ 2).
  const weldRef = useRef<{ moverId: string; anchorId: string } | null>(null);

  // --- zoom + pan (growable floor plan) ------------------------------------
  // The world transform is applied to the DOM directly (refs) so panning /
  // zooming a 50-table plan doesn't re-render every table each frame. React
  // state only tracks `detail` (the level-of-detail flip) which changes rarely.
  const worldRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(1);
  // 🔍 The closest the 2D plan zooms — set every render from the canvas + tables (planMaxZoom); a ref so the
  // wheel listener (bound once per view) never clamps to a stale cap.
  const zoomMaxRef = useRef(PLAN_ZOOM_MAX_FLOOR);
  const panRef = useRef({ x: 0, y: 0 });
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const panStartRef = useRef<{ px: number; py: number; sx: number; sy: number } | null>(null);
  const pinchRef = useRef<{ dist: number; zoom: number; wx: number; wy: number } | null>(null);
  const [detail, setDetail] = useState(true);
  const detailRef = useRef(true);
  /* 🔍 Is the view at a zoom limit? Kept like `detail`: `applyView` (every zoom — a press, a pinch, the wheel, Fit) sets
     it only when it CHANGES, so the pill's + and − go grey at the limit and wake again the moment the view leaves it,
     with no render per frame. Never read off `zoomRef` at render: `applyView` writes the DOM and does not re-render. */
  const [zoomLimit, setZoomLimit] = useState<{ closest: boolean; farthest: boolean }>({ closest: false, farthest: false });
  const zoomLimitRef = useRef({ closest: false, farthest: false });
  /* 🪑 The table's real shape and its chairs are drawn from `CHAIRS_AT` (a chair at least `CHAIR_MIN_PX` on screen),
     the names only from `DETAIL_AT` — two flips, each changing rarely. */
  const [chairsOn, setChairsOn] = useState(true);
  const chairsOnRef = useRef(true);
  /* 🔍 THE VIEW EACH STEP WAS LEFT ON (seat plan BUILD-PLAN § 4 row 7): moving Room → Tables → People and back in one
     visit finds each step where the person left it. `auto` = the plan's own opening view, worked out again when the
     floor's box changes; a view the person made (a pinch, a pan, −/+, Fit) is kept as it is. Not kept across reloads. */
  const viewMemoRef = useRef<Record<string, { z: number; p: { x: number; y: number }; auto: boolean }>>({});
  const viewKeyRef = useRef('plan');
  const autoViewRef = useRef(false);
  const [search, setSearch] = useState('');
  const [onlyUnseated, setOnlyUnseated] = useState(false);
  const [hiddenGroups, setHiddenGroups] = useState<Set<string>>(new Set());
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const [highlightId, setHighlightId] = useState<string | null>(null);
  /* 🫥 THE PICKED PIECE'S MENU NEVER TAKES THE PICKING TAP (owner 8 Dec 2026: the tap that picked a part also pressed
     the wall menu that rose under the finger). The small menu takes no press for `PART_BAR_ARM_MS` after a new pick, so
     the browser's click that follows the picking tap lands on nothing. */
  const [tapArmed, setTapArmed] = useState(true);
  const tapArmKey = selMarker ? `${selMarker.kind}:${selMarker.id ?? ''}` : highlightId ? `table:${highlightId}` : '';
  useEffect(() => {
    if (!tapArmKey) return;
    setTapArmed(false);
    const t = setTimeout(() => setTapArmed(true), PART_BAR_ARM_MS);
    return () => clearTimeout(t);
  }, [tapArmKey]);
  // Re-render trigger for the per-table popup overlay. Bumped only when the view
  // SETTLES (pan/pinch/zoom-button end) — never per-frame — so the popup
  // repositions to the selected table without touching the 50-table fast path
  // (worldRef still transforms via refs during continuous pan/zoom).
  const [, bumpOverlay] = useState(0);
  // In-context "Seat people" picker inside the per-table popup. Tab + query are
  // component state (not panel-local) so the search input survives re-renders;
  // the panel closes whenever the selection changes.
  const [pickerOpen, setPickerOpen] = useState(false);
  /* 👥 People: the table whose people are listed OVER the plan (drawing #8920, decision 2) — never a jump to the List. */
  const [peopleSheetFor, setPeopleSheetFor] = useState<string | null>(null);
  /* 🔝 The tools row's seat in the top block (owner 8 Dec 2026, ruling 1: "navigation on the upper part"). */
  const [topTools, setTopTools] = useState<HTMLElement | null>(null);
  /* 🔎 Find in Room and Tables: the words, and where Enter stands among the pieces they find ("1 of 3"). */
  const [pieceFound, setPieceFound] = useState<{ words: string; at: number } | null>(null);
  const [pickerTab, setPickerTab] = useState<'guest' | 'group' | 'role'>('guest');
  const [pickerQ, setPickerQ] = useState('');
  // Dock sub-states for the selected TABLE (verdict §1.2 / §3 / §4). `editChairs`
  // is the surgical chair-edit mode (× / + ghosts render ONLY in it); `dockOverflow`
  // is the ⋯ menu; `shapePickerOpen` is the Change-shape panel; `previewType` ghosts
  // the candidate footprint on canvas; `degEdit` holds the click-to-type rotation.
  const [editChairs, setEditChairs] = useState(false);
  const [dockOverflow, setDockOverflow] = useState(false);
  useOneOpen(dockOverflow, setDockOverflow); // one open at a time — lib/one-open.ts
  const [shapePickerOpen, setShapePickerOpen] = useState(false);
  /** 🖼 The table whose style is open as pictures (Guests › Seats › Tables, the 2 Dec drawing's Style sheet). */
  const [styleSheetFor, setStyleSheetFor] = useState<string | null>(null);
  const [previewType, setPreviewType] = useState<TableType | null>(null);
  const [degEdit, setDegEdit] = useState<string | null>(null);
  // The seat counter's last step — "Chair N removed." / "Chair N is back." with Undo (kind 12 status line; owner 2026-10-13).
  // `removed`: what the step did, so Undo does the opposite — ONE step back, either way.
  const [seatNotice, setSeatNotice] = useState<{ tableId: string; seat: number; removed: boolean } | null>(null);
  // §5.3 — the Auto Arrange gold split-button's caret menu (Build draft / Fill).
  const [autoMenuOpen, setAutoMenuOpen] = useState(false);
  const dockOverflowRef = useCloseOutside<HTMLDivElement>(dockOverflow, () => setDockOverflow(false));
  const autoMenuRef = useCloseOutside<HTMLDivElement>(autoMenuOpen, () => setAutoMenuOpen(false));
  useOneOpen(autoMenuOpen, setAutoMenuOpen); // one open at a time — lib/one-open.ts
  useEffect(() => {
    // Selecting a different table (or deselecting) resets every table sub-state.
    setPickerOpen(false);
    setPickerQ('');
    setEditChairs(false);
    setDockOverflow(false);
    setShapePickerOpen(false);
    setPreviewType(null);
    setDegEdit(null);
    setSeatNotice(null);
  }, [highlightId]);
  useEffect(() => {
    // Picking a guest / group exits edit-chairs mode (§3 — chair edits and people
    // edits never overlap).
    if (pickedId || pickedGroupId) setEditChairs(false);
  }, [pickedId, pickedGroupId]);
  useEffect(() => {
    // Selecting a marker resets the marker booth/offerings focus + degrees.
    setDegEdit(null);
  }, [selMarker]);
  // Link-mode: started from a table's popup; the NEXT table tapped on the
  // canvas joins it into one named unit (identity + QR only).
  // Exclusive editor lock (PR 2 · owner lock 2026-06-13): ONE editor per event,
  // co-owners included. We attempt to acquire on mount; if a live peer already
  // holds it we drop to view-only and surface a "Take over editing" button. A
  // SOLO editor simply holds the lock (just a 30s heartbeat — no banner, no
  // regression). `canEdit` is the single gate every edit affordance checks.
  //
  // The holder re-broadcasts a fresh heartbeat on presence every 30s; we feed
  // that live value back into the hook (liveHolderHeartbeatAt below) so the
  // hook judges stale-takeover off the FRESHEST beat, not the one-shot value
  // frozen in the acquire envelope (which would falsely "go stale" ~90s after
  // we landed in view-only even while the holder is alive). The state is
  // declared here, fed into the hook, then refreshed by the effect after the
  // presence peer list resolves below — breaking the lock↔presence data cycle.
  const [liveHolderHeartbeatAt, setLiveHolderHeartbeatAt] = useState<string | null>(null);
  /* 🗑 Table deletes waiting out their Undo window still need the lock: written before it is given back (Done, leaving). */
  const heldDeleteFlushes = useRef<Set<() => Promise<void>>>(new Set());
  /* 💾 The layout's unsaved moves are NOT written on the way out any more (owner 10 Dec 2026, drawing PR #8958 § 3
     step 7: "the lock's beforeRelease stops writing silently"): Done saves them, and leaving with changes asks first
     (Save · Discard · Keep editing). Only the held table deletes, already past their own press, are written. */
  const lock = useSeatingLock(eventId, me.name, liveHolderHeartbeatAt, {
    beforeRelease: () => {
      const held = [...heldDeleteFlushes.current];
      heldDeleteFlushes.current.clear();
      return Promise.all(held.map((flush) => flush()));
    },
    /* 🪟 One editable plan per person (7 Dec 2026): this person's other TABS hear this window's claim on the browser's
       own channel; their other DEVICES on presence (below). The newest keeps the edit, the rest only look. */
    personId: isVenue ? undefined : me.id,
  });
  /* 🧪 The lab's stand-ins for the floor's four writes (null in the app — `seat-floor-writes.ts`). With them the lab
     edits its fixture floor in memory, so it holds Edit without a lock. */
  const floorWrites = useSeatFloorWrites();
  const canEdit = floorWrites !== null || isVenue || lock.status === 'editing';
  // 📏 The joined sets laid again on load (`relayJoinedSets`) are unsaved moves, like a drag, from the moment this person
  // may edit: Save, Done or leaving (`writeLayoutNow` · `beforeRelease`) writes them. Marked once.
  useEffect(() => {
    if (!canEdit || relaidIdsRef.current.length === 0) return;
    setDirty((d) => new Set([...d, ...relaidIdsRef.current]));
    relaidIdsRef.current = [];
  }, [canEdit]);
  // View-only surface follows the editor live (the 3D lab, or another viewer) —
  // the EDITING surface never auto-refreshes (would clobber unsaved drafts).
  // 🔂 Only once the lock has SAID view-only — not in the moment before it answers (`lockSaysViewOnly`).
  // a venue never acquires, so its lock stays idle and this never listens.
  // 🪟 …and when another window of this same person lets the edit go, this one reads the plan once (`windowsLetGo`) —
  // as it does when it stepped back LATE itself, having written nothing (`steppedBackLate`).
  useSeatingLiveRefresh(eventId, lockSaysViewOnly(lock.status), lock.windowsLetGo + lock.steppedBackLate);
  useEffect(() => {
    // Try to take the lock as soon as the editor opens (the surface itself is
    // the intent to edit). Idempotent — re-acquire just refreshes when it's ours.
    // 📐 F (owner 12 Dec 2026): a Plan that opens in VIEW is not an intent to edit — it takes no lock, so looking never
    // keeps anyone else out; Edit asks for it (`startEdit`).
    if (!isVenue && !planLook) lock.acquire();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Live presence: who else is in this seat plan, which table they have
  // selected, their cursor — and who holds the editor lock (so every peer can
  // render the banner + compute stale-takeover from the server heartbeat).
  const { peers, sendCursor } = useSeatingPresence(eventId, me, highlightId, {
    lockHolderId: canEdit ? me.id : null,
    lockHolderLabel: canEdit ? me.name : null,
    lockHeartbeatAt: lock.holderHeartbeatAt,
    window: lock.window.id,
    editSince: lock.window.since,
  }, !isVenue, lock.seeWindows);
  const peerList = [...peers.values()];
  const peerOnTable = (tableId: string) => peerList.find((p) => p.table === tableId) ?? null;
  // The peer who claims the lock (if any) — used for the view-only banner copy.
  const lockHolderPeer = peerList.find((p) => p.lockHolderId) ?? null;
  // Feed the holder's LIVE presence heartbeat back into the lock hook so its
  // stale-takeover clock tracks the freshest beat (see liveHolderHeartbeatAt
  // above). When no peer is broadcasting a lock, clear it so the hook falls
  // back to its own frozen envelope value.
  const lockHolderPeerHeartbeat = lockHolderPeer?.lockHeartbeatAt ?? null;
  useEffect(() => {
    setLiveHolderHeartbeatAt(lockHolderPeerHeartbeat);
  }, [lockHolderPeerHeartbeat]);
  /* 🧊 What the 3D room drawn inside this plan shows of it (`seat-room-link.ts`, drawing § 6): who holds this ONE lock and
     its own take-over (the room's "<Name> is editing · Take over"), and the thumb row's search on 3D (the room walks that
     guest to their seat). The lab's in-memory floor holds Edit without a lock, so it hands no lock down. */
  const [roomGuide, setRoomGuide] = useState<SeatRoomLink['guide']>(null);
  const roomHolder = canEdit ? null : lockHolderPeer?.lockHolderLabel ?? lock.holderLabel;
  /** 🪟 This person is editing the plan in another window (tab or device): a touch here takes it back. */
  /** This account may only look at the plan (the server said so): nothing here offers it a change. */
  const deniedHere = !canEdit && lock.status === 'view_only' && lock.why === 'denied';
  const editingElsewhere = !canEdit && lock.status === 'view_only' && lock.why === 'elsewhere';
  // 🔄 3D is for looking (owner 10 Dec 2026): the room no longer shows who is editing or offers Take over — only the search.
  /* 🪑 2b: the room from above or from one table (`roomView`), the table the 3D step's switch names (`seeFrom` — the
     bar's table, or the one "See it in 3D" came from), and what a tap on the open table's small 3D picture does. */
  const [roomView, setRoomView] = useState<SeatRoomView>({ kind: 'above' });
  const [seeFrom, setSeeFrom] = useState<{ tableId: string; label: string } | null>(null);
  const roomPreviewTapRef = useRef<() => void>(() => {});
  const roomLink = useMemo<SeatRoomLink>(
    () => ({
      guide: roomGuide,
      view: roomView,
      onView: seeFrom
        ? {
            label: seeFrom.label,
            toggle: () =>
              setRoomView((v) => (v.kind === 'table' ? { kind: 'above' } : { kind: 'table', tableId: seeFrom.tableId, label: seeFrom.label, preview: false })),
          }
        : null,
      onPreviewTap: () => roomPreviewTapRef.current(),
    }),
    [roomGuide, roomView, seeFrom],
  );
  /* ✋ A press on the plan while it is read-only used to do NOTHING (owner 2026-12-02, *"it seems like i cannot drag and
     drop the table arrangement"*) — the plan opens read-only and the way in is the Edit button. Say so, once per press. */
  /** 🚫 The last thing `sayEditFirst` refused with — taken back by "Editing." once the lock answers yes after all. */
  const lockRefusalRef = useRef<string | null>(null);
  const sayEditFirst = () => {
    if (floorWrites || isVenue) return;
    /* 🪜 With the steps on there is no Edit button (one edit control, controller 3 Dec): the touch itself opens it, so the
       only things left to say are "opening" and "someone else has it". */
    const elsewhereWords = editingElsewhere ? `${SEAT_EDITING_ELSEWHERE} ${stepsOn ? 'Tap the plan' : 'Tap Edit at the top'} to edit here instead.` : null;
    if (elsewhereWords) return setNotice(elsewhereWords);
    if (stepsOn && lock.status === 'acquiring') return setNotice('Opening the seat plan for you…');
    /* 🚫 Every other answer is a REFUSAL — the press did not move anything — so it wears the refusal look (`sayRefused`),
       never the ✓ (owner 15 Dec 2026: "✓ The seat plan could not be opened for editing"). */
    const words = stepsOn
      ? lock.why === 'denied'
        ? SEAT_PLAN_VIEW_ONLY_DENIED
        : roomHolder
        ? `${roomHolder} is editing the seat plan — it opens for you when they tap Done.`
        : SEAT_PLAN_NOT_OPENED
      : roomHolder
        ? `${roomHolder} is editing the seat plan — tap Take over at the top to move tables.`
        : 'The seat plan is read-only — tap Edit at the top to move tables and seats.';
    lockRefusalRef.current = words;
    sayRefused(words);
  };
  /* 🔁 A TOUCH THAT ASKED IS ANSWERED (owner 15 Dec 2026). A touch that asks for the lock says "Editing." at once
     (`SEAT_EDITING_STARTED`), before the server answers. When the answer is NOT editing — someone else has it, this account
     may only view, the lock could not be reached — that line was left standing over a plan that does not move. It is
     replaced with the real answer, as a refusal; and a refusal still standing when a later answer says yes (the
     one-shot auto-retry) gives way to "Editing.". */
  const lockAskedRef = useRef(false);
  useEffect(() => {
    if (lock.status === 'acquiring') {
      if (notice === SEAT_EDITING_STARTED) lockAskedRef.current = true;
      return;
    }
    const asked = lockAskedRef.current;
    lockAskedRef.current = false;
    if (canEdit) {
      if (lockRefusalRef.current !== null && notice === lockRefusalRef.current) setNotice(SEAT_EDITING_STARTED);
      lockRefusalRef.current = null;
      return;
    }
    if (asked && notice === SEAT_EDITING_STARTED) sayEditFirst();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- answered on the lock's change only
  }, [lock.status, lock.why, canEdit]);
  /* 🪟 Said once, the moment this window stops editing because this same person took the plan in another window (a tab,
     their phone) — in the Maker the header only says "Viewing only", with no reason. */
  useEffect(() => {
    if (editingElsewhere) sayEditFirst();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- said on the change only
  }, [editingElsewhere]);
  /* 🪜 THE SEAT PLAN IN THREE STEPS (owner 2 Dec 2026, "i approve the seatplan design"; drawing
     `prototypes/seat_plan_simple_2026-12-02`): Room · Tables · People, in Guests › Seats. Each step moves only its own
     kind; a press on the wrong kind says where to go, with a button that goes there (`lib/seat-plan-steps.ts`). */
  const stepsOn = details?.host === 'guests' && !isVenue;
  /* 📐 F · THE PLAN OPENS TO LOOK (owner 12 Dec 2026, "Approve F"; drawing PR #9007 frames 4–6). Two modes: VIEW
     (`planLook`), where nothing moves by accident — no ＋, no dragging, no lock taken by a touch; a table tap opens its
     people — and EDIT, Room · Tables with the changes chip and Done. Where an address lands is `planLanding`: the plain
     Plan address opens in view when the room and the tables are both done, else Edit on the first step not done;
     `seat=3d` / `seat=map` open the view, `seat=room` / `seat=tables` open Edit there. In view the step rests on Tables,
     so a tap reaches the tables (and only `planLook` decides that nothing moves). 🔒 lib/the-plan-opens-to-look.test.ts */
  const landing = planLanding(details?.seat ?? (details?.open3d ? '3d' : null), {
    roomSet: Boolean(floorPlan?.venue_width_m && floorPlan?.venue_length_m),
    tables: tables.length,
  });
  const [seatStep, setSeatStep] = useState<SeatStep>(() => (stepsOn && landing.mode === 'edit' ? landing.step : 'tables'));
  const [planLook, setPlanLook] = useState<boolean>(() => stepsOn && landing.mode === 'view');
  /** 🔈 What a part's spoken name adds after it: in view (`planLook`) nothing moves, so it never says "drag to move". */
  const planEditWords = (words: string) => (planLook ? '' : ` — ${words}`);
  const [stepNote, setStepNote] = useState<{ text: string; go: SeatStep | '2d'; button: string } | null>(null);
  const viewKey = stepsOn ? seatStep : 'plan';
  viewKeyRef.current = viewKey;
  /** A press on the plan in the wrong step: refused, with where to go. True = the press may go on. */
  const stepLets = (kind: SeatPressKind): boolean => {
    if (!stepsOn) return true;
    const w = wrongStepWords(seatStep, kind);
    if (w) {
      setStepNote(w);
      return false;
    }
    return true;
  };
  /* ✋ FIRST TOUCH TAKES THE LOCK (ruling (3): *"drag without an Edit tap first … Done releases it"*): a press on the
     plan while nobody holds it starts this person's turn — no Edit tap first. A peer who holds it still gets the
     shipped answer (their name and Take over). True = editing already. */
  const touchTakes = (): boolean => {
    // 📐 F · in view nothing moves by accident: a touch takes no lock and starts nothing (Edit does).
    if (planLook) return false;
    if (canEdit) return true;
    if (lockTakeable()) {
      lock.acquire();
      setNotice(SEAT_EDITING_STARTED);
      return false;
    }
    sayEditFirst();
    return false;
  };
  /* 🔁 A lock that could not be REACHED (not one a peer holds) is asked for again by the next touch (walkthrough 4 Dec
     2026: after a failed open, every touch said "try again in a moment" and nothing did — only a reload got out). */
  /* 🔁 …and a window whose turn ENDED with nobody named (`lost`: the Mac app hidden or the phone locked past the 90 s line,
     the other window let go) asks again too, as does a "held" with no name — the server hands it back, takes it from a
     holder gone quiet, or names who has it (owner 15 Dec 2026, "again. i cannot drag the tables"). `touchAsksAgain`. */
  const lockTakeable = (): boolean =>
    stepsOn && (lock.status === 'idle' || lock.status === 'stale_takeover_available' || (lock.status === 'view_only' && lock.why === 'failed') || touchAsksAgain(lock.status, lock.why, Boolean(roomHolder)) || editingElsewhere);
  const [showAddTable, setShowAddTable] = useState(false);
  const [confirmAuto, setConfirmAuto] = useState(false);
  // 🪑 The last change to many seats at once (Auto arrange accepted · Clear all seats · Clear this table): its one line.
  // No Undo (owner 10 Dec 2026): it waits for Done with every other change, and Discard changes drops it.
  const [autoRun, setAutoRun] = useState<{ text: string } | null>(null);
  // 📱 "Move Ana to…" — the guest whose sheet is open, and the table picked in it.
  const [moveGuestId, setMoveGuestId] = useState<string | null>(null);
  const [moveTo, setMoveTo] = useState<string | null>(null);
  // 🔗 "Link…" — the table waiting for the next one tapped to join it.
  const [linkFrom, setLinkFrom] = useState<string | null>(null);
  /* ⇄ SWAP WITH ANOTHER TABLE… — arm table A, tap table B, confirm: every guest at A goes to B and B's to A, seat
     numbers travelling with them, in ONE atomic write (`swapTableOccupants` → `swap_table_assignments`). It was the 3D
     room's "Swap two tables" until the room became view-only (owner 2026-10-30); its home is now here. */
  const [swapFrom, setSwapFrom] = useState<string | null>(null);
  const [confirmSwap, setConfirmSwap] = useState<{ a: string; b: string } | null>(null);
  // 📱 A press on the plan on a phone is a TAP (planPress): what was pressed,
  // and where, so a pan or a pinch that starts on it is not taken as a tap.
  const tapRef = useRef<{ kind: 'table' | 'booth' | 'sign' | 'stage' | 'entrance' | 'service' | 'speakers' | 'dance' | 'cocktail' | 'vpart'; id: string; sx: number; sy: number } | null>(null);
  // A pending delete carries every table it removes: one member for a per-table
  // delete (canvas popups), all members for a joined-unit delete (list rows).
  const [confirmDelete, setConfirmDelete] = useState<{ label: string; members: EventTableRow[] } | null>(
    null,
  );
  // The spatial chair canvas can't hold many tables on a phone, so small
  // screens default to a scrollable table-card list (0008 spec's mobile
  // surface). Both views are available on both platforms via the toggle.
  const [view, setView] = useState<'plan' | 'list'>(initialView);
  const [expandedCards, setExpandedCards] = useState<Set<string>>(new Set());
  useEffect(() => {
    // Mobile default is List (verdict §7) — unless the URL explicitly asked for
    // the List view (the lab's mirrored segment links here with ?view=list).
    // 🪑 Not inside Details: there the plan is the middle part at every width
    // (the owner-approved phone frames draw the floor, the guests a panel under it).
    // 🏛 Nor in a venue's hall: there is no one to seat, so the floor IS the plan at every width.
    if (!details && !isVenue && initialView !== 'list' && typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
      setView('list');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Phone breakpoint → the per-table popup renders as a bottom sheet (thumb-zone,
  // larger tap targets) instead of a beside-table popover. Tracked live on resize
  // so rotating a tablet or resizing a window swaps the surface correctly.
  const [isPhone, setIsPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsPhone(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Left-panel breakpoint (verdict §7): below `lg` the stacked panel-above-canvas
  // sandwich is replaced by a bottom drawer over a full-height canvas. Tracked in
  // JS so we render EITHER the desktop aside OR the drawer (one panel instance,
  // no duplicate mount of AddTablePanel / the member lists).
  const [isNarrow, setIsNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsNarrow(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Left panel → three tabs (People / Tables / Rules), full height (verdict §3).
  // The active tab persists per user; the picked-guest echo lives in the canvas
  // contextual pill so pick-to-seat survives a tab switch.
  const [panelTab, setPanelTab] = useState<'people' | 'tables' | 'rules'>(isVenue ? 'tables' : 'people');
  useEffect(() => {
    try {
      const saved = localStorage.getItem('seating:panel-tab');
      if (saved === 'people' || saved === 'tables' || saved === 'rules') setPanelTab(saved);
    } catch {
      /* localStorage unavailable (private mode) — default People */
    }
  }, []);
  const selectPanelTab = (t: 'people' | 'tables' | 'rules') => {
    setPanelTab(t);
    try {
      localStorage.setItem('seating:panel-tab', t);
    } catch {
      /* ignore */
    }
  };

  // Mobile bottom drawer (verdict §7): 3 snap points — peek (~handle) / half / full.
  // Drag the handle to resize (snaps to nearest on release); tap cycles up.
  type DrawerSnap = 'peek' | 'half' | 'full';
  const [drawerSnap, setDrawerSnap] = useState<DrawerSnap>('peek');
  const [drawerDragPx, setDrawerDragPx] = useState<number | null>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const drawerDrag = useRef<{ startY: number; startH: number; moved: boolean } | null>(null);

  // Scroll-wheel / trackpad zoom toward the cursor (non-passive so we can
  // preventDefault the page scroll). Re-attached when the plan view mounts.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || view !== 'plan') return;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    const zoomAbout = (k: number, clientX: number, clientY: number) => {
      const rect = el.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const z0 = zoomRef.current;
      const p0 = panRef.current;
      const z1 = clampZoom(z0 * k);
      applyView(z1, { x: sx - z1 * ((sx - p0.x) / z0), y: sy - z1 * ((sy - p0.y) / z0) });
      // Reposition the popup once the trackpad/wheel zoom SETTLES (debounced —
      // never per-frame, so the worldRef pan/zoom fast path stays intact).
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => bumpOverlay((v) => v + 1), 140);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAbout(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
    };
    /* 🤏 WebKit's own pinch is the PAGE's zoom, and on an iPhone it took the plan's pinch over and sprang back (owner,
       17 Dec 2026). The plan cancels it, always; a Mac trackpad in Safari (no finger down) zooms the plan from it. */
    let gestureScale = 1;
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      gestureScale = 1;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const g = e as Event & { scale: number; clientX: number; clientY: number };
      const k = planGestureStep(gestureScale, g.scale, pointersRef.current.size);
      gestureScale = g.scale;
      if (k !== null) zoomAbout(k, g.clientX, g.clientY);
    };
    /* 🤏 …and iOS's own pinch from the raw touches, which `touch-none` does not stop either (owner, 20 Dec 2026: *"it is
       shaking trying to zoom but is pushing back still"*). Two fingers are cancelled here, as the Grid cancels them; the
       pointers still arrive, so the plan's pinch runs alone. One finger is never cancelled: a tap still clicks. */
    const onTouch = (e: TouchEvent) => {
      if (planTouchIsPinch(e.touches.length) && e.cancelable) e.preventDefault();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', onGestureStart, { passive: false });
    el.addEventListener('gesturechange', onGestureChange, { passive: false });
    el.addEventListener('touchstart', onTouch, { passive: false });
    el.addEventListener('touchmove', onTouch, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
      el.removeEventListener('touchstart', onTouch);
      el.removeEventListener('touchmove', onTouch);
      if (settleTimer) clearTimeout(settleTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  // Re-assert the current world transform after the plan view (re)mounts, so a
  // zoom set before toggling away is preserved on return.
  useEffect(() => {
    if (view === 'plan' && worldRef.current) {
      const p = panRef.current;
      worldRef.current.style.transform = `translate(${p.x}px, ${p.y}px) scale(${zoomRef.current})`;
      worldRef.current.style.setProperty('--seat-zoom', String(zoomRef.current));
    }
  }, [view]);

  // Track the canvas width so tables can be scaled to true metres-per-pixel.
  // useLayoutEffect + a synchronous first measure closes the first-paint race
  // where canvasW=0 would briefly render tables unscaled. Re-runs when venue
  // mode toggles (the canvas changes size/aspect then).
  useIsoLayoutEffect(() => {
    const el = canvasRef.current;
    if (!el || view !== 'plan') return;
    // 📐 The layout width (see the region above): a zooming full screen must not size the tables from its first frame.
    setCanvasW(el.offsetWidth);
    const ro = new ResizeObserver(([entry]) => {
      const box = entry?.borderBoxSize?.[0];
      if (box) setCanvasW(box.inlineSize);
    });
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, venueScaled]);

  const guestsById = useMemo(() => new Map(guests.map((g) => [g.guest_id, g])), [guests]);
  const groupColorById = useMemo(
    () => new Map(groups.map((g) => [g.group_id, g.color])),
    [groups],
  );
  const groupLabelById = useMemo(() => new Map(groups.map((g) => [g.group_id, g.label])), [groups]);
  const pickedGuest = pickedId ? guestsById.get(pickedId) ?? null : null;
  const pickedGroup = pickedGroupId ? groups.find((g) => g.group_id === pickedGroupId) ?? null : null;
  // Members the bulk-seat will move — everyone whose primary group is the
  // picked one, ignoring the search/unseated filters (seating the WHOLE group).
  const pickedGroupMemberIds = useMemo(
    () => (pickedGroupId ? guests.filter((g) => g.group_id === pickedGroupId).map((g) => g.guest_id) : []),
    [pickedGroupId, guests],
  );

  const colorFor = (g: SeatingGuest): string => {
    if (g.group_id) {
      if (hiddenGroups.has(g.group_id)) return NEUTRAL;
      return groupColorById.get(g.group_id) ?? SIDE_COLORS[g.side];
    }
    return SIDE_COLORS[g.side];
  };

  const occupantsFor = (t: EventTableRow): (SeatingGuest | null)[] => {
    // Render-crash guard (Sync verdict 2026-07-16 · c): a malformed persisted
    // capacity (negative / non-integer / absurd) would make `new Array(cap)`
    // throw RangeError mid-render → a between-hooks throw → React #310. Sanitize
    // to a safe integer so the table renders DEGRADED, never crashes. (Reads are
    // already healed in fetchTables; this is belt-and-braces for any other path.)
    const cap = sanitizeCapacity(t.capacity);
    const removed = removedSeatSet(t.removed_seats, cap);
    const occ: (SeatingGuest | null)[] = new Array(cap).fill(null);
    const leftovers: SeatingGuest[] = [];
    for (const g of guests) {
      if (g.seated_table_id !== t.table_id) continue;
      if (g.seat_number !== null && g.seat_number >= 0 && g.seat_number < cap && occ[g.seat_number] === null) {
        occ[g.seat_number] = g;
      } else {
        leftovers.push(g);
      }
    }
    // Fill leftovers into the next free, non-deleted chair.
    for (const g of leftovers) {
      let free = -1;
      for (let i = 0; i < occ.length; i++) {
        if (occ[i] === null && !removed.has(i)) {
          free = i;
          break;
        }
      }
      if (free < 0) break;
      occ[free] = g;
    }
    return occ;
  };

  /* 🪑 THE ONE SEATED COUNT (part 2a): `countSeated` — every seated total on this screen reads it, never a filter of its own. */
  const seatedCount = countSeated(guests);
  // The tooltip's seats and still-to-seat are the page's own figures (A2-E4): chairs a removed seat no longer offers do
  // not count, and a declined guest is not "unseated".
  const totalCapacity = tables.reduce((acc, t) => acc + effectiveCapacity(t.capacity, t.removed_seats), 0);
  const unseatedCount = countStillToSeat(guests);
  /* 🪑 THE SEATS, FROM THE LIVE TABLES (walk fault 5, 5 Dec 2026): the Tables step and the shortfall banner read the
     page's load-time `totalSeats` / `seatShortfall`, so a deleted table still read "1 table · 10 seats for 6". Both are
     the tables on screen now (a held delete, a chair taken away and a grown table included). */
  const totalSeats = totalCapacity;
  const seatShortfall = Math.max(0, nonDeclinedCount - totalSeats);

  // Linked tables collapse into ONE display unit (combined name + summed seats)
  // for the panel + caterer lists, so a joined set reads as a single pooled
  // table ("Table 3 & 4 · 20 seats") and the caterer counts it once. The canvas
  // still draws each physical table separately — only the lists collapse.
  const displayUnits = useMemo(() => groupTablesIntoUnits(tables), [tables]);
  // Raw seat array (with nulls) across every member of a unit — feeds the filled
  // count + dominant colour the same way occupantsFor does for a single table.
  const unitOcc = (u: TableDisplayUnit): (SeatingGuest | null)[] =>
    u.members.flatMap((m) => occupantsFor(m));
  /* 🪑 A UNIT'S CHAIRS IN WALKING ORDER — THE ONE READER (`unitChairs`, lib/seat-plan-engine/chair-order.ts; owner 14 Dec
     2026 on serpentine 1A: *"That is seat number 1 but it is located at the center"*). Chair n on the open table, "Seat a
     guest in chair n", the list's seat numbers, the move words and the guest card all read it, never the members' stored
     order: a serpentine end to end, each piece from the end the walk enters it. Where each piece stands now, in metres. */
  const unitChairsOf = (u: TableDisplayUnit): UnitChair<EventTableRow>[] => unitChairs(u.members, metrePoseOf);
  /** A chair's number on its whole table, from 0 (`seatWords` says it +1); null for a chair the table doesn't offer. */
  const chairNo = (tableId: string, seat: number): number | null => {
    const u = displayUnits.find((x) => x.members.some((m) => m.table_id === tableId));
    if (!u) return null;
    const i = unitChairsOf(u).findIndex((c) => c.table.table_id === tableId && c.seat === seat);
    return i >= 0 ? i : null;
  };
  /** 🪑 The chair editor's number for a chair, from 0: on a joined table its number in the walk (`chairNumberOf`; a chair
   *  taken away says the number it takes when it comes back), so "Delete seat n" and "Chair n removed" name the chair the
   *  open table calls n. One table keeps its own chair's index, as it always has. */
  const editChairNo = (tableId: string, seat: number): number => {
    const u = displayUnits.find((x) => x.members.some((m) => m.table_id === tableId));
    if (!u || u.members.length < 2) return seat;
    return chairNumberOf(u.members, metrePoseOf, tableId, seat) ?? seat;
  };
  /** Each chair of a unit, in walking order, with who sits there (`occupantsFor`, read once a piece). */
  const unitChairsSat = (u: TableDisplayUnit): Array<UnitChair<EventTableRow> & { guest: SeatingGuest | null }> => {
    const occ = new Map(u.members.map((m) => [m.table_id, occupantsFor(m)] as const));
    return unitChairsOf(u).map((c) => ({ ...c, guest: occ.get(c.table.table_id)?.[c.seat] ?? null }));
  };
  // The unit's first open chair in walking order — so "Seat here" on a joined unit fills it from chair 1 on and
  // overflows into the next piece. null when the whole unit is full.
  const firstFreeSeat = (u: TableDisplayUnit): { tableId: string; seat: number } | null => {
    const c = unitChairsSat(u).find((x) => x.guest === null);
    return c ? { tableId: c.table.table_id, seat: c.seat } : null;
  };
  // Tapping a unit row highlights its lead; light up every member of that link
  // group on the canvas so the whole joined unit reads as one (mirrors dragGroup).
  const highlightGroupId = useMemo(
    () => (highlightId ? tables.find((t) => t.table_id === highlightId)?.link_group_id ?? null : null),
    [highlightId, tables],
  );

  // Run a lock-gated server action and react to a lost-lock signal. After a
  // takeover, the client still believes canEdit===true until the <=30s heartbeat
  // returns 'lost'; in that window a gated action throws SeatingLockError. Rather
  // than a generic "try again", we proactively drop to view-only (clear editing)
  // and post a brief notice so the user understands their changes are paused.
  // Re-throws any OTHER error so existing per-caller handling (e.g. link/unlink's
  // own catch) still runs. Returns null on a lock loss so callers can short out.
  // Returns true (and drops to view-only + notices) when `err` is the lock-lost
  // signal; false otherwise so callers can rethrow. Shared by runGated and the
  // try/catch callers (link/unlink/saveLayout/AddTablePanel).
  /* 🔁 The server refused a write for the lock (owner 15 Dec 2026): this window's turn ended — most often it was away
     past the 90 s line (the Mac app hidden, the phone locked), not "another co-host". Said as it is, with the way on: a
     touch asks again (`touchAsksAgain`), and if someone else has it, their name comes then. */
  const turnEndedWords = (unsaved: string) =>
    `Editing paused — this window was away, or someone else has the plan now. ${unsaved} ${stepsOn ? 'Tap the plan' : 'Tap Edit at the top'} to go on.`;
  const handleLockLost = (err: unknown): boolean => {
    if (!isSeatingLockLost(err)) return false;
    lock.notifyLost();
    sayRefused(turnEndedWords('Your last change wasn’t saved.'));
    return true;
  };
  /* 📵 …and NEVER throws (owner 2026-10-11: "make sure requests does not cause a crash"). Every caller awaits this
     inside a transition; the rethrow that used to end it handed React the rejection, and a press whose request never
     answered (no signal, a 5xx) — or that the server refused — replaced the whole seat plan with the app's error
     screen. Any failure is now the same answer a lost lock is: `null`, with the reason SAID in the plan's own notice
     strip. The optimistic move the press drew ends with its transition, so the plan shows what is saved. `failed`
     is a caller's own words for it. */
  const runGated = async <T,>(fn: () => Promise<T>, failed: string = SEAT_PLAN_NOT_SAVED): Promise<T | null> => {
    try {
      return await fn();
    } catch (err) {
      if (!handleLockLost(err)) sayRefused(failed);
      /* ↩ A move's one line ("Andrea → Sponsors · seat 7 · Undo") is said as it is drawn, before the save answers; a
         save that fails takes it back, so a failure never reads as done. */
      setMoveNote(null);
      return null;
    }
  };

  /** 🪑 One change into the waiting list (nothing is written — Done sends it). Edit must be held. */
  const waitSeq = useRef(0);
  const queueSeat = (c: { label: string; detail: string; calls: Array<{ call: PendingCallName; fd: FormData }>; ops: PendingSeatOp[]; chairs?: PendingChairOp[] }) => {
    waitSeq.current += 1;
    const change: PendingSeatChange = {
      id: `w${Date.now().toString(36)}${waitSeq.current}`,
      at: Date.now(),
      label: c.label,
      detail: c.detail,
      calls: c.calls.map((x) => ({ call: x.call, fields: fieldsOf(x.fd) })),
      ops: c.ops,
      ...(c.chairs?.length ? { chairs: c.chairs } : {}),
    };
    // 🪑 Folded (`foldSeatChange`): a write the new change undoes at once is not sent; back at the saved seats, nothing is.
    setWaiting((w) => foldSeatChange(w, change, guestsSaved, tablesSaved));
  };
  /** "Table 4, seat 9" — the table's shown name and the chair as people count it (from 1). */
  const seatWords = (tableId: string | null, seat: number | null): string => {
    if (!tableId) return 'To seat';
    const t = tables.find((x) => x.table_id === tableId);
    const name = t ? nameOf(t) : 'A table';
    return seat !== null && seat !== undefined ? `${name}, seat ${formatCount((chairNo(tableId, seat) ?? seat) + 1)}` : name;
  };
  const guestName = (id: string): string => guestsById.get(id)?.name ?? 'A guest';

  // --- seat / move / unseat -------------------------------------------------
  /**
   * 🗂 R4 · SWAP (owner 2026-10-29, *"tapping picks a guest or removes that guest or swaps it to another"*): two seated
   * people trade chairs through the SHIPPED atomic swap (`swapSeats` → `swap_seat_assignments`, the 3D room's own); with
   * one of them unseated, the seated one's chair changes hands through the shipped unseat + seat. Each drawn at once.
   */
  /* 🔒 SEAT LOCK (#17): a locked seat is never moved by a hand — a swap, a seat-here or a drop says the ONE line and
     moves nobody (lock-and-fill and Clear keep their own rules on the server). 🔒 lib/a-seat-unit-moves-as-one.test.ts */
  /* 🚫 Said as a REFUSAL (`sayRefused`): the Guests toast drew "Locked · Unlock to move" with a ✓ (verification run,
     14 Dec 2026). */
  const refuseLocked = (...ids: ReadonlyArray<string | null | undefined>): boolean => {
    if (!ids.some((id) => (id ? guestsById.get(id)?.seat_locked === true : false))) return false;
    sayRefused(SEAT_LOCKED_WORDS);
    return true;
  };
  /** The server refused too (a lock this tab had not seen yet): the same line, and the plan reads what is saved. */
  const saidLocked = (res: unknown): boolean => {
    if (!isSeatLockedRefusal(res)) return false;
    setMoveNote(null);
    sayRefused(SEAT_LOCKED_WORDS);
    return true;
  };
  /** `pairs`: two same-size units trade — their +1s swap one for one after the leads (seat plan § 4.1), in ONE write. */
  const tradeSeats = (aId: string, bId: string, pairs: ReadonlyArray<readonly [string, string]> = []) => {
    if (!canEdit || aId === bId) return;
    if (refuseLocked(aId, bId, ...pairs.flat())) return;
    const a = guests.find((g) => g.guest_id === aId);
    const b = guests.find((g) => g.guest_id === bId);
    if (!a || !b) return;
    const form = (guestId: string, tableId?: string | null, seat?: number | null) => {
      const fd = new FormData();
      fd.set('event_id', eventId);
      fd.set('lock_id', lock.lockId ?? '');
      fd.set('guest_id', guestId);
      if (tableId) fd.set('table_id', tableId);
      if (seat !== null && seat !== undefined) fd.set('seat_number', String(seat));
      return fd;
    };
    const [ta, sa, tb, sb] = [a.seated_table_id, a.seat_number, b.seated_table_id, b.seat_number];
    // Every +1 pair: where each sits now (they take each other's chairs, as the leads do).
    const rest = pairs.flatMap(([x, y]) => {
      const gx = guestsById.get(x);
      const gy = guestsById.get(y);
      return gx && gy ? [{ x, y, tx: gx.seated_table_id, sx: gx.seat_number, ty: gy.seated_table_id, sy: gy.seat_number }] : [];
    });
    setPickedId(null);
    const ops: PendingSeatOp[] = [];
    for (const [id, t, seat] of [[aId, tb, sb], [bId, ta, sa], ...rest.flatMap((r) => [[r.x, r.ty, r.sy], [r.y, r.tx, r.sx]] as const)] as const) {
      ops.push(t ? { type: 'seat', guestId: id, tableId: t, seat } : { type: 'unseat', guestId: id });
    }
    const calls: Array<{ call: PendingCallName; fd: FormData }> = [];
    if (ta && tb) {
      const fd = form(aId);
      fd.delete('guest_id');
      fd.set('guest_a_id', aId);
      fd.set('guest_b_id', bId);
      if (rest.length) fd.set('pairs', rest.map((r) => `${r.x}:${r.y}`).join(','));
      calls.push({ call: 'swapSeats', fd });
    } else if (tb) {
      const off = form(bId);
      if (rest.length) off.set('also', rest.map((r) => r.y).join(','));
      const on = form(aId, tb, sb);
      if (rest.length) on.set('along', JSON.stringify(rest.map((r) => ({ guest_id: r.x, seat_number: r.sy }))));
      calls.push({ call: 'unassignGuest', fd: off }, { call: 'assignGuest', fd: on });
    } else if (ta) {
      const off = form(aId);
      if (rest.length) off.set('also', rest.map((r) => r.x).join(','));
      const on = form(bId, ta, sa);
      if (rest.length) on.set('along', JSON.stringify(rest.map((r) => ({ guest_id: r.y, seat_number: r.sx }))));
      calls.push({ call: 'unassignGuest', fd: off }, { call: 'assignGuest', fd: on });
    }
    if (calls.length === 0) return;
    queueSeat({ label: `${a.name} ⇄ ${b.name}`, detail: `${seatWords(ta, sa)} ⇄ ${seatWords(tb, sb)}`, calls, ops });
  };

  const place = (tableId: string, seatNumber: number | null) => {
    if (!canEdit) return;
    if (!pickedId) return;
    if (refuseLocked(pickedId)) return;
    // 🧑‍🤝‍🧑 "tap · move" onto a chair is the SAME answer as a drag (`dropSeat` → `seatDropUnit`): a picked +1 moves
    // their bringer's unit, a pair needs a chair each.
    if (seatNumber !== null) {
      const occupant = guests.find((g) => g.seated_table_id === tableId && g.seat_number === seatNumber);
      dropSeat(pickedId, { kind: 'seat', tableId, seat: seatNumber, occupantId: occupant?.guest_id ?? null });
      return;
    }
    const guestId = pickedId;
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('table_id', tableId);
    fd.set('guest_id', guestId);
    if (seatNumber !== null) fd.set('seat_number', String(seatNumber));
    setPickedId(null);
    const was = guestsById.get(guestId);
    queueSeat({
      label: guestName(guestId),
      detail: `${seatWords(was?.seated_table_id ?? null, was?.seat_number ?? null)} → ${seatWords(tableId, seatNumber)}`,
      calls: [{ call: 'assignGuest', fd }],
      ops: [{ type: 'seat', guestId, tableId, seat: seatNumber }],
    });
  };

  /** `also`: the +1s who leave the seat with this guest — ONE write, so the unit never splits (R3). No Undo: it waits for
   *  Done, and Discard changes puts it back (owner 10 Dec 2026). */
  const unseat = (guestId: string, also: readonly string[] = []) => {
    if (!canEdit) return;
    // 🔒 #17: Remove (and its swipe) never takes a locked guest off their seat.
    if (refuseLocked(guestId, ...also)) return;
    const was = guests.find((g) => g.guest_id === guestId);
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('guest_id', guestId);
    if (also.length) fd.set('also', also.join(','));
    if (pickedId === guestId) setPickedId(null);
    if (!was?.seated_table_id && also.length === 0) return;
    queueSeat({
      label: also.length ? `${guestName(guestId)} and ${formatCount(also.length)} more` : guestName(guestId),
      detail: `${seatWords(was?.seated_table_id ?? null, was?.seat_number ?? null)} → To seat`,
      calls: [{ call: 'unassignGuest', fd }],
      ops: [guestId, ...also].map((id) => ({ type: 'unseat' as const, guestId: id })),
    });
  };

  /** Delete these tables (one, or a joined unit's members) — at once on screen, written after the Undo window. */
  const removeTables = (tableIds: readonly string[], label: string) => {
    if (!canEdit || tableIds.length === 0) return;
    // 🔒 #17: a table holding a locked seat is not deleted (its seats would go with it) — said before anything hides.
    if (refuseLocked(...guests.filter((g) => g.seated_table_id !== null && tableIds.includes(g.seated_table_id)).map((g) => g.guest_id))) return;
    if (highlightId && tableIds.includes(highlightId)) setHighlightId(null);
    const hold = (on: boolean) =>
      setHeldTables((h) => {
        const next = new Set(h);
        for (const id of tableIds) {
          if (on) next.add(id);
          else next.delete(id);
        }
        return next;
      });
    const { flush } = deleteWithUndo({
      label: `${label} deleted`,
      hide: () => hold(true),
      restore: () => hold(false),
      commit: async () => {
        for (const tableId of tableIds) {
          const fd = new FormData();
          fd.set('event_id', eventId);
          fd.set('lock_id', lock.lockId ?? '');
          fd.set('table_id', tableId);
          const res = await runGated(() => deleteTable(fd));
          if (res === null) return { ok: false };
          // The server refused (a seat locked from another tab): the table comes back and the line is said.
          if (saidLocked(res)) return { ok: false };
        }
        return { ok: true };
      },
      failed: `Couldn’t delete ${label}. It’s back — try again.`,
    });
    // A flush after the write (or an Undo) is a no-op — `deleteWithUndo` runs each once.
    heldDeleteFlushes.current.add(flush);
  };
  const removeTable = (tableId: string) =>
    removeTables([tableId], shownNames.get(tableId) ?? 'The table');

  // Deleting a table cascades its seat assignments (DB ON DELETE CASCADE),
  // silently returning everyone at it to the unseated pool — so a table with
  // seated guests asks first. Empty tables keep one-tap delete.
  const seatedAt = (tableId: string) => guests.filter((g) => g.seated_table_id === tableId).length;
  const requestRemoveTable = (t: EventTableRow) => {
    if (seatedAt(t.table_id) === 0) removeTable(t.table_id);
    else setConfirmDelete({ label: nameOf(t), members: [t] });
  };
  // List rows act on the whole display unit: an unlinked table is one member; a
  // joined unit removes every member (each cascades its own seat assignments).
  const requestRemoveUnit = (u: TableDisplayUnit) => {
    const seated = u.members.reduce((n, m) => n + seatedAt(m.table_id), 0);
    if (seated === 0) removeTables(u.members.map((m) => m.table_id), u.label);
    else setConfirmDelete({ label: u.label, members: u.members });
  };

  // Every table's current %-position (saved spot, else its default-grid home) —
  // shared by free-venue booth placement so booths tuck behind the real tables.
  const tablePointsNow = () =>
    tables.map((t, i) => positions[t.table_id] ?? defaultGrid(i, tables.length, !venueScaled));

  // One-click Auto Arrange — three deterministic steps, all free sorting
  // logic (no AI): (1) computeAutoLayout rebuilds the table grid stage-out,
  // (2) booths re-anchor — to the legal wall band in a sized room, or into a
  // tidy row behind the tables in a free venue (gardens / open fields have no
  // walls), (3) the server's role-tier auto-seat fills guests into the layout.
  // Optimistic: the new geometry paints immediately; the server action then
  // persists positions + booths and seats guests in one round-trip.
  const openArrangePreview = (scope: SeatScope = 'unseated', keep: ReadonlySet<string> = new Set()) => {
    setConfirmAuto(false);
    setAskArrange(false);
    if (!canEdit) return; // view-only: someone else holds the editor lock.
    const rect = canvasRef.current?.getBoundingClientRect();
    // Seats › List draws no floor: the engine still plans the seats; a table it adds takes the grid's spot when drawn.
    if (!rect || rect.width === 0 || rect.height === 0) return askPreview({ scope, layout: {}, before: {}, note: '', locked: keep });
    const fp = boothFp();
    // Owner 2026-09-30 ("it did not add tables"): when the guests who haven't
    // declined need more chairs than the room holds, Auto Arrange ADDS the
    // room's default table until everyone fits. The server decides (fresh data);
    // here the same count adds placeholder rows so the new tables are laid out
    // in the stage-out rings WITH the rest, sent under autoArrangeNewTableKey.
    const maxSort = tables.reduce((m, t) => Math.max(m, t.sort_order), -1);
    const added: EventTableRow[] = tablesToAddForAutoSeat(
      autoSeatRoom(
        tables,
        guests,
        guests.flatMap((g) => (g.seated_table_id ? [{ guest_id: g.guest_id, table_id: g.seated_table_id }] : [])),
        roleSet,
      ).shortfall,
      tables.map((t) => t.table_label),
      { skipFour: chineseTradition },
    ).map((t, i) => ({
      table_id: autoArrangeNewTableKey(t.label),
      public_id: '',
      event_id: eventId,
      table_label: t.label,
      table_type: t.type,
      capacity: t.capacity,
      sort_order: maxSort + 1 + i,
      x_pos: null,
      y_pos: null,
    }));
    const arranging = added.length > 0 ? [...tables, ...added] : tables;
    // Council verdict § 5: Auto Arrange is now a VERIFIED metric solver over the
    // same oracle — every placed slot passes checkPlacement (no silent stacking).
    // Booths, sized signs and speakers become hard no-go zones AT THEIR REAL SIZE — the hand drop's own list — and a
    // table keeps 0.05 m from each (the solver stamps `PART_TABLE_GAP_M`); the metric walkway drives the gaps between tables.
    const boothZones = fixtureZonesFor(rect);
    // 🪑 NEW TABLES ONLY IN FREE SPACE (owner 2026-10-01, "SEAT PLAN: LINKED
    // TABLES ARE ONE TABLE · NOTHING OVERLAPS"): every table the couple already
    // placed stays exactly where it is on screen (an unsaved move included) and
    // is an obstacle; only tables with no spot yet — the ones Auto arrange adds —
    // are laid out, into the room's open space.
    const onScreen = arranging.map((t) => {
      const p = positions[t.table_id];
      const tablePlacedByCouple = t.x_pos !== null || dirty.has(t.table_id);
      return p && tablePlacedByCouple ? { ...t, x_pos: p.x, y_pos: p.y } : t;
    });
    const keepPlaced = new Set(onScreen.filter((t) => t.x_pos !== null && t.y_pos !== null && !added.includes(t)).map((t) => t.table_id));
    // What Undo puts back: every table's saved spot before this run.
    const before: Record<string, { x: number; y: number } | null> = Object.fromEntries(
      tables.map((t) => [t.table_id, t.x_pos !== null && t.y_pos !== null ? { x: Number(t.x_pos), y: Number(t.y_pos) } : null]),
    );
    const solved = solveAutoLayout({
      tables: onScreen,
      keepPlaced,
      floorPlan: {
        ...fp,
        dance_enabled: dance.enabled,
        dance_x: dance.x,
        dance_y: dance.y,
        dance_w: dance.w,
        dance_h: dance.h,
        dance_shape: vparts.danceShape,
        cocktail_enabled: cocktail.enabled,
        cocktail_x: cocktail.x,
        cocktail_y: cocktail.y,
        cocktail_w: cocktail.w,
        cocktail_h: cocktail.h,
        // 🏛 Lay out tables keeps clear of standing tables, tunnels and the floor in front of every Main door (5 Dec).
        ...(isVenue
          ? {}
          : (() => {
              const f = venuePartsPostFields(vparts);
              return {
                doors: f.doors,
                tunnels: f.tunnels,
                standing_tables: f.standing_tables,
                venue_width_m: venue.enabled ? venue.width : null,
                venue_length_m: venue.enabled ? venue.length : null,
              };
            })()),
      },
      rect: { width: rect.width, height: rect.height },
      footprintOf: footprintPx,
      aisleM: pxPerMeter ? aisleM : undefined,
      pxPerMeter: pxPerMeter ?? undefined,
      booths: boothZones,
    });
    const layout = { ...solved.placed };
    // Best-effort home for any overflow the solver couldn't fit cleanly (never
    // silent — the banner below states the honest count). Kept on-canvas via the
    // existing spiral rather than a fake parked coordinate.
    const overflow = solved.unplaced.filter((id) => !layout[id]);
    for (const id of overflow) {
      const t = arranging.find((x) => x.table_id === id);
      if (!t) continue;
      const i = arranging.indexOf(t);
      const base = positions[id] ?? defaultGrid(i, arranging.length, !venueScaled);
      layout[id] = nearestFree(base.x, base.y, t, rect, (o) => layout[o.table_id] ?? null);
    }
    /* 🪑 D · NOTHING IS SAVED YET (seat plan § 4.6): the layout above only says where any table auto arrange would add
       stands; the engine plans the seats (`previewArrange`), the preview shows it, and only Accept writes — through
       `acceptArrange`, the ONE save path (one transaction, one Undo). Booths are no longer re-anchored by a run. */
    const overflowNote =
      overflow.length > 0
        ? ` ⚠ ${overflow.length} table${overflow.length === 1 ? '' : 's'} couldn't fit cleanly at the ${walkwayMetres(aisleM)} m walkway (${formatCount(Object.keys(solved.placed).length)} of ${formatCount(arranging.length)} fit). Try a narrower walkway, fewer tables, or a bigger room.`
        : '';
    askPreview({ scope, layout, before, note: overflowNote, locked: keep });
  };

  /* 🪑 THE PREVIEW (seat plan § 4.6 · D) — what it is showing, how it was asked for (so a 🔒 asks again the same way),
     and whether Accept is writing. */
  type PreviewAsk = { scope: SeatScope; layout: Record<string, { x: number; y: number }>; before: Record<string, { x: number; y: number } | null>; note: string; locked: ReadonlySet<string> };
  const [arrangePreview, setArrangePreview] = useState<{ ask: PreviewAsk; state: ArrangePreviewState } | null>(null);
  const [accepting, setAccepting] = useState(false);
  /** "Couldn't make a plan. Nothing changed." — with Try again (the same ask). */
  const [arrangeFailed, setArrangeFailed] = useState<PreviewAsk | null>(null);
  const previewRun = useRef(0);
  const askPreview = (ask: PreviewAsk) => {
    const n = ++previewRun.current;
    setArrangeFailed(null);
    const arranging = ask.scope === 'all' ? guests.filter((g) => g.seated_table_id && !g.seat_locked).length + unseatedComing : unseatedComing;
    setArrangePreview({ ask, state: { status: 'working', arranging, locked: ask.locked } });
    (arrangeCalls?.preview ?? previewArrange)(eventId, {
      scope: ask.scope === 'all' ? 'everyone' : 'unseated',
      lockedTableIds: [...ask.locked],
      positions: ask.layout,
      // 🪑 Planned on the plan AS DRAWN — the waiting changes included — never on the seats last saved.
      seats: waitingRef.current.length > 0 ? overlaySeats(guests) : null,
    })
      .then((view) => {
        if (n !== previewRun.current) return;
        setArrangePreview({ ask, state: 'cannotFit' in view ? { status: 'cannot', view, locked: ask.locked } : { status: 'ready', view, locked: ask.locked } });
      })
      .catch(() => {
        if (n !== previewRun.current) return;
        // Nothing changed — the preview closes and the toast says so, with Try again.
        setArrangePreview(null);
        if (inGuests) setArrangeFailed(ask);
        else setNotice(ARRANGE_FAILED_WORDS);
      });
  };
  const closePreview = () => {
    previewRun.current += 1;
    setArrangePreview(null);
  };
  /** 🔒 A row's lock: that table stays as it is, and the preview runs again. */
  const togglePreviewLock = (tableId: string) => {
    const cur = arrangePreview;
    if (!cur || accepting) return;
    const locked = new Set(cur.ask.locked);
    if (locked.has(tableId)) locked.delete(tableId);
    else locked.add(tableId);
    askPreview({ ...cur.ask, locked });
  };
  /** A "cannot fit" repair, one tap: a seat on the named table (then the preview runs again), or the Add box for a table. */
  const repairPreview = (r: SeatRepair) => {
    const cur = arrangePreview;
    if (!cur) return;
    if (r.kind === 'add_seats') {
      const t = tables.find((x) => x.table_id === r.tableId);
      if (t) incSeat(t);
      setTimeout(() => askPreview(cur.ask), SEARCH_WAIT_MS);
      return;
    }
    closePreview();
    addTable();
  };
  /* ✔ ACCEPT — and Take, Fix and Fix all: the engine's plan goes into the waiting list as ONE change (owner 10 Dec 2026:
     seat changes wait for Done), sent on Done through `acceptArrange` — the ONE save path, re-checked against the seats
     as they are then (`rebase`). A table the plan ADDS is made now (a table is the layout, not a seat), so the plan's
     seats can name it; the seats themselves still wait. No Undo: Discard changes drops it. */
  const acceptPlan = (
    planId: string,
    words: (res: AutoArrangeResult) => string,
    after?: { positions?: Record<string, { x: number; y: number } | null>; done?: () => void; failed?: () => void },
  ) => {
    if (needsEdit() || accepting) return;
    const plan = readPlanId(planId);
    if (!plan) {
      after?.failed?.();
      setNotice(ARRANGE_FAILED_WORDS);
      return;
    }
    setAccepting(true);
    startTransition(async () => {
      let rows = plan.rows;
      let made: string[] = [];
      let positions = plan.positions;
      if (plan.newTables.length > 0) {
        const tablesOnly = writePlanId({ ...plan, clear: [], rows: [] });
        const res = await runGated(() => (arrangeCalls?.accept ?? acceptArrange)(eventId, tablesOnly, { lockId: lock.lockId, rebase: true }), ARRANGE_FAILED_WORDS);
        if (!res) {
          setAccepting(false);
          after?.failed?.();
          return;
        }
        const ids = res.newTableIds ?? {};
        made = res.addedTableIds;
        rows = plan.rows.map((r) => {
          const realId = r.table.startsWith('new:') ? ids[r.table.slice(4)] : undefined;
          return realId ? { ...r, table: realId } : r;
        });
        positions = {};
        setDirty((d) => new Set([...d].filter((id) => !made.includes(id))));
      }
      setAccepting(false);
      const fd = new FormData();
      fd.set('event_id', eventId);
      fd.set('plan_id', writePlanId({ ...plan, newTables: [], positions, rows: rows.filter((r) => !r.table.startsWith('new:')) }));
      const kept = rows.filter((r) => !r.table.startsWith('new:'));
      const changed = new Set([...kept.map((r) => r.table), ...made]);
      const said = words({
        seated: kept.length,
        tablesAdded: made.length,
        unseated: plan.unseated,
        totalRules: 0,
        satisfiedRules: 0,
        unsatisfiedRules: 0,
        addedTableIds: made,
        seatedGuestIds: kept.map((r) => r.guest_id),
        changedTableIds: [...changed],
      });
      queueSeat({
        label: 'Auto arrange',
        detail: said,
        calls: [{ call: 'acceptArrange', fd }],
        ops: planOps({ clear: plan.clear, rows: kept }),
      });
      after?.done?.();
      setAutoRun({ text: `${said} · not saved yet` });
    });
  };
  const acceptPreview = (planId: string) => {
    const cur = arrangePreview;
    if (!cur) return;
    acceptPlan(
      planId,
      (res) => autoArrangeSummary({ tablesAdded: res.tablesAdded, seated: res.seated, unseated: res.unseated }) + cur.ask.note,
      { positions: cur.ask.before, done: () => setArrangePreview(null) },
    );
  };

  /* 🪑 WHO MOVES (owner 2026-11-02, live on his own event: *"When we click auto seat. We ask if we change all seated or
     just the unseated ones?"*). With anybody seated, Auto arrange first asks in the house sheet: "Only the unseated (N)"
     (the default) or "Seat everyone again" (locked seats never move). Nobody seated → nothing to ask, it just runs.
     🔒 lib/auto-arrange-asks-who-moves.test.ts */
  const [askArrange, setAskArrange] = useState(false);
  const seatedNow = guests.filter((g) => Boolean(g.seated_table_id)).length;
  const askAutoArrange = () => {
    if (!canEdit || tables.length === 0) return;
    if (seatedNow === 0) return openArrangePreview('unseated');
    setAskArrange(true);
  };

  /* 🧹 CLEAR ALL SEATS (owner 2026-11-02, *"We want to be able to remove all seated"*) — asks first; locked seats stay
     unless the host picks otherwise. It waits for Done like every seat change (owner 10 Dec 2026); Discard changes puts
     every seat back. The ops are the server's own rule (`seatsToClear`: a locked seat, or a seat at a locked table). */
  const [askClear, setAskClear] = useState(false);
  const [clearLocked, setClearLocked] = useState<'keep' | 'clear'>('keep');
  const runClearAll = () => {
    setAskClear(false);
    if (!canEdit) return;
    const keep = clearLocked === 'keep';
    const lockedTables = new Set(tables.filter((t) => t.locked === true).map((t) => t.table_id));
    const off = guests.filter((g) => g.seated_table_id && !(keep && (g.seat_locked || lockedTables.has(g.seated_table_id))));
    if (off.length === 0) {
      setAutoRun({ text: 'No seats to clear' });
      return;
    }
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('intent', 'clear');
    fd.set('keep_locked', keep ? 'true' : 'false');
    const words = `Cleared ${formatCount(off.length)} ${off.length === 1 ? 'seat' : 'seats'}`;
    queueSeat({ label: 'Clear all seats', detail: words, calls: [{ call: 'autoArrange', fd }], ops: off.map((g) => ({ type: 'unseat' as const, guestId: g.guest_id })) });
    setAutoRun({ text: `${words} · not saved yet` });
  };

  /* 🧹 THE BULK LINE'S ONE TOAST (owner 5 Dec 2026): `autoRun` is only ever a change to many seats at once — Clear all
     seats · Clear this table · an accepted Auto arrange — so its line is `lasting`. No Undo since 10 Dec 2026: the change
     waits for Done. One object, read by every place that draws it.
     🔒 seating/_components/the-bulk-line-stays-and-clears-the-tray.test.ts */
  const autoRunToast: SeatToastSay | null = autoRun ? { text: autoRun.text, onUndo: null, lasting: true, onDismiss: () => setAutoRun(null) } : null;

  // "Build my seating" — one tap turns a blank floor into a full, editable draft
  // (UX goal: draft, don't blank). The server action recommends a table set from
  // the guest list, lays it out stage-out, and seats the confirmed guests; then
  // the page revalidates and the draft paints. Gated like every other edit.
  /* 🏛 START FROM THIS HALL (owner 7 Dec 2026): the hall this event booked, as its venue drew it, becomes the empty floor
     in one press — its tables, room size, doors and built-in stage (the write reads the hall itself: `createTable` with
     `from_hall`), landing on what the couple already drew in the Room step.
     "Start empty" just puts the floor's own two buttons back, for this visit. */
  const [hallSkipped, setHallSkipped] = useState(false);
  const startFromHall = () => {
    if (!canEdit || tables.length > 0 || !venueHall) return;
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('from_hall', '1');
    const hallName = venueHall.name?.trim() || 'The hall';
    startTransition(async () => {
      const res = (await runGated(() => createTable(fd))) as { hallTables?: number; refused?: string | null; told?: string | null } | null;
      if (!res) return; // lock lost or the write failed — runGated already said so.
      if (res.refused) {
        setNotice(res.refused);
        return;
      }
      const n = res.hallTables ?? 0;
      // 🧱 What of the couple's own drawing the hall replaced (a door, a tunnel) is said here, never left to be found.
      const told = res.told ? ` · ${res.told}` : '';
      setFloorNote({ text: `${hallName} is in · ${formatCount(n)} ${n === 1 ? 'table' : 'tables'} placed${told}`, undo: null });
    });
  };
  /* ↩ PUT THE VENUE'S LAYOUT BACK (the approved 20 Nov drawing, § 10: *"'Put the venue's layout back' is a new line in ⋯,
     with Undo, for when a hand-changed floor goes wrong"*). The Guests ⋯ became the step menus, so it is the Tables
     step's second line. ONE press: the venue's tables back at its spots, turns and chairs, the hall's doors and stage
     back; the couple's own tables, joined sets and sweetheart table stay (`hallLayoutBack`). The server writes nothing
     while anyone would lose a seat unnamed: it answers with their names (`ask`), shown in the sheet below, and the
     press after "Put it back" sends exactly those (`unseat_ok`). One line with ONE lasting Undo (the bulk Undo's
     life, `the-bulk-line-stays-and-clears-the-tray.test.ts`). 🔒 lib/seat-plan-engine/the-venue-layout-comes-back.test.ts */
  const [askLayoutBack, setAskLayoutBack] = useState<LayoutBackAsk | null>(null);
  /** The tables the server just set: their saved spot and turn are the truth again, over any unsaved one drawn here. */
  const takeServerSpots = (at: readonly LayoutBackSpot[]) => {
    const ids = new Set(at.map((a) => a.tableId));
    if (ids.size === 0) return;
    setDirty((d) => new Set([...d].filter((id) => !ids.has(id))));
    setRotById((m) => Object.fromEntries(Object.entries(m).filter(([id]) => !ids.has(id))));
    setPositions((p) => {
      const next = { ...p };
      for (const a of at) {
        if (a.x !== null && a.y !== null) next[a.tableId] = { x: a.x, y: a.y };
        else delete next[a.tableId];
      }
      return next;
    });
  };
  const putLayoutBack = (unseatOk: readonly string[] = []) => {
    setAskLayoutBack(null);
    if (!canEdit || !venueHall || tables.length === 0) return;
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('from_hall', '1');
    fd.set('layout_back', 'put');
    fd.set('unseat_ok', JSON.stringify(unseatOk));
    startTransition(async () => {
      const res = (await runGated(() => createTable(fd))) as { refused?: string | null; layoutBack?: LayoutBackAnswer } | null;
      if (!res) return; // lock lost or the write failed — runGated already said so.
      if (res.refused) return sayRefused(res.refused);
      const lb = res.layoutBack;
      if (!lb) return;
      if ('ask' in lb) return setAskLayoutBack(lb.ask);
      if (!('done' in lb)) return;
      takeServerSpots(lb.done.at);
      const undo = lb.done.undo;
      setFloorNote({ text: lb.done.words, undo: undo ? () => undoLayoutBack(undo) : null, lasting: true });
    });
  };
  /** ↩ The put back's ONE Undo: each table, seat, door and bar as it was — refused (said) if someone sat down since. */
  const undoLayoutBack = (undo: LayoutBackUndo) => {
    /* The lock went while the line stood (Done, or someone else took it): the touch asks for it again (`touchTakes`) and
       the ONE Undo stays, with a line that says so — never thrown away in silence. */
    if (!touchTakes()) return setFloorNote((n) => (n ? { ...n, text: 'Undo is still here — tap it again once you are editing', named: undefined } : n));
    setFloorNote(null);
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('from_hall', '1');
    fd.set('layout_back', 'undo');
    fd.set('undo', JSON.stringify(undo));
    startTransition(async () => {
      const res = (await runGated(() => createTable(fd))) as { refused?: string | null; layoutBack?: LayoutBackAnswer } | null;
      if (!res) return;
      if (res.refused) return sayRefused(res.refused);
      const lb = res.layoutBack;
      if (!lb || !('undone' in lb)) return;
      takeServerSpots(lb.undone.at);
      setFloorNote({ text: lb.undone.words, undo: null });
    });
  };
  /* 🪑 "SEAT EVERYONE FOR ME" (controller review of #8967: no seat is written before Done). The tables are made now — a
     table is the layout, as Accept's new tables are — and the seats the solver picked wait in the list as ONE change,
     written on Done through `acceptArrange`. No Undo (owner 10 Dec 2026): Discard changes drops the seats. */
  const buildDraft = () => {
    if (!canEdit) return; // view-only: someone else holds the editor lock.
    if (tables.length > 0) return; // guard: only ever builds onto a blank floor.
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('seat_later', '1');
    startTransition(async () => {
      const res = await runGated(() => (floorWrites?.buildSeatingDraft ?? buildSeatingDraft)(fd));
      if (!res) return; // lock lost — runGated already dropped us to view-only.
      if (res.tables === 0) {
        setNotice('Add your guests first — then “Seat everyone for me” lays out the whole floor.');
        return;
      }
      const plan = res.planId ? readPlanId(res.planId) : null;
      const toSeat = plan?.rows.length ?? 0;
      if (plan && toSeat > 0) {
        const pf = new FormData();
        pf.set('event_id', eventId);
        pf.set('plan_id', res.planId!);
        queueSeat({
          label: 'Seat everyone for me',
          detail: `${formatCount(toSeat)} ${toSeat === 1 ? 'guest' : 'guests'} seated at ${formatCount(res.tables)} ${res.tables === 1 ? 'table' : 'tables'}`,
          calls: [{ call: 'acceptArrange', fd: pf }],
          ops: planOps(plan),
        });
        // 🎚 Who sits where is People, and People is the List (owner 10 Dec 2026): the seats it picked are read there.
        if (stepsOn) onSelectViewRef.current('list');
      }
      /* 🔔 ONE LINE (owner 2026-11-20; it was three lines of how-to that covered the zoom — the how-to is in the card's ⓘ). */
      const text =
        toSeat > 0
          ? `${formatCount(toSeat)} ${toSeat === 1 ? 'guest' : 'guests'} seated at ${formatCount(res.tables)} ${res.tables === 1 ? 'table' : 'tables'} · not saved yet`
          : `${formatCount(res.tables)} ${res.tables === 1 ? 'table' : 'tables'} placed`;
      setFloorNote({ text, undo: null });
    });
  };

  /* 🔢 A GUEST'S SEATING PRIORITY WAITS FOR DONE (seat plan 2a, spec #8979): one change in the waiting list (op
     'priority', the shipped `setGuestSeatingPriority` on Done), like a seat. 1 = nearest the stage; null = their role's. */
  const setPriority = (guestId: string, value: number | null) => {
    if (!canEdit) return;
    const was = guestsById.get(guestId);
    if (!was || (was.seating_priority ?? null) === value) return;
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('guest_id', guestId);
    fd.set('priority', value === null ? '' : String(value));
    queueSeat({
      label: guestName(guestId),
      detail: `Priority ${was.seating_priority ?? 'by role'} → ${value ?? 'by role'}`,
      calls: [{ call: 'setGuestSeatingPriority', fd }],
      ops: [{ type: 'priority', guestId, value }],
    });
  };
  // Tap the P-chip to cycle a guest's explicit priority override: from the derived tier it starts an override at 1, then
  // 2→3→4, then back to derived (null). It waits for Done like every seat change.
  const cyclePriority = (g: SeatingGuest) => {
    setPriority(g.guest_id, g.seating_priority === null ? 1 : g.seating_priority >= 4 ? null : g.seating_priority + 1);
  };

  // Smart seat-plan Phase 2 — the couple's seating-priority tier order (who Auto
  // Arrange seats nearest the stage). Seeded from the saved order (or the locked
  // default); reorder persists via savePriorityOrder. Reorder works two ways so
  // it's usable on every device: HTML5 drag for desktop pointers (the requested
  // "drag to reorder") + up/down buttons for touch / keyboard / a11y (HTML5 drag
  // doesn't fire on touch, and the seat plan is mobile-used).
  const [priorityOrder, setPriorityOrder] = useState<PriorityOrder>(
    () => floorPlan.priority_order ?? defaultPriorityOrder(roleSet),
  );
  const [dragTierIndex, setDragTierIndex] = useState<number | null>(null);
  const persistPriority = (next: PriorityOrder, before: PriorityOrder) => {
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('priority_order', JSON.stringify(next));
    startTransition(async () => {
      /* ↩ Not saved (said by runGated): the list goes back — a failure never reads as an order that was kept. */
      if ((await runGated(() => savePriorityOrder(fd))) === null) setPriorityOrder(before);
    });
  };
  const reorderPriorityTo = (from: number, to: number) => {
    if (
      !canEdit ||
      from === to ||
      from < 0 ||
      from >= priorityOrder.length ||
      to < 0 ||
      to >= priorityOrder.length
    ) {
      return;
    }
    const next = priorityOrder.slice();
    const [moved] = next.splice(from, 1);
    if (!moved) return;
    next.splice(to, 0, moved);
    setPriorityOrder(next); // optimistic — the list reflows instantly
    persistPriority(next, priorityOrder);
  };
  const movePriorityTier = (index: number, dir: -1 | 1) => reorderPriorityTo(index, index + dir);

  // 🪑 Owner 2026-09-30 — per role set, "Sit together" (default: one table, the
  // fewest neighbouring tables if they outnumber it) or "Sit with their group".
  // One toggle per set that has anybody in it, named in the couple's own role
  // words. Optimistic; persists via savePriorityOrder (its `role_seating` field),
  // beside the priority order — one action for both.
  const [roleSeating, setRoleSeating] = useState<RoleSeating>(() => floorPlan.role_seating ?? {});
  const roleSeatingRows = useMemo(() => {
    const counts = new Map<RoleSeatingKey, number>();
    for (const g of guests) {
      if (g.rsvp_status === 'declined') continue;
      const k = roleSeatingSetOf(g.role);
      if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return roleSeatingSetsFor(roleSet.offeredRoles)
      .filter((key) => (counts.get(key) ?? 0) > 0)
      .map((key) => ({ key, label: roleSeatingLabels?.[key] ?? key, count: counts.get(key) ?? 0 }));
  }, [guests, roleSet, roleSeatingLabels]);
  const setRoleSeatingChoice = (key: RoleSeatingKey, choice: 'together' | 'group') => {
    if (!canEdit || roleSeatingChoice(roleSeating, key) === choice) return;
    const next: RoleSeating = { ...roleSeating, [key]: choice };
    setRoleSeating(next); // optimistic — the switch flips instantly
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('role_seating', JSON.stringify(next));
    startTransition(async () => {
      /* ↩ Not saved (said by runGated): the switch goes back. */
      if ((await runGated(() => savePriorityOrder(fd))) === null) setRoleSeating(roleSeating);
    });
  };

  // 🪑 RULES ▾ — one list, the couple's own role words, ONE dropdown per role
  // with the two shipped choices (owner 2026-10-01, the approved frame 1:
  // "Each row is one dropdown with the two shipped choices, Sit together · Sit
  // with their group"). The phone's Rules ▾ and the desktop Auto arrange
  // dialog show this same list — one control, one home.
  const ROLE_SEATING_OPTIONS = [
    { key: 'together', label: 'Sit together' },
    { key: 'group', label: 'Sit with their group' },
  ] as const;
  /* 🪑 "+1s of VIP guests" (owner 2026-11-02, FINAL SEATING PRECEDENCE): ONE dropdown in the seating rules — beside
     them at the VIP table (default), or all of them together at the table(s) nearest the VIP tables. Optimistic; saved
     with the rules through savePriorityOrder (its `vip_plus_ones` field). */
  const [vipPlusOnes, setVipPlusOnes] = useState<VipPlusOneSeating>(() => floorPlan.vip_plus_ones ?? 'beside');
  const pickVipPlusOnes = (next: VipPlusOneSeating) => {
    if (!canEdit || next === vipPlusOnes) return;
    const before = vipPlusOnes;
    setVipPlusOnes(next);
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('vip_plus_ones', next);
    startTransition(async () => {
      /* ↩ Not saved (said by runGated): the pick goes back. */
      if ((await runGated(() => savePriorityOrder(fd))) === null) setVipPlusOnes(before);
    });
  };
  const vipTableCount = tables.filter((t) => t.is_vip === true).length;
  const vipPlusOnesRow = (
    <div data-vip-plus-ones-row="" className="flex min-h-11 items-center gap-2 px-1">
      <span className="min-w-0 flex-1 text-sm text-ink">
        +1s of VIP guests{' '}
        <span className="text-xs text-ink/70">
          {vipTableCount > 0 ? `${formatCount(vipTableCount)} VIP ${vipTableCount === 1 ? 'table' : 'tables'}` : 'no VIP table yet'}
        </span>
      </span>
      <PickMenu
        label="+1s of VIP guests"
        value={vipPlusOnes}
        options={VIP_PLUS_ONE_OPTIONS}
        onPick={(k) => pickVipPlusOnes(parseVipPlusOneSeating(k))}
        dataAttr="data-vip-plus-ones"
        compact
        className="shrink-0 border border-ink/15"
      />
    </div>
  );
  const roleRulesOnly =
    roleSeatingRows.length === 0 ? (
      <p className="px-1 py-1 text-xs text-ink/70">
        No sponsors, family or entourage on the guest list yet — everyone sits with their group.
      </p>
    ) : (
      <ul data-role-seating-list="" className="space-y-1">
        {roleSeatingRows.map((r) => (
          <li key={r.key} className="flex min-h-11 items-center gap-2 px-1">
            <span className="min-w-0 flex-1 truncate text-sm text-ink">
              {r.label} <span className="text-xs text-ink/70">{formatCount(r.count)}</span>
            </span>
            <PickMenu
              label={`${r.label}: where they sit`}
              value={roleSeatingChoice(roleSeating, r.key)}
              options={ROLE_SEATING_OPTIONS}
              onPick={(k) => setRoleSeatingChoice(r.key, k === 'group' ? 'group' : 'together')}
              dataAttr="data-role-seating"
              compact
              className="shrink-0 border border-ink/15"
            />
          </li>
        ))}
      </ul>
    );
  const roleRulesList = (
    <div className="space-y-1">
      {roleRulesOnly}
      {vipPlusOnesRow}
    </div>
  );

  // Keep-apart rules (smart seat-plan Phase 3) — couple-private guest pairs the
  // solver separates onto different tables (group-aware). Optimistic local list
  // seeded from props; add/remove persist via the lock-gated actions.
  const [keepApart, setKeepApart] = useState<KeepApartRule[]>(constraintsProp);
  const sameRule = (x: KeepApartRule, a: string, b: string) =>
    (x.guest_a_id === a && x.guest_b_id === b) || (x.guest_a_id === b && x.guest_b_id === a);
  const addKeepApart = (aId: string, bId: string) => {
    if (!canEdit || !aId || !bId || aId === bId) return;
    if (keepApart.some((r) => sameRule(r, aId, bId))) return; // already a rule (either order)
    setKeepApart((prev) => [...prev, { guest_a_id: aId, guest_b_id: bId }]);
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('guest_a_id', aId);
    fd.set('guest_b_id', bId);
    startTransition(async () => {
      /* ↩ Not saved (said by runGated): the rule is taken off again — it was never kept. */
      if ((await runGated(() => addSeatingConstraint(fd))) === null) {
        setKeepApart((prev) => prev.filter((r) => !sameRule(r, aId, bId)));
      }
    });
  };
  const removeKeepApart = (rule: KeepApartRule) => {
    if (!canEdit) return;
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('guest_a_id', rule.guest_a_id);
    fd.set('guest_b_id', rule.guest_b_id);
    /* 👈 The rule's row is its swipe (owner 2026-11-03), with Undo: off at once, written after the window. Not saved
       (said by runGated): the rule is put back — it still stands. */
    deleteWithUndo({
      label: 'Keep-apart rule removed',
      hide: () => setKeepApart((prev) => prev.filter((r) => !sameRule(r, rule.guest_a_id, rule.guest_b_id))),
      restore: () =>
        setKeepApart((prev) => (prev.some((r) => sameRule(r, rule.guest_a_id, rule.guest_b_id)) ? prev : [...prev, rule])),
      commit: async () => ((await runGated(() => removeSeatingConstraint(fd))) === null ? { ok: false } : { ok: true }),
      failed: 'Couldn’t remove that rule. It’s back — try again.',
    });
  };

  // Smart seat-plan Phase 4 — lock-and-fill + live keep-apart explainability.
  // A guest's link-group "same table" unit key (null when unseated).
  const unitOfGuestId = (gid: string): string | null => {
    const g = guestsById.get(gid);
    if (!g?.seated_table_id) return null;
    const t = tables.find((x) => x.table_id === g.seated_table_id);
    return t ? t.link_group_id ?? t.table_id : null;
  };
  // A rule is LIVE-violated when both guests currently share a unit (computed
  // from the current seating, so it updates as the couple moves people).
  const isRuleViolated = (r: KeepApartRule): boolean => {
    const ua = unitOfGuestId(r.guest_a_id);
    return ua != null && ua === unitOfGuestId(r.guest_b_id);
  };
  const violatedRules = keepApart.filter(isRuleViolated);
  const lockedCount = guests.filter((g) => g.seat_locked).length;

  const toggleLock = (g: SeatingGuest) => {
    if (!canEdit || !g.seated_table_id) return;
    const next = !g.seat_locked;
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('guest_id', g.guest_id);
    fd.set('locked', String(next));
    queueSeat({
      label: g.name,
      detail: next ? `Seat locked · ${seatWords(g.seated_table_id, g.seat_number)}` : `Seat unlocked · ${seatWords(g.seated_table_id, g.seat_number)}`,
      calls: [{ call: 'toggleSeatLock', fd }],
      ops: [{ type: 'lock', guestId: g.guest_id, locked: next }],
    });
  };

  const [confirmFill, setConfirmFill] = useState(false);
  // The two centred confirms below (Auto Arrange · Fill around locked) hold the page still while open.
  // Scroll-less frame (council verdict 2026-07-15): permanent save chip + the
  // "N notices" banner-collapse state.
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [noticesExpanded, setNoticesExpanded] = useState(false);
  const runFillAroundLocked = () => {
    setConfirmFill(false);
    if (!canEdit) return;
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    /* 🪑 WAITS FOR DONE (owner 10 Dec 2026): the engine plans the fill on the plan AS DRAWN (`intent=preview` + `seats`,
       nothing written), the list draws it, and Done sends the same fill. */
    const ask = new FormData();
    for (const [k, v] of fd.entries()) ask.set(k, v);
    ask.set('intent', 'preview');
    if (waitingRef.current.length > 0) ask.set('seats', JSON.stringify(overlaySeats(guests)));
    startTransition(async () => {
      const res = await runGated(() => lockAndFill(ask));
      if (!res) return;
      const ops: PendingSeatOp[] = [
        ...(res.cleared ?? []).map((guestId) => ({ type: 'unseat' as const, guestId })),
        ...(res.rows ?? []).map((r) => ({ type: 'seat' as const, guestId: r.guest_id, tableId: r.table_id, seat: r.seat_number })),
      ];
      const keepApartNote =
        res.totalRules > 0
          ? ` Honored ${res.satisfiedRules}/${res.totalRules} keep-apart rule${res.totalRules === 1 ? '' : 's'}${
              res.unsatisfiedRules > 0 ? ` — couldn't separate ${res.unsatisfiedRules}.` : '.'
            }`
          : '';
      const said = `Filled around ${formatCount(lockedCount)} locked seat${lockedCount === 1 ? '' : 's'}: ${formatCount(res.seated)} guest${
        res.seated === 1 ? '' : 's'
      } re-seated.`;
      queueSeat({ label: 'Fill the rest', detail: said, calls: [{ call: 'lockAndFill', fd }], ops });
      setNotice(`${said}${keepApartNote} Not saved yet.`);
    });
  };

  // One-tap relax: drop the lowest-priority rule among those currently violated.
  const relaxLowest = () => {
    if (!canEdit || violatedRules.length === 0) return;
    const asAuto: AutoSeatGuest[] = guests.map((g) => ({
      guest_id: g.guest_id,
      role: g.role,
      group_category: g.group_category,
      rsvp_status: g.rsvp_status,
      plus_one_of_guest_id: null,
      last_name: '',
      first_name: '',
      group_id: g.group_id,
      seating_priority: g.seating_priority,
    }));
    const rule = relaxLowestPriorityRule(violatedRules, asAuto, priorityOrder, roleSet);
    if (rule) removeKeepApart(rule);
  };

  // Set the guest-photo visibility for the public 3D venue walk. Optimistic:
  // the choice flips instantly, then persists lock-gated (runGated drops us to
  // view-only + reverts if a peer took the editor). Reverts on any error too.
  const setPhotoVisibility = (next: 'table' | 'all' | 'none') => {
    if (!canEdit || next === photoVis) return;
    const prev = photoVis;
    setPhotoVis(next);
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('venue_photo_visibility', next);
    startTransition(async () => {
      const res = await runGated(() => saveVenuePhotoVisibility(fd), 'Couldn’t save the photo setting — please try again.');
      if (res === null) setPhotoVis(prev); // lock lost, or not saved (said by runGated) — revert to server truth.
    });
  };

  // Publish the seating pack + open the printable sign sheets. The print route
  // reads live data so the pack works immediately; publishSeating stamps the
  // "published" timestamps in the background. window.open is called synchronously
  // in the click gesture so it isn't popup-blocked.
  const publishAndPrint = () => {
    const fd = new FormData();
    fd.set('event_id', eventId);
    // Await inside the transition so the callback returns Promise<void>
    // (startTransition rejects a value-returning promise); the {published}
    // result is intentionally ignored — the print route reads live data.
    // 🖨 Printing the table signs stamps the signs only — it no longer opens
    // guests' seats early (owner 2026-09-30: "seatplan will show on the date of
    // the event"; `stampTableSigns`). "Show guests their seats early" is its own
    // switch.
    startTransition(async () => {
      /* 📵 The sheet is already opening (it reads live data); a stamp that never answered is said, never thrown. */
      // ⚡ `stampTableSigns` revalidates: its own answer redraws the plan — no second render.
      await runGated(async () => {
        await stampTableSigns(fd);
        return true;
      });
    });
    window.open(`/dashboard/${eventId}/seating/print`, '_blank');
  };

  // Rename a table from the popup's inline field. No-op on an empty/unchanged
  // label; revalidation reflects the new name across the sidebar, list + print.
  const renameTable = (tableId: string, label: string) => {
    if (!canEdit) return;
    const trimmed = label.trim();
    const table = tables.find((t) => t.table_id === tableId);
    // 🪑 Unchanged is no rename (`renameWrites`, lib/table-auto-name.ts): a field is pre-filled with the name the table
    // SHOWS, so focusing it and tapping away never turns an auto name into the host's. Empty returns it to auto.
    if (!table || renameWrites(table, trimmed, shownNames.get(tableId)) === 'none') return;
    // A name another table already shows is refused (updateTableLabel refuses it too).
    const clash = hostNameClash(tableId, trimmed, shownNames);
    if (clash) {
      setNotice(clash);
      return;
    }
    // Advisory only (never blocks): a Chinese-wedding couple renaming a table to a
    // ones-digit-4 number gets a gentle heads-up; the rename proceeds regardless.
    if (chineseTradition && tableNumberEndsInFour(trimmed)) setNotice(TABLE_FOUR_ADVISORY);
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('table_id', tableId);
    fd.set('table_label', trimmed.slice(0, 64));
    // The name this plan shows for it: seats not saved yet can name a table differently from what the server reads.
    fd.set('shown', shownNames.get(tableId) ?? '');
    startTransition(async () => {
      await runGated(() => updateTableLabel(fd));
    });
  };
  /* 🪑 THE TABLE'S KIND (seat plan § 4.7 · E; owner 2026-11-02 "VIP Table/s will be identified" folds in): Regular · VIP
     · Elders · Spare, the table's own setting. One write — the `table_kind` form on `updateTableLabel`'s route
     (`updateTableKindOrLock`), `is_vip` in step. Optimistic; a refused save puts the kind back (useOptimistic falls back
     to the server's rows). */
  const kindOf = (t: EventTableRow): TableKind => parseTableKind(t.table_kind, t.is_vip);
  const setTableKind = (t: EventTableRow, kind: TableKind) => {
    if (!canEdit || kindOf(t) === kind) return;
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('table_id', t.table_id);
    fd.set('table_kind', kind);
    startTransition(async () => {
      applyTableOpt({ type: 'kind', id: t.table_id, kind });
      await runGated(() => updateTableLabel(fd)); // the kind form (no table_label) — updateTableKindOrLock on the label's route
    });
  };
  /* "Kind ▾" in This table ▾ — the Add box's own four, each with its line. */
  const kindPick = (t: EventTableRow, dataAttr: string) => (
    <PickMenu
      label={`${nameOf(t)}: kind`}
      value={kindOf(t)}
      buttonText={tableKindButtonWords(kindOf(t))}
      options={TABLE_KIND_CHOICES.map((k) => ({ key: k.key, label: k.label, hint: k.hint, disabledNote: canEdit ? undefined : 'Tap Edit first' }))}
      onPick={(k) => {
        const next = TABLE_KIND_CHOICES.find((c) => c.key === k);
        if (next) setTableKind(t, next.key);
      }}
      dataAttr={dataAttr}
      compact
      className="shrink-0 border border-ink/15"
    />
  );

  // Bulk-seat a group onto a table (seat-what-fits; the server returns counts
  // and we surface a notice on overflow). Used by the pick-then-tap flow AND
  // the popup's in-context "Seat people" picker.
  const seatGroupMembers = (groupId: string, tableId: string) => {
    if (!canEdit) return;
    const groupLabel = groups.find((g) => g.group_id === groupId)?.label ?? 'group';
    const memberIds = guests.filter((g) => g.group_id === groupId).map((g) => g.guest_id);
    setNotice(null);
    if (memberIds.length === 0) return;
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('table_id', tableId);
    fd.set('guest_ids', JSON.stringify(memberIds));
    /* 🪑 Waits for Done (owner 10 Dec 2026). The list seats who fits here as drawn: a locked seat stays (#17), and no
       more than the table's free chairs — the server's own seat-what-fits, said the same way. */
    const t = tables.find((x) => x.table_id === tableId);
    const locked = guests.filter((g) => memberIds.includes(g.guest_id) && g.seat_locked && g.seated_table_id !== tableId);
    const movers = memberIds.filter((id) => !locked.some((g) => g.guest_id === id) && guestsById.get(id)?.seated_table_id !== tableId);
    const free = t ? occupantsFor(t).filter((o, i) => o === null && !removedSeatSet(t.removed_seats, t.capacity).has(i)).length : 0;
    const fits = movers.slice(0, free);
    if (fits.length > 0) {
      queueSeat({
        label: groupLabel,
        detail: `${formatCount(fits.length)} → ${tableLabelById.get(tableId) ?? 'a table'}`,
        calls: [{ call: 'assignGroup', fd }],
        ops: [{ type: 'seatGroup', ids: fits, tableId }],
      });
    }
    if (locked.length) {
      setNotice(`${groupLabel}: ${formatCount(locked.length)} locked ${locked.length === 1 ? 'seat stays' : 'seats stay'} · Unlock to move`);
    } else if (movers.length > fits.length) {
      const label = tableLabelById.get(tableId) ?? 'that table';
      setNotice(
        `${groupLabel}: seated ${formatCount(fits.length)} of ${formatCount(movers.length)} at ${label} — ${movers.length - fits.length} didn't fit. Pick another table for the rest.`,
      );
    }
  };

  const seatGroupAt = (tableId: string) => {
    if (!pickedGroupId) return;
    const groupId = pickedGroupId;
    setPickedGroupId(null);
    seatGroupMembers(groupId, tableId);
  };

  // Seat one guest at a table's next free chair (the picker's Guest tab —
  // also moves an already-seated guest, since assignGuest upserts per guest).
  // `seat` (Details' "tap an empty seat"): that chair, when it is still free.
  /** `onDone(landed)`: told once, whatever happens — true only when the write landed (an Undo line is said after the
   *  save, never before), false when it was refused, failed or never sent. */
  const seatGuestHere = (t: EventTableRow, guestId: string, seat?: number, along: ReadonlyArray<{ guestId: string; seat: number }> = [], onDone?: (landed: boolean) => void) => {
    if (!canEdit) return onDone?.(false);
    if (refuseLocked(guestId, ...along.map((x) => x.guestId))) return onDone?.(false);
    const occ = occupantsFor(t);
    const removed = removedSeatSet(t.removed_seats, t.capacity);
    let free: number | null = null;
    if (seat !== undefined && occ[seat] === null && !removed.has(seat)) free = seat;
    for (let i = 0; free === null && i < occ.length; i++) {
      if (occ[i] === null && !removed.has(i)) {
        free = i;
        break;
      }
    }
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('table_id', t.table_id);
    fd.set('guest_id', guestId);
    if (free !== null) fd.set('seat_number', String(free));
    // 🧑‍🤝‍🧑 The unit's +1s, each to their own chair — in the SAME write, so a failure never splits the pair.
    if (along.length) fd.set('along', JSON.stringify(along.map((x) => ({ guest_id: x.guestId, seat_number: x.seat }))));
    const was = guestsById.get(guestId);
    queueSeat({
      label: along.length ? `${guestName(guestId)} and ${formatCount(along.length)} more` : guestName(guestId),
      detail: `${seatWords(was?.seated_table_id ?? null, was?.seat_number ?? null)} → ${seatWords(t.table_id, free)}`,
      calls: [{ call: 'assignGuest', fd }],
      ops: [{ type: 'seat', guestId, tableId: t.table_id, seat: free }, ...along.map((x) => ({ type: 'seat' as const, guestId: x.guestId, tableId: t.table_id, seat: x.seat }))],
    });
    onDone?.(true);
  };

  // Seat a whole role tier here (the picker's Role tab). Server-side
  // seat-what-fits; we surface the overflow notice like group seating.
  const seatTierHere = (t: EventTableRow, tier: 1 | 2 | 3 | 4) => {
    if (!canEdit) return;
    setNotice(null);
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('table_id', t.table_id);
    fd.set('tier', String(tier));
    // 🪑 Waits for Done: planned on the plan as drawn (`intent=preview`, nothing written), sent on Done.
    const ask = new FormData();
    for (const [k, v] of fd.entries()) ask.set(k, v);
    ask.set('intent', 'preview');
    if (waitingRef.current.length > 0) ask.set('seats', JSON.stringify(overlaySeats(guests)));
    startTransition(async () => {
      const res = await runGated(() => seatRoleAtTable(ask));
      if (res && (res.rows?.length ?? 0) > 0) {
        queueSeat({
          label: roleSet.tierLabels[tier],
          detail: `${formatCount(res.seated)} → ${nameOf(t)}`,
          calls: [{ call: 'seatRoleAtTable', fd }],
          ops: (res.rows ?? []).map((r) => ({ type: 'seat' as const, guestId: r.guest_id, tableId: t.table_id, seat: r.seat_number })),
        });
      }
      if (res && res.overflow > 0) {
        setNotice(
          `${roleSet.tierLabels[tier]}: seated ${formatCount(res.seated)} of ${formatCount(res.requested)} at ${nameOf(t)} — ${res.overflow} didn't fit. Pick another table for the rest.`,
        );
      }
    });
  };

  // Break a legacy grouped unit apart. CREATING a link is deferred to a future
  // PR (owner 2026-07-16 — this PR connects tables by drag-snap POSITIONING, not
  // by linking); `doLinkTables` / the link gestures are retired. Existing
  // `link_group_id` data is left intact and can still be un-grouped here.
  const armSwap = (t: EventTableRow) => {
    setLinkFrom(null);
    setSwapFrom((cur) => (cur === t.table_id ? null : t.table_id));
    if (swapFrom !== t.table_id) setNotice(`Now tap the table to swap guests with “${nameOf(t)}”.`);
  };
  const doSwapTables = (a: string, b: string) => {
    setConfirmSwap(null);
    if (!canEdit || a === b) return;
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('table_id_a', a);
    fd.set('table_id_b', b);
    // 🔒 #17: two tables never trade while either holds a locked seat (the server's own refusal, said at the press).
    if (guests.some((g) => g.seat_locked && (g.seated_table_id === a || g.seated_table_id === b))) {
      sayRefused(SEAT_LOCKED_WORDS);
      return;
    }
    // 🪑 Waits for Done: every guest at A goes to B's same chair and B's to A's.
    const ops: PendingSeatOp[] = guests.flatMap((g): PendingSeatOp[] =>
      g.seated_table_id === a
        ? [{ type: 'seat', guestId: g.guest_id, tableId: b, seat: g.seat_number }]
        : g.seated_table_id === b
          ? [{ type: 'seat', guestId: g.guest_id, tableId: a, seat: g.seat_number }]
          : [],
    );
    if (ops.length === 0) return;
    queueSeat({ label: 'Tables swapped', detail: `${tableLabelById.get(a) ?? 'A table'} ⇄ ${tableLabelById.get(b) ?? 'a table'}`, calls: [{ call: 'swapTableOccupants', fd }], ops });
    setNotice('Swapped — each table now seats the other’s guests, in the same chairs. Not saved yet.');
  };
  const doUnlink = (tableId: string) => {
    if (!canEdit) return;
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('table_id', tableId);
    startTransition(async () => {
      try {
        await unlinkTable(fd);
        setNotice('Broken apart — every table in that unit is independent again, with its own name and QR sign.');
      } catch (err) {
        if (!handleLockLost(err)) {
          sayRefused(`Couldn't break the unit apart — please try again.`);
        }
      }
    });
  };

  // 🔗 LINK… — "the next table tapped joins it" (owner 2026-10-01: "we can
  // link tables. this was already done, it becomes 1 combined table"). No drag
  // on a phone, so the join is the 3D plan's tap-A-then-B weld (`weldLink` in
  // seating-lab-3d.tsx), in 2D: the second table moves to the nearest LEGAL
  // joint on the first (`legalJoinPose`, the one join oracle), is checked
  // against every other table and zone (nothing overlaps — a joint with no room
  // is refused, named), its pose is saved (`commitWeld`), and only then the two
  // become one unit (`linkTables`, which re-validates the joint on the server).
  const linkTablesByTap = (anchorId: string, moverId: string) => {
    setLinkFrom(null);
    const a = tables.find((x) => x.table_id === anchorId);
    const b = tables.find((x) => x.table_id === moverId);
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!a || !b || !rect || rect.width === 0 || !canEdit) return;
    const shapeA = shapeHintFor(a.table_type);
    const shapeB = shapeHintFor(b.table_type);
    if (!chainableShapes(shapeA, shapeB)) {
      setNotice(`“${nameOf(a)}” and “${nameOf(b)}” don’t join end to end — link two long tables, two serpentines, or a long table and a serpentine.`);
      return;
    }
    // 🪑 A set of joined tables seats up to 20 (owner 2 Dec 2026): said before anything moves.
    const ua = unitOfTable(a.table_id);
    const ub = unitOfTable(b.table_id);
    if (ua && ub && ua.key !== ub.key) {
      const capWords = joinCapRefusal(ua.capacity, ub.capacity);
      if (capWords) {
        sayRefused(capWords);
        return;
      }
    }
    const wh = { width: rect.width, height: rect.height };
    const at = (t: EventTableRow) => {
      const i = tables.indexOf(t);
      const p = positions[t.table_id] ?? defaultGrid(i, tables.length, !venueScaled);
      return { x: (p.x / 100) * wh.width, y: (p.y / 100) * wh.height };
    };
    const pa = at(a);
    const pb = at(b);
    const cand = legalJoinPose(
      { shape: shapeA, capacity: a.capacity, x: pa.x, y: pa.y, rot: rotationOf(a), scale: scaleOf(a) },
      { shape: shapeB, capacity: b.capacity, x: pb.x, y: pb.y, rot: rotationOf(b), scale: scaleOf(b) },
      Math.max(wh.width, wh.height),
    );
    if (!cand) {
      setNotice(`No open end on “${nameOf(a)}” for “${nameOf(b)}” — try the other table first.`);
      return;
    }
    const ghost: WorldPose = { ...poseAt(b, (cand.x / wh.width) * 100, (cand.y / wh.height) * 100, wh), rot: cand.rot };
    const posFor = (o: EventTableRow, i: number) => positions[o.table_id] ?? defaultGrid(i, tables.length, !venueScaled);
    const third = othersFor(b, wh, posFor).filter((o) => o.tableId !== a.table_id);
    if (!checkPlacement(ghost, { others: third, zones: zonesFor(wh) }, { gapPx: gapPxNow() }).valid) {
      setNotice(`No room at that end — “${nameOf(b)}” would overlap something. Move a table first, then Link….`);
      return;
    }
    const nx = (cand.x / wh.width) * 100;
    const ny = (cand.y / wh.height) * 100;
    setPositions((p) => ({ ...p, [b.table_id]: { x: nx, y: ny } }));
    setRotById((m) => ({ ...m, [b.table_id]: cand.rot }));
    const fw = new FormData();
    fw.set('event_id', eventId);
    fw.set('lock_id', lock.lockId ?? '');
    fw.set(
      'poses',
      JSON.stringify(
        weldCommitBatch(
          { tableId: b.table_id, xPct: nx, yPct: ny, rotationDeg: cand.rot },
          { tableId: a.table_id, xPct: (pa.x / wh.width) * 100, yPct: (pa.y / wh.height) * 100, rotationDeg: rotationOf(a) },
        ),
      ),
    );
    const fl = new FormData();
    fl.set('event_id', eventId);
    fl.set('lock_id', lock.lockId ?? '');
    fl.set('table_id_a', a.table_id);
    fl.set('table_id_b', b.table_id);
    startTransition(async () => {
      try {
        await commitWeld(fw);
        const linked = await linkTables(fl);
        if (linked && 'refusedWhy' in linked) {
          sayRefused(linked.refusedWhy);
          return;
        }
        const together = (ua?.capacity ?? 0) + (ub?.capacity ?? 0);
        const members = (ua?.members.length ?? 1) + (ub?.members.length ?? 1);
        setNotice(
          `Linked — “${nameOf(a)}” and “${nameOf(b)}” are one table now: one name, one count, one sign. ${formatCount(together)} seats, shared evenly: ${evenSeats(together, members).map((n) => formatCount(n)).join(' · ')}.`,
        );
      } catch (err) {
        if (!handleLockLost(err)) sayRefused('Couldn’t link those tables — please try again.');
        // Re-read the saved plan so the screen shows what was really kept.
        // one-render: keep (after-failure) — a link that threw revalidated nothing; this shows what landed.
        router.refresh();
      }
    });
  };

  // The table's current orientation (optimistic override → row default).
  const rotationOf = (t: EventTableRow) => rotById[t.table_id] ?? t.rotation_deg ?? 0;

  // Frozen geometry of a linked unit at gesture-start (see groupSnap below) —
  // carried on the rotate refs so a continuous twist rotates the WHOLE unit.
  type GroupSnap = {
    cx: number;
    cy: number;
    rectW: number;
    rectH: number;
    pts: { id: string; px: number; py: number; rot0: number }[];
  };

  // --- continuous rotation (two-finger twist + the desktop rotate handle) ----
  // Two-finger: first finger starts a table drag; when a SECOND finger lands,
  // the drag converts into a rotate gesture (Δangle between the two pointers).
  // A ~6° dead-zone stops an intended pinch from nudging the table. The live
  // angle previews via rotById (same optimistic path the rotate buttons use)
  // and commits once on release. When the grabbed table belongs to a linked
  // unit the gesture rotates the whole unit (snap captured at grab time).
  const rotateGestureRef = useRef<{
    tableId: string;
    startAngle: number;
    startRot: number;
    latched: boolean;
    latest: number;
    members: string[];
    snap: GroupSnap | null;
  } | null>(null);
  // Desktop fallback: a handle above the selected table dragged in a circle.
  // cx/cy = the table centre in client coords, frozen at handle-grab.
  const handleRotRef = useRef<{
    tableId: string;
    cx: number;
    cy: number;
    startAngle: number;
    startRot: number;
    latest: number;
    members: string[];
    snap: GroupSnap | null;
  } | null>(null);
  // Serpentine chain snap may rotate the dragged wedge mid-drag (the joint
  // dictates the angle); the final angle commits once on release. Carries the
  // snap centre + catch radius so the drag can HYSTERESIS-clear the stale chain
  // angle once it leaves 1.4× the catch radius (verdict § 1 root cause 6 —
  // otherwise a free-position wedge persists a phantom chain angle).
  const serpSnapRotRef = useRef<{ id: string; rot: number; cx: number; cy: number; r: number } | null>(null);
  /** 🔄 A drag's turn taken back: every member to the angle it had before the drag. */
  const undoDragTurn = (dt: { prev: Record<string, number | undefined> }) =>
    setRotById((m) => {
      const n = { ...m };
      for (const [id, v] of Object.entries(dt.prev)) {
        if (v === undefined) delete n[id];
        else n[id] = v;
      }
      return n;
    });

  const angleDeg = (cx: number, cy: number, px: number, py: number) =>
    (Math.atan2(py - cy, px - cx) * 180) / Math.PI;
  const normDeg = (d: number) => ((Math.round(d) % 360) + 360) % 360;
  const snapDeg = (d: number, step: number) => normDeg(Math.round(d / step) * step);

  // Persist a final orientation exactly (1° granularity — unlike the ±15°
  // buttons, a continuous gesture may land on a fine angle via Shift).
  const commitRotation = (tableId: string, deg: number, undoable = true, from?: number) => {
    if (!canEdit) return;
    const next = normDeg(deg);
    // the angle Undo goes back to: a drag passes where it started (the live angle has already moved with the finger)
    const was = from ?? (() => {
      const row = tables.find((x) => x.table_id === tableId);
      return row ? rotationOf(row) : null;
    })();
    // § 1 root cause 4: only a legal angle persists. If the target angle would
    // collide with a non-joint neighbour, refuse it (revert to the stored angle)
    // — legal-joint partners are exempt so a chain-snapped joint still commits.
    const t = tables.find((x) => x.table_id === tableId);
    const rect = canvasRef.current?.getBoundingClientRect();
    if (t && rect && rect.width > 0) {
      const cur = positions[tableId] ?? defaultGrid(tables.indexOf(t), tables.length, !venueScaled);
      if (rotationBlocked(t, cur.x, cur.y, next, rect)) {
        setRotById((m) => {
          if (!(tableId in m)) return m;
          const n = { ...m };
          delete n[tableId];
          return n;
        });
        setNotice('No room to rotate that table there — move it to more open space first.');
        return;
      }
    }
    setRotById((m) => ({ ...m, [tableId]: next }));
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('table_id', tableId);
    fd.set('rotation_deg', String(next));
    startTransition(async () => {
      /* ↩ Not saved (said by runGated): the table turns back to its saved angle. */
      if ((await runGated(() => updateTableRotation(fd))) === null) {
        setRotById((m) => {
          const n = { ...m };
          delete n[tableId];
          return n;
        });
        return;
      }
      /* ↩ Undo takes the turn back (2 Dec 2026 drawing: "Undo takes back each change"), through the same write. */
      if (undoable && was !== null && was !== next) {
        const row = tables.find((x) => x.table_id === tableId);
        pushUndo({ label: `${row ? nameOf(row) : 'The table'} turned`, undo: async () => turnRef.current.commitRotation(tableId, was, false) });
      }
    });
  };

  // --- linked-table grouping (Keynote-style "group as one") ----------------
  // Tables sharing a link_group_id are ONE unit: dragging moves them together
  // and rotating spins the whole unit around its shared centre (each member
  // orbits the centroid AND turns on its own axis by the same angle). "Break
  // apart" (unlink) dissolves the unit back into independent tables.
  const groupMemberIds = (tableId: string): string[] => {
    const t = tables.find((x) => x.table_id === tableId);
    if (!t?.link_group_id) return t ? [t.table_id] : [];
    return tables.filter((x) => x.link_group_id === t.link_group_id).map((x) => x.table_id);
  };

  // Freeze a unit's geometry at gesture-start: every member's position in
  // canvas PIXELS (grab-time canvas size) plus the unit centroid. A continuous
  // rotate then maps absolute angle → absolute layout with no frame-to-frame
  // drift. Percentages can't rotate directly — a non-square canvas would shear
  // them — hence the px round-trip.
  const groupSnap = (memberIds: string[], rect: DOMRect): GroupSnap => {
    const pts = memberIds.map((id) => {
      const idx = tables.findIndex((x) => x.table_id === id);
      const t = tables[idx];
      const p = positions[id] ?? defaultGrid(idx, tables.length, !venueScaled);
      return {
        id,
        px: (p.x / 100) * rect.width,
        py: (p.y / 100) * rect.height,
        rot0: t ? rotationOf(t) : 0,
      };
    });
    const cx = pts.reduce((s, p) => s + p.px, 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p.py, 0) / pts.length;
    return { cx, cy, rectW: rect.width, rectH: rect.height, pts };
  };

  // Apply an absolute rotation `deltaDeg` from a snapshot → optimistic
  // positions + per-table angles. Returns the next maps for persistence.
  const applyGroupRotation = (snap: GroupSnap, deltaDeg: number) => {
    const nextPos: Record<string, LocalPos> = {};
    const nextRot: Record<string, number> = {};
    for (const p of snap.pts) {
      const r = rotatePoint({ x: p.px - snap.cx, y: p.py - snap.cy }, deltaDeg);
      nextPos[p.id] = {
        x: ((snap.cx + r.x) / snap.rectW) * 100,
        y: ((snap.cy + r.y) / snap.rectH) * 100,
      };
      nextRot[p.id] = normDeg(p.rot0 + deltaDeg);
    }
    setPositions((pp) => ({ ...pp, ...nextPos }));
    setRotById((m) => ({ ...m, ...nextRot }));
    return { nextPos, nextRot };
  };

  /** Where a set stood before a gesture: each member's spot (percent) and angle — what a refused or failed write puts back. */
  type SetBefore = { pos: Record<string, LocalPos>; rot: Record<string, number> };
  const snapBefore = (snap: GroupSnap): SetBefore => ({
    pos: Object.fromEntries(snap.pts.map((p) => [p.id, { x: (p.px / snap.rectW) * 100, y: (p.py / snap.rectH) * 100 }])),
    rot: Object.fromEntries(snap.pts.map((p) => [p.id, p.rot0])),
  });
  /** Where these tables are drawn now (their spot and angle overrides) — taken before a write that draws first. */
  const setBeforeOf = (ids: ReadonlyArray<string>): SetBefore => {
    const before: SetBefore = { pos: {}, rot: {} };
    for (const id of ids) {
      const p = positions[id];
      const r = rotById[id];
      if (p) before.pos[id] = p;
      if (r !== undefined) before.rot[id] = r;
    }
    return before;
  };
  /** Put a set back where it stood before a gesture — its spots AND its angles, together. */
  const putSetBack = (ids: ReadonlyArray<string>, before: SetBefore) => {
    setPositions((p) => {
      const n = { ...p };
      for (const id of ids) if (before.pos[id]) n[id] = before.pos[id]!;
      return n;
    });
    setRotById((m) => {
      const n = { ...m };
      for (const id of ids) {
        if (before.rot[id] === undefined) delete n[id];
        else n[id] = before.rot[id]!;
      }
      return n;
    });
  };

  // Persist a whole unit's new positions + angles together. Rotation already
  // persists instantly (unlike position, which waits for Save) — so the orbit
  // it induces must persist too, or the unit would reload deformed (angles
  // saved, positions not). Persisted members drop out of the pending-Save set.
  /* 🐍 ONE WRITE, SPOTS AND ANGLES TOGETHER (review of #8828, 7 Dec 2026). Cale-Ice Table 1 was saved with its spots turned
     195° and its angles 210° — each piece one turn step (15°) past the spot it stands at. A rigid turn cannot do that
     (every member's spot and angle turn by the same amount); what can is a set whose ANGLES ran one step ahead of its
     SPOTS, then turned. That is what a failed set write left: the angles stayed turned on the screen while the refresh
     put the spots back where they were saved (and this write was two requests per piece, so a failure part-way also left
     a piece saved with its new angle on its old spot). Now the set goes in one request (`commitWeld`: each row's spot and
     angle in one update — so no row is ever saved with its angle at its old spot; the rows are not one transaction, so a
     failure part-way can still leave the rows before it turned, which a reload shows and Join them mends), a failure puts
     the set back where it stood — spots and angles — and the layout effect draws every table nobody moved at its saved
     angle as well as its saved spot (`rotById` is reconciled there). Outside a hall a single table goes the same way. */
  const persistGroupTransform = (
    nextPos: Record<string, LocalPos>,
    nextRot: Record<string, number>,
    before: SetBefore,
  ) => {
    if (!canEdit) return;
    const lockId = lock.lockId ?? '';
    const ids = Object.keys(nextRot);
    /* 🐍 A WHOLE SERPENTINE IS NEVER SAVED BROKEN (owner 6 Dec 2026, Cale-Ice: *"they do not link properly"* · *"why does
       it intersect with itself?"*). Before a set's spots and angles are written, the engine checks it: a serpentine whole
       BEFORE the change and apart AFTER it is refused, and goes back to where it stood. One that was already apart is
       turned as asked — a rigid turn leaves it exactly as apart as it was — and its row offers to join it up
       (`mendSerpentine`). Refusing every turn of it (#8828) locked the couple out of their own table. */
    const members = ids.map((id) => tables.find((t) => t.table_id === id)).filter((t): t is EventTableRow => !!t);
    if (venueScaled && members.length > 1 && members.every((t) => shapeHintFor(t.table_type) === 'serpentine')) {
      const at = (t: EventTableRow, p: LocalPos | undefined, rot: number | undefined): PiecePose => ({
        x: ((p?.x ?? Number(t.x_pos)) / 100) * roomM.w,
        y: ((p?.y ?? Number(t.y_pos)) / 100) * roomM.d,
        rot: rot ?? rotationOf(t),
        scale: M_PER_PX,
      });
      const was = members.map((t) => at(t, before.pos[t.table_id], before.rot[t.table_id]));
      const now = members.map((t) => at(t, nextPos[t.table_id], nextRot[t.table_id]));
      if (setTurnBreaksSerpentine(was, now)) {
        putSetBack(ids, before);
        sayRefused('That turn would pull the serpentine’s pieces apart, so it was not saved. It is back where it was.');
        return;
      }
    }
    const batch = ids
      .filter((id) => nextPos[id])
      .map((id) => ({ tableId: id, xPct: nextPos[id]!.x, yPct: nextPos[id]!.y, rotationDeg: nextRot[id]! }));
    startTransition(async () => {
      const saved = await runGated(async () => {
        if (batch.length > 1 || !isVenue) {
          // Each row's spot and angle in one update (`commitWeld`) — never an angle without its spot. A set, or one
          // table outside a hall (the hall's store keeps no pose batch, so there one table takes the two calls below).
          const fw = new FormData();
          fw.set('event_id', eventId);
          fw.set('lock_id', lockId);
          fw.set('poses', JSON.stringify(batch));
          await commitWeld(fw);
          return;
        }
        // One table in a hall (a turn-to-fit drop; a hall's tables are never joined, and its store keeps no pose batch).
        for (const b of batch) {
          const fr = new FormData();
          fr.set('event_id', eventId);
          fr.set('lock_id', lockId);
          fr.set('table_id', b.tableId);
          fr.set('rotation_deg', String(b.rotationDeg));
          await updateTableRotation(fr);
          const fp = new FormData();
          fp.set('event_id', eventId);
          fp.set('lock_id', lockId);
          fp.set('table_id', b.tableId);
          fp.set('x_pos', String(b.xPct));
          fp.set('y_pos', String(b.yPct));
          await updateTablePosition(fp);
        }
      });
      if (saved === null) {
        // ↩ Not saved (said by runGated): the set goes back where it stood — its spots AND its angles.
        putSetBack(ids, before);
        return;
      }
      setDirty((s) => {
        const n = new Set(s);
        ids.forEach((id) => n.delete(id));
        return n;
      });
    });
  };

  // Rotate a whole unit by a discrete step (the ±15° / Flip buttons).
  const rotateGroupBy = (memberIds: string[], deltaDeg: number, undoable = true) => {
    if (!canEdit || !deltaDeg) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const snap = groupSnap(memberIds, rect);
    // § 1 root cause 4: refuse a unit twist that would collide with a non-member.
    if (groupRotationBlocked(snap, deltaDeg)) {
      setNotice('No room to rotate this linked group here — move it to more open space first.');
      return;
    }
    const { nextPos, nextRot } = applyGroupRotation(snap, deltaDeg);
    persistGroupTransform(nextPos, nextRot, snapBefore(snap));
    if (undoable) pushUndo({ label: 'The joined tables turned', undo: async () => turnRef.current.rotateGroupBy(memberIds, -deltaDeg, false) });
  };

  // Rotate a table by `delta` degrees (or to an absolute angle). Snaps to 15°,
  // updates instantly, persists. Rotation is what lets wedges/banquets connect.
  // A linked table rotates its whole unit around the shared centre.
  const rotateTable = (t: EventTableRow, delta: number, absolute = false) => {
    if (!canEdit) return;
    const members = groupMemberIds(t.table_id);
    if (members.length > 1 && !absolute) {
      rotateGroupBy(members, delta);
      return;
    }
    const base = absolute ? 0 : rotationOf(t);
    const next = ((Math.round((base + delta) / 15) * 15) % 360 + 360) % 360;
    // One write for every single-table turn: the room check, the save, the put-back on a failure and the Undo.
    commitRotation(t.table_id, next);
  };

  // Change a table's STYLE (long → round, etc.). Capacity resets to the new
  // shape and guests in chairs the new shape lacks are returned to the pool;
  // the notice reports how many. Optimistic so the shape flips instantly.
  const changeStyle = (t: EventTableRow, newType: TableType, undoable = true) => {
    if (!canEdit) return;
    const oldType = t.table_type;
    if (newType === t.table_type) return;
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('table_id', t.table_id);
    fd.set('table_type', newType);
    const newLabel = TABLE_TYPE_LABEL[newType];
    startTransition(async () => {
      const res = await runGated(() => updateTableType(fd));
      if (!res) return; // lock lost — runGated already dropped us to view-only.
      if (saidLocked(res)) return; // 🔒 #17: the new shape would take a locked guest's chair — the table keeps its shape.
      setNotice(
        res.unseated > 0
          ? `“${nameOf(t)}” is now a ${newLabel.toLowerCase()} — ${formatCount(res.unseated)} guest${res.unseated === 1 ? '' : 's'} in seats the new shape doesn’t have ${res.unseated === 1 ? 'was' : 'were'} returned to the unseated list.`
          : `“${nameOf(t)}” is now a ${newLabel.toLowerCase()}.`,
      );
      /* ↩ Undo puts the old style back — when nobody lost a chair (a guest returned to the list is seated again by hand). */
      if (undoable && res.unseated === 0) {
        pushUndo({ label: `“${nameOf(t)}” is now a ${newLabel.toLowerCase()}`, undo: async () => turnRef.current.changeStyle({ ...t, table_type: newType }, oldType, false) });
      }
    });
  };

  /** The newest turn and style writers, for an Undo pressed after the plan has moved on (its closure holds stale tables). */
  const turnRef = useRef({ commitRotation, rotateGroupBy, changeStyle });
  turnRef.current = { commitRotation, rotateGroupBy, changeStyle };

  // ⬛ A square's seat count (4–12) — saved through `updateTableType` with a capacity; guests whose chair goes away
  //    move to a chair that stays (`planSquareResize`). A refusal or a failure is said, never a ✓.
  /* 🪑 A table's chair COUNT changes: a square's −/+ (4–12), and + on any other shape past its last chair, up to what
     the shape seats (owner 5 Dec 2026, walk ruling 1 — `seatCounter`'s `grows`). One write: `updateTableType` with a
     `capacity`. */
  const resizeTableCapacity = (t: EventTableRow, seats: number) => {
    if (!canEdit || seats > maxSeatsOfType(t.table_type)) return;
    /* 🧭 A bigger table keeps the walkway (2 Dec 2026 drawing): it slides to the nearest free spot close by, or the +
       is refused with the reason. Fewer seats only ever shrink it. */
    let slideTo: LocalPos | null = null;
    const rectR = canvasRef.current?.getBoundingClientRect();
    if (seats > t.capacity && venueScaled && pxPerMeter && rectR && rectR.width > 0) {
      const idx = tables.indexOf(t);
      const at = positions[t.table_id] ?? defaultGrid(idx, tables.length, !venueScaled);
      const bigger = { ...t, capacity: seats };
      const posFor = (o: EventTableRow, i: number) => positions[o.table_id] ?? defaultGrid(i, tables.length, !venueScaled);
      if (overlapsAny(at.x, at.y, bigger, rectR, posFor)) {
        const slid = nearestFree(at.x, at.y, bigger, rectR, posFor);
        const farM = Math.hypot(((slid.x - at.x) / 100) * rectR.width, ((slid.y - at.y) / 100) * rectR.height) / pxPerMeter;
        if (farM > SLIDE_MAX_M || overlapsAny(slid.x, slid.y, bigger, rectR, posFor)) {
          setNotice('No room for a bigger table here. Move it to open space first.');
          return;
        }
        slideTo = slid;
      }
    }
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('table_id', t.table_id);
    fd.set('table_type', t.table_type);
    fd.set('capacity', String(seats));
    startTransition(async () => {
      /* The number and the chairs move AT the press; a refused save puts them back and says so. */
      applyTableOpt({ type: 'capacity', id: t.table_id, capacity: seats });
      const res = await runGated(() => updateTableType(fd)); // a failure says SEAT_PLAN_NOT_SAVED
      if (!res) return;
      if (saidLocked(res)) return;
      if (slideTo) {
        const to = slideTo;
        setPositions((p) => ({ ...p, [t.table_id]: to }));
        if ((await writeSpot(t.table_id, to)) === null) return;
      }
      setNotice(slideTo ? `“${nameOf(t)}” now seats ${formatCount(seats)} and slid over to keep the walkway.` : `“${nameOf(t)}” now seats ${formatCount(seats)}.`);
    });
  };

  /* 🪑 A JOINED SET OR A SERPENTINE IS ONE TABLE (seat plan BUILD-PLAN § 4 row 5 · DECISION_LOG 2026-12-02 rulings 4–6;
     the rules are `lib/seat-plan-engine/sets.ts`). One seat count for the whole unit, shared evenly over its tables, up to
     20 (a set already past 20 is kept and can't grow). A serpentine grows a curved piece every 5 seats (6 on both
     sides) off its free end — Curve or S-curve — only where it fits; fewer seats drop its empty end piece. One write:
     `updateTableType` with `unit_seats` (no new server action). */
  const unitOfTable = (tableId: string): TableDisplayUnit | null => displayUnits.find((u) => u.members.some((m) => m.table_id === tableId)) ?? null;
  /** Who sits at a tapped table and its seats — a serpentine of many pieces is one table: everyone at it, all its seats. */
  const tipSeatsOf = (t: EventTableRow): { occ: (SeatingGuest | null)[]; cap: number } => {
    const u = unitOfTable(t.table_id);
    if (u && u.members.length > 1 && unitKindOf(u.members) === 'serpentine') return { occ: unitOcc(u), cap: u.capacity };
    return { occ: occupantsFor(t), cap: effectiveCapacity(t.capacity, t.removed_seats) };
  };
  /** 🪑 Seat a guest at a table's whole unit (the place list's row, "Seat at… ▾"): a joined set's first free chair on any
   *  piece; a full serpentine grows a piece for them; else the table itself (which says why it can't). */
  const seatGuestAtUnit = (t: EventTableRow, guestId: string) => {
    const u = unitOfTable(t.table_id);
    if (u && u.members.length > 1) {
      const spot = firstFreeSeat(u);
      const at = spot ? u.members.find((m) => m.table_id === spot.tableId) : undefined;
      if (at && spot) return seatGuestHere(at, guestId, spot.seat);
      if (growSerpentineFor(t, guestId)) return;
    }
    seatGuestHere(t, guestId);
  };
  const countsAsUnit = (u: TableDisplayUnit | null): u is TableDisplayUnit => !!u && !isVenue && (u.members.length > 1 || unitKindOf(u.members) === 'serpentine');
  const sidesOfUnit = (u: TableDisplayUnit): SerpentineSides => parseSerpentineSides(u.lead.serpentine_sides);
  const pxPoseOf = (m: EventTableRow, rect: { width: number; height: number }): PiecePose => {
    const p = positions[m.table_id] ?? defaultGrid(tables.indexOf(m), tables.length, !venueScaled);
    return { x: (p.x / 100) * rect.width, y: (p.y / 100) * rect.height, rot: rotationOf(m), scale: scaleOf(m) };
  };
  /** A piece's pose in metres where it is drawn now — the engine's own units (every table at the one scale). */
  const metrePoseOf = (m: EventTableRow): PiecePose => {
    const p = positions[m.table_id] ?? defaultGrid(tables.indexOf(m), tables.length, !venueScaled);
    return { x: (p.x / 100) * roomM.w, y: (p.y / 100) * roomM.d, rot: rotationOf(m), scale: M_PER_PX };
  };
  /** 🐍 Every joined serpentine's chairs, laid along the whole curve where its pieces stand now (owner 15 Dec 2026, *"why
   *  seats did not adjust?"*): each side one even line, hugging the band (`serpentineUnitSeats`). By piece id. */
  const serpSeats = new Map<string, PieceSeats>();
  for (const u of displayUnits) {
    if (u.members.length < 2) continue;
    const got = serpentineUnitSeats(u.members, metrePoseOf);
    if (got) for (const [id, v] of got) serpSeats.set(id, v);
  }
  /** The unit's members in the order people fill it (a serpentine end to end). */
  const orderedUnit = (u: TableDisplayUnit, rect: { width: number; height: number }) => orderUnitMembers(u.members, (m) => pxPoseOf(m, rect));
  /** Does this serpentine, laid as `poses` (its pieces after the change), fit the room? The plain reason, or null. */
  const serpentineFits = (u: TableDisplayUnit, poses: PiecePose[], rect: { width: number; height: number }): string | null => {
    const ids = new Set(u.members.map((m) => m.table_id));
    const mine: WorldPose[] = poses.map((p, i) => ({ ...p, tableId: `piece-${i}`, linkGroupId: `unit-${u.key}`, shape: 'serpentine', capacity: SERPENTINE_FIT_CAP }));
    const others = tables.filter((o) => !ids.has(o.table_id)).map((o) => {
      const op = positions[o.table_id] ?? defaultGrid(tables.indexOf(o), tables.length, !venueScaled);
      return poseAt(o, op.x, op.y, rect);
    });
    return serpentineFitProblem(mine, others, zonesFor(rect), gapPxNow(), venueScaled ? rect : null);
  };
  /* 💾 A SET'S UNSAVED SPOTS GO WITH ITS CHANGE (owner 6 Dec 2026, Cale-Ice Table 3: *"Serpentine not growing
     correctly"*). A drag is kept until Save, but a seat change grows a serpentine off where its pieces are DRAWN and saves
     the new piece at once — so a serpentine dragged into the open and then grown saved its new piece off the unsaved spot,
     the refresh put the old piece back where it was saved, and the new one stood 5 m away. The members moved but not yet
     saved are written first, in the same press, so the change and the spots it was worked out from land together. */
  const unsavedSpotsOf = (members: ReadonlyArray<EventTableRow>) =>
    members
      .filter((m) => dirty.has(m.table_id) && positions[m.table_id])
      .map((m) => ({ tableId: m.table_id, xPct: positions[m.table_id]!.x, yPct: positions[m.table_id]!.y, rotationDeg: Math.round(rotationOf(m)) }));
  const saveSpotsFirst = async (batch: ReturnType<typeof unsavedSpotsOf>): Promise<boolean> => {
    if (batch.length === 0) return true;
    const fw = new FormData();
    fw.set('event_id', eventId);
    fw.set('lock_id', lock.lockId ?? '');
    fw.set('poses', JSON.stringify(batch));
    if ((await runGated(() => commitWeld(fw))) === null) return false;
    setDirty((d) => {
      const n = new Set(d);
      batch.forEach((b) => n.delete(b.tableId));
      return n;
    });
    return true;
  };
  const resizeUnit = (u: TableDisplayUnit, total: number, opts: { newcomers?: string[]; sides?: SerpentineSides; undoable?: boolean } = {}) => {
    if (!canEdit) return;
    const kind = unitKindOf(u.members);
    const current = u.capacity;
    const why = seatCapRefusal(current, total, kind);
    if (why) {
      sayRefused(why);
      return;
    }
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const ordered = orderedUnit(u, rect);
    const sidesWas = sidesOfUnit(u);
    const sides = opts.sides ?? sidesWas;
    let newPieces: Array<{ xPct: number; yPct: number; rotationDeg: number }> = [];
    let piecesAfter = ordered.length;
    if (kind === 'serpentine') {
      piecesAfter = serpentinePiecesFor(total, sides);
      const add = piecesAfter - ordered.length;
      if (add > 0) {
        const poses = ordered.map((m) => pxPoseOf(m, rect));
        const grown = serpentineGrowPoses(poses, add, serpentineBendOf(poses) ?? 'curve');
        const problem = serpentineFits(u, [...poses, ...grown], rect);
        if (problem) {
          sayRefused(problem);
          return;
        }
        newPieces = grown.map((p) => ({ xPct: (p.x / rect.width) * 100, yPct: (p.y / rect.height) * 100, rotationDeg: Math.round(p.rot) }));
      }
    } else if (total < u.members.length) {
      sayRefused('Every table in a set keeps at least one seat.');
      return;
    }
    const anchor = ordered[0]!;
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('table_id', anchor.table_id);
    fd.set('table_type', anchor.table_type);
    fd.set('unit_seats', String(total));
    if (newPieces.length) fd.set('new_pieces', JSON.stringify(newPieces));
    if (kind === 'serpentine') fd.set('serpentine_sides', sides);
    // 🪑 The newcomers are NOT sent with the growth (controller review of #8967): the table grows now (the layout) and
    // they wait in the list for Done (`seatWhenMade`), seated at the chairs it grew.
    const name = u.label;
    const unsaved = unsavedSpotsOf(ordered);
    startTransition(async () => {
      applyUnitSeatsOpt({ key: u.key, seats: total });
      if (!(await saveSpotsFirst(unsaved))) return;
      const res = await runGated(() => updateTableType(fd));
      if (!res) return;
      if (saidLocked(res)) return;
      if (res.refusedWhy) {
        sayRefused(res.refusedWhy);
        return;
      }
      const grew = (res.pieces ?? piecesAfter) > ordered.length;
      const dropped = (res.pieces ?? piecesAfter) < ordered.length;
      const spread = evenSeats(total, res.pieces ?? piecesAfter).map((n) => formatCount(n)).join(' · ');
      const what =
        kind === 'serpentine'
          ? grew
            ? ' The serpentine grew a piece.'
            : dropped
              ? ' Its empty end piece is gone.'
              : ''
          : ` Shared evenly: ${spread}.`;
      const sideWords = opts.sides && opts.sides !== sidesWas ? (opts.sides === 'both' ? ' Chairs on both sides now.' : ' Chairs on one side now.') : '';
      const comers = opts.newcomers ?? [];
      if (comers.length) setSeatWhenMade({ tableId: anchor.table_id, ids: comers, seats: total });
      const seatedWords = comers.length ? ` ${formatCount(comers.length)} to seat · not saved yet.` : '';
      const line = `“${name}” now seats ${formatCount(total)}.${what}${sideWords}${seatedWords}`;
      // One line: with its Undo when it can be taken back, else the plain notice (never two lines on one spot).
      if (opts.undoable !== false && !opts.newcomers?.length) {
        const keep = anchor.table_id;
        pushUndo({ label: line, undo: async () => unitRef.current.resizeUnitOf(keep, current, sidesWas) });
      } else setNotice(line);
    });
  };
  /** The unit holding `tableId`, read fresh (for an Undo pressed after the plan has moved on). */
  const resizeUnitOf = (tableId: string, total: number, sides: SerpentineSides) => {
    const u = unitOfTable(tableId);
    if (u) resizeUnit(u, total, { sides, undoable: false });
  };
  /** Curve or S-curve: every piece after the first is laid again off it, where it fits (one write for all of them). */
  const reshapeSerpentine = (u: TableDisplayUnit, bend: SerpentineBend, undoable = true) => {
    if (!canEdit) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const ordered = orderedUnit(u, rect);
    const poses = ordered.map((m) => pxPoseOf(m, rect));
    const was = serpentineBendOf(poses);
    if (!was || was === bend) return;
    const next = serpentineChainPoses(poses[0]!, poses.length, bend, growEndOfFirst(poses));
    const problem = serpentineFits(u, next, rect);
    if (problem) {
      sayRefused(problem);
      return;
    }
    const batch = [
      // the first piece stays where it is drawn: if that spot is not saved yet, it is written with the rest
      ...unsavedSpotsOf(ordered.slice(0, 1)),
      ...ordered.slice(1).map((m, i) => ({
        tableId: m.table_id,
        xPct: (next[i + 1]!.x / rect.width) * 100,
        yPct: (next[i + 1]!.y / rect.height) * 100,
        rotationDeg: Math.round(next[i + 1]!.rot),
      })),
    ];
    const before = setBeforeOf(batch.map((b) => b.tableId));
    setPositions((p) => ({ ...p, ...Object.fromEntries(batch.map((b) => [b.tableId, { x: b.xPct, y: b.yPct }])) }));
    setRotById((m) => ({ ...m, ...Object.fromEntries(batch.map((b) => [b.tableId, ((b.rotationDeg % 360) + 360) % 360])) }));
    const fw = new FormData();
    fw.set('event_id', eventId);
    fw.set('lock_id', lock.lockId ?? '');
    fw.set('poses', JSON.stringify(batch));
    startTransition(async () => {
      if ((await runGated(() => commitWeld(fw))) === null) {
        // ↩ Not saved (said by runGated): every piece back where it was drawn — spots AND angles (`putSetBack`).
        putSetBack(batch.map((b) => b.tableId), before);
        return;
      }
      const words = bend === 's' ? 'an S-curve' : 'a curve';
      if (!undoable) setNotice(`“${u.label}” is ${words} now.`);
      else {
        const keep = ordered[0]!.table_id;
        pushUndo({ label: `“${u.label}” is ${words} now`, undo: async () => {
          const fresh = unitOfTable(keep);
          if (fresh) unitRef.current.reshapeSerpentine(fresh, was, false);
        } });
      }
    });
  };
  /* 🔁 FLIP A SERPENTINE (owner 6 Dec 2026: *"serpentine can flip its orientation since it has a curve and we can choose
     to flip it"*): the whole set is mirrored across the line through its two ends (`serpentineFlipPoses`), so its ends
     stay and the curve bulges the other way; one piece flips in place. Every piece is written in one batch, through the
     one pose write (`commitWeld`), after the same fit check a reshape asks. Flipping again is its undo. */
  const flipSerpentine = (u: TableDisplayUnit, undoable = true) => {
    if (!canEdit) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const ordered = orderedUnit(u, rect);
    const next = serpentineFlipPoses(ordered.map((m) => pxPoseOf(m, rect)));
    if (next.length !== ordered.length) return;
    const problem = serpentineFits(u, next, rect);
    if (problem) {
      sayRefused(problem);
      return;
    }
    const batch = ordered.map((m, i) => ({
      tableId: m.table_id,
      xPct: (next[i]!.x / rect.width) * 100,
      yPct: (next[i]!.y / rect.height) * 100,
      rotationDeg: Math.round(next[i]!.rot),
    }));
    const before = setBeforeOf(batch.map((b) => b.tableId));
    setPositions((p) => ({ ...p, ...Object.fromEntries(batch.map((b) => [b.tableId, { x: b.xPct, y: b.yPct }])) }));
    setRotById((m) => ({ ...m, ...Object.fromEntries(batch.map((b) => [b.tableId, ((b.rotationDeg % 360) + 360) % 360])) }));
    const fw = new FormData();
    fw.set('event_id', eventId);
    fw.set('lock_id', lock.lockId ?? '');
    fw.set('poses', JSON.stringify(batch));
    startTransition(async () => {
      if ((await runGated(() => commitWeld(fw))) === null) {
        /* ↩ Not saved (said by runGated): every piece back where it was drawn — spots AND angles (`putSetBack`). Left as
           drawn, the next refresh kept the new angles on the saved spots for one pass, laid the pieces again off them
           (`relayJoinedSets`) and then dropped the angles: a serpentine drawn apart, its pieces waiting to be saved so. */
        putSetBack(batch.map((b) => b.tableId), before);
        return;
      }
      if (!undoable) setNotice(`“${u.label}” is flipped back.`);
      else {
        const keep = ordered[0]!.table_id;
        pushUndo({ label: `“${u.label}” is flipped`, undo: async () => {
          const fresh = unitOfTable(keep);
          if (fresh) unitRef.current.flipSerpentine(fresh, false);
        } });
      }
    });
  };
  type SetPoseRow = { tableId: string; xPct: number; yPct: number; rotationDeg: number };
  /** One pose write for a set's pieces — spots and angles together — drawn at once; `back` makes it undoable.
   *  A failed write puts every piece back where it was drawn — its spot AND its angle (`putSetBack`): a dirty piece
   *  is never reconciled by the refresh, so leaving the new angle on screen would let Save write spots without it. */
  const writeSetPoses = (batch: SetPoseRow[], back: { rows: SetPoseRow[]; words: string } | null) => {
    const ids = batch.map((b) => b.tableId);
    const before: SetBefore = { pos: {}, rot: {} };
    for (const id of ids) {
      const p = positions[id];
      const r = rotById[id];
      if (p) before.pos[id] = p;
      if (r !== undefined) before.rot[id] = r;
    }
    setPositions((p) => ({ ...p, ...Object.fromEntries(batch.map((b) => [b.tableId, { x: b.xPct, y: b.yPct }])) }));
    setRotById((m) => ({ ...m, ...Object.fromEntries(batch.map((b) => [b.tableId, ((b.rotationDeg % 360) + 360) % 360])) }));
    const fw = new FormData();
    fw.set('event_id', eventId);
    fw.set('lock_id', lock.lockId ?? '');
    fw.set('poses', JSON.stringify(batch));
    startTransition(async () => {
      if ((await runGated(() => commitWeld(fw))) === null) {
        // ↩ Not saved (said by runGated): every piece back where it was drawn — spots AND angles.
        putSetBack(ids, before);
        return;
      }
      setDirty((d) => {
        const n = new Set(d);
        batch.forEach((b) => n.delete(b.tableId));
        return n;
      });
      if (back) pushUndo({ label: back.words, undo: async () => unitRef.current.writeSetPoses(back.rows, null) });
    });
  };
  const unitRef = useRef({ resizeUnitOf, reshapeSerpentine, flipSerpentine, writeSetPoses });
  unitRef.current = { resizeUnitOf, reshapeSerpentine, flipSerpentine, writeSetPoses };
  /* 🐍 JOIN A SERPENTINE UP (review of #8828, 7 Dec 2026). A serpentine whose pieces no longer meet end to end (Cale-Ice
     Table 1, saved one turn step past its spots) is never locked: it turns, and its row says it is apart and offers this.
     The least change that makes it whole (`serpentineMend`): every piece turned on its own spot by one step, else every
     piece after the first laid again off it. The same fit check a reshape asks, one pose write, and an Undo. */
  const mendSerpentine = (u: TableDisplayUnit) => {
    if (!canEdit || !venueScaled) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const ordered = orderedUnit(u, rect);
    const mend = serpentineMend(ordered.map(metrePoseOf));
    if (!mend) return;
    const pct = (p: PiecePose) => ({ x: (p.x / roomM.w) * 100, y: (p.y / roomM.d) * 100 });
    const problem = serpentineFits(
      u,
      mend.poses.map((p, i) => ({ x: (pct(p).x / 100) * rect.width, y: (pct(p).y / 100) * rect.height, rot: p.rot, scale: scaleOf(ordered[i]!) })),
      rect,
    );
    if (problem) {
      sayRefused(problem);
      return;
    }
    // Where it stands now — what Undo puts back.
    const was = ordered.map((m) => {
      const p = positions[m.table_id] ?? defaultGrid(tables.indexOf(m), tables.length, !venueScaled);
      return { tableId: m.table_id, xPct: p.x, yPct: p.y, rotationDeg: Math.round(rotationOf(m)) };
    });
    writeSetPoses(
      ordered.map((m, i) => ({ tableId: m.table_id, xPct: pct(mend.poses[i]!).x, yPct: pct(mend.poses[i]!).y, rotationDeg: Math.round(mend.poses[i]!.rot) })),
      { rows: was, words: `“${u.label}” is joined up` },
    );
  };
  /** The seat count of a whole unit — one Counter, the same one a single table wears. */
  const unitSeatsStepper = (u: TableDisplayUnit) => {
    const seated = unitOcc(u).filter((g) => g !== null).length;
    const kind = unitKindOf(u.members);
    const floor = kind === 'serpentine' ? 1 : u.members.length;
    const full = seated >= u.capacity;
    // The count pressed and still saving (`unitSeatsOpt`): shown at once, both signs wait until the save answers.
    const saving = unitSeatsOpt[u.key];
    const busy = saving !== undefined;
    return (
      <Counter
        label="Seats at this table"
        data="seats"
        value={busy ? saving : u.capacity}
        onLess={() => resizeUnit(u, u.capacity - 1)}
        onMore={() => resizeUnit(u, u.capacity + 1)}
        lessDisabled={!canEdit || busy || full || u.capacity <= floor}
        moreDisabled={!canEdit || busy}
        lessLabel={busy ? 'Saving the seats…' : full ? 'Every chair is taken' : u.capacity <= floor ? 'Every table in a set keeps a seat' : 'One seat less'}
        moreLabel={busy ? 'Saving the seats…' : 'One seat more'}
      />
    );
  };

  // Commit an EXACT orientation (the dock's click-to-type degrees · verdict §2).
  // Unlike the ±15° buttons this bypasses the 15° snap; group-aware.
  const commitRotationExact = (t: EventTableRow, deg: number) => {
    if (!canEdit) return;
    const cur = rotationOf(t);
    const target = normDeg(deg);
    if (target === cur) return;
    const members = groupMemberIds(t.table_id);
    if (members.length > 1) rotateGroupBy(members, target - cur);
    else commitRotation(t.table_id, target);
  };

  // ── THE SEAT COUNTER (kind 17, owner "approved" 2026-10-13) — bulk chair remove/restore over the same `toggleSeat`
  //    action. Its rules are `lib/seat-counter.ts` (− the HIGHEST-numbered empty chair, refused when every chair left is
  //    taken; + the LOWEST-numbered removed chair). It saves at once (live, never drafted) and its last step is said in
  //    the status line with Undo — ONE step back. ─────────────────────────────────────────────────────────────────────
  const counterFor = (t: EventTableRow) => {
    const cap = sanitizeCapacity(t.capacity);
    const occ = occupantsFor(t);
    return seatCounter({
      capacity: cap,
      removed: removedSeatSet(t.removed_seats, cap),
      occupied: occ.map((g) => g !== null),
      locked: occ.map((g) => g?.seat_locked === true),
      max: maxSeatsOfType(t.table_type),
    });
  };
  const decSeat = (t: EventTableRow) => {
    if (!canEdit) return;
    const c = counterFor(t);
    const seat = c.less;
    if (seat === null) return; // every remaining chair is occupied
    /* ⬇ MOVE THEM DOWN (owner 4 Dec 2026): the guest in the top chair moves into the highest empty one FIRST, and the
       chair goes only once that move is saved — a refused move leaves the table as it was, never a guest on a gone chair. */
    const mover = c.moveDown ? occupantsFor(t)[c.moveDown.from] : null;
    if (c.moveDown && mover) {
      seatGuestHere(t, mover.guest_id, c.moveDown.to, [], (landed) => {
        if (!landed) return;
        toggleSeat(t.table_id, seat, true);
        setSeatNotice({ tableId: t.table_id, seat, removed: true });
      });
      return;
    }
    toggleSeat(t.table_id, seat, true);
    setSeatNotice({ tableId: t.table_id, seat, removed: true });
  };
  const incSeat = (t: EventTableRow) => {
    if (!canEdit) return;
    const c = counterFor(t);
    const seat = c.more;
    if (seat === null) return; // at the shape's limit
    // 🪑 None removed: + adds a chair the table never had, up to its shape's count (walk ruling 1).
    if (c.grows) return resizeTableCapacity(t, c.capacity + 1);
    toggleSeat(t.table_id, seat, false);
    setSeatNotice({ tableId: t.table_id, seat, removed: false });
  };

  // Delete / restore a single chair (clears the edge where two tables connect).
  const toggleSeat = (tableId: string, seatNumber: number, removed: boolean) => {
    if (!canEdit) return;
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('table_id', tableId);
    fd.set('seat_number', String(seatNumber));
    fd.set('removed', removed ? 'true' : 'false');
    /* 🪑 A chair taken away or brought back is a seat change: it waits for Done with the rest (owner 10 Dec 2026). The
       number ticks AT the press (the list's own chair op); a chair the server refuses on Done (past a set's 20) is said
       then, with the reason. */
    queueSeat({
      label: tableLabelById.get(tableId) ?? 'A table',
      detail: removed ? `Chair ${formatCount(editChairNo(tableId, seatNumber) + 1)} taken away` : `Chair ${formatCount(editChairNo(tableId, seatNumber) + 1)} back`,
      calls: [{ call: 'setTableSeat', fd }],
      ops: [],
      chairs: [{ tableId, seat: seatNumber, removed }],
    });
  };

  // --- collision avoidance: tables never overlap ----------------------------
  // A table's on-screen footprint in px, honouring the to-scale shrink inside a
  // sized room (same maths as fitView + the table render).
  const footprintPx = (t: EventTableRow) => {
    const geo = rowGeometry(t);
    // GUN B: true metric footprint on BOTH boards (metricPpm is always defined
    // once the canvas is measured); the scale : 1 fallback only covers the
    // canvasW === 0 first paint.
    const s = metricPpm ? M_PER_PX * metricPpm : 1;
    return { w: geo.box.w * s, h: geo.box.h * s };
  };
  // Half the TABLETOP length (px) of a rectangular run — hub only, chairs hang
  // past it. Used to test whether two runs are joined flush (rectRunsJoined).
  const halfLenOf = (t: EventTableRow) => {
    const g = rowGeometry(t);
    return (g.hub.w / 2) * (footprintPx(t).w / g.box.w);
  };
  // Breathing gap (px) kept between any two tables on the FREE board (no metre
  // scale). In a sized room the metric Walkway width (aisleM) drives the gap.
  const COLLIDE_GAP = 10;
  const gapPxNow = () => (pxPerMeter ? aisleM * pxPerMeter : COLLIDE_GAP);
  // Council verdict 2026-07-16: every collision test routes through the ONE
  // placement oracle (lib/seating.ts). `scaleOf`/`poseAt` build the rotation-
  // aware world pose the oracle consumes; `zonesFor` collects the no-go rects.
  const scaleOf = (t: EventTableRow) => {
    const geo = rowGeometry(t);
    return footprintPx(t).w / geo.box.w;
  };
  const poseAt = (
    t: EventTableRow,
    xPct: number,
    yPct: number,
    rect: { width: number; height: number },
  ): WorldPose => ({
    tableId: t.table_id,
    shape: shapeHintFor(t.table_type),
    capacity: t.capacity,
    x: (xPct / 100) * rect.width,
    y: (yPct / 100) * rect.height,
    rot: rotationOf(t),
    scale: scaleOf(t),
    linkGroupId: t.link_group_id ?? null,
  });
  /** 🏛 The six parts' no-table zones from the LIVE plan (percent, centre + size) — the engine's one list. */
  const vpartZonesNow = () => {
    const f = venuePartsPostFields(vparts);
    return venuePartZonesPct({
      ...floorPlan,
      entrance_enabled: false,
      service_entrance_enabled: false,
      doors: f.doors,
      tunnels: f.tunnels,
      standing_tables: f.standing_tables,
      venue_width_m: venue.enabled ? venue.width : null,
      venue_length_m: venue.enabled ? venue.length : null,
      cocktail_enabled: cocktail.enabled,
      cocktail_x: cocktail.x,
      cocktail_y: cocktail.y,
      cocktail_w: cocktail.w,
      cocktail_h: cocktail.h,
    });
  };
  /** 🏪 The booths, and the sized signs and speakers, at their REAL size (sized room only; none on a free board). ONE list
   *  for the hand drop (`zonesFor`) and Auto arrange (`solveAutoLayout`'s `booths`): Auto arrange used to be told every
   *  booth was 2 × 1 m and square-cornered and knew no sign or speakers, so it stood tables on a long booth a hand drop
   *  refuses (Cale-Ice's 1.5 × 11 m wall booths). */
  const fixtureZonesFor = (rect: { width: number; height: number }): OracleZone[] => {
    if (!pxPerMeter) return [];
    const toPx = (p: number, axis: 'w' | 'h') => (p / 100) * (axis === 'w' ? rect.width : rect.height);
    const out: OracleZone[] = [];
    // 📐 Each booth at ITS size (Room step): the stored metres, else `BOOTH_FOOTPRINT_M`.
    booths.forEach((b, i) => {
      const sz = partSizeOf('booth', { w: b.width_m, l: b.length_m });
      // ⭕ A Round booth is a circle as wide as its footprint (as drawn).
      if (b.shape === 'round') out.push({ id: `booth${i}`, x: toPx(b.x_pos, 'w'), y: toPx(b.y_pos, 'h'), w: sz.w * pxPerMeter, h: sz.w * pxPerMeter, round: true });
      else out.push({ id: `booth${i}`, x: toPx(b.x_pos, 'w'), y: toPx(b.y_pos, 'h'), w: sz.w * pxPerMeter, h: sz.l * pxPerMeter });
    });
    // A SIZED sign or speakers is an obstacle too; unsized they stay the small place-anywhere markers they were.
    if (speakers.enabled && floorSizes.speakers.w !== null) {
      const sz = partSizeOf('speakers', floorSizes.speakers);
      out.push({ id: 'speakers', x: toPx(speakers.x, 'w'), y: toPx(speakers.y, 'h'), w: sz.w * pxPerMeter, h: sz.l * pxPerMeter });
    }
    signs.forEach((sg) => {
      if (sg.width_m == null) return;
      const sz = partSizeOf('sign', { w: sg.width_m, l: sg.length_m });
      out.push({ id: `sign-${sg.sign_id}`, x: toPx(sg.x_pos, 'w'), y: toPx(sg.y_pos, 'h'), w: sz.w * pxPerMeter, h: sz.l * pxPerMeter });
    });
    return out;
  };
  const zonesFor = (rect: { width: number; height: number }): OracleZone[] => {
    const toPx = (p: number, axis: 'w' | 'h') => (p / 100) * (axis === 'w' ? rect.width : rect.height);
    const out: OracleZone[] = [];
    // The stage platform is a sweetheart-exempt no-go zone: only the couple's
    // sweetheart table may sit on it (owner 2026-07-16 · shared oracle rule,
    // identical in 3D). Every other table over the stage reads as a collision
    // and heals via the same slide / monotone-escape as any obstacle. Sized room
    // only — the free auto-grow board is place-anywhere in both projections.
    // 🏛 A venue's own hall has no stage on it yet (PlanMaker drew none; the hall's stage comes with blocked areas).
    if (venueScaled && !isVenue)
      out.push(stageZone({ stage_x: stage.x, stage_y: stage.y, stage_w: stage.w, stage_h: stage.h }, rect));
    // The dance floor + cocktail room are no-table zones.
    if (dance.enabled)
      out.push({ id: 'dance', x: toPx(dance.x, 'w'), y: toPx(dance.y, 'h'), w: toPx(dance.w, 'w'), h: toPx(dance.h, 'h'), ...(vparts.danceShape === 'round' ? { round: true } : {}) });
    if (cocktail.enabled)
      out.push({ id: 'cocktail', x: toPx(cocktail.x, 'w'), y: toPx(cocktail.y, 'h'), w: toPx(cocktail.w, 'w'), h: toPx(cocktail.h, 'h') });
    // 🏛 Standing tables and tunnels take floor (5 Dec); the truss hangs overhead and never does. Sized room only.
    if (pxPerMeter && !isVenue) {
      for (const z of vpartZonesNow()) {
        if (z.id.startsWith('door_front-')) continue;
        out.push({ id: z.id, x: toPx(z.x, 'w'), y: toPx(z.y, 'h'), w: toPx(z.w, 'w'), h: toPx(z.h, 'h'), ...(z.round ? { round: true } : {}) });
      }
    }
    // Vendor booths, and sized signs and speakers, are obstacles too — real metre footprint (sized room only).
    out.push(...fixtureZonesFor(rect));
    // 🪑 A table keeps 0.05 m from every room part, not the walkway between tables (owner 6 Dec 2026: "for room elements
    // to table there is 0.05m gap"). A free board has no metres, so it keeps the board's own gap.
    return pxPerMeter ? out.map((z) => ({ ...z, gapPx: PART_TABLE_GAP_M * pxPerMeter })) : out;
  };
  // All OTHER table poses (posFor yields each table's %-position, or null to
  // skip one while the auto-place pass is still deciding).
  const othersFor = (
    moving: EventTableRow,
    rect: { width: number; height: number },
    posFor: (o: EventTableRow, i: number) => LocalPos | null,
  ): WorldPose[] => {
    const out: WorldPose[] = [];
    tables.forEach((o, i) => {
      if (o.table_id === moving.table_id) return;
      const op = posFor(o, i);
      if (!op) return;
      out.push(poseAt(o, op.x, op.y, rect));
    });
    return out;
  };
  // Would `moving` sitting at (x%,y%) violate the oracle — a body overlap OR a
  // walkway-clearance shortfall — against any other table, zone or booth? The
  // ONLY sanctioned contact is same-link_group_id membership (the weld model);
  // the retired distance-only serpentine/rect join exemptions are gone (verdict
  // § 1 root cause 1) so a snapped-but-unlinked pair now reads as a collision
  // and heals via slide/monotone-escape — a drop can never persist the overlap.
  const overlapsAny = (
    x: number,
    y: number,
    moving: EventTableRow,
    rect: { width: number; height: number },
    posFor: (o: EventTableRow, i: number) => LocalPos | null,
  ) => {
    const res = checkPlacement(
      poseAt(moving, x, y, rect),
      { others: othersFor(moving, rect, posFor), zones: zonesFor(rect) },
      { gapPx: gapPxNow() },
    );
    return !res.valid;
  };
  // Council verdict § 1 root cause 4 — every rotate path validates through the
  // oracle so only a LEGAL angle ever persists. Would `t`, sitting at (x%,y%)
  // rotated to `deg`, collide? Legal-joint partners (a serpentine tip-join / rect
  // flush / round kiss) and same-unit members are exempt — so a chain-snapped
  // joint angle passes even before the link commits. Free board: never blocked.
  const rotationBlocked = (
    t: EventTableRow,
    xPct: number,
    yPct: number,
    deg: number,
    rect: { width: number; height: number },
  ): boolean => {
    if (!venueScaled) return false;
    const pose: WorldPose = { ...poseAt(t, xPct, yPct, rect), rot: deg };
    const jp = { shape: pose.shape, capacity: pose.capacity, x: pose.x, y: pose.y, rot: deg, scale: pose.scale };
    const ppm = pxPerMeter ?? 40;
    const posFor = (o: EventTableRow, i: number) =>
      positions[o.table_id] ?? defaultGrid(i, tables.length, !venueScaled);
    const others = othersFor(t, rect, posFor).filter((op) => {
      // A clean geometric joint (chain-class, coincident ends, tangent-continuous)
      // is valid adjacency — not a collision. No link needed. `jp` carries the
      // candidate rotation being tested.
      if (atLegalJoint(jp, op)) return false;
      return true;
    });
    return !checkPlacement(pose, { others, zones: zonesFor(rect) }, { gapPx: gapPxNow() }).valid;
  };
  // A whole linked unit's would-be rotation — poses computed WITHOUT mutating
  // state. Blocked iff any member collides with a NON-member (members exempt
  // each other by link membership). Used to refuse a unit twist with no room.
  const groupRotationBlocked = (snap: GroupSnap, deltaDeg: number): boolean => {
    if (!venueScaled) return false;
    const rect = { width: snap.rectW, height: snap.rectH };
    const memberIds = new Set(snap.pts.map((p) => p.id));
    const nonMembers = tables.filter((o) => !memberIds.has(o.table_id));
    const zones = zonesFor(rect);
    for (const p of snap.pts) {
      const t = tables.find((x) => x.table_id === p.id);
      if (!t) continue;
      const r = rotatePoint({ x: p.px - snap.cx, y: p.py - snap.cy }, deltaDeg);
      const pose: WorldPose = {
        tableId: p.id,
        shape: shapeHintFor(t.table_type),
        capacity: t.capacity,
        x: snap.cx + r.x,
        y: snap.cy + r.y,
        rot: normDeg(p.rot0 + deltaDeg),
        scale: scaleOf(t),
        linkGroupId: t.link_group_id ?? null,
      };
      const others: WorldPose[] = nonMembers.map((o) => {
        const op = positions[o.table_id] ?? defaultGrid(tables.indexOf(o), tables.length, !venueScaled);
        return poseAt(o, op.x, op.y, rect);
      });
      if (!checkPlacement(pose, { others, zones }, { gapPx: gapPxNow() }).valid) return true;
    }
    return false;
  };
  // Nearest %-position to (x,y) where `moving` clears every other table. Spirals
  // outward from the desired spot; stays inside the walls when a room is sized.
  const nearestFree = (
    x: number,
    y: number,
    moving: EventTableRow,
    rect: { width: number; height: number },
    posFor: (o: EventTableRow, i: number) => LocalPos | null,
  ): LocalPos => {
    if (!overlapsAny(x, y, moving, rect, posFor)) return { x, y };
    const f = footprintPx(moving);
    const stepPx = Math.max(10, Math.min(f.w, f.h) / 2.5);
    const lo = venueScaled ? 2 : -200;
    const hi = venueScaled ? 98 : 600;
    for (let ring = 1; ring <= 48; ring++) {
      const radPx = ring * stepPx;
      for (let deg = 0; deg < 360; deg += 18) {
        const a = (deg * Math.PI) / 180;
        const nx = x + ((Math.cos(a) * radPx) / rect.width) * 100;
        const ny = y + ((Math.sin(a) * radPx) / rect.height) * 100;
        if (nx < lo || nx > hi || ny < lo || ny > hi) continue;
        if (!overlapsAny(nx, ny, moving, rect, posFor)) return { x: nx, y: ny };
      }
    }
    // Spiral missed a gap (dense room) — scan a fine grid for the nearest clear
    // cell. Guarantees a non-overlapping home whenever one physically exists.
    const span = hi - lo;
    const stepPct = span / 72;
    let best: LocalPos | null = null;
    let bestD = Infinity;
    for (let gy = lo; gy <= hi; gy += stepPct) {
      for (let gx = lo; gx <= hi; gx += stepPct) {
        if (overlapsAny(gx, gy, moving, rect, posFor)) continue;
        const d = (gx - x) ** 2 + (gy - y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = { x: gx, y: gy };
        }
      }
    }
    return best ?? { x, y };
  };

  // Oracle-valid spawn (world %) for a NEW table of `type`/`capacity`, via the
  // SAME nearestFree the drag/auto-place paths use — so CREATE persists a
  // non-overlapping, off-stage home and the 3D view reads the identical spot
  // (owner 2026-07-16 · full authoring parity). Sized room only; the free board
  // stays position-less (place-anywhere → the client grid resolves it on render,
  // matching the 3D side which also returns null there).
  const computeSpawnFor = (type: TableType, capacity: number): { x: number; y: number } | null => {
    if (!venueScaled) return null;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return null;
    const pseudo: EventTableRow = {
      table_id: '__new__',
      public_id: '__new__',
      event_id: eventId,
      table_label: '',
      table_type: type,
      capacity,
      sort_order: tables.length,
      x_pos: null,
      y_pos: null,
    };
    const base = defaultGrid(tables.length, tables.length + 1, !venueScaled);
    const posFor = (o: EventTableRow, i: number) => positions[o.table_id] ?? defaultGrid(i, tables.length, !venueScaled);
    return nearestFree(base.x, base.y, pseudo, rect, posFor);
  };

  /* 🪑 WHERE A NEW TABLE LANDS — ON THE GRID (owner 2026-11-20, pick 3; the fault, live: new tables landed off the row,
     wherever the first free spot was). The shared core answers (`seatingJoinRow`, lib/seat-plan-engine — the same rows a
     shop's Spaces lines up): the first row, front first, still on the grid with room; that row re-centres on the stage
     line; a table placed by hand never moves. null = no free line (the shipped `computeSpawnFor` then finds a spot). */
  const floorForGrid: SeatingFloor = {
    roomM,
    stage,
    areas: [...(dance.enabled ? [dance] : []), ...(cocktail.enabled ? [cocktail] : [])],
  };
  const gridSlotFor = (type: TableType, capacity: number) =>
    seatingJoinRow(
      floorForGrid,
      tables.flatMap((t) => {
        const p = positions[t.table_id] ?? (t.x_pos !== null && t.y_pos !== null ? { x: Number(t.x_pos), y: Number(t.y_pos) } : null);
        return p ? [{ id: t.table_id, table_type: t.table_type, capacity: t.capacity, x: p.x, y: p.y }] : [];
      }),
      { table_type: type, capacity },
    );
  /** Write one table's spot (a row re-centring) — the shipped position write, one table at a time. */
  const writeSpot = async (tableId: string, at: { x: number; y: number }) => {
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('table_id', tableId);
    fd.set('x_pos', String(at.x));
    fd.set('y_pos', String(at.y));
    return runGated(() => (floorWrites?.updateTablePosition ?? updateTablePosition)(fd));
  };
  /* ＋ THE ADD BOX'S ＋ (owner 2026-11-20, drawing § 9 frame 3): the table lands where the floor showed it would, the
     box closes BY ITSELF, and one line says so with Undo ("Table 2 added beside Table 1"). */
  const commitAddTable = (d: TableDraft) => {
    if (!canEdit) return;
    const slot = gridSlotFor(d.type, d.capacity);
    const at = slot ?? computeSpawnFor(d.type, d.capacity);
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('lock_id', lock.lockId ?? '');
    fd.set('table_label', d.label);
    fd.set('table_type', d.type);
    fd.set('capacity', String(d.capacity));
    if (!isVenue) fd.set('table_kind', d.kind); // a venue's hall has no guests, so no kinds
    if (at) {
      fd.set('x_pos', String(at.x));
      fd.set('y_pos', String(at.y));
    }
    if (chineseTradition && tableNumberEndsInFour(d.label)) setNotice(TABLE_FOUR_ADVISORY);
    const moved = slot?.moved ?? [];
    const before = moved.flatMap((m) => (positions[m.id] ? [{ id: m.id, ...positions[m.id]! }] : []));
    const beside = slot?.beside ? shownNames.get(slot.beside) ?? null : null;
    startTransition(async () => {
      /* ⚡ THE NEW TABLE IS DRAWN AT ONCE (walk fault 7, 5 Dec 2026): it took ~4 s to appear (the toast said "added",
         the room was empty, "Saving…"). It stands where it will land from the press, untouchable until saved; the
         saved row replaces it when the save answers, and a failed save takes it away with the "not saved" notice. */
      if (!floorWrites && at) {
        applyTableOpt({
          type: 'add',
          row: {
            table_id: `${PENDING_TABLE}${Date.now()}`,
            public_id: '',
            event_id: eventId,
            table_label: d.label,
            label_is_auto: isDefaultTableLabel(d.label),
            table_type: d.type,
            capacity: d.capacity,
            sort_order: Number.MAX_SAFE_INTEGER,
            x_pos: at.x,
            y_pos: at.y,
            removed_seats: [],
            table_kind: isVenue ? 'regular' : d.kind,
            is_vip: !isVenue && d.kind === 'vip',
          },
        });
      }
      const made = await runGated(() => (floorWrites?.createTable ?? createTable)(fd));
      if (!made) return; // not saved: the box stays open with what was typed, and the notice says so
      // The row re-centres: only tables still on the grid shift (the core never lists a hand-placed one).
      if (moved.length) setPositions((p) => ({ ...p, ...Object.fromEntries(moved.map((m) => [m.id, { x: m.x, y: m.y }])) }));
      for (const m of moved) if ((await writeSpot(m.id, m)) === null) return;
      setAddingTable(false);
      const newId = made.tableId;
      setFloorNote({
        text: beside ? `${d.label} added beside ${beside}` : `${d.label} added`,
        named: newId ? { tableId: newId, beside } : undefined,
        undo: newId
          ? () => {
              setFloorNote(null);
              startTransition(async () => {
                const del = new FormData();
                del.set('event_id', eventId);
                del.set('lock_id', lock.lockId ?? '');
                del.set('table_id', newId);
                if ((await runGated(() => (floorWrites?.deleteTable ?? deleteTable)(del))) === null) return;
                if (before.length) setPositions((p) => ({ ...p, ...Object.fromEntries(before.map((m) => [m.id, { x: m.x, y: m.y }])) }));
                for (const m of before) if ((await writeSpot(m.id, m)) === null) return;
              });
            }
          : null,
      });
    });
  };

  // Footprint-aware shelf pack for a sized room: lay tables left→right in rows
  // sized to their REAL to-scale footprint, wrapping at the wall. Gives the
  // resolver a tight, gap-free starting layout so to-scale tables fit whenever
  // the room is physically big enough (a count-based grid can't — its cells
  // ignore that a family-head is far wider than a sweetheart table).
  const venueShelfBase = (rect: { width: number; height: number }): Record<string, LocalPos> => {
    const out: Record<string, LocalPos> = {};
    const pad = rect.width * 0.02;
    let cx = pad;
    let cy = pad;
    let rowH = 0;
    tables.forEach((t) => {
      const f = footprintPx(t);
      if (cx + f.w > rect.width - pad && cx > pad) {
        cx = pad;
        cy += rowH + COLLIDE_GAP;
        rowH = 0;
      }
      out[t.table_id] = {
        x: ((cx + f.w / 2) / rect.width) * 100,
        y: ((cy + f.h / 2) / rect.height) * 100,
      };
      cx += f.w + COLLIDE_GAP;
      rowH = Math.max(rowH, f.h);
    });
    return out;
  };

  // Auto-place: give every table a non-overlapping home. Saved tables anchor
  // exactly where the couple left them; an un-saved table keeps its current spot
  // when it's already clear and only slides aside when it would collide. Runs on
  // mount (resolving the initial grid) and whenever tables / the room change.
  // Skipped DURING a wall drag (the canvas resizes every frame, which would
  // reshuffle un-anchored tables); re-resolves once on release via wallSettled.
  //
  // Also skipped while an optimistic mutation is in flight (`isPending`). Delete
  // mutates the table SET via `useOptimistic` (applyTableOpt), which yields a
  // fresh `tables` array reference on every render as the optimistic and base
  // states settle. This effect keys off that reference AND writes `positions`,
  // so an in-flight delete re-ran it → rewrote positions → re-rendered → re-ran
  // every frame, exhausting React's update depth ("Something on our end didn't
  // work" on delete — surfaced once the post-#3305 collision model began moving
  // tables during the churn). The transient optimistic set is never worth
  // re-placing; we re-resolve once cleanly when the mutation settles.
  // 📐 The canvas size the auto-placed spots were worked out for. When the floor first lays out short and then grows (a
  // hall's floor plan opening in Spaces: 134 px wide, then 390), spots dodged against the small floor sent the hall's
  // tables metres past its wall — and `prev` kept them there. On a new size, a table nobody moved is placed again.
  const placedForRef = useRef<{ w: number; h: number } | null>(null);
  useIsoLayoutEffect(() => {
    if (wallDragRef.current || isPending) return;
    // 📐 Placed in layout pixels (`layoutRectOf`), never against a still-zooming first frame.
    const rect = canvasRef.current ? layoutRectOf(canvasRef.current) : null;
    if (!rect || rect.width === 0) return;
    const was = placedForRef.current;
    const resized = was !== null && (Math.abs(was.w - rect.width) >= 1 || Math.abs(was.h - rect.height) >= 1);
    placedForRef.current = { w: rect.width, h: rect.height };
    const shelf = venueScaled ? venueShelfBase(rect) : null;
    // 📏 a joined set saved before the one scale is drawn laid again (`relayJoinedSets`); once saved it needs nothing.
    // 🐍 It reads the set AS DRAWN — a piece moved or turned but not saved yet at its drawn spot and angle — in the room as
    // it is now, so a serpentine whose walls moved (a wall dragged, a size typed, a hall laid) is welded again, its first
    // piece where it stands, and slid back inside real walls (owner 11 Dec 2026: "the seat still keeps disconnecting").
    const drawnRows = tables.map((t) => {
      const p = dirty.has(t.table_id) ? positions[t.table_id] : undefined;
      return { ...t, ...(p ? { x_pos: p.x, y_pos: p.y } : {}), rotation_deg: rotById[t.table_id] ?? t.rotation_deg };
    });
    const relaid = relayJoinedSets(drawnRows, roomM, venueScaled);
    // the pieces it moved are unsaved moves, like a drag, for the person who may edit (Save, Done or leaving writes them)
    const relaidIds = Object.keys(relaid);
    if (canEdit && relaidIds.length > 0) setDirty((d) => (relaidIds.every((id) => d.has(id)) ? d : new Set([...d, ...relaidIds])));
    setPositions((prev) => {
      const placed: Record<string, LocalPos> = {};
      tables.forEach((t) => {
        if (t.x_pos !== null && t.y_pos !== null) {
          // 💾 A table moved but not saved yet keeps the spot it is drawn at: a refresh (any other change saving) put it
          // back where it was saved while it still counted as unsaved, and a serpentine grown off it came apart (6 Dec 2026).
          const kept = dirty.has(t.table_id) ? prev[t.table_id] : undefined;
          placed[t.table_id] = relaid[t.table_id] ?? kept ?? { x: Number(t.x_pos), y: Number(t.y_pos) };
        }
      });
      tables.forEach((t, i) => {
        if (placed[t.table_id]) return;
        const kept = resized && !dirty.has(t.table_id) ? undefined : prev[t.table_id];
        const base = kept ?? shelf?.[t.table_id] ?? defaultGrid(i, tables.length, !venueScaled);
        placed[t.table_id] = nearestFree(base.x, base.y, t, rect, (o) => placed[o.table_id] ?? null);
      });
      // Cleanup: greedy placement (each table only dodges earlier ones) can leave
      // a straggler overlapping a later table. Re-resolve any residual collision;
      // converges to zero overlaps whenever the room physically has room.
      for (let pass = 0; pass < 3; pass++) {
        let moved = false;
        tables.forEach((t) => {
          if (t.x_pos !== null && t.y_pos !== null) return; // saved anchors hold
          const cur = placed[t.table_id];
          if (cur && overlapsAny(cur.x, cur.y, t, rect, (o) => placed[o.table_id] ?? null)) {
            placed[t.table_id] = nearestFree(cur.x, cur.y, t, rect, (o) => placed[o.table_id] ?? null);
            moved = true;
          }
        });
        if (!moved) break;
      }
      const keys = Object.keys(placed);
      let changed = keys.length !== Object.keys(prev).length;
      for (const k of keys) {
        const a = placed[k];
        const b = prev[k];
        if (!a || !b || Math.abs(a.x - b.x) > 0.01 || Math.abs(a.y - b.y) > 0.01) {
          changed = true;
          break;
        }
      }
      return changed ? placed : prev;
    });
    /* 🐍 AN ANGLE FOLLOWS THE SAVED ROW EXACTLY AS A SPOT DOES (review of #8828, 7 Dec 2026). Above, a table nobody moved
       is drawn at its SAVED spot; its angle override (`rotById`) used to outlive that — after a failed write, or rows
       saved from another window — so a set showed new angles on old spots, and the next turn of it saved that skew
       (Cale-Ice Table 1: spots turned 195°, angles 210°). A table nobody moved is drawn at its saved angle too. Not while
       a gesture is live: a drag or a twist draws its own angles frame by frame. */
    if (!(dragRef.current?.kind === 'table' || rotateGestureRef.current || handleRotRef.current)) {
      setRotById((m) => {
        const stale = tables.filter((t) => t.table_id in m && !dirty.has(t.table_id));
        if (stale.length === 0) return m;
        const n = { ...m };
        for (const t of stale) delete n[t.table_id];
        return n;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tables, venueScaled, roomM.w, roomM.d, canvasW, wallSettled, isPending]);

  // Council verdict § 6 — READ-ONLY mount audit. Saved anchors are NEVER
  // rearranged on load (the resolver above honours them verbatim); this just
  // reports which tables sit in a real persisted overlap (or a tight gap after
  // the walkway was widened) so the editor can surface a dismissible "N overlaps
  // — Review" pill. Zero mutation. Runs on mount / settle / walkway change, not
  // per drag frame. `overlap` = body intersection · `tight` = gap < walkway.
  useIsoLayoutEffect(() => {
    // Skipped while an optimistic mutation is in flight — same reason as the
    // auto-place resolver above: an in-flight delete churns the `useOptimistic`
    // `tables` reference every render, and recomputing + writing the audit map
    // each time drove the same "Maximum update depth" loop. Re-audit once the
    // mutation settles.
    if (isPending) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || !venueScaled) {
      setMountAudit((m) => (m.size === 0 ? m : new Map()));
      return;
    }
    const poses: WorldPose[] = tables.map((t, i) => {
      const p = positions[t.table_id] ?? defaultGrid(i, tables.length, !venueScaled);
      return poseAt(t, p.x, p.y, rect);
    });
    const violations = layoutViolations(poses, zonesFor(rect), gapPxNow());
    const next = new Map<string, 'overlap' | 'tight'>();
    for (const row of violations) {
      next.set(row.tableId, row.violations.some((v) => v.kind === 'overlap') ? 'overlap' : 'tight');
    }
    setMountAudit((prev) => {
      if (prev.size === next.size && [...next].every(([k, v]) => prev.get(k) === v)) return prev;
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tables, venueScaled, canvasW, wallSettled, aisleM, isPending]);

  // --- 📱 NO DRAG ON A PHONE (owner 2026-10-01: "tap → one dropdown → done;
  // drag stays on desktop") ------------------------------------------------
  // Below 768 px a press on a table / element / booth / sign only REMEMBERS
  // what was pressed (`tapRef`) and lets the press reach the canvas, so a pan
  // or a two-finger pinch that starts on a table still pans and zooms. Lifting
  // without moving is the tap: it seats the picked guest / group there, joins
  // a table to the one waiting in "Link…", or selects. Nothing ever moves.
  const press = planPress(isPhone);
  /** 🏪 The supplier spot whose chip shows its name (Guests › Seats › 2D, drawing § 5) — a tap on it again hides it. */
  const [spotNamed, setSpotNamed] = useState<string | null>(null);
  const nameSpot = (id: string) => setSpotNamed((c) => (c === id ? null : id));
  /* 🗺 2D IS THE ROOM (owner 2026-11-01, *"this makes it impossible for me to move the table"*): in Guests › Seats › 2D a
     tap on a table SELECTS it and the PICKED table drags — on a phone too (the 2026-10-01 "no drag on a phone" stays for
     everything else: an unpicked table, the elements, the booths). Any other press still pans. */
  const tablePress = (t: EventTableRow): 'tap' | 'drag' => (roomOnly && highlightId === t.table_id ? 'drag' : press);
  /* 📱 …AND THE PICKED ROOM PART (owner 6 Dec 2026, on his phone in the Room step: *"Room elements still
     undraggable"*). A part was tap-only on a phone, so the stage, the dance floor, a booth, a standing table or the truss
     could be selected but never moved there. Now it works like a table: tap it (it is selected, its dock opens), then drag
     it. An unpicked part still only takes the tap, so a pan or a pinch that starts on one still pans. Whether it may
     move at all is unchanged: the drag handlers still ask the step (Room) and the editing lock. */
  /* 🛋 A PICKED FOYER IS EDITED WHERE IT IS (owner 6 Dec 2026: *"when foyer is picked, it should be editable on that
     area"*). Picking the second room (its label) opens it: every part standing in it — a booth, a sign, the speakers, a
     standing table, coffee table or chair, a door on its wall — drags at once, no pick first, in any step. It stays
     open while what is picked is the foyer or a part in it; picking anything else, or nothing, closes it. */
  const inFoyerAt = (x: number, y: number): boolean =>
    cocktail.enabled && Math.abs(x - cocktail.x) <= cocktail.w / 2 && Math.abs(y - cocktail.y) <= cocktail.h / 2;
  const standsInFoyer = (kind: MarkerKind, id: string | null): boolean => {
    if (kind === 'booth') {
      const b = booths.find((o) => o.booth_id === id);
      return !!b && inFoyerAt(Number(b.x_pos), Number(b.y_pos));
    }
    if (kind === 'sign') {
      const g = signs.find((o) => o.sign_id === id);
      return !!g && inFoyerAt(Number(g.x_pos), Number(g.y_pos));
    }
    if (kind === 'speakers') return speakers.enabled && inFoyerAt(speakers.x, speakers.y);
    if (kind === 'vpart') {
      const v = vpSelOf(id);
      if (!v) return false;
      if (v.kind === 'door') return vparts.doors.some((o) => o.id === v.id && o.room === 'second');
      const st = v.kind === 'standing' ? vparts.standing.find((o) => o.id === v.id) : v.kind === 'truss' ? vparts.trusses.find((o) => o.id === v.id) : undefined;
      return !!st && inFoyerAt(st.x, st.y);
    }
    return false;
  };
  const [foyerOpen, setFoyerOpen] = useState(false);
  useEffect(() => {
    if (selMarker?.kind === 'cocktail') setFoyerOpen(true);
    else if (!selMarker || !standsInFoyer(selMarker.kind, selMarker.id)) setFoyerOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change of what is picked opens or closes it
  }, [selMarker]);
  const foyerHolds = (kind: MarkerKind, id: string | null): boolean => roomOnly && foyerOpen && standsInFoyer(kind, id);
  const partPress = (kind: MarkerKind, id: string | null = null): 'tap' | 'drag' =>
    roomOnly && selMarker !== null && selMarker.kind === kind && selMarker.id === id ? 'drag' : foyerHolds(kind, id) ? 'drag' : press;
  const onTapDown =
    (kind: NonNullable<typeof tapRef.current>['kind'], id: string) => (e: React.PointerEvent) => {
      const tap = { kind, id, sx: e.clientX, sy: e.clientY };
      tapRef.current = tap;
      dropHold();
      // 🪑 On a chair: the chair's tap, read when it lifts (`chairUnder`) — no hold lifts the table from under it.
      if (roomOnly && chairUnder(e.clientX, e.clientY)) return;
      /* ✋ HOLD TO LIFT (owner 8 Dec 2026, on his phone: *"I have a hard time moving an element. long press to lift the
         element?"* · *"we want it light and responsive"*). On a phone an unpicked piece took a tap, then a drag. Held still
         for the house's one hold (`LIFT_HOLD_MS`, 350 ms) it is now picked AND lifted in the same press (`liftHeld`).
         A finger that travels first is still a pan, a second finger still a pinch, and a quick lift still a tap: each
         clears `tapRef`, so the hold finds a different press and does nothing. */
      if (press === 'tap' && canEdit) {
        holdRef.current = setTimeout(() => {
          holdRef.current = null;
          if (tapRef.current === tap) liftRef.current(tap);
        }, LIFT_HOLD_MS);
      }
    };
  const holdRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dropHold = () => {
    if (holdRef.current) clearTimeout(holdRef.current);
    holdRef.current = null;
  };
  useEffect(() => dropHold, []);
  /** The hold's lift, read fresh at the moment it fires (the timer would otherwise see the render that started it). */
  const liftRef = useRef<(tap: NonNullable<typeof tapRef.current>) => void>(() => {});
  liftRef.current = (tap) => liftHeld(tap);
  /* 👆 TAP AGAIN, THE NEXT ONE UNDER (owner 8 Dec 2026: a Foyer standing table lay under a Main door's press, the dance
     floor under the truss, a divider under the tables). A second tap on the same spot, while the top one is picked, picks
     the one under it (`nextPickUnder`); only what this step lets a tap pick is counted, so the round never sticks. */
  const pickTapRef = useRef<{ x: number; y: number } | null>(null);
  /* 👆 "1 OF 2" (drawing PR #8920 § 3, "Pieces that overlap"): the step's pieces under the tap that made the pick, top
     first, and which of them it picked. The small menu says where the pick stands among them (`stackPlace`) and lists
     them (What is here). Kept only while that pick stands: any other pick (Find, the rail, another spot) drops it. */
  const [pickStack, setPickStack] = useState<{ keys: string[]; chosen: string } | null>(null);
  /** The picked piece's `data-pick` key (`table:<id>`, `vpart:door:<id>`, `stage:stage`…), or null. */
  const pickedKeyNow = highlightId ? `table:${highlightId}` : selMarker ? `${selMarker.kind}:${selMarker.id ?? selMarker.kind}` : null;
  useEffect(() => {
    if (pickStack && pickStack.chosen !== pickedKeyNow) setPickStack(null);
  }, [pickedKeyNow, pickStack]);
  /** Only what this step lets a tap pick (tables in Tables and People, room parts in Room); every piece with no steps. */
  const stepLetsPick = (k: string): boolean => {
    if (!stepsOn) return true;
    const kind = k.startsWith('table:') ? 'table' : 'part';
    return !wrongStepWords(seatStep, kind);
  };
  /** After a tap picked `chosen`: the step's pieces under that spot, kept when there are two or more. */
  const keepStack = (x: number, y: number, chosen: string) => {
    const keys = pickedId || pickedGroupId || linkFrom || swapFrom ? [] : pickStackAt(document, x, y).filter(stepLetsPick);
    setPickStack(keys.length > 1 && keys.includes(chosen) ? { keys, chosen } : null);
  };
  /** Where a press on the bare floor (no piece under it) went down: a tap there may be a near miss (`nearMissAt`). */
  const floorTapRef = useRef<{ x: number; y: number } | null>(null);
  /** The click a finger's lift sends after the plan has answered the tap: swallowed once (within 500 ms), so it never
   *  lands on what that tap just opened. */
  const swallowTapClick = () => {
    const eat = (ev: Event) => {
      if (!ev.isTrusted) return;
      ev.stopImmediatePropagation();
      ev.preventDefault();
      window.removeEventListener('click', eat, true);
    };
    window.addEventListener('click', eat, true);
    setTimeout(() => window.removeEventListener('click', eat, true), 500);
  };
  /** Where the last one-finger press on the plan went down: a chair's tap is read from it when it lifts. */
  const chairPressRef = useRef<{ x: number; y: number } | null>(null);
  /* 🪑 THE CHAIR UNDER A TAP (owner, 14 Dec 2026, Guests › Plan: the guest card, Pick a guest and Swap were built and could
     not be reached — the plan's chairs took no tap). Every drawn chair carries `data-plan-chair-at` (its seat on its
     table): the named chairs once names print, and each chair of the one picture per table before that. The chair whose
     box (on the bare floor at least 14 px, so a far-off chair can still be hit) holds the point, nearest first. Never a room part, never the
     table top itself (its own tap stays the table's), never in the Room step, and never while a whole table is armed
     (Swap places, Join) or a group is picked. */
  const chairUnder = (x: number, y: number): { tableId: string; seat: number; guestId: string | null } | null => {
    if (!roomOnly || pickedGroupId || linkFrom || swapFrom || addingTable) return null;
    if (stepsOn && !planLook && seatStep === 'room') return null;
    const world = worldRef.current;
    const el = typeof document === 'undefined' ? null : document.elementFromPoint(x, y);
    if (!world || !el || !world.contains(el)) return null;
    const pick = el.closest('[data-pick]');
    if (pick && !pick.getAttribute('data-pick')?.startsWith('table:')) return null;
    if (pick && pick.tagName === 'BUTTON') {
      const r = pick.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return null;
    }
    // On the table itself (a serpentine's band, a top's 44 px press) only the chair drawn there counts; on the bare
    // floor a small chair's box grows to 14 px.
    const least = pick ? 1 : 7;
    let best: Element | null = null;
    let bestD = Infinity;
    world.querySelectorAll('[data-plan-chair-at]').forEach((c) => {
      const r = c.getBoundingClientRect();
      const cx = (r.left + r.right) / 2;
      const cy = (r.top + r.bottom) / 2;
      const hw = Math.max(least, r.width / 2);
      const hh = Math.max(least, r.height / 2);
      if (Math.abs(x - cx) > hw || Math.abs(y - cy) > hh) return;
      const d = Math.hypot(x - cx, y - cy);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    });
    const hit = best as Element | null;
    if (!hit) return null;
    const tableId = hit.closest('[data-plan-table]')?.getAttribute('data-plan-table');
    const seat = Number(hit.getAttribute('data-plan-chair-at'));
    const t = tableId ? tables.find((x0) => x0.table_id === tableId) : undefined;
    if (!t || !Number.isInteger(seat)) return null;
    return { tableId: t.table_id, seat, guestId: occupantsFor(t)[seat]?.guest_id ?? null };
  };
  /* 👆 A NEAR MISS PICKS THE NEAREST (drawing PR #8920 § 3): a tap on the bare floor within 22 px of a piece picks it —
     the step's own kind first (tables in Tables and People, room parts in Room). This is what makes a phone's 12 px table
     press, a door's strip or a 0.5 m booth pickable at the opening zoom. */
  const nearMissAt = (x: number, y: number): string | null => {
    const floor = regionRef.current;
    if (!floor) return null;
    const boxes: PickBox[] = [];
    floor.querySelectorAll<HTMLElement>('[data-pick]').forEach((el) => {
      const r = el.getBoundingClientRect();
      boxes.push({ key: el.getAttribute('data-pick')!, left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    });
    const ownIsTable = stepsOn && seatStep !== 'room';
    return nearestPick(boxes, x, y, (k) => (k.startsWith('table:') ? ownIsTable : !ownIsTable));
  };
  const pickAgain = (x: number, y: number, key: string): { kind: string; id: string } => {
    const last = pickTapRef.current;
    pickTapRef.current = { x, y };
    /* 🪑 Seating someone (a guest or a group picked), or a link or a swap waiting for its second table: the tap means
       THIS table, never the part under it — or the guest is silently not seated (review of #8924, 9 Dec 2026). */
    if (pickedId || pickedGroupId || linkFrom || swapFrom) return splitPick(key);
    const lets = stepLetsPick;
    /* 👆 THE STEP'S OWN PIECE FIRST (drawing PR #8920 § 3, "The step's own pieces come first: tables in Tables and People,
       room parts in Room"; iOS walk 9 Dec: a supplier spot under a table's chairs picked the table in Room). A first tap
       on another step's piece picks the step's own piece under it when there is one; else the piece itself, which then
       wears its "Edit in …" button. */
    if (!last || Math.hypot(x - last.x, y - last.y) > PICK_AGAIN_PX) {
      return splitPick(lets(key) ? key : pickStackAt(document, x, y).find(lets) ?? key);
    }
    const picked = pickedKeyNow;
    return splitPick(nextPickUnder(pickStackAt(document, x, y).filter(lets), picked) ?? key);
  };
  const runTap = (pressed: NonNullable<typeof tapRef.current>) => {
    // 👆 A second tap on the same spot picks the one under it (`pickAgain`), from where the press landed.
    const under = pickAgain(pressed.sx, pressed.sy, `${pressed.kind}:${pressed.id}`);
    keepStack(pressed.sx, pressed.sy, `${under.kind}:${under.id}`);
    const tap = { ...pressed, kind: under.kind as typeof pressed.kind, id: under.id };
    // 🏪 A supplier spot's chip says its name on a tap (drawing § 5) — to look at, so no editing lock is needed.
    if (roomOnly && tap.kind === 'booth') nameSpot(tap.id);
    /* 📐 F · VIEW (drawing PR #9007 frame 7): a table tap opens its people over the plan (the shipped 2b open table); a
       booth a booked supplier runs opens their card, as live. Nothing is picked, nothing moves. */
    if (planLook) {
      if (tap.kind === 'table') return openLookTable(tap.id);
      if (tap.kind === 'booth' && booths.some((b) => b.booth_id === tap.id && boothHasSupplier(b))) {
        clearSelection();
        setBoothCardId(tap.id);
      }
      return;
    }
    /* 👆 THE WRONG STEP'S PIECE WEARS ONE QUIET BUTTON (drawing PR #8920 § 3: "Edit in Room" / "Edit in Tables" changes
       the step and keeps the pick). In 2D the tap picks it — nothing moves, its drag still refuses in this step — and its
       small menu's one button goes to the step that moves it; the old "moves in step N" line is for the other views. */
    const pressKind = tap.kind === 'table' ? 'table' : 'part';
    if (roomOnly && stepsOn && wrongStepWords(seatStep, pressKind)) {
      setStepNote(null);
      if (tap.kind === 'table') return selectTable(tap.id);
      return selectMarker(tap.kind, tap.kind === 'booth' || tap.kind === 'sign' || tap.kind === 'vpart' ? tap.id : null);
    }
    // 🏪 2D is the room: a booth a booked supplier runs opens their card — to look at it, so no editing lock is needed.
    // While the Room step is being edited it is a part like any other: a tap selects it (size, move), its card one press on.
    if (roomOnly && !roomPartsEditing && tap.kind === 'booth' && booths.some((b) => b.booth_id === tap.id && boothHasSupplier(b))) {
      clearSelection();
      setBoothCardId(tap.id);
      return;
    }
    /* 👥 PEOPLE LEFT THE 2D PLAN (owner 10 Dec 2026, the one switch): People is the List, so the plan never seats — a
       table tap there only picks it (Room · Tables). 🔒 seating/_components/people-is-the-list.test.ts */
    if (!stepLets(pressKind)) return;
    /* ✋ A PART'S TAP TAKES THE LOCK TOO (live fault 4 Dec, DEAD_TAP "Stage — tap to select, drag to move"): only a table's
       first touch asked for the lock, so the Stage, the entrance, a booth or a sign tapped before editing did NOTHING —
       no lock, no word. Ruling (3), "first touch takes the lock", is for any press on the plan: the same `touchTakes`.
       (A supplier spot in 2D is tapped to look at — its name said above — so it alone does not start editing.) */
    if (!canEdit) {
      if (roomOnly && tap.kind === 'booth') return;
      /* 👆 THE FIRST TAP PICKS TOO (owner 8 Dec 2026: *"some inconsistency when tapping an element"*): the tap that
         starts editing used to only ask for the lock, so the piece tapped stayed unpicked and a second tap was needed.
         While the lock is on its way the tap picks it at once (as People's first tap already does); a lock a peer holds
         picks nothing — that answer (their name, Take over) is all the tap gives. */
      const coming = lockTakeable();
      touchTakes();
      if (!coming || pickedId || pickedGroupId || linkFrom || swapFrom) return;
      if (tap.kind === 'table') return selectTable(tap.id);
      return selectMarker(tap.kind, tap.kind === 'booth' || tap.kind === 'sign' || tap.kind === 'vpart' ? tap.id : null);
    }
    if (tap.kind === 'table') {
      const t = tables.find((x) => x.table_id === tap.id);
      if (!t) return;
      if (!stepsOn && pickedGroupId) return seatGroupAt(t.table_id);
      if (!stepsOn && pickedId) {
        const free = occupantsFor(t).indexOf(null);
        return place(t.table_id, free >= 0 ? free : null);
      }
      /* 🪑 Guests › Plan: a guest picked up (their card's Swap, or Move) goes to this table's first free chair — "tap a
         table or a chair", as the bar says. */
      if (roomOnly && pickedId) return moveToTable(t.table_id);
      if (linkFrom && linkFrom !== t.table_id) return linkTablesByTap(linkFrom, t.table_id);
      if (swapFrom && swapFrom !== t.table_id) {
        setConfirmSwap({ a: swapFrom, b: t.table_id });
        setSwapFrom(null);
        return;
      }
      return selectTable(t.table_id);
    }
    if (pickedId || pickedGroupId) return;
    if (tap.kind === 'booth' || tap.kind === 'sign' || tap.kind === 'vpart') return selectMarker(tap.kind, tap.id);
    return selectMarker(tap.kind, null);
  };

  // --- table reposition (drag the centre hub) ------------------------------
  const onHubPointerDown = (t: EventTableRow) => (e: React.PointerEvent) => {
    // 🪑 A press on one of its chairs is the chair's (`chairUnder`): it goes on to the floor, which reads it when it lifts.
    if (roomOnly && chairUnder(e.clientX, e.clientY)) return;
    // View-only (a peer holds the editor lock): no drag, no seating. Let the
    // event bubble so the canvas can still pan/zoom for inspection.
    if (stepsOn && (seatStep !== 'tables' || planLook)) {
      // The tap says where to go (runTap) — remembered here, because a computer's table never gets `onTapDown` (its press
      // is this one). With the steps on the plan never seats (People is the List), so a picked guest changes nothing here.
      tapRef.current = { kind: 'table', id: t.table_id, sx: e.clientX, sy: e.clientY };
      return;
    }
    if (!touchTakes()) return;
    if (pickedGroupId) {
      // A group is picked → pressing the hub seats the whole group here.
      e.stopPropagation();
      seatGroupAt(t.table_id);
      return;
    }
    if (pickedId) {
      // A guest is picked → pressing the hub seats them at the next free chair.
      e.stopPropagation();
      // 🪑 Guests › Plan: the table's (or its whole curve's) first free chair, as the phone's tap (`moveToTable`).
      if (roomOnly) return moveToTable(t.table_id);
      const occ = occupantsFor(t);
      const free = occ.indexOf(null);
      place(t.table_id, free >= 0 ? free : null);
      return;
    }
    e.preventDefault();
    // This drag-start fully owns the gesture — don't let it bubble to the
    // canvas. onCanvasPointerDown's two-finger-rotate detector can't tell this
    // first finger from a genuine SECOND finger (both arrive with
    // pointersRef.size === 1), so without this it cancels the drag the instant
    // it begins — the table won't move. A real second finger lands on the
    // canvas (not this hub), so it still reaches the rotate detector.
    e.stopPropagation();
    beginDrag('table', t.table_id, e.clientX, e.clientY);
    // Tracked in pointersRef too, so a SECOND finger landing on the canvas can
    // pair with this one and convert the drag into a two-finger rotate.
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  // Drag the floor-plan elements (same pointer model as a table hub).
  const onMarkerPointerDown =
    (kind: 'stage' | 'entrance' | 'service' | 'speakers' | 'dance' | 'cocktail') => (e: React.PointerEvent) => {
      // The tap says where to go (runTap): it still picks the part, its menu's one button says where it moves.
      if (stepsOn && seatStep !== 'room' && !(kind === 'speakers' && foyerHolds('speakers', null))) return onTapDown(kind, kind)(e);
      if (stepsOn ? !touchTakes() : !canEdit) return; // view-only: floor-plan markers aren't draggable.
      if (pickedId) {
        // Don't seat onto a marker, and don't start a pan.
        e.stopPropagation();
        return;
      }
      e.preventDefault();
      // Same as the table hub: this drag-start owns the gesture, so keep it off
      // the canvas pointer handler (no stray pan / gesture-detection on a marker
      // drag).
      e.stopPropagation();
      beginDrag(kind, kind, e.clientX, e.clientY);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    };

  // Drag a vendor booth — same pointer model; it drops wherever it is let go, in the hall or the second room (owner
  // 6 Dec 2026 — no wall snap mid-drag, see the move handler).
  const onBoothPointerDown = (boothId: string) => (e: React.PointerEvent) => {
    if (stepsOn && seatStep !== 'room' && !foyerHolds('booth', boothId)) return onTapDown('booth', boothId)(e); // the tap still picks it (its menu says where it moves), like a table's hub
    if (stepsOn ? !touchTakes() : !canEdit) return; // view-only: booths aren't draggable.
    if (pickedId || pickedGroupId) {
      e.stopPropagation();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    beginDrag('booth', boothId, e.clientX, e.clientY);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onSignPointerDown = (signId: string) => (e: React.PointerEvent) => {
    if (stepsOn && seatStep !== 'room' && !foyerHolds('sign', signId)) return onTapDown('sign', signId)(e); // the tap still picks it (its menu says where it moves), like a table's hub
    if (stepsOn ? !touchTakes() : !canEdit) return;
    if (pickedId || pickedGroupId) {
      e.stopPropagation();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    beginDrag('sign', signId, e.clientX, e.clientY);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  /** ✊ THE ONE START OF A DRAG, for a press on a picked piece and a held one (`liftHeld`) alike: what is moving, from
   *  where (an invalid or cancelled drop returns it there), and the piece drawn as lifted (`dragId`). */
  const beginDrag = (kind: NonNullable<typeof dragRef.current>['kind'], id: string, sx: number, sy: number) => {
    dragRef.current = { kind, id, sx, sy, moved: false };
    if (kind === 'table') return setDragId(id);
    if (kind === 'vpart') {
      vpartsDragStart.current = vpartsRef.current;
      tunnelGrabRef.current = null;
      tunnelRefusedRef.current = null;
      return setDragId(`__vpart_${id}__`);
    }
    if (kind === 'booth') {
      const b0 = booths.find((x) => x.booth_id === id);
      markerStartRef.current = b0 ? { kind: 'booth', pos: { x: b0.x_pos, y: b0.y_pos } } : null;
      return setDragId(`__booth_${id}__`);
    }
    if (kind === 'sign') {
      const s0 = signs.find((x) => x.sign_id === id);
      markerStartRef.current = s0 ? { kind: 'sign', pos: { x: s0.x_pos, y: s0.y_pos } } : null;
      return setDragId(`__sign_${id}__`);
    }
    // Capture the marker's drag-START centre so an invalid / cancelled release returns it (the zone twin of
    // dragStartRef · owner 2026-07-17).
    const src =
      kind === 'stage' ? stage : kind === 'dance' ? dance : kind === 'cocktail' ? cocktail : kind === 'service' ? serviceDoor : kind === 'speakers' ? speakers : entrance;
    markerStartRef.current = { kind, pos: { x: src.x, y: src.y } };
    setDragId(`__${kind}__`);
  };
  /** ✋ A held piece is picked and lifted at once (`onTapDown`'s hold) — only where its own press would drag it once
   *  picked: 2D, editing, its step (or an open foyer), nothing waiting for a table, one finger down. Else nothing. */
  const liftHeld = (tap: NonNullable<typeof tapRef.current>) => {
    if (!roomOnly || !canEdit || pickedId || pickedGroupId || linkFrom || swapFrom) return;
    if (pointersRef.current.size !== 1 || dragRef.current) return;
    const { kind } = tap;
    if (kind === 'table') {
      if (stepsOn && seatStep !== 'tables') return;
      setSelMarker(null);
      setHighlightId(tap.id);
    } else {
      const markerId = kind === 'booth' || kind === 'sign' || kind === 'vpart' ? tap.id : null;
      if (stepsOn && seatStep !== 'room' && !foyerHolds(kind, markerId)) return;
      if (kind === 'cocktail' && roomsLocked) return;
      setHighlightId(null);
      setSelMarker({ kind, id: markerId });
    }
    tapRef.current = null;
    floorTapRef.current = null;
    panStartRef.current = null; // the press was panning until now: it moves the piece from here
    beginDrag(tap.kind, tap.id, tap.sx, tap.sy);
  };

  const ZOOM_MIN = 0.1; // low enough that Fit frames even a large free auto-grow board
  // Owner 2026-10-30, "make it zoom a bit more so the names on the seats are normal font size": the closest zoom
  // is where every table's seat names read at body size on THIS canvas (a fixed 2.6 left them ~5 px on a phone).
  // Each table's drawn scale at zoom 1, chairs drawn (on-screen px per geometry px) — what the render scales it by.
  const tableScalesAt1 = metricPpm
    ? tables.map(() => M_PER_PX * metricPpm)
    : [];
  zoomMaxRef.current = planMaxZoom(tableScalesAt1);
  /* 🪑 CHAIRS SHOW WHILE A CHAIR CAN BE SEEN (owner 3 Dec, *"the tables and chairs do not show. i just see circles and
     squares on the seat 2d"*): measured, not a fixed zoom — from where every table's chair is `CHAIR_MIN_PX` on screen
     (`chairsShowAt`, the shared core). Below it a table is a puck. */
  const CHAIRS_AT = chairsShowAt(tableScalesAt1);
  /* 🔍 NAMES COME ON A TAP UNTIL THEY CAN BE READ (owner 2026-11-20, drawing § 5; the fault, live at 375: the draft's
     names were microscopic). The chairs and their names were drawn from a fixed zoom (0.72), whatever size that left
     them on THIS screen. In Guests they are drawn only once a name is at least `NAME_READABLE_PX` tall on screen;
     below that a table is its number and a ring that fills as its chairs fill (`TableFillRing`), and a tap says who
     sits there (`tableNames`). Zoom in — pinch or ＋ — and the names print as they always did. */
  const NAME_READABLE_PX = 7;
  const roundScale = metricPpm ? M_PER_PX * metricPpm : 1;
  const DETAIL_AT =
    details?.host === 'guests'
      ? Math.max(0.72, Math.min(zoomMaxRef.current * 0.85, NAME_READABLE_PX / (SEAT_NAME_PX * roundScale)))
      : 0.72; // chairs appear at/above this zoom; pucks below
  const clampZoom = (z: number) => Math.max(ZOOM_MIN, Math.min(zoomMaxRef.current, z));
  const ZOOM_EPS = 1e-3;
  const zoomAtClosest = zoomLimit.closest;
  const zoomAtFarthest = zoomLimit.farthest;

  // Apply the world transform straight to the DOM (no per-frame re-render);
  // only flip `detail` state when crossing the level-of-detail threshold.
  /* 🔎 SHARP AT REST (owner 10 Dec 2026, a zoomed plan *"what is happening now? why is it blurred?"*). A layer that keeps
     `will-change: transform` keeps the bitmap it drew at the OLD zoom and stretches it, so every name and chair smears
     until it is drawn again — worst on a big room zoomed close. The hint is put on only WHILE the view moves (a pan, a
     pinch, a wheel, the opening) and taken off a Quick beat after the last move, so the browser draws the plan again,
     sharp, at the zoom it settled on. 🔒 seating/_components/one-floating-thing-at-a-time.test.ts */
  const sharpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const applyView = (z: number, p: { x: number; y: number }) => {
    zoomRef.current = z;
    panRef.current = p;
    if (worldRef.current) {
      const world = worldRef.current;
      world.style.willChange = 'transform';
      if (sharpTimerRef.current) clearTimeout(sharpTimerRef.current);
      sharpTimerRef.current = setTimeout(() => {
        world.style.willChange = 'auto';
      }, QUICK_MS);
      worldRef.current.style.transform = `translate(${p.x}px, ${p.y}px) scale(${z})`;
      // 📐 The zoom, published for what must keep its on-screen size inside the world (the wall grips' 44 px press).
      worldRef.current.style.setProperty('--seat-zoom', String(z));
    }
    viewMemoRef.current[viewKeyRef.current] = { z, p, auto: autoViewRef.current };
    const closest = z >= zoomMaxRef.current - ZOOM_EPS;
    const farthest = z <= ZOOM_MIN + ZOOM_EPS;
    if (closest !== zoomLimitRef.current.closest || farthest !== zoomLimitRef.current.farthest) {
      zoomLimitRef.current = { closest, farthest };
      setZoomLimit({ closest, farthest });
    }
    const nd = z >= DETAIL_AT;
    if (nd !== detailRef.current) {
      detailRef.current = nd;
      setDetail(nd);
    }
    const nc = nd || z >= CHAIRS_AT;
    if (nc !== chairsOnRef.current) {
      chairsOnRef.current = nc;
      setChairsOn(nc);
    }
  };

  // Background drag pans; two fingers pinch-zoom. A table-hub drag (dragRef set)
  // takes precedence and is handled in the move branch below. A second finger
  // landing DURING a table drag converts it into a two-finger ROTATE of that
  // table (touch parity with the desktop rotate handle).
  const onCanvasPointerDown = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (d) {
      if (d.kind !== 'table') return; // stage/entrance: ignore extra fingers
      const first = pointersRef.current.get([...pointersRef.current.keys()][0] ?? -1);
      if (!first || pointersRef.current.size !== 1) return;
      const t = tables.find((x) => x.table_id === d.id);
      if (!t) return;
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      canvasRef.current?.setPointerCapture(e.pointerId);
      const members = groupMemberIds(d.id);
      const rect = canvasRef.current?.getBoundingClientRect();
      rotateGestureRef.current = {
        tableId: d.id,
        startAngle: angleDeg(first.x, first.y, e.clientX, e.clientY),
        startRot: rotationOf(t),
        latched: false,
        latest: rotationOf(t),
        members,
        snap: members.length > 1 && rect && rect.width > 0 ? groupSnap(members, rect) : null,
      };
      // The drag is over — the gesture is now a rotation.
      dragRef.current = null;
      panStartRef.current = null;
      pinchRef.current = null;
      return;
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    canvasRef.current?.setPointerCapture(e.pointerId);
    if (pointersRef.current.size >= 2) {
      const pts = [...pointersRef.current.values()];
      const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y) || 1;
      const mx = (pts[0]!.x + pts[1]!.x) / 2 - rect.left;
      const my = (pts[0]!.y + pts[1]!.y) / 2 - rect.top;
      pinchRef.current = {
        dist,
        zoom: zoomRef.current,
        wx: (mx - panRef.current.x) / zoomRef.current,
        wy: (my - panRef.current.y) / zoomRef.current,
      };
      panStartRef.current = null;
    } else {
      panStartRef.current = { px: panRef.current.x, py: panRef.current.y, sx: e.clientX, sy: e.clientY };
    }
    // A press on the bare floor (no piece under it) may be a near miss; a second finger makes it a pinch.
    floorTapRef.current = pointersRef.current.size === 1 && !(e.target as Element | null)?.closest?.('[data-pick]') ? { x: e.clientX, y: e.clientY } : null;
    // 🪑 Any one-finger press may be a chair's tap (`chairUnder`, read when it lifts).
    chairPressRef.current = pointersRef.current.size === 1 ? { x: e.clientX, y: e.clientY } : null;
  };

  const onCanvasPointerMove = (e: React.PointerEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    // 📱 A press that travels (a pan) or gains a second finger (a pinch) is not a tap.
    const tp = tapRef.current;
    if (tp && (pointersRef.current.size > 1 || Math.hypot(e.clientX - tp.sx, e.clientY - tp.sy) > 8)) tapRef.current = null;
    // Live presence: share my cursor in world coords (throttled in the hook).
    if (rect && rect.width > 0) {
      sendCursor(
        (((e.clientX - rect.left - panRef.current.x) / zoomRef.current) / rect.width) * 100,
        (((e.clientY - rect.top - panRef.current.y) / zoomRef.current) / rect.height) * 100,
      );
    }
    // 0) two-finger rotate of a table — Δangle between the two pointers, with
    // a ~6° dead-zone so a pinch that brushes a table doesn't nudge it. Live
    // preview through rotById (snapped to 15°); committed once on release.
    const rg = rotateGestureRef.current;
    if (rg && pointersRef.current.size >= 2) {
      const pts = [...pointersRef.current.values()];
      const cur = angleDeg(pts[0]!.x, pts[0]!.y, pts[1]!.x, pts[1]!.y);
      let delta = cur - rg.startAngle;
      // shortest-arc wrap so crossing ±180° doesn't spin the table
      delta = ((delta + 540) % 360) - 180;
      if (!rg.latched && Math.abs(delta) < 6) return;
      rg.latched = true;
      const next = snapDeg(rg.startRot + delta, 15);
      if (next !== rg.latest) {
        rg.latest = next;
        if (rg.snap) {
          // Linked unit → orbit + spin every member from the frozen snapshot.
          applyGroupRotation(rg.snap, next - rg.startRot);
        } else {
          setRotById((m) => ({ ...m, [rg.tableId]: next }));
        }
      }
      return;
    }
    // 1) dragging a table hub (zoom/pan-aware: screen px → world %)
    const d = dragRef.current;
    if (d) {
      // ✋ A finger's drag starts where its tap ends (`pressIsDrag`): a thumb's wobble on a picked table is a tap, not a hair-move.
      if (!d.moved && !pressIsDrag(e.clientX - d.sx, e.clientY - d.sy, e.pointerType)) return;
      if (!d.moved) {
        // First real movement of THIS gesture — snapshot the moved unit's START
        // pose(s) while `positions` still holds the pre-drag layout, so an invalid
        // release can return it exactly to where the drag began (snap-back rule).
        if (d.kind === 'table') {
          const unit = groupMemberIds(d.id);
          const start: Record<string, LocalPos> = {};
          for (const id of unit) {
            const i = tables.findIndex((t) => t.table_id === id);
            start[id] = positions[id] ?? defaultGrid(i, tables.length, !venueScaled);
          }
          dragStartRef.current = start;
          const grabbed = tables.find((t) => t.table_id === d.id);
          dragTurnRef.current = {
            id: d.id,
            from: grabbed ? rotationOf(grabbed) : 0,
            rot: null,
            prev: Object.fromEntries(unit.map((id) => [id, rotById[id]])),
            snap: unit.length > 1 && rect && rect.width > 0 ? groupSnap(unit, rect) : null,
          };
        } else {
          dragStartRef.current = null;
          dragTurnRef.current = null;
        }
        setDragInvalid(false);
        setSnapBackIds((s) => (s.size ? new Set() : s)); // a fresh drag clears any prior snap-back
      }
      d.moved = true;
      if (!rect || rect.width === 0) return;
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      // Inside a defined room, keep tables within the walls (2–98%). On the
      // free auto-grow board, allow a wide range so tables can spread out.
      const lo = venueScaled ? 2 : -200;
      const hi = venueScaled ? 98 : 600;
      const x = Math.max(lo, Math.min(hi, (((sx - panRef.current.x) / zoomRef.current) / rect.width) * 100));
      const y = Math.max(lo, Math.min(hi, (((sy - panRef.current.y) / zoomRef.current) / rect.height) * 100));
      /* 🚪 A ROOM PART MOVES FREELY FROM ONE ROOM TO THE OTHER (owner 6 Dec 2026: *"the elements on a room can be dragged
         freely to another room"*). The board clamp above stops at the hall (2–98 %); the second room (the cocktail area —
         a foyer below the hall) can sit OUTSIDE it, so a part's clamp is the hall AND that room's box. Tables keep the
         hall's clamp: the second room holds no tables. */
      const inRooms = (b?: { loX: number; hiX: number; loY: number; hiY: number }) => {
        const rawX = (((sx - panRef.current.x) / zoomRef.current) / rect.width) * 100;
        const rawY = (((sy - panRef.current.y) / zoomRef.current) / rect.height) * 100;
        const c = cocktail.enabled ? cocktail : null;
        const loX = b?.loX ?? lo, hiX = b?.hiX ?? hi, loY = b?.loY ?? lo, hiY = b?.hiY ?? hi;
        return {
          x: Math.max(c ? Math.min(loX, c.x - c.w / 2) : loX, Math.min(c ? Math.max(hiX, c.x + c.w / 2) : hiX, rawX)),
          y: Math.max(c ? Math.min(loY, c.y - c.h / 2) : loY, Math.min(c ? Math.max(hiY, c.y + c.h / 2) : hiY, rawY)),
          inSecond: !!c && Math.abs(rawX - c.x) <= c.w / 2 && Math.abs(rawY - c.y) <= c.h / 2,
        };
      };
      if (d.kind === 'table') {
        // Linked unit → move every member as ONE rigid block (Keynote-style):
        // the whole unit translates by the grabbed table's delta, with no
        // internal chaining/align snap (the unit is already assembled). The
        // delta is clamped so no member leaves the board, keeping it rigid.
        const unit = groupMemberIds(d.id);
        if (unit.length > 1) {
          /* 🔄 A JOINED SET (a serpentine wave, a run of long tables) TURNS AS ONE TO FIT. Laid from its start layout
             every frame: the grabbed piece follows the pointer, kept inside the walls as before; where the set does not
             fit as it is, it turns round its own middle by the smallest turn that does. A set with the sweetheart table
             in it keeps its angle (the couple face the guests). Alt drags it free, unturned. */
          const dt = dragTurnRef.current;
          const turnable = unit.every((id) => {
            const m = tables.find((o) => o.table_id === id);
            return !m || shapeHintFor(m.table_type) !== 'sweetheart';
          });
          const g = dt?.snap?.pts.find((p) => p.id === d.id);
          if (venueScaled && dt && dt.id === d.id && dt.snap && g && !e.altKey && turnable) {
            const s = dt.snap;
            let tx = (x / 100) * s.rectW - g.px;
            let ty = (y / 100) * s.rectH - g.py;
            for (const p of s.pts) {
              tx = Math.max((lo / 100) * s.rectW - p.px, Math.min((hi / 100) * s.rectW - p.px, tx));
              ty = Math.max((lo / 100) * s.rectH - p.py, Math.min((hi / 100) * s.rectH - p.py, ty));
            }
            const layout = (turn: number) =>
              s.pts.map((p) => {
                const r = rotatePoint({ x: p.px - s.cx, y: p.py - s.cy }, turn);
                return {
                  id: p.id,
                  x: ((s.cx + tx + r.x) / s.rectW) * 100,
                  y: ((s.cy + ty + r.y) / s.rectH) * 100,
                  rot: normDeg(p.rot0 + turn),
                };
              });
            const rectWH = { width: s.rectW, height: s.rectH };
            const memberSet = new Set(unit);
            const others = tables
              .filter((o) => !memberSet.has(o.table_id))
              .map((o) => {
                const op = positions[o.table_id] ?? defaultGrid(tables.indexOf(o), tables.length, !venueScaled);
                return poseAt(o, op.x, op.y, rectWH);
              });
            const zones = zonesFor(rectWH);
            const fits = (turn: number) =>
              layout(turn).every((m) => {
                if (m.x < lo || m.x > hi || m.y < lo || m.y > hi) return false;
                const t = tables.find((o) => o.table_id === m.id);
                return !t || checkPlacement({ ...poseAt(t, m.x, m.y, rectWH), rot: m.rot }, { others, zones }, { gapPx: gapPxNow() }).valid;
              });
            const turn = turnToFit(0, fits, dt.rot);
            const shown = turn ?? 0;
            const laid = layout(shown);
            setPositions((p) => {
              const n = { ...p };
              for (const m of laid) n[m.id] = { x: m.x, y: m.y };
              return n;
            });
            if (shown !== (dt.rot ?? 0)) {
              dt.rot = shown === 0 ? null : shown;
              setRotById((m) => ({ ...m, ...Object.fromEntries(laid.map((l) => [l.id, l.rot])) }));
            }
            setDragInvalid((cur) => (cur === (turn === null) ? cur : turn === null));
            guidesRef.current = { x: null, y: null };
            return;
          }
          const posOf = (id: string) => {
            const i = tables.findIndex((t) => t.table_id === id);
            return positions[id] ?? defaultGrid(i, tables.length, !venueScaled);
          };
          const prev = posOf(d.id);
          let dx = x - prev.x;
          let dy = y - prev.y;
          for (const id of unit) {
            const mp = posOf(id);
            dx = Math.max(lo - mp.x, Math.min(hi - mp.x, dx));
            dy = Math.max(lo - mp.y, Math.min(hi - mp.y, dy));
          }
          setPositions((p) => {
            const n = { ...p };
            for (const id of unit) {
              const mp = p[id] ?? posOf(id);
              n[id] = { x: mp.x + dx, y: mp.y + dy };
            }
            return n;
          });
          guidesRef.current = { x: null, y: null };
          return;
        }
        // Table chaining: when dragging near a same-family table's connection
        // point, magnet them together — serpentine tips chain into an
        // S / circle (position + rotation), banquet/family-head ends join
        // flush into one continuous run (position + rotation), and rounds
        // kiss edge-to-edge with the chair rings clearing (position only).
        // Wins over the alignment/grid snap; Alt drags free. When it fires we
        // return early (the collision pass never runs), and overlapsAny exempts
        // the resulting tip/flush contact (chainJoined) so the snapped join —
        // and any explicit linked unit — survives remounts. A near-miss that
        // DOESN'T snap now falls through to the collision pass instead of
        // free-overlapping (the owner-reported "serpentines stack" bug).
        const movingEarly = tables.find((t) => t.table_id === d.id);
        const movingShape = movingEarly ? shapeHintFor(movingEarly.table_type) : null;
        if (movingEarly && movingShape && !e.altKey && movingShape !== 'sweetheart') {
          const dragPx = { x: (x / 100) * rect.width, y: (y / 100) * rect.height };
          const isRect = (s: ReturnType<typeof shapeHintFor>) =>
            s === 'long_banquet' || s === 'family_head';
          const pxOf = (o: EventTableRow) => {
            const i = tables.indexOf(o);
            const p = positions[o.table_id] ?? defaultGrid(i, tables.length, !venueScaled);
            return { x: (p.x / 100) * rect.width, y: (p.y / 100) * rect.height };
          };
          // halfLenOf (tabletop half-length, hub only) is defined at component scope.
          let snap: { x: number; y: number; rot?: number } | null = null;
          let catchR = 36;
          // Chain-class shapes (banquet + serpentine) weld end-to-end, now
          // INCLUDING cross-family (owner 2026-07-16): a dragged serpentine snaps
          // onto a banquet end and vice-versa. One unified pass over every
          // chain-class neighbour through `legalJoinPose` (the single snap/join
          // oracle) picks the nearest legal candidate — same-family and cross —
          // so a straight run flows tangent-continuous into a curve. Round keeps
          // its separate same-family kiss.
          if (movingShape === 'serpentine' || isRect(movingShape)) {
            catchR =
              movingShape === 'serpentine'
                ? Math.max(48, footprintPx(movingEarly).w * 0.5)
                : Math.max(40, halfLenOf(movingEarly) * 0.9);
            const moverJoin = {
              shape: movingShape,
              capacity: movingEarly.capacity,
              x: dragPx.x,
              y: dragPx.y,
              rot: rotationOf(movingEarly),
              scale: scaleOf(movingEarly),
            };
            let bestD = catchR * catchR;
            for (const o of tables) {
              if (o.table_id === d.id) continue;
              const oShape = shapeHintFor(o.table_type);
              if (!chainableShapes(oShape, movingShape)) continue;
              const p = pxOf(o);
              const cand = legalJoinPose(
                { shape: oShape, capacity: o.capacity, x: p.x, y: p.y, rot: rotationOf(o), scale: scaleOf(o) },
                moverJoin,
                catchR,
              );
              if (!cand) continue;
              const dd = (cand.x - dragPx.x) ** 2 + (cand.y - dragPx.y) ** 2;
              if (dd < bestD) {
                bestD = dd;
                snap = cand;
              }
            }
          }
          // Round / sweetheart / king DON'T snap — they're standalone furniture
          // (owner 2026-07-16): drag freely and collide like any solid table.
          if (snap) {
            const nx = Math.max(lo, Math.min(hi, (snap.x / rect.width) * 100));
            const ny = Math.max(lo, Math.min(hi, (snap.y / rect.height) * 100));
            const snapRot = snap.rot ?? rotationOf(movingEarly);
            const ppm = pxPerMeter ?? 40;
            // Weld model (§ 2): snap is LINK. Identify which same-family neighbour
            // we welded onto, then run the ghost through the oracle vs ALL third
            // parties + zones/booths (the weld anchor is the one legal contact,
            // excluded). If the welded pose collides elsewhere → "No room": refuse
            // the weld and fall through to the plain slide.
            const snappedJoinPose = {
              shape: movingShape,
              capacity: movingEarly.capacity,
              x: snap.x,
              y: snap.y,
              rot: snapRot,
              scale: scaleOf(movingEarly),
            };
            const anchor = tables.find(
              (o) =>
                o.table_id !== d.id &&
                chainableShapes(shapeHintFor(o.table_type), movingShape) &&
                isLegalJoint(
                  {
                    shape: shapeHintFor(o.table_type),
                    capacity: o.capacity,
                    x: pxOf(o).x,
                    y: pxOf(o).y,
                    rot: rotationOf(o),
                    scale: scaleOf(o),
                  },
                  snappedJoinPose,
                  ppm,
                ),
            );
            const ghostPose: WorldPose = {
              tableId: d.id,
              shape: movingShape,
              capacity: movingEarly.capacity,
              x: snap.x,
              y: snap.y,
              rot: snapRot,
              scale: scaleOf(movingEarly),
              linkGroupId: movingEarly.link_group_id ?? null,
            };
            const posFor = (o: EventTableRow, i: number) =>
              positions[o.table_id] ?? defaultGrid(i, tables.length, !venueScaled);
            const thirdParties = othersFor(movingEarly, rect, posFor).filter(
              (p) => p.tableId !== anchor?.table_id,
            );
            const ghostOk =
              !!anchor &&
              checkPlacement(ghostPose, { others: thirdParties, zones: zonesFor(rect) }, { gapPx: gapPxNow() }).valid;
            if (ghostOk) {
              guidesRef.current = { x: null, y: null };
              // 🔄 A weld sets the angle itself; any turn this drag gave gives way to it.
              if (dragTurnRef.current?.id === d.id) dragTurnRef.current.rot = null;
              if (snap.rot !== undefined) {
                serpSnapRotRef.current = { id: d.id, rot: snap.rot, cx: snap.x, cy: snap.y, r: catchR };
                if (rotationOf(movingEarly) !== snap.rot) {
                  setRotById((m) => ({ ...m, [d.id]: snap.rot! }));
                }
              }
              weldRef.current = { moverId: d.id, anchorId: anchor.table_id };
              setPositions((p) => ({ ...p, [d.id]: { x: nx, y: ny } }));
              return;
            }
            // No room at the weld → drop weld intent, hysteresis-clear a stale
            // chain angle, and fall through to the alignment-snap + slide path.
            weldRef.current = null;
          }
          // Hysteresis: once the drag leaves 1.4× the catch radius of the last
          // snap centre, release the phantom chain angle (revert to the table's
          // stored rotation) so a free-position drop never persists a stale angle.
          const held = serpSnapRotRef.current;
          if (held && held.id === d.id) {
            const dist = Math.hypot(dragPx.x - held.cx, dragPx.y - held.cy);
            if (dist > held.r * 1.4) {
              serpSnapRotRef.current = null;
              weldRef.current = null;
              setRotById((m) => {
                if (!(d.id in m)) return m;
                const n = { ...m };
                delete n[d.id];
                return n;
              });
            }
          }
        }
        // Alignment snap: pull to another table's centre (or the room
        // centreline) when within tolerance — the matched axis draws a guide
        // hairline. Hold Alt to drag free of all snapping.
        /* 📏 The shared core's line-up (`snapToLines`, lib/seat-plan-engine — a shop's Spaces snaps the same way): another
           table's row or column, or the STAGE LINE every row centres on (it was the room's middle, which is not where
           the rows are when the stage is off-centre). It also says WHICH table it lined up with (owner 2026-11-20:
           "the name of what it lined up with"). */
        let ax = x;
        let ay = y;
        let gx: number | null = null;
        let gy: number | null = null;
        let lined: string | null = null;
        if (!e.altKey) {
          const snap = snapToLines({
            at: { x, y },
            others: tables.flatMap((o) => (o.table_id !== d.id && positions[o.table_id] ? [{ id: o.table_id, ...positions[o.table_id]! }] : [])),
            stage: { x: stage.x, y: stage.y },
          });
          ax = snap.x;
          ay = snap.y;
          gx = snap.guideX;
          gy = snap.guideY;
          lined = snap.withId;
          // Grid snap on any axis that didn't alignment-snap: half-metre steps
          // in a sized room, 2% steps on the free board.
          const gridX = venueScaled ? (0.5 / venue.width) * 100 : 2;
          const gridY = venueScaled ? (0.5 / venue.length) * 100 : 2;
          if (gx === null) ax = Math.round(ax / gridX) * gridX;
          if (gy === null) ay = Math.round(ay / gridY) * gridY;
        }
        linedWithRef.current = lined;
        guidesRef.current = { x: gx, y: gy };
        // FREE FOLLOW + per-frame warning (owner 2026-07-17 · snap-back drop
        // rule, supersedes the monotone-escape slide/§4). The table follows the
        // pointer 1:1 — no escape constraint holds it out of an overlap mid-drag.
        // In a sized room we run the shared oracle purely for FEEDBACK: the drag
        // ring/tint goes warm-red the moment the current pose fails, so refusal is
        // legible BEFORE release. Enforcement moved to onCanvasPointerUp — an
        // invalid release is NO drop and snaps back to the drag-start pose. The
        // free board is place-anywhere (a metric walkway is meaningless without a
        // metre scale), so it never flags.
        const posFor = (o: EventTableRow, i: number) =>
          positions[o.table_id] ?? defaultGrid(i, tables.length, !venueScaled);
        setPositions((p) => ({ ...p, [d.id]: { x: ax, y: ay } }));
        if (venueScaled && movingEarly) {
          const world = { others: othersFor(movingEarly, rect, posFor), zones: zonesFor(rect) };
          const at = poseAt(movingEarly, ax, ay, rect);
          const fitsAt = (deg: number) => checkPlacement({ ...at, rot: deg }, world, { gapPx: gapPxNow() }).valid;
          /* 🔄 A TABLE TURNS ITSELF TO FIT (owner 6 Dec 2026). Where it does not fit at the angle it was picked up at, it is
             drawn at the smallest turn that does (`turnToFit`), and back at its own angle once that fits again. Round and
             sweetheart tables never turn; a weld's angle and Alt (drag free) leave it alone. */
          const dt = dragTurnRef.current;
          let valid: boolean;
          if (dt && dt.id === d.id && !e.altKey && turnsToFit(movingShape) && serpSnapRotRef.current?.id !== d.id) {
            const deg = turnToFit(dt.from, fitsAt, dt.rot);
            const shown = deg ?? dt.from;
            if (shown !== (dt.rot ?? dt.from)) {
              dt.rot = shown === dt.from ? null : shown;
              setRotById((m) => ({ ...m, [d.id]: shown }));
            }
            valid = deg !== null;
          } else {
            valid = fitsAt(at.rot);
          }
          setDragInvalid((cur) => (cur === !valid ? cur : !valid));
        } else if (dragInvalid) {
          setDragInvalid(false);
        }
      } else if (d.kind === 'stage') {
        // Wall-snap only in a sized (walled) room; a free board has no walls.
        // In the second room it goes where it is let go: the hall's wall snap is the hall's.
        const r = inRooms();
        const p = r.inSecond ? r : venueScaled ? snapRectToWalls(x, y, stage.w, stage.h) : { x, y };
        // 🧱 …then the room-parts rule: it stops at a wall and at another part's edge (`partDragTo`).
        const q = partDragTo('stage', p.x, p.y) ?? p;
        setStage((s) => ({ ...s, x: q.x, y: q.y }));
      } else if (d.kind === 'dance') {
        const r = inRooms();
        const p = r.inSecond ? r : venueScaled ? snapRectToWalls(x, y, dance.w, dance.h) : { x, y };
        const q = partDragTo('dance', p.x, p.y) ?? p;
        setDance((dz) => ({ ...dz, x: q.x, y: q.y }));
      } else if (d.kind === 'cocktail') {
        // Dragging the room is the natural "separate" gesture — auto-unlink so
        // the couple can place it freely (re-link via the room's link toggle).
        if (!roomsLocked) setCocktail((c) => (c.linked ? { ...c, x, y, linked: false } : { ...c, x, y }));
      } else if (d.kind === 'service') {
        setServiceDoor((sd) => ({ ...sd, x, y }));
      } else if (d.kind === 'speakers') {
        const r = inRooms();
        const p = partDragTo('speakers', r.x, r.y) ?? r; // 🧱 sized speakers stop at walls and parts; a small marker goes anywhere
        setSpeakers((sp) => ({ ...sp, x: p.x, y: p.y }));
      } else if (d.kind === 'booth') {
        /* 🏪 A ROOM PART DRAGS ANYWHERE (owner 6 Dec 2026: *"the room elements should drag anywhere, not just walls"*).
           It used to snap to the reception's wall band on every frame (`clampBoothToPerimeter`, owner 2026-06-13), so a
           quartet, a mobile bar or a cake table in the middle of the hall jumped back to a wall the moment it moved. It
           now drops where it is let go, inside the board, in a sized room as in a free one. A NEW part still starts on a
           wall (`addBooth`) and Auto arrange still re-anchors (both use the clamp); only the hand decides mid-room. */
        // The board clamp above stops at the hall (2–98 %); a part may also stand in the second room, which can sit
        // OUTSIDE the hall (a foyer below it), so its box widens the clamp for booths only.
        // 🧱 In a measured room a part stands FLUSH on a wall (owner 6 Dec 2026: "no gaps are needed from wall"): its
        // centre is held by its own half-size, so its edge can touch the wall — not by the board's 2 % inset.
        const bi = booths.findIndex((x) => x.booth_id === d.id);
        const bm = bi >= 0 ? booths[bi] : undefined;
        const bsz = bm ? partSizeOf('booth', { w: bm.width_m, l: bm.length_m }) : null;
        const loX = venueScaled && bsz ? Math.min(50, (bsz.w / venue.width) * 50) : lo;
        const loY = venueScaled && bsz ? Math.min(50, (bsz.l / venue.length) * 50) : lo;
        // 🧱 In a measured room the room-parts rule holds it: flush on a wall, stopped at another part's edge.
        const raw = inRooms();
        const p =
          (bi >= 0 ? partDragTo(`booth${bi}`, raw.x, raw.y) : null) ??
          inRooms({ loX, hiX: venueScaled && bsz ? 100 - loX : hi, loY, hiY: venueScaled && bsz ? 100 - loY : hi });
        setBooths((bs) => bs.map((b) => (b.booth_id === d.id ? { ...b, x_pos: p.x, y_pos: p.y } : b)));
      } else if (d.kind === 'vpart') {
        /* 🚪 A FOYER PART MOVES IN THE FOYER (owner 6 Dec 2026: *"Still cannot move items in foyer"*). The standing tables
           and a door on a foyer wall stand in the second room, below the hall (y past 100 %). The hall clamp (2–98 %)
           pulled every step of theirs back into the hall, so they never moved; their clamp is the hall AND that room. */
        const p = inRooms();
        moveVpart(d.id, p.x, p.y);
      } else if (d.kind === 'sign') {
        const r = inRooms();
        const p = partDragTo(`sign-${d.id}`, r.x, r.y) ?? r; // 🧱 a sized sign stops at walls and parts
        setSigns((ss) => ss.map((s) => (s.sign_id === d.id ? { ...s, x_pos: p.x, y_pos: p.y } : s)));
        setSignsDirty(true);
      } else {
        setEntrance((en) => ({ ...en, x, y }));
        // Keep a linked cocktail room docked to the moving entrance.
        setCocktail((c) =>
          c.linked && c.enabled ? { ...c, ...dockCocktail(c, { x, y }) } : c,
        );
      }
      return;
    }
    if (!rect) return;
    // 2) pinch-zoom
    if (pinchRef.current && pointersRef.current.size >= 2) {
      const pts = [...pointersRef.current.values()];
      const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y) || 1;
      const z1 = clampZoom(pinchRef.current.zoom * (dist / pinchRef.current.dist));
      const mx = (pts[0]!.x + pts[1]!.x) / 2 - rect.left;
      const my = (pts[0]!.y + pts[1]!.y) / 2 - rect.top;
      applyView(z1, { x: mx - z1 * pinchRef.current.wx, y: my - z1 * pinchRef.current.wy });
      return;
    }
    // 3) pan
    if (panStartRef.current) {
      const s = panStartRef.current;
      applyView(zoomRef.current, { x: s.px + (e.clientX - s.sx), y: s.py + (e.clientY - s.sy) });
    }
  };

  /* 🫳 A DROP LANDS AT ONCE (owner 10 Dec 2026, *"maybe we can remove the Drop here toolbar?"*; the controller's ruling:
     every change already waits for Done, and ✕ asks before leaving, so a "Drop here? ✓ / ✕" on each drop was a second
     confirmation). A valid drop counts at once as one change on the chip — Done saves it, ✕ › Discard throws it away; an
     invalid one shows the invalid look while dragging, snaps back on release and says why in ONE line (the notice), never
     a bubble with buttons. 2D and 3D alike: 3D is a view (`room-is-view-only.test.ts`).
     🔒 seating/_components/one-floating-thing-at-a-time.test.ts */
  const landDrop = (commit: () => void) => commit();
  /** `partGap`: the refused move was a room part's (it keeps `PART_TABLE_GAP_M` from a table, not the walkway). */
  const sayDropRefused = (hit: DropHit, partGap = false) => {
    const name = hit.otherId
      ? shownNames.get(hit.otherId) ?? 'another table'
      : hit.zoneId
        ? zoneDisplayName(hit.zoneId)
        : 'another element';
    const message =
      hit.kind === 'tight'
        ? `Too close to ${name} — needs ${partGap || hit.zoneId ? PART_TABLE_GAP_M.toFixed(2) : walkwayMetres(aisleM)} m clear.`
        : `This area intersects with ${name} — please choose a different area.`;
    sayRefused(message);
  };
  // The moved zone's oracle footprint at its released centre (for zoneDropViolation).
  const movedZoneFootprint = (
    kind: 'stage' | 'dance' | 'cocktail',
    pos: { x: number; y: number },
    rectWH: { width: number; height: number },
  ): OracleZone => {
    if (kind === 'stage')
      return stageZone({ stage_x: pos.x, stage_y: pos.y, stage_w: stage.w, stage_h: stage.h }, rectWH);
    const src = kind === 'dance' ? dance : cocktail;
    return {
      id: kind,
      x: (pos.x / 100) * rectWH.width,
      y: (pos.y / 100) * rectWH.height,
      w: (src.w / 100) * rectWH.width,
      h: (src.h / 100) * rectWH.height,
    };
  };

  const onCanvasPointerUp = (e?: React.PointerEvent) => {
    if (e) lastPointerRef.current = { cx: e.clientX, cy: e.clientY };
    // 📱 The phone's tap (planPress 'tap') — select / seat / link, never a move.
    const tap = tapRef.current;
    tapRef.current = null;
    /* 🪑 A CHAIR'S TAP COMES FIRST (owner, Guests › Plan, 14 Dec 2026: how do hosts add, swap and remove a guest at a
       table?): a tap that lifts where it went down, on a chair, is that chair's — the guest's card (Remove · Swap), or
       Pick a guest on an empty one (`tapChair`) — never the table under it. Only the table top itself stays the table's. */
    const cp = chairPressRef.current;
    chairPressRef.current = null;
    /* 👆 A FINGER'S TAP IS ANSWERED HERE, ON ITS LIFT — and the browser then sends a click to whatever lies under the finger
       by then: the scrim of the sheet the tap just opened, which closed it at once (the serpentine's "touch tap missed"
       in the 14 Dec 2026 run, and any tap high on a phone's plan). That one click is swallowed. */
    if (cp && e && e.type === 'pointerup' && e.pointerType !== 'mouse') swallowTapClick();
    const chairHit =
      cp && e && e.type === 'pointerup' && pointersRef.current.size <= 1 && Math.hypot(e.clientX - cp.x, e.clientY - cp.y) <= 8 ? chairUnder(e.clientX, e.clientY) : null;
    if (chairHit) {
      floorTapRef.current = null;
      dropHold();
      tapChair(chairHit);
    } else if (tap && e && Math.hypot(e.clientX - tap.sx, e.clientY - tap.sy) <= 8) runTap(tap);
    // 👆 A tap on the bare floor beside a piece picks it (`nearMissAt`, 22 px); with nothing in reach it lets go of the
    // pick (drawing PR #8920 § 3, "Tapping empty floor lets go. There is no Done button.") — unless a guest, a link or a
    // swap is waiting for its table.
    const ft = floorTapRef.current;
    floorTapRef.current = null;
    if (!tap && ft && e && e.type === 'pointerup' && roomOnly && Math.hypot(e.clientX - ft.x, e.clientY - ft.y) <= 8) {
      const key = nearMissAt(e.clientX, e.clientY);
      if (key) {
        const k = splitPick(key);
        runTap({ kind: k.kind as NonNullable<typeof tapRef.current>['kind'], id: k.id, sx: e.clientX, sy: e.clientY });
      } else if ((highlightId || selMarker) && !pickedId && !pickedGroupId && !linkFrom && !swapFrom) {
        clearSelection();
      }
    }
    // End of a two-finger rotate: persist the final angle once (only if it
    // actually latched past the dead-zone) when either finger lifts.
    const rg = rotateGestureRef.current;
    if (rg) {
      rotateGestureRef.current = null;
      if (rg.latched && rg.latest !== rg.startRot) {
        if (rg.snap) {
          // § 1 root cause 4: refuse a unit twist with no room — revert the
          // optimistic preview to its pre-gesture pose (delta 0).
          if (groupRotationBlocked(rg.snap, rg.latest - rg.startRot)) {
            applyGroupRotation(rg.snap, 0);
            setNotice('No room to rotate this linked group there — move it to more open space first.');
          } else {
            const { nextPos, nextRot } = applyGroupRotation(rg.snap, rg.latest - rg.startRot);
            persistGroupTransform(nextPos, nextRot, snapBefore(rg.snap));
          }
        } else {
          commitRotation(rg.tableId, rg.latest, true, rg.startRot);
        }
      }
    }
    const d = dragRef.current;
    dragRef.current = null;
    setDragId(null);
    // 🏛 A dragged venue part has its own release (the engine's rules ran on every frame).
    if (d?.moved && d.kind === 'vpart') releaseVpart();
    // 🏪 A pressed-and-let-go supplier spot (a computer's drag press) says its name too (drawing § 5).
    if (d && !d.moved && roomOnly && d.kind === 'booth') nameSpot(d.id);
    guidesRef.current = { x: null, y: null };
    const serpRot = serpSnapRotRef.current;
    serpSnapRotRef.current = null;
    const weld = weldRef.current;
    weldRef.current = null;
    const dragTurn = dragTurnRef.current;
    dragTurnRef.current = null;
    if (d?.moved && d.kind !== 'vpart') {
      if (d.kind === 'table') {
        // A linked unit moved as one — every member's position changed.
        const moved = groupMemberIds(d.id);
        // 🔄 The turn this drag gave, if any: kept with the drop, taken back with a refusal or a cancel.
        const turned = dragTurn && dragTurn.id === d.id && dragTurn.rot !== null && !weld ? dragTurn : null;
        // SNAP-BACK DROP RULE (owner 2026-07-17 · "undroppable when overlap").
        // Validate the RELEASE through the shared `dropAccepted` oracle. A WELD
        // snap is a sanctioned join (valid by construction) → always drops. In a
        // sized room, otherwise, an invalid release is NO drop: return the moved
        // unit (single table or whole welded group) to its drag-START pose with a
        // kit-eased bounce, persist nothing, mark nothing dirty. Legacy healing is
        // preserved — the start pose is the table's own spot, so dragging OUT to a
        // valid pose sticks and any invalid release just returns it (never stucker).
        const rectSnap = canvasRef.current?.getBoundingClientRect();
        let dropHit: DropHit | null = null;
        if (!weld && venueScaled && rectSnap && rectSnap.width > 0) {
          const rectWH = { width: rectSnap.width, height: rectSnap.height };
          const memberSet = new Set(moved);
          const poseOfId = (id: string): WorldPose => {
            const idx = tables.findIndex((x) => x.table_id === id);
            const t = tables[idx]!;
            const p = positions[id] ?? defaultGrid(idx, tables.length, !venueScaled);
            return poseAt(t, p.x, p.y, rectWH);
          };
          const movedPoses = moved.map(poseOfId);
          const others = tables
            .filter((o) => !memberSet.has(o.table_id))
            .map((o) => poseOfId(o.table_id));
          dropHit = firstDropViolation(movedPoses, others, zonesFor(rectWH), { gapPx: gapPxNow() });
          /* 🧭 NEVER LEFT OVERLAPPING (2 Dec 2026 drawing, Tables: "a drag … slides to the nearest free spot, or is
             refused with the reason"). One table dropped too close slides to the nearest spot that keeps the walkway —
             when that is near (`SLIDE_MAX_M`) and the oracle passes it; otherwise the refusal below stands. A joined
             set keeps the refusal: it moves as one. */
          if (dropHit && moved.length === 1 && pxPerMeter) {
            const idx = tables.findIndex((x) => x.table_id === d.id);
            const t = tables[idx];
            const at = t ? positions[d.id] ?? defaultGrid(idx, tables.length, !venueScaled) : null;
            if (t && at) {
              const posFor = (o: EventTableRow, i: number) => positions[o.table_id] ?? defaultGrid(i, tables.length, !venueScaled);
              const slid = nearestFree(at.x, at.y, t, rectWH, posFor);
              const farM = Math.hypot(((slid.x - at.x) / 100) * rectWH.width, ((slid.y - at.y) / 100) * rectWH.height) / pxPerMeter;
              if (farM > 0 && farM <= SLIDE_MAX_M && !firstDropViolation([poseAt(t, slid.x, slid.y, rectWH)], others, zonesFor(rectWH), { gapPx: gapPxNow() })) {
                setPositions((p) => ({ ...p, [d.id]: slid }));
                setNotice(`${nameOf(t)} slid to the nearest free spot — tables keep the walkway.`);
                dropHit = null;
              }
            }
          }
        }
        if (dropHit) {
          // Invalid release → snap back to the drag-START pose AND name what it hit
          // (owner 2026-07-17 · the silent snap-back is superseded by the named
          // refusal; the bounce animation remains).
          const start = dragStartRef.current;
          if (start) {
            setPositions((p) => {
              const n = { ...p };
              for (const id of moved) if (start[id]) n[id] = start[id]!;
              return n;
            });
          }
          setDragInvalid(false);
          if (turned) undoDragTurn(turned);
          setSnapBackIds(new Set(moved));
          sayDropRefused(dropHit);
          // Drop the kit-ease flag once the bounce-back has played (instant under
          // reduced motion, where the transition is suppressed anyway).
          const clearing = moved;
          window.setTimeout(() => {
            setSnapBackIds((s) => {
              if (!s.size) return s;
              const n = new Set(s);
              for (const id of clearing) n.delete(id);
              return n;
            });
          }, 340);
          if (e) pointersRef.current.delete(e.pointerId);
          if (pointersRef.current.size < 2) pinchRef.current = null;
          if (pointersRef.current.size === 0) panStartRef.current = null;
          bumpOverlay((v) => v + 1);
          return;
        }
        const moverPos = positions[d.id];
        const anchorTable = weld ? tables.find((x) => x.table_id === weld.anchorId) : undefined;
        const anchorPos = weld ? positions[weld.anchorId] : undefined;
        if (weld && weld.moverId === d.id && canEdit && moverPos && anchorPos && anchorTable) {
          // ATOMIC WELD (Sync verdict 2026-07-16 · § 5 · GUN C — positioning, NOT
          // linking). A connective snap changes the mover's position AND rotation;
          // persist BOTH the mover and the (now-connected) anchor in ONE round trip
          // and drop both from the dirty set, so abandoning the editor can never
          // leave a wedge "rotated-as-if-joined but standing at its pre-drag spot"
          // (the owner's screenshot). No link_group_id is written — they stay two
          // independent tables that simply sit connected.
          const moverTable = tables.find((x) => x.table_id === d.id);
          const moverRot =
            serpRot && serpRot.id === d.id
              ? serpRot.rot
              : rotById[d.id] ?? moverTable?.rotation_deg ?? 0;
          const batch = weldCommitBatch(
            { tableId: d.id, xPct: moverPos.x, yPct: moverPos.y, rotationDeg: moverRot },
            { tableId: weld.anchorId, xPct: anchorPos.x, yPct: anchorPos.y, rotationDeg: rotationOf(anchorTable) },
          );
          setRotById((m) => ({ ...m, [d.id]: moverRot }));
          setDirty((s) => {
            const n = new Set(s);
            n.delete(d.id);
            n.delete(weld.anchorId);
            return n;
          });
          const fd = new FormData();
          fd.set('event_id', eventId);
          fd.set('lock_id', lock.lockId ?? '');
          fd.set('poses', JSON.stringify(batch));
          startTransition(async () => {
            await runGated(() => commitWeld(fd));
          });
        } else {
          // Plain move (single table or a linked unit moved as one) → it LANDS (owner 10 Dec 2026, `landDrop`). The
          // table is already at the drop pose (optimistic during drag); it is marked dirty, one change on the chip, and
          // Done persists each own x/y (the join, if any, survives reload from each table's own coordinates).
          const startPositions = dragStartRef.current;
          landDrop(
            () => {
              setDirty((s) => {
                const n = new Set(s);
                moved.forEach((id) => n.add(id));
                return n;
              });
              if (serpRot && serpRot.id === d.id) {
                const t = tables.find((x) => x.table_id === d.id);
                if (t && (t.rotation_deg ?? 0) !== serpRot.rot) commitRotation(d.id, serpRot.rot);
              } else if (turned) {
                /* 🔄 The turn is saved WITH the spot it fits at, in one write per table — saved alone, a reload before
                   Save would draw the table turned at its old spot (the reason the weld and a set's turn do the same). */
                const nextPos: Record<string, LocalPos> = {};
                const nextRot: Record<string, number> = {};
                for (const id of moved) {
                  const t = tables.find((x) => x.table_id === id);
                  const at = positions[id];
                  if (t && at) {
                    nextPos[id] = at;
                    nextRot[id] = rotationOf(t);
                  }
                }
                // Where the drag began: the set's start layout, or the one table's start spot and the angle it was picked up at.
                persistGroupTransform(nextPos, nextRot, turned.snap ? snapBefore(turned.snap) : { pos: startPositions ?? {}, rot: { [d.id]: turned.from } });
              }
            });
        }
      } else {
        // A NON-table element moved (owner 2026-07-17 · universal draggability; it lands at once since 10 Dec 2026). The stage / dance floor / cocktail room carry a
        // footprint → route their release through the SHARED zone-drop rule (the
        // bypass this editor left open for markers); an invalid drop names what it
        // hit and returns to the drag-START centre. Entrances / service doors /
        // signs / booths carry no table-collision footprint (booths are perimeter-
        // clamped live) → place-anywhere, but every element still confirms-on-drop.
        const rectM = canvasRef.current?.getBoundingClientRect();
        const ms = markerStartRef.current;
        let zoneHit: DropHit | null = null;
        if (
          venueScaled &&
          rectM &&
          rectM.width > 0 &&
          (d.kind === 'stage' || d.kind === 'dance' || d.kind === 'cocktail')
        ) {
          const rectWH = { width: rectM.width, height: rectM.height };
          const cur =
            d.kind === 'stage' ? { x: stage.x, y: stage.y } : d.kind === 'dance' ? { x: dance.x, y: dance.y } : { x: cocktail.x, y: cocktail.y };
          const mz = movedZoneFootprint(d.kind, cur, rectWH);
          const tablePoses = tables.map((t) => {
            const idx = tables.findIndex((x) => x.table_id === t.table_id);
            const p = positions[t.table_id] ?? defaultGrid(idx, tables.length, !venueScaled);
            return poseAt(t, p.x, p.y, rectWH);
          });
          // The second room is a ROOM for a part (it may stand in it), never an obstacle; it stays one for tables.
          const otherZones = zonesFor(rectWH).filter((z) => z.id !== mz.id && z.id !== 'cocktail');
          // 🪑 The part keeps 0.05 m from a table (its stamped gap) and none from another part (owner 6 Dec 2026).
          zoneHit = zoneDropViolation(pxPerMeter ? { ...mz, gapPx: PART_TABLE_GAP_M * pxPerMeter } : mz, tablePoses, otherZones, { gapPx: gapPxNow(), partsGapPx: 0 });
        } else if (venueScaled && rectM && rectM.width > 0 && (d.kind === 'booth' || d.kind === 'sign' || d.kind === 'speakers')) {
          // 📐 A PART NEVER COVERS A TABLE (Room step): a booth, and a sized sign or speakers, are checked by the same
          // oracle as the stage — against the tables only (parts may stand beside each other).
          const pos =
            d.kind === 'speakers' ? { x: speakers.x, y: speakers.y } : d.kind === 'booth' ? booths.find((b) => b.booth_id === d.id) : signs.find((x) => x.sign_id === d.id);
          if (pos) {
            const at = 'x_pos' in pos ? { x: pos.x_pos, y: pos.y_pos } : pos;
            zoneHit = partCoversTable(d.kind, d.kind === 'speakers' ? null : d.id, at, null);
          }
        }
        if (zoneHit) {
          // Invalid → return the marker to its drag-START centre + named refusal.
          if (ms) {
            const p = ms.pos;
            if (d.kind === 'stage') setStage((s) => ({ ...s, x: p.x, y: p.y }));
            else if (d.kind === 'dance') setDance((dz) => ({ ...dz, x: p.x, y: p.y }));
            else if (d.kind === 'cocktail') setCocktail((c) => ({ ...c, x: p.x, y: p.y }));
            else if (d.kind === 'speakers') setSpeakers((sp) => ({ ...sp, x: p.x, y: p.y }));
            else if (d.kind === 'booth') setBooths((bs) => bs.map((b) => (b.booth_id === d.id ? { ...b, x_pos: p.x, y_pos: p.y } : b)));
            else if (d.kind === 'sign') setSigns((ss) => ss.map((x) => (x.sign_id === d.id ? { ...x, x_pos: p.x, y_pos: p.y } : x)));
          }
          sayDropRefused(zoneHit, true);
        } else {
          // Valid → it lands (`landDrop`). The marker is already at the drop spot (optimistic during drag); the
          // layer is marked dirty — one change on the chip until Done.
          const kind = d.kind;
          landDrop(
            () => {
              if (kind === 'booth') setBoothsDirty(true);
              else if (kind === 'sign') setSignsDirty(true);
              else setFloorDirty(true);
            });
        }
      }
    } else if (d && !d.moved && roomOnly && !roomPartsEditing && d.kind === 'booth' && booths.some((b) => b.booth_id === d.id && boothHasSupplier(b))) {
      // 🏪 2D is the room: a booth a booked supplier runs opens their card (the 3D walk's), not the booth's dock.
      clearSelection();
      setBoothCardId(d.id);
    } else if (d && !d.moved && !pickedId && !pickedGroupId && canEdit) {
      // A tap (no drag) selects the object → its verbs render in the Context Dock
      // (§1.4). Tables + every marker/booth/sign now share the one selection model
      // (the ambient ×/toggle scatter is gone). Tap-to-link stays retired.
      // 👆 A second tap on the same spot picks the one under it (`pickAgain`).
      const under = pickAgain(e ? e.clientX : d.sx, e ? e.clientY : d.sy, `${d.kind}:${d.id}`);
      keepStack(e ? e.clientX : d.sx, e ? e.clientY : d.sy, `${under.kind}:${under.id}`);
      const pk = { kind: under.kind as typeof d.kind, id: under.id };
      if (pk.kind === 'table') selectTable(pk.id);
      else if (pk.kind === 'booth') selectMarker('booth', pk.id);
      else if (pk.kind === 'sign') selectMarker('sign', pk.id);
      else if (pk.kind === 'vpart') selectMarker('vpart', pk.id);
      else if (
        pk.kind === 'stage' ||
        pk.kind === 'entrance' ||
        pk.kind === 'service' ||
        pk.kind === 'speakers' ||
        pk.kind === 'dance' ||
        pk.kind === 'cocktail'
      ) {
        selectMarker(pk.kind, null);
      }
    }
    if (e) pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (pointersRef.current.size === 0) panStartRef.current = null;
    // View settled after a pan/pinch — reposition the popup to its table.
    bumpOverlay((v) => v + 1);
  };

  const addEntrance = () => {
    setEntrance({ enabled: true, x: 50, y: 94, kind: 'door', depthM: 3 });
    // A linked cocktail room docks to the new entrance immediately.
    setCocktail((c) => (c.linked && c.enabled ? { ...c, ...dockCocktail(c, { x: 50, y: 94 }) } : c));
    setFloorDirty(true);
  };
  const removeEntrance = () => {
    setEntrance((en) => ({ ...en, enabled: false }));
    setFloorDirty(true);
  };
  const addServiceDoor = () => {
    setServiceDoor({ enabled: true, x: 97, y: 50 });
    setFloorDirty(true);
  };
  const removeServiceDoor = () => {
    setServiceDoor((sd) => ({ ...sd, enabled: false }));
    setFloorDirty(true);
  };
  /* 🏛 THE SIX VENUE PARTS — the rooms in metres (the hall, and the second room where the couple docked it). */
  const vroomsNow = (): VenueRooms =>
    venueRoomsOf({
      venue_width_m: venue.enabled ? venue.width : null,
      venue_length_m: venue.enabled ? venue.length : null,
      cocktail_enabled: cocktail.enabled,
      cocktail_x: cocktail.x,
      cocktail_y: cocktail.y,
      cocktail_w: cocktail.w,
      cocktail_h: cocktail.h,
    });
  /* 🧱 ROOM PARTS STAY INSIDE THE ROOM AND NEVER OVERLAP (controller ruling 10 Dec 2026 on the owner-approved seat plan
     redesign, part 3): a part dragged or resized into a wall stops at the wall, and into another part stops at that
     part's edge. Two parts may touch (owner 6 Dec 2026). ONE rule for every part, phone and computer alike (a finger
     and a mouse both arrive here): `lib/room-parts-stay-inside.ts`. The other parts are the no-table zones (`zonesFor`)
     drawn at the room's own size, so there is no second list of parts. A free board has no walls: null, the caller's
     own clamp stands. `zoneId` is the part's own zone: 'stage', 'dance', `booth<i>`, `sign-<id>`, 'speakers',
     `standing-<id>`, `tunnel-<id>`. 🔒 lib/room-parts-stay-inside.test.ts */
  const partZonesNow = () =>
    pxPerMeter && venueScaled ? zonesFor({ width: venue.width * pxPerMeter, height: venue.length * pxPerMeter }) : [];
  const partDragTo = (zoneId: string, x: number, y: number) =>
    pxPerMeter && venueScaled ? dragPartPct(vroomsNow(), partZonesNow(), pxPerMeter, zoneId, { x, y }) : null;
  const partResizeTo = (zoneId: string, to: { w: number; l: number }, anchor: ResizeAnchor = 'centre') =>
    pxPerMeter && venueScaled ? resizePartPct(vroomsNow(), partZonesNow(), pxPerMeter, zoneId, to, anchor) : null;
  /** The part a resize stopped at, in words ("the stage", "the Photo Booth"). */
  const partWordOf = (zoneId: string | null): string => {
    if (!zoneId) return 'another part';
    if (zoneId === 'stage') return 'the stage';
    if (zoneId === 'dance') return 'the dance floor';
    if (zoneId === 'speakers') return 'the speakers';
    if (zoneId.startsWith('sign-')) return 'a sign';
    if (zoneId.startsWith('standing-')) return 'a standing table';
    if (zoneId.startsWith('tunnel-')) return 'a tunnel';
    const b = zoneId.startsWith('booth') ? booths[Number(zoneId.slice(5))] : undefined;
    return b && b.booth_type !== 'unassigned' ? `the ${boothPresenceLabel(b)}` : 'a booth';
  };
  /** Why a part could not grow to the size asked: it reached a wall, or another part. */
  const sayResizeStopped = (what: string, stop: 'wall' | 'part' | null, partId: string | null) => {
    if (stop === 'wall') sayRefused(`The ${what} is against the wall. Move it into the room to make it bigger.`);
    else if (stop === 'part') sayRefused(`The ${what} is against ${partWordOf(partId)}. Move one of them to make it bigger.`);
  };
  /** 📐 A typed size for the stage or the dance floor (the Room size sheet): it grows about its middle until a wall or
   *  another part stops it, as the ½ m counters do. */
  const typeFloorSize = (kind: 'stage' | 'dance', axis: 'w' | 'l', m: number) => {
    const cur = kind === 'stage' ? stage : dance;
    const w = axis === 'w' ? Math.max(2, Math.min(100, (m / venue.width) * 100)) : cur.w;
    const h = axis === 'l' ? Math.max(2, Math.min(100, (m / venue.length) * 100)) : cur.h;
    const q = partResizeTo(kind, { w: (w / 100) * venue.width, l: (h / 100) * venue.length });
    const next = q ? { x: q.x, y: q.y, w: (q.w / venue.width) * 100, h: (q.l / venue.length) * 100 } : { w, h };
    if (kind === 'stage') setStage((st) => ({ ...st, ...next }));
    else setDance((dz) => ({ ...dz, ...next }));
    setFloorDirty(true);
  };
  const vpSelOf = (key: string | null | undefined): VenuePartSel | null => {
    if (!key) return null;
    const i = key.indexOf(':');
    return i > 0 ? { kind: key.slice(0, i) as VenuePartSel['kind'], id: key.slice(i + 1) } : null;
  };
  const vpKey = (sel: VenuePartSel) => `${sel.kind}:${sel.id}`;
  const newVpId = (p: string) => `${p}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
  /** A standing table or a tunnel never covers a table (the drop oracle, at its metre size). The truss never blocks. */
  const vpartsCoverTable = (next: VenuePartsState): DropHit | null => {
    if (!pxPerMeter) return null;
    const rooms = vroomsNow();
    const W = rooms.box.w;
    const D = rooms.box.d;
    const was = vpartsRef.current;
    for (const st of next.standing) {
      if (was.standing.some((o) => floorPieceUnmoved(o, st))) continue; // a turned piece is checked at its turned size
      const piece = floorPieceOf(st);
      const hit = partCoversTable('booth', null, { x: st.x, y: st.y }, { w: piece.w, l: piece.l });
      if (hit) return hit;
    }
    for (const t of next.tunnels) {
      // 🚇 On its door or free (`tunnelPlaceOf`, the one reader).
      const r = tunnelPlaceOf(rooms, next.doors, t)?.rect;
      if (!r) continue;
      const before = was.tunnels.find((o) => o.id === t.id);
      const oldR = before ? tunnelPlaceOf(rooms, was.doors, before)?.rect : null;
      if (oldR && oldR.x === r.x && oldR.y === r.y && oldR.w === r.w && oldR.h === r.h) continue;
      const hit = partCoversTable('booth', null, { x: ((r.x + r.w / 2) / W) * 100, y: ((r.y + r.h / 2) / D) * 100 }, { w: r.w, l: r.h });
      if (hit) return hit;
    }
    return null;
  };
  /** Commit a new state of the six parts: today's single Entrance / Service door follow the first Main / Service door
   *  of the hall (every reader of them — the 3D walk, the booth walls, the docked second room — keeps working). */
  const commitVparts = (next: VenuePartsState) => {
    setVparts(next);
    const leg = legacyDoorColumns(next.doors, next.tunnels);
    setEntrance((en) => ({
      ...en,
      enabled: leg.entrance_enabled,
      x: leg.entrance_x ?? en.x,
      y: leg.entrance_y ?? en.y,
      kind: leg.entrance_kind,
      depthM: leg.entrance_depth_m ?? en.depthM,
    }));
    setServiceDoor((sd) => ({ ...sd, enabled: leg.service_entrance_enabled, x: leg.service_entrance_x ?? sd.x, y: leg.service_entrance_y ?? sd.y }));
    setFloorSizes((fs) =>
      fs.entrance.w === (leg.entrance_width_m ?? null) && fs.service.w === (leg.service_entrance_width_m ?? null)
        ? fs
        : { ...fs, entrance: { ...fs.entrance, w: leg.entrance_width_m ?? null }, service: { ...fs.service, w: leg.service_entrance_width_m ?? null } },
    );
    if (leg.entrance_enabled && leg.entrance_x !== undefined && leg.entrance_y !== undefined) {
      const at = { x: leg.entrance_x, y: leg.entrance_y };
      setCocktail((c) => (c.linked && c.enabled ? { ...c, ...dockCocktail(c, at) } : c));
    }
    setFloorDirty(true);
  };
  /** A change from a part's dock: checked against the tables first, then against the other tunnels. */
  const changeVparts = (next: VenuePartsState) => {
    const hit = vpartsCoverTable(next);
    if (hit) return sayDropRefused(hit, true);
    if (newTunnelOverlap(vroomsNow(), vpartsRef.current, next)) return sayRefused(TUNNEL_ON_TUNNEL);
    commitVparts(next);
  };
  /* 🚇 A TUNNEL, FROM A DOOR OR ON OPEN WALL (owner 6 Dec 2026: *"on the door they can tap to link a tunnel or if there
     are no doors add a tunnel on an open space"*).
     · `doorId` — the door's own "Add tunnel": the tunnel leads to THAT door (a Service door becomes a Main door — guests
       walk through it — and the plan says so).
     · `null` — Add › Tunnel: a free Main door first; with none, a NEW door stands at the open spot on the hall's walls
       with the most clear floor, and the tunnel leads to it — the door and the tunnel in one change (one Undo).
     Either way the side and length are the longest clear floor in front of the door, up to the standard 6 m. */
  const addTunnelAt = (doorId: string | null) => {
    const cur = vpartsRef.current;
    const rooms = vroomsNow();
    const tunnelFor = (d: VenueDoor, doors: VenueDoor[]) => {
      let best: VenuePartsState['tunnels'][number] | null = null;
      for (const side of doorIsShared(rooms, d) ? (['out', 'in'] as const) : (['in'] as const)) {
        const t = { id: newVpId('tunnel'), doorId: d.id, side, widthM: TUNNEL_M.standardWidth, lengthM: Math.min(TUNNEL_M.standardLength, tunnelMaxLengthM(rooms, d, { side })) };
        // 🚇 The floor in front of another tunnel is taken floor too (review of #8829): never a tunnel on a tunnel.
        while (t.lengthM >= TUNNEL_M.minLength && (vpartsCoverTable({ ...cur, doors, tunnels: [...cur.tunnels, t] }) || tunnelOnTunnel(rooms, doors, cur.tunnels, t))) t.lengthM -= 0.5;
        if (t.lengthM >= TUNNEL_M.minLength && (!best || t.lengthM > best.lengthM)) best = t;
      }
      return best;
    };
    const commitTunnel = (doors: VenueDoor[], t: VenuePartsState['tunnels'][number], words: string | null) => {
      commitVparts({ ...cur, doors, tunnels: [...cur.tunnels, t] });
      const short = t.lengthM < TUNNEL_M.standardLength ? `It starts ${t.lengthM} m long: that is the clear floor in front of that door.` : null;
      const say = [words, short].filter(Boolean).join(' ');
      if (say) setNotice(say);
      return selectMarker('vpart', vpKey({ kind: 'tunnel', id: t.id }));
    };
    if (doorId) {
      const d = cur.doors.find((x) => x.id === doorId);
      if (!d) return;
      const had = cur.tunnels.find((t) => t.doorId === d.id);
      if (had) return selectMarker('vpart', vpKey({ kind: 'tunnel', id: had.id }));
      const main: VenueDoor = d.kind === 'main' ? d : { ...d, kind: 'main' };
      const doors = cur.doors.map((x) => (x.id === d.id ? main : x));
      const t = tunnelFor(main, doors);
      if (!t) {
        // 🚇 Refused because of a neighbour's tunnel, not the tables: clearing the floor would not help, so say what will.
        const sides: ReadonlyArray<'in' | 'out'> = doorIsShared(rooms, main) ? ['out', 'in'] : ['in'];
        const onTunnel = sides.some((side) =>
          tunnelOnTunnel(rooms, doors, cur.tunnels, { id: newVpId('tunnel'), doorId: main.id, side, widthM: TUNNEL_M.standardWidth, lengthM: TUNNEL_M.minLength }),
        );
        return sayRefused(onTunnel ? TUNNEL_ON_TUNNEL : 'No clear floor in front of this door for a tunnel. Clear the floor in front of it first.');
      }
      return commitTunnel(doors, t, d.kind === 'main' ? null : 'It is a Main door now: guests walk through the tunnel to it.');
    }
    // The free Main door with the longest clear floor.
    let best: VenuePartsState['tunnels'][number] | null = null;
    for (const d of cur.doors) {
      if (d.kind !== 'main' || cur.tunnels.some((t) => t.doorId === d.id)) continue;
      const t = tunnelFor(d, cur.doors);
      if (t && (!best || t.lengthM > best.lengthM)) best = t;
    }
    if (best) return commitTunnel(cur.doors, best, null);
    // No free door: a new one on open wall, where the floor in front is clearest (the first full-length spot wins).
    let pick: { door: VenueDoor; t: VenuePartsState['tunnels'][number] } | null = null;
    for (const spot of freeDoorSpots(rooms, cur.doors, newVpId('door'))) {
      const doors = [...cur.doors, spot];
      const t = tunnelFor(spot, doors);
      if (t && (!pick || t.lengthM > pick.t.lengthM)) pick = { door: spot, t };
      if (pick && pick.t.lengthM >= TUNNEL_M.standardLength) break;
    }
    if (!pick) return sayRefused('No open wall with clear floor for a tunnel. Clear some floor beside a wall first.');
    return commitTunnel([...cur.doors, pick.door], pick.t, 'A door was added for it on open wall: move it along the wall from the door’s bar.');
  };
  const addVpart = (k: 'door' | 'divider' | 'standing' | 'coffee' | 'chair' | 'tunnel' | 'truss') => {
    const cur = vpartsRef.current;
    const rooms = vroomsNow();
    if (k === 'door') {
      const d = addVenueDoor(rooms, cur.doors, newVpId('door'));
      if (!d) return sayRefused('No free spot on the hall’s walls. Remove a door or make a door narrower first.');
      commitVparts({ ...cur, doors: [...cur.doors, d] });
      return selectMarker('vpart', vpKey({ kind: 'door', id: d.id }));
    }
    if (k === 'divider') {
      const id = newVpId('divider');
      const n = addDivider(cur.sections, id, rooms.box.w);
      if (!n) return sayRefused('Every section is already at its narrowest (2 m).');
      commitVparts({ ...cur, sections: n });
      setNotice('Section divider added. Name the sections in Room size.');
      return selectMarker('vpart', vpKey({ kind: 'divider', id }));
    }
    if (k === 'tunnel') return addTunnelAt(null);
    if (k === 'standing' || k === 'coffee' || k === 'chair') {
      // In the second room when there is one (the Foyer's high tables, its lounge), else the hall's middle; the first
      // free spot. A coffee table or a chair is the same part with its kind (`floorPieceOf`).
      const kind = k === 'standing' ? null : k;
      const R = rooms.second ?? rooms.hall;
      const W = rooms.box.w;
      const D = rooms.box.d;
      const cx = R.x + R.w / 2;
      const cy = R.y + R.h / 2;
      for (let ring = 0; ring <= 12; ring += 1) {
        for (let a = 0; a < (ring ? 12 : 1); a++) {
          const ang = (a / 12) * Math.PI * 2;
          const xm = cx + Math.cos(ang) * ring * 1.2;
          const ym = cy + Math.sin(ang) * ring * 1.2;
          if (xm < R.x + 0.4 || xm > R.x + R.w - 0.4 || ym < R.y + 0.4 || ym > R.y + R.h - 0.4) continue;
          if (cur.standing.some((o) => Math.hypot((o.x / 100) * W - xm, (o.y / 100) * D - ym) < 1.2)) continue;
          const st = { id: newVpId(k), x: (xm / W) * 100, y: (ym / D) * 100, ...(kind ? { kind } : {}) };
          const next = { ...cur, standing: [...cur.standing, st] };
          if (vpartsCoverTable(next)) continue;
          commitVparts(next);
          return selectMarker('vpart', vpKey({ kind: 'standing', id: st.id }));
        }
      }
      return sayRefused('No free floor for it. Make room first.');
    }
    // The truss: over the dance floor when there is one (the Cale-Ice frame), else the hall's middle; standard size.
    const tr = { id: newVpId('truss'), x: dance.enabled ? dance.x : 50, y: dance.enabled ? dance.y : 50, widthM: TRUSS_STANDARD_M.w, lengthM: TRUSS_STANDARD_M.l, from: 'standard' as const };
    commitVparts({ ...cur, trusses: [...cur.trusses, tr] });
    return selectMarker('vpart', vpKey({ kind: 'truss', id: tr.id }));
  };
  /** "One more" beside the selected one — the same kind (a standing table, a coffee table or a chair). */
  const addStandingBeside = (id: string) => {
    const cur = vpartsRef.current;
    const o = cur.standing.find((x) => x.id === id);
    if (!o) return;
    const W = vroomsNow().box.w;
    const step = floorPieceOf(o).w + 0.8;
    for (const dx of [step, -step, 2 * step, -2 * step]) {
      const st = { id: newVpId(o.kind ?? 'standing'), x: o.x + (dx / W) * 100, y: o.y, ...(o.kind ? { kind: o.kind } : {}), ...(o.rot ? { rot: o.rot } : {}) };
      if (cur.standing.some((q) => Math.abs(q.x - st.x) < 1e-6 && Math.abs(q.y - st.y) < 1e-6)) continue;
      const next = { ...cur, standing: [...cur.standing, st] };
      if (vpartsCoverTable(next)) continue;
      commitVparts(next);
      return selectMarker('vpart', vpKey({ kind: 'standing', id: st.id }));
    }
    sayRefused('No free floor near it.');
  };
  const removeVpart = (key: string) => {
    const sel = vpSelOf(key);
    const cur = vpartsRef.current;
    if (!sel) return;
    let next: VenuePartsState = cur;
    let words = '';
    if (sel.kind === 'door') {
      const hadTunnel = cur.tunnels.some((t) => t.doorId === sel.id);
      next = { ...cur, doors: cur.doors.filter((d) => d.id !== sel.id), tunnels: cur.tunnels.filter((t) => t.doorId !== sel.id) };
      words = hadTunnel ? 'Door and its tunnel removed.' : 'Door removed.';
    } else if (sel.kind === 'divider') {
      const i = cur.sections.dividers.findIndex((d) => d.id === sel.id);
      const kept = cur.sections.names[i] ?? '';
      const gone = cur.sections.names[i + 1] ?? '';
      next = { ...cur, sections: removeDivider(cur.sections, sel.id) };
      words = `Divider removed. ${gone} joined ${kept}.`;
    } else if (sel.kind === 'tunnel') {
      next = { ...cur, tunnels: cur.tunnels.filter((t) => t.id !== sel.id) };
      words = 'Tunnel removed.';
    } else if (sel.kind === 'standing') {
      const gone = cur.standing.find((t) => t.id === sel.id);
      next = { ...cur, standing: cur.standing.filter((t) => t.id !== sel.id) };
      words = `${gone ? floorPieceOf(gone).label : 'Standing table'} removed.`;
    } else {
      next = { ...cur, trusses: cur.trusses.filter((t) => t.id !== sel.id) };
      words = 'Truss removed.';
    }
    commitVparts(next);
    setFloorNote({ text: words, undo: () => commitVparts(cur) });
  };
  /** A press on a part: a computer drags it (a tunnel too: it snaps onto a door or stands free); a phone taps it. */
  const onVpartPress = (sel: VenuePartSel) => (e: React.PointerEvent) => {
    const key = vpKey(sel);
    if (partPress('vpart', key) !== 'drag') return onTapDown('vpart', key)(e);
    if (stepsOn && seatStep !== 'room' && !foyerHolds('vpart', key)) return onTapDown('vpart', key)(e); // the tap still picks it (its menu says where it moves), like a table's hub
    if (stepsOn ? !touchTakes() : !canEdit) return;
    if (pickedId || pickedGroupId) {
      e.stopPropagation();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    beginDrag('vpart', key, e.clientX, e.clientY);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  /* 🚇 Where on a dragged tunnel the press landed, from its middle (canvas percent): a long tunnel grabbed at its end
     moves from its end, never jumping its middle under the finger. Set on the drag's first step. */
  const tunnelGrabRef = useRef<{ dx: number; dy: number } | null>(null);
  /** Why the dragged tunnel's last step was refused (null: it is where the finger is) — said when it is let go. */
  const tunnelRefusedRef = useRef<string | null>(null);
  /** Live drag (percent of the canvas): a door slides along its wall, a divider across the hall, a standing table and
   *  the truss anywhere, a tunnel onto a door or free (`tunnelDragTo`). Each step the engine refuses is not taken. */
  const moveVpart = (key: string, x: number, y: number) => {
    const sel = vpSelOf(key);
    if (!sel) return;
    const cur = vpartsRef.current;
    const rooms = vroomsNow();
    if (sel.kind === 'tunnel') {
      /* 🚇 THE TUNNEL MOVES (owner 8 Dec 2026: *"the tunnel doesn't move it needs to snap to doors. or free move to a
         space"*; *"the location of the tunnel is correct. the control to move it is wrong"* — outside only). Near a free
         Main door it snaps on, standing as tunnels stand (its own side); anywhere else it stands free, inside one room,
         never on another tunnel or a floor piece (`tunnelDragTo`). 🔒 lib/seat-plan-engine/a-tunnel-moves.test.ts */
      const t = cur.tunnels.find((o) => o.id === sel.id);
      if (!t) return;
      if (!tunnelGrabRef.current) {
        const r = tunnelPlaceOf(rooms, cur.doors, t)?.rect;
        tunnelGrabRef.current = r ? { dx: x - ((r.x + r.w / 2) / rooms.box.w) * 100, dy: y - ((r.y + r.h / 2) / rooms.box.d) * 100 } : { dx: 0, dy: 0 };
      }
      const g = tunnelGrabRef.current;
      const step = tunnelDragTo(rooms, cur, t, x - g.dx, y - g.dy);
      tunnelRefusedRef.current = step.refused ?? null;
      const next = step.next;
      /* 🧱 …and a tunnel stops at the edge of the other room parts (the stage, the dance floor, a booth): a step onto one
         is not taken, said when it is let go. A part it already stood on (an old plan) never holds it. */
      if (next && pxPerMeter && venueScaled) {
        const to = tunnelPlaceOf(rooms, cur.doors, next)?.rect;
        const was = tunnelPlaceOf(rooms, cur.doors, t)?.rect;
        const on = to
          ? obstaclesFromZones(partZonesNow(), pxPerMeter, `tunnel-${t.id}`).find(
              (o) => partsOverlap({ kind: 'rect', ...to }, o.shape) && !(was && partsOverlap({ kind: 'rect', ...was }, o.shape)),
            )
          : undefined;
        if (on) {
          tunnelRefusedRef.current = `A tunnel stops at the edge of ${partWordOf(on.id)}.`;
          return;
        }
      }
      if (next) setVparts({ ...cur, tunnels: cur.tunnels.map((o) => (o.id === t.id ? next : o)) });
      return;
    }
    if (sel.kind === 'door') {
      const dd = cur.doors.find((o) => o.id === sel.id);
      const R = dd ? roomRectOf(rooms, dd.room) : null;
      if (!dd || !R || R.w <= 0 || R.h <= 0) return;
      const xm = (x / 100) * rooms.box.w;
      const ym = (y / 100) * rooms.box.d;
      const horiz = dd.wall === 'top' || dd.wall === 'bottom';
      const at = Math.round((horiz ? (xm - R.x) / R.w : (ym - R.y) / R.h) * 1000) / 10;
      const next = { ...dd, at: Math.max(0, Math.min(100, at)) };
      if (doorsClash(rooms, cur.doors, next)) return;
      const doors = cur.doors.map((o) => (o.id === dd.id ? next : o));
      // 🚇 A door's tunnel slides with it, and stops at the next tunnel as the door stops at the next door.
      if (newTunnelOverlap(rooms, cur, { doors, tunnels: cur.tunnels })) return;
      setVparts({ ...cur, doors });
    } else if (sel.kind === 'divider') {
      const dv = cur.sections.dividers.find((o) => o.id === sel.id);
      if (!dv) return;
      const n = moveDivider(cur.sections, dv.id, ((x - dv.at) / 100) * rooms.box.w, rooms.box.w);
      if (n) setVparts({ ...cur, sections: n });
    } else {
      const cx = Math.max(-80, Math.min(180, x));
      const cy = Math.max(-80, Math.min(180, y));
      /* 🧱 A standing table, a coffee table or a chair stays inside the room it is let go in — the hall or the foyer,
         never half through a wall nor in the gap beside a narrower foyer (`keepFloorPieceInRoom`, the turn's own slide).
         A free board (no room size) has no walls to keep it in. */
      const inRoom = (o: VenuePartsState['standing'][number]) => (venueScaled ? keepFloorPieceInRoom(rooms, o) : o);
      if (sel.kind === 'standing') {
        /* 🧱 …and stops at another part's edge, as every room part does (`partDragTo`). The stop comes first, then the
           piece is kept in the room it is in, so it never slips through the hall's wall into the foyer. */
        const ruled = partDragTo(`standing-${sel.id}`, cx, cy);
        const placeAt = (cx: number, cy: number) =>
          setVparts({ ...cur, standing: cur.standing.map((o) => (o.id === sel.id ? inRoom({ ...o, x: cx, y: cy }) : o)) });
        placeAt(ruled?.x ?? cx, ruled?.y ?? cy);
      } else {
        /* 🧱 The truss hangs overhead, so it passes over every other part, but it stays inside the walls like them. */
        const W = rooms.box.w;
        const D = rooms.box.d;
        const tr = cur.trusses.find((o) => o.id === sel.id);
        let at = { x: cx, y: cy };
        if (tr && venueScaled && W > 0 && D > 0) {
          const shape = { kind: 'rect' as const, x: (tr.x / 100) * W - tr.widthM / 2, y: (tr.y / 100) * D - tr.lengthM / 2, w: tr.widthM, h: tr.lengthM };
          const c = centreOfShape(movePartInside(rooms, [], shape, { x: (cx / 100) * W, y: (cy / 100) * D }).shape);
          at = { x: (c.x / W) * 100, y: (c.y / D) * 100 };
        }
        setVparts({ ...cur, trusses: cur.trusses.map((o) => (o.id === sel.id ? { ...o, ...at } : o)) });
      }
    }
  };
  /** Release a dragged part: a standing table that would cover a table goes back; otherwise confirm-on-drop. */
  const releaseVpart = () => {
    const start = vpartsDragStart.current;
    vpartsDragStart.current = null;
    if (!start) return;
    const now = vpartsRef.current;
    const saved = vpartsRef.current;
    vpartsRef.current = start; // checked as a change from where the drag began
    const hit = vpartsCoverTable(now);
    vpartsRef.current = saved;
    if (hit) {
      setVparts(start);
      return sayDropRefused(hit, true);
    }
    if (newTunnelOverlap(vroomsNow(), start, now)) {
      setVparts(start);
      return sayRefused(TUNNEL_ON_TUNNEL);
    }
    /* 🚇 A dragged tunnel: where it landed is said with ONE Undo (on a door, or free), and a drag that stopped short of
       the finger says why it stopped — never a tunnel that silently will not follow. */
    const moved = now.tunnels.find((t) => {
      const was = start.tunnels.find((o) => o.id === t.id);
      return was && JSON.stringify(storedTunnelOf(was)) !== JSON.stringify(storedTunnelOf(t));
    });
    const stopped = tunnelRefusedRef.current;
    tunnelRefusedRef.current = null;
    if (!moved && stopped) {
      setVparts(start);
      return sayRefused(stopped);
    }
    landDrop(
      () => {
        commitVparts(vpartsRef.current);
        if (moved) {
          const where = moved.doorId === null ? 'Tunnel stands free here.' : 'Tunnel is on the door.';
          setFloorNote({ text: stopped ? `${where} It stopped short: ${stopped}` : where, undo: () => commitVparts(start) });
        }
      });
  };
  /* 🔊 Speakers land at the stage's side (the drawing's two boxes beside the stage); drag them where the DJ stands. */
  const addSpeakers = () => {
    setSpeakers({ enabled: true, x: Math.min(95, Math.max(5, stage.x + stage.w / 2 + 6)), y: Math.max(5, stage.y) });
    setFloorDirty(true);
  };
  const removeSpeakers = () => {
    setSpeakers((sp) => ({ ...sp, enabled: false }));
    setFloorDirty(true);
  };
  const addDanceFloor = () => {
    setDance((dz) => ({ ...dz, enabled: true }));
    setFloorDirty(true);
  };
  const removeDanceFloor = () => {
    setDance((dz) => ({ ...dz, enabled: false }));
    setFloorDirty(true);
  };
  const addCocktailArea = () => {
    // Enable + dock to the entrance door (when linked and an entrance exists).
    const docked =
      cocktail.linked && entrance.enabled
        ? dockCocktail({ x: cocktail.x, y: cocktail.y, w: cocktail.w, h: cocktail.h }, entrance)
        : { x: cocktail.x, y: cocktail.y };
    setCocktail((c) => ({ ...c, enabled: true, x: docked.x, y: docked.y }));

    // Seed a default "Front Desk" registration booth in the room (idempotent —
    // never double-seeds across local state + the last-fetched prop).
    if (![...booths, ...boothsProp].some((b) => b.booth_type === 'registration_desk')) {
      tmpBoothSeq.current += 1;
      const id = `tmp-${tmpBoothSeq.current}`;
      setBooths((bs) => [
        ...bs,
        {
          booth_id: id,
          event_id: eventId,
          booth_type: 'registration_desk' as BoothType,
          label: 'Front Desk',
          x_pos: docked.x,
          y_pos: docked.y,
          sort_order: bs.length,
          zone: 'cocktail',
          event_vendor_id: null,
          offerings: null,
        },
      ]);
      setBoothsDirty(true);
    }

    // Seed a default "Restrooms" wayfinding sign (idempotent) — placed near the
    // entrance, clamped on-canvas (signs are 0–100), pointing right by default.
    if (signs.length === 0 && signsProp.length === 0) {
      const cl = (n: number) => Math.max(4, Math.min(96, n));
      tmpSignSeq.current += 1;
      setSigns((ss) => [
        ...ss,
        {
          sign_id: `tmp-${tmpSignSeq.current}`,
          event_id: eventId,
          label: 'Restrooms',
          x_pos: cl(entrance.enabled ? entrance.x + 10 : 75),
          y_pos: cl(entrance.enabled ? Math.min(96, entrance.y) : 88),
          rotation_deg: 90,
          sort_order: ss.length,
        },
      ]);
      setSignsDirty(true);
    }

    setFloorDirty(true);
  };
  const removeCocktailArea = () => {
    setCocktail((c) => ({ ...c, enabled: false }));
    setFloorDirty(true);
  };
  // Toggle the cocktail room's dock mode. Linking re-docks to the entrance;
  // unlinking leaves the room where it is so the couple can free-place it.
  const toggleCocktailLink = () => {
    setCocktail((c) => {
      const linked = !c.linked;
      if (linked && entrance.enabled) return { ...c, linked, ...dockCocktail(c, entrance) };
      return { ...c, linked };
    });
    setFloorDirty(true);
  };
  // Add a vendor booth. Sized room → it spawns onto the nearest legal
  // perimeter spot (bottom-centre bias), never mid-room. Free venue → into the
  // tidy row behind the tables (no walls to hug); the couple drags from there.
  // Place-then-pick (owner-directed 2026-06-13): one click drops a BLANK pin;
  // the couple taps it to choose which booth it is. Placement is the same
  // wall/free logic — only the type starts 'unassigned'. The picker opens
  // immediately so the next step is obvious.
  /** 🍽 Buffet (Room step; controller ruling 2 Dec, no migration): a 'custom' booth labelled "Buffet". */
  const addBooth = (preset?: { type: Exclude<BoothType, 'unassigned'>; label: string }) => {
    // 🏪 The ONE cap the save takes (`FLOOR_BOOTHS_MAX`): the ＋ stays pressable and says why it adds nothing.
    if (booths.length >= FLOOR_BOOTHS_MAX) return sayRefused(BOOTHS_AT_CAP_WORDS);
    const p = venueScaled
      ? clampBoothToPerimeter(
          50,
          96,
          boothFp(),
          booths.map((b) => ({ x: b.x_pos, y: b.y_pos })),
        )
      : freeBoothSlots({ x: stage.x, y: stage.y }, tablePointsNow(), booths.length + 1)[booths.length] ?? {
          x: stage.x,
          y: 90,
        };
    tmpBoothSeq.current += 1;
    const id = `tmp-${tmpBoothSeq.current}`;
    setBooths((bs) => [
      ...bs,
      {
        booth_id: id,
        event_id: eventId,
        booth_type: preset?.type ?? 'unassigned',
        label: preset?.label ?? 'New booth',
        x_pos: p.x,
        y_pos: p.y,
        sort_order: bs.length,
        // Zone is re-derived from geometry on save; couple-placed booths carry
        // no vendor link.
        zone: inCocktail(p.x, p.y) ? 'cocktail' : 'reception',
        event_vendor_id: null,
        offerings: null,
      },
    ]);
    setBoothsDirty(true);
    // Select the new pin → its dock opens with the type-picker as the panel
    // (place-then-pick, now via the Context Dock · §1.4).
    selectMarker('booth', id);
  };
  // Assign / change a booth's type from the picker's "Stations" section (a
  // NON-vendor fixture like Front Desk / Custom). Picking a fixture UN-LINKS any
  // booked vendor the booth carried (event_vendor_id → null), so a station is
  // never mistaken for a vendor booth. The label follows the type unless the
  // couple has renamed it to something off-catalog.
  const setBoothType = (boothId: string, type: Exclude<BoothType, 'unassigned'>) => {
    const catalogLabels = new Set<string>([
      'New booth',
      ...BOOTH_CATALOG.map((b) => b.label),
    ]);
    const newLabel = BOOTH_CATALOG.find((b) => b.type === type)?.label ?? 'Booth';
    setBooths((bs) =>
      bs.map((b) =>
        b.booth_id === boothId
          ? {
              ...b,
              booth_type: type,
              label: catalogLabels.has(b.label) ? newLabel : b.label,
              // Fixture path un-links any previously-linked vendor.
              event_vendor_id: null,
            }
          : b,
      ),
    );
    setBoothsDirty(true);
    // Keep the popover open after picking a type so the couple can (optionally)
    // type the offerings copy in the same sheet — the field lives below the list.
  };
  // Link a booth to a BOOKED vendor from the picker's "Your booked vendors"
  // section: the booth type + label follow the vendor (category → 2D icon +
  // footprint via boothTypeForVendorCategory; name → label), and
  // event_vendor_id carries the link that fetchBooths joins for the 3D card.
  const setBoothVendor = (boothId: string, vendor: BoothVendorOption) => {
    const type = boothTypeForVendorCategory(vendor.category);
    setBooths((bs) =>
      bs.map((b) =>
        b.booth_id === boothId
          ? {
              ...b,
              booth_type: type,
              label: vendor.vendor_name,
              event_vendor_id: vendor.vendor_id,
            }
          : /* 🏪 A supplier shows at ONE booth: picked here, the booth that showed them lets go (it becomes an open
               booth again, to pick for), so "At Booth 2 · moves here" is what happens (decision 4, 9 Dec 2026). */
            b.event_vendor_id === vendor.vendor_id
            ? { ...b, booth_type: 'unassigned', label: 'New booth', event_vendor_id: null }
            : b,
      ),
    );
    setBoothsDirty(true);
  };
  /** 🏷 A booth's own name (a custom booth prints it on the plan and the print, decision 3). Empty keeps the old name. */
  const renameBooth = (boothId: string, label: string) => {
    const next = label.trim().slice(0, BOOTH_LABEL_MAX);
    if (!next) return;
    setBooths((bs) => bs.map((b) => (b.booth_id === boothId ? { ...b, label: next } : b)));
    setBoothsDirty(true);
  };
  // Edit a booth's guest-facing "offerings" copy (what it serves) — surfaced on
  // the 3D venue-walk booth card. Trimmed/capped on save (server + DB CHECK);
  // here we hard-cap the raw input at 280 so the counter can't run negative.
  const setBoothOfferings = (boothId: string, offerings: string) => {
    const next = offerings.slice(0, 280);
    setBooths((bs) =>
      bs.map((b) => (b.booth_id === boothId ? { ...b, offerings: next.length > 0 ? next : null } : b)),
    );
    setBoothsDirty(true);
  };
  const removeBooth = (boothId: string) => {
    setBooths((bs) => bs.filter((b) => b.booth_id !== boothId));
    setBoothsDirty(true);
    setSelMarker((cur) => (cur?.kind === 'booth' && cur.id === boothId ? null : cur));
  };
  // Serialize local booth state for the server (tmp ids become inserts).
  const boothsPayload = (bs: FloorBoothRow[]) =>
    JSON.stringify(
      bs.map((b, i) => ({
        booth_id: b.booth_id.startsWith('tmp-') ? null : b.booth_id,
        booth_type: b.booth_type,
        label: b.label,
        x_pos: b.x_pos,
        y_pos: b.y_pos,
        sort_order: i,
        // Geometry decides the zone: a booth dropped inside the cocktail room
        // is a cocktail booth, otherwise reception.
        zone: inCocktail(b.x_pos, b.y_pos) ? 'cocktail' : 'reception',
        event_vendor_id: b.event_vendor_id ?? null,
        // Guest-facing "what this booth serves" copy for the 3D walk card.
        offerings: b.offerings ?? null,
        // 📐 Its size (null = the default footprint).
        width_m: b.width_m ?? null,
        length_m: b.length_m ?? null,
        // ⭕ Venue part 4 (5 Dec): Rectangle or Round.
        shape: b.shape ?? 'rect',
      })),
    );

  // Wayfinding signs — serialize for the replace-all saveSigns (tmp ids → null).
  const signsPayload = (ss: FloorSignRow[]) =>
    JSON.stringify(
      ss.map((s, i) => ({
        sign_id: s.sign_id.startsWith('tmp-') ? null : s.sign_id,
        label: s.label,
        x_pos: s.x_pos,
        y_pos: s.y_pos,
        rotation_deg: s.rotation_deg,
        sort_order: i,
        width_m: s.width_m ?? null,
        length_m: s.length_m ?? null,
      })),
    );
  const addSign = () => {
    if (signs.length >= FLOOR_SIGNS_MAX) return sayRefused(SIGNS_AT_CAP_WORDS);
    tmpSignSeq.current += 1;
    setSigns((ss) => [
      ...ss,
      {
        sign_id: `tmp-${tmpSignSeq.current}`,
        event_id: eventId,
        label: 'Restrooms',
        x_pos: 50,
        y_pos: 50,
        rotation_deg: 90,
        sort_order: ss.length,
      },
    ]);
    setSignsDirty(true);
  };
  // Sign rotation — 45° coarse steps (verdict §2, signage tier), now via the
  // dock cluster (⟲/⟳). `rotateSign` keeps the +45° default; `rotateSignBy`
  // takes a signed delta for the ⟲ button.
  const rotateSignBy = (signId: string, delta: number) => {
    setSigns((ss) =>
      ss.map((s) =>
        s.sign_id === signId ? { ...s, rotation_deg: (((s.rotation_deg + delta) % 360) + 360) % 360 } : s,
      ),
    );
    setSignsDirty(true);
  };
  const relabelSign = (signId: string, label: string) => {
    const v = label.trim().slice(0, 40);
    if (!v) return;
    setSigns((ss) => ss.map((s) => (s.sign_id === signId ? { ...s, label: v } : s)));
    setSignsDirty(true);
  };
  const removeSign = (signId: string) => {
    setSigns((ss) => ss.filter((s) => s.sign_id !== signId));
    setSignsDirty(true);
    setSelMarker((cur) => (cur?.kind === 'sign' && cur.id === signId ? null : cur));
  };

  // ── Context Dock selection (verdict §1.4) — table ⇄ marker are mutually
  //    exclusive; tap toggles selection. Selecting one clears the other. ────────
  const selectTable = (id: string) => {
    setSelMarker(null);
    setHighlightId((cur) => (cur === id ? null : id));
  };
  const selectMarker = (kind: MarkerKind, id: string | null = null) => {
    setHighlightId(null);
    setSelMarker((cur) => (cur && cur.kind === kind && cur.id === id ? null : { kind, id }));
  };
  const clearSelection = () => {
    setHighlightId(null);
    setSelMarker(null);
  };
  /* 📐 THE SIZE A PART IS STORED AT (null = its default footprint), and the one place a size changes. */
  const storedPartSize = (kind: SizedPart, id: string | null): { w: number | null; l: number | null } => {
    if (kind === 'booth') {
      const b = booths.find((x) => x.booth_id === id);
      return { w: b?.width_m ?? null, l: b?.length_m ?? null };
    }
    if (kind === 'sign') {
      const sg = signs.find((x) => x.sign_id === id);
      return { w: sg?.width_m ?? null, l: sg?.length_m ?? null };
    }
    return floorSizes[kind];
  };
  /** Would this part, at this spot and size, cover a table? The stage's oracle (`zoneDropViolation`), tables only.
   *  Only parts with a length have a footprint: a door is part of the wall. */
  const partCoversTable = (kind: SizedPart, id: string | null, at: { x: number; y: number }, size: { w: number; l: number } | null): DropHit | null => {
    if (!pxPerMeter || !partHasLength(kind)) return null;
    if (kind !== 'booth' && !size && storedPartSize(kind, id).w === null) return null; // an unsized sign / speakers
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return null;
    const rectWH = { width: rect.width, height: rect.height };
    const sz = size ?? partSizeOf(kind, storedPartSize(kind, id));
    const zone: OracleZone = { id: `part-${kind}`, x: (at.x / 100) * rect.width, y: (at.y / 100) * rect.height, w: sz.w * pxPerMeter, h: sz.l * pxPerMeter };
    const poses = tables.map((t, idx) => {
      const p = positions[t.table_id] ?? defaultGrid(idx, tables.length, !venueScaled);
      return poseAt(t, p.x, p.y, rectWH);
    });
    // 🪑 A part keeps 0.05 m from a table (owner 6 Dec 2026), and none from another part (none are checked here).
    return zoneDropViolation({ ...zone, gapPx: PART_TABLE_GAP_M * pxPerMeter }, poses, [], { gapPx: 0, partsGapPx: 0 });
  };
  const PART_WORD: Record<SizedPart, string> = { booth: 'booth', sign: 'sign', speakers: 'speakers', entrance: 'entrance', service: 'service door' };
  /** One ½ m step on one side of the selected part — refused, with the table it would cover, when it would cover one. */
  const resizePart = (kind: SizedPart, id: string | null, axis: 'w' | 'l', dir: 1 | -1) => {
    if (!canEdit) return;
    const cur = partSizeOf(kind, storedPartSize(kind, id));
    if (!canStepPartSize(cur[axis], dir)) return;
    const next = { ...cur, [axis]: stepPartSize(cur[axis], dir) };
    const at =
      kind === 'booth'
        ? (() => { const b = booths.find((x) => x.booth_id === id); return b ? { x: b.x_pos, y: b.y_pos } : null; })()
        : kind === 'sign'
          ? (() => { const sg = signs.find((x) => x.sign_id === id); return sg ? { x: sg.x_pos, y: sg.y_pos } : null; })()
          : kind === 'speakers'
            ? { x: speakers.x, y: speakers.y }
            : null;
    /* 🧱 Growing, the room-parts rule holds it: against a wall it slides inward as it grows; a ½ m step that would take it
       through a wall or into another part is not taken, and says which (`partResizeTo`). */
    const zoneId =
      kind === 'booth'
        ? (() => { const i = booths.findIndex((x) => x.booth_id === id); return i >= 0 ? `booth${i}` : null; })()
        : kind === 'sign' ? `sign-${id}` : kind === 'speakers' ? 'speakers' : null;
    const ruled = dir === 1 && at && zoneId ? partResizeTo(zoneId, next) : null;
    if (ruled && ruled.stop) {
      sayResizeStopped(PART_WORD[kind], ruled.stop, ruled.partId);
      return;
    }
    // 📐 The footprint stays inside the walls: a part against a wall slides inward as it grows (a measured room only).
    const inRoom = ruled
      ? { x: ruled.x, y: ruled.y }
      : at && venueScaled && partHasLength(kind) ? keepPartInRoom(at, next, { w: venue.width, l: venue.length }) : at;
    if (at && !inRoom) {
      sayRefused(`That size is bigger than the room. Make the room bigger or the ${PART_WORD[kind]} smaller.`);
      return;
    }
    const moved = inRoom && at && (inRoom.x !== at.x || inRoom.y !== at.y) ? inRoom : null;
    if (dir === 1 && inRoom) {
      const hit = partCoversTable(kind, id, inRoom, next);
      if (hit) {
        const t = hit.otherId ? tables.find((x) => x.table_id === hit.otherId) : null;
        sayRefused(`That size would cover ${t ? t.table_label : 'a table'}. Move the table or the ${PART_WORD[kind]} first.`);
        return;
      }
    }
    const w = next.w;
    const l = partHasLength(kind) ? next.l : null;
    if (kind === 'booth') {
      setBooths((bs) => bs.map((b) => (b.booth_id === id ? { ...b, width_m: w, length_m: l, ...(moved ? { x_pos: moved.x, y_pos: moved.y } : {}) } : b)));
      setBoothsDirty(true);
    } else if (kind === 'sign') {
      setSigns((ss) => ss.map((x) => (x.sign_id === id ? { ...x, width_m: w, length_m: l, ...(moved ? { x_pos: moved.x, y_pos: moved.y } : {}) } : x)));
      setSignsDirty(true);
    } else {
      setFloorSizes((fs) => ({ ...fs, [kind]: { w, l } }));
      if (moved && kind === 'speakers') setSpeakers((sp) => ({ ...sp, x: moved.x, y: moved.y }));
      setFloorDirty(true);
    }
  };
  /** The selected part's W and L, ½ m a press (the drawing's "W/L ± ½ m") — the house Counter, one per side. */
  const partSizeDock = (kind: SizedPart, id: string | null) => {
    const sz = partSizeOf(kind, storedPartSize(kind, id));
    const word = PART_WORD[kind];
    const side = (axis: 'w' | 'l', name: string) => (
      <span className="inline-flex shrink-0 items-center gap-1">
        <span aria-hidden className="text-sn-xs font-semibold text-ink/60">{axis === 'w' ? 'W' : 'L'}</span>
        <Counter
          label={`${name} of the ${word}, in metres`}
          data={`part-${axis}`}
          value={sz[axis]}
          onLess={() => resizePart(kind, id, axis, -1)}
          onMore={() => resizePart(kind, id, axis, 1)}
          lessDisabled={!canEdit || !canStepPartSize(sz[axis], -1)}
          moreDisabled={!canEdit || !canStepPartSize(sz[axis], 1)}
          lessLabel={canStepPartSize(sz[axis], -1) ? `Half a metre ${axis === 'w' ? 'narrower' : 'shorter'}` : 'Already the smallest (0.5 m)'}
          moreLabel={canStepPartSize(sz[axis], 1) ? `Half a metre ${axis === 'w' ? 'wider' : 'longer'}` : 'Already the largest (60 m)'}
        />
      </span>
    );
    return (
      <span className="flex shrink-0 flex-wrap items-center gap-2" data-seat-part-size={kind} title={partSizeWords(kind, sz)}>
        {side('w', 'Width')}
        {partHasLength(kind) ? side('l', 'Length') : null}
      </span>
    );
  };
  // Remove the selected marker/booth/sign from the dock (§1.4). Stage has no
  // remove (honest permanence).
  const removeSelectedMarker = () => {
    const m = selMarker;
    if (!m) return;
    if (m.kind === 'dance') removeDanceFloor();
    else if (m.kind === 'cocktail') removeCocktailArea();
    else if (m.kind === 'entrance') removeEntrance();
    else if (m.kind === 'service') removeServiceDoor();
    else if (m.kind === 'speakers') removeSpeakers();
    else if (m.kind === 'booth' && m.id) removeBooth(m.id);
    else if (m.kind === 'sign' && m.id) removeSign(m.id);
    else if (m.kind === 'vpart' && m.id) removeVpart(m.id);
    setSelMarker(null);
  };

  // 🪑 IS THE PLAN ON SCREEN? Details keeps an item's body mounted once opened
  // (hidden while another item — or a stage — shows), so this editor can be
  // alive and unseen. Unseen, it holds no selection and hears no key: a
  // Backspace typed on another item must never delete a table left selected
  // here. Under the 3D lab, the 2D selection is not showing either.
  const maker = useMaker();
  /* 🗂 R4: in Guests › Seats the plan IS the view — it is on screen whenever it is drawn (no other item hides it). */
  const inGuests = details?.host === 'guests';
  /* ⇅ R4 slice 1 · THE GUESTS LENS (`guests-lens.tsx`): in Guests › Seats, while Seats is the view on screen, the shared
     Show and this view's search DIM the faces they leave out — on the list and on the plan — and the plan draws THE
     thumb row into the Guests screen's seat. Null anywhere else (the Studio keeps its own chrome). */
  const lens = useGuestsLens('seats');
  const [seatQ, setSeatQ] = useState('');
  const seatQTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (seatQTimer.current) clearTimeout(seatQTimer.current);
  }, []);
  const seatFound = useMemo(() => (lens && seatQ ? lens.find(seatQ) : null), [lens, seatQ]);
  /* 🔎 SEAT PLAN C · FIND SHOWS THE SEAT (drawing `prototypes/seating_later_2026-11-27/` C): Enter goes to the first
     guest the words find, and each Enter after it steps to the next ("1 of 4" in the field). On 2D the found guest's SEAT
     lights — two pulses, then it stays lit — under a pill "Name · Table · Seat N" that opens their table. */
  const [found, setFound] = useState<{ words: string; at: number; tick: number } | null>(null);
  /** The last Find whose pulse played — a chair redrawn by a zoom lights again, but never pulses again. */
  const pulsedTick = useRef(0);
  const foundList = useMemo(() => (seatFound ? guests.filter((g) => seatFound.has(g.guest_id)) : []), [guests, seatFound]);
  const foundAt = found && found.words === seatQ && foundList.length ? found.at % foundList.length : 0;
  const foundGuest = found && found.words === seatQ ? (foundList[foundAt] ?? null) : null;
  /** A face the shared Show or the typed words leave out — drawn faint, never hidden (its seat is still taken). */
  const seatDim = (guestId: string): boolean => Boolean(lens) && (!lens!.shows(guestId) || (seatFound !== null && !seatFound.has(guestId)));
  /* 🗂 R4: is the 3D room the view? In Guests it is a client switch over the room streamed with the page; in the Maker
     (no longer drawn) it was the address re-read with the lab in it. */
  const [show3d, setShow3d] = useState(inGuests ? details?.open3d === true : Boolean(details?.lab));
  /* 🎞 2D ↔ 3D glide (owner 4 Dec, `lib/seat-plan-glide.ts`): on the way back to 2D the room stays up — fading — until
     its camera has landed on the top view; the 2D plan is already live underneath. */
  const [leaving3d, setLeaving3d] = useState(false);
  const room3dRef = useRef<HTMLDivElement>(null);
  const glideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const in3d = inGuests ? show3d && Boolean(details?.lab) : Boolean(details?.lab);
  /* 🗺 SEATS 2D IS THE ROOM, LIST IS THE PEOPLE (owner 2026-11-01, DECISION_LOG — supersedes the same-day "2D does the
     same"): in Guests › Seats the 2D plan edits the ROOM only. A tap on a table only SELECTS it (drag to move) and its
     verbs are one slim bar in the thumb row (Rotate · Shape ▾ · Seats − N + · ⋯) — never the full table sheet over the
     map. No guest list here: names show at their seats. ✱ Superseded in part (owner, 14 Dec 2026): a tap on a CHAIR is
     the chair's — the guest's card (Remove · Swap) or Pick a guest (`chairUnder` → `tapChair`, 🔒
     lib/the-plan-chairs-take-a-tap.test.ts); a drag on one still pans the room. The picked table drags, on a phone too
     (`tablePress`). Seats › List holds the people.
     A booth a booked supplier runs opens the supplier card (the 3D walk's `BoothVendorCard`).
     🔒 lib/seats-2d-is-the-room.test.ts */
  const roomOnly = inGuests && !in3d && view === 'plan';
  /** 🏪 The Room step while editing: a booked supplier's booth is a part to size and move (controller, 3 Dec). */
  const roomPartsEditing = stepsOn && seatStep === 'room' && canEdit;
  /* 👁 EACH STEP SHOWS ITS OWN THINGS; THE REST GOES LIGHT (owner 6 Dec 2026: *"when on tables, room elements look
     lighter (transparent). then when on room, elements look normal but tables look lighter"* · *"on people only have
     the tables that accept people be visible and the rest transparent"*). Room: the parts at full strength, every table
     light. Tables: the tables, the parts light. People: only a table with a free seat (a serpentine counts all its
     pieces' seats), every full table and every part light. Look only — what a step can press is unchanged. */
  const roomPartsFaded = stepsOn && roomOnly && seatStep !== 'room';
  /* 📐 THE ROOM IS SIZED ON THE ROOM STEP (owner 10 Dec 2026: *"room elements cannot resize when on tables. they should be
     when on rooms. check it on browser"*). On Room the stage, dance floor and cocktail area and the room's walls wear
     their ↘ grips, on a phone and a computer alike; on Tables and People no part shows a grip — those steps are for
     tables. Without the steps (the editor on its own) the grips stay. 🔒 seating/_components/one-floating-thing-at-a-time.test.ts */
  const partGrips = !stepsOn || seatStep === 'room';
  // 👥 Tables fade only in Room (where they do not move). People left the plan (10 Dec 2026), so no "full" fade there.
  const tableFaded = stepsOn && roomOnly && seatStep === 'room';
  /* 🪪 "On the cards" (Faces · Names) left with the People step's table cards (seat plan 2a, 10 Dec 2026): People is
     the Guests list now, so there is no card look to pick. */
  const [boothCardId, setBoothCardId] = useState<string | null>(null);
  /** 🏪 The booth whose supplier picker is open (owner 8 Dec 2026: *"the whole seatplan is covered"*). Closed, the
   *  booth's bar is ONE row and the plan stays clear; "Pick a supplier" opens the list in a Sheet. */
  const [boothPickId, setBoothPickId] = useState<string | null>(null);
  /** The slim bar's ⋯ › Name… — the bar shows the table's name row until it is kept. */
  const [renamingTable, setRenamingTable] = useState<string | null>(null);
  const seatPlanShowing =
    !details ||
    (inGuests && !in3d) ||
    (maker?.selection?.kind === 'tool' && maker.selection.key === 'details' && maker.detailsItem === 'seating' && !details.lab);
  // Leaving the plan for another Details item saves a dirty layout first — the
  // cross-projection rule's "auto-save on switch" (the 3D switch already does).
  const saveOnHideRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (seatPlanShowing) return;
    setHighlightId(null);
    setSelMarker(null);
    setPickedId(null);
    setPickedGroupId(null);
    saveOnHideRef.current();
  }, [seatPlanShowing]);

  // Canvas keyboard parity (verdict §1.2): Delete/Backspace deletes the selected
  // object (same confirms); Esc exits edit-chairs, else deselects. Ignored while
  // typing in a field so the name / degree inputs keep their own key handling.
  /* ⌨ THE COMPUTER'S KEYS ON THE 2D PLAN (drawing PR #8920 § 3, "Phone versus computer": R turn · Tab next piece · `/`
     Find; Esc and Delete above them already). Read fresh at the key press (`planKeysRef`, set after the handlers exist),
     so this listener keeps its own deps. */
  const planKeysRef = useRef<(e: KeyboardEvent) => boolean>(() => false);
  useEffect(() => {
    if (view !== 'plan' || !seatPlanShowing) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing =
        !!el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          el.isContentEditable);
      if (typing) return;
      if (planKeysRef.current(e)) {
        e.preventDefault();
        return;
      }
      if (e.key === 'Escape') {
        if (editChairs) {
          setEditChairs(false);
          e.preventDefault();
          return;
        }
        if (highlightId || selMarker) {
          clearSelection();
          e.preventDefault();
        }
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && canEdit) {
        if (highlightId) {
          const t = tables.find((x) => x.table_id === highlightId);
          if (t) {
            requestRemoveTable(t);
            e.preventDefault();
          }
        } else if (selMarker && selMarker.kind !== 'stage') {
          removeSelectedMarker();
          e.preventDefault();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, editChairs, highlightId, selMarker, canEdit, tables, seatPlanShowing]);

  // SE resize grip for the stage / dance-floor rects. NW-corner anchored: the
  // grip drags the bottom-right corner; the centre shifts by half the delta so
  // the top-left edge stays put. Self-contained pointer capture on the grip.
  const onRectGripDown = (kind: 'stage' | 'dance' | 'cocktail') => (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const cur = kind === 'stage' ? stage : kind === 'cocktail' ? cocktail : dance;
    rectDragRef.current = {
      kind,
      startX: cur.x,
      startY: cur.y,
      startW: cur.w,
      startH: cur.h,
      sx: e.clientX,
      sy: e.clientY,
    };
  };
  const onRectGripMove = (e: React.PointerEvent) => {
    const r = rectDragRef.current;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!r || !rect || rect.width === 0) return;
    e.stopPropagation();
    const dW = ((e.clientX - r.sx) / zoomRef.current / rect.width) * 100;
    const dH = ((e.clientY - r.sy) / zoomRef.current / rect.height) * 100;
    let { x, y, w, h } = resizeFromCorner({ x: r.startX, y: r.startY, w: r.startW, h: r.startH }, dW, dH);
    /* 🧱 The stage and the dance floor stop growing at a wall and at another part's edge (the corner it is not holding
       stays put; a round floor grows about its middle). The second room is a room, not a part: it is not held here. */
    if (r.kind !== 'cocktail') {
      const q = partResizeTo(r.kind, { w: (w / 100) * venue.width, l: (h / 100) * venue.length }, 'top-left');
      if (q) {
        x = q.x;
        y = q.y;
        w = (q.w / venue.width) * 100;
        h = (q.l / venue.length) * 100;
      }
    }
    if (r.kind === 'stage') setStage({ x, y, w, h });
    else if (r.kind === 'cocktail')
      setCocktail((c) => {
        const next = { ...c, x, y, w, h };
        // While linked, keep the resized room's near edge GAP off the door.
        return c.linked && entrance.enabled ? { ...next, ...dockCocktail(next, entrance) } : next;
      });
    else setDance((dz) => ({ ...dz, x, y, w, h }));
    setFloorDirty(true);
  };
  const onRectGripUp = (e: React.PointerEvent) => {
    e.stopPropagation();
    rectDragRef.current = null;
  };

  // Venue wall handles (to-scale mode): drag the right/bottom edge or the SE
  // corner to resize the ROOM. px→metres uses the scale FROZEN at grab time —
  // the canvas itself resizes during the drag, so reading it live would feed
  // back into the math. Auto-place is paused during the drag (wallDragRef) and
  // re-resolves once on release (wallSettled).
  const onWallGripDown = (edge: 'e' | 's' | 'se') => (e: React.PointerEvent) => {
    if (!pxPerMeter) return;
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    wallDragRef.current = {
      edge,
      startW: venue.width,
      startL: venue.length,
      sx: e.clientX,
      sy: e.clientY,
      // On-screen pixels per metre at the zoom the room is drawn at, so the wall follows the finger.
      ppm: pxPerMeter * zoomRef.current,
    };
  };
  const onWallGripMove = (e: React.PointerEvent) => {
    const w = wallDragRef.current;
    if (!w) return;
    e.stopPropagation();
    // Half-metre steps keep the readout clean while dragging.
    const stepM = (px: number) => Math.round((px / w.ppm) * 2) / 2;
    setVenue((v) => ({
      ...v,
      width: w.edge !== 's' ? Math.max(4, Math.min(500, w.startW + stepM(e.clientX - w.sx))) : v.width,
      length: w.edge !== 'e' ? Math.max(4, Math.min(500, w.startL + stepM(e.clientY - w.sy))) : v.length,
    }));
    setFloorDirty(true);
  };
  const onWallGripUp = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (wallDragRef.current) {
      wallDragRef.current = null;
      setWallSettled((v) => v + 1);
    }
  };

  // Zoom around the viewport centre (for the +/- buttons).
  const zoomAround = (factor: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = rect.width / 2;
    const sy = rect.height / 2;
    const z0 = zoomRef.current;
    const p0 = panRef.current;
    const z1 = clampZoom(z0 * factor);
    applyView(z1, { x: sx - z1 * ((sx - p0.x) / z0), y: sy - z1 * ((sy - p0.y) / z0) });
    bumpOverlay((v) => v + 1);
  };

  /* 📐 FIT SHOWS THE WHOLE ROOM (owner 2026-11-20, DECISION_LOG "GUESTS › SEATS, ROUND TWO": *Fit shows the whole
     room*; the fault, live at 375: Fit and the draft framed the TABLES, so two tables filled the screen and the walls
     were nowhere). The answer is the shared core's (`fitRoom`, lib/seat-plan-engine — a shop's Spaces fits the same way):
     every wall, centred in the part of the floor nothing covers — under the pinned row (`--gs-stick-h`) and above the
     tray and the thumb row (`--sn-thumb-room`, less the dock the cell already stops at: the zoom stack's own footing).
     What stands BEYOND a wall stays in view too (a table dragged past one, the cocktail area docked outside).
     🔒 the-floor-fits-the-room.test.ts */
  /** The room as Fit and the opening view read it: the floor's box, what covers its edges, and what stands past a wall. */
  const roomFrame = () => {
    const canvasEl = canvasRef.current;
    // 📐 Fit in layout pixels (`layoutRectOf`): a pan worked out from a still-zooming box lands off the room.
    const rect = canvasEl ? layoutRectOf(canvasEl) : null;
    if (!canvasEl || !rect || rect.width === 0) return null;
    const also: Array<{ minX: number; minY: number; maxX: number; maxY: number }> = [];
    const shortSidesM: number[] = [];
    tables.forEach((t, i) => {
      const pos = positions[t.table_id] ?? defaultGrid(i, tables.length, !venueScaled);
      const geo = rowGeometry(t);
      const s = metricPpm ? M_PER_PX * metricPpm : 1;
      const cx = (pos.x / 100) * rect.width;
      const cy = (pos.y / 100) * rect.height;
      also.push({ minX: cx - (geo.box.w * s) / 2, maxX: cx + (geo.box.w * s) / 2, minY: cy - (geo.box.h * s) / 2, maxY: cy + (geo.box.h * s) / 2 });
      shortSidesM.push(Math.min(geo.box.w, geo.box.h) * M_PER_PX);
    });
    const tableBoxes = also.slice();
    if (cocktail.enabled) {
      also.push({
        minX: ((cocktail.x - cocktail.w / 2) / 100) * rect.width,
        maxX: ((cocktail.x + cocktail.w / 2) / 100) * rect.width,
        minY: ((cocktail.y - cocktail.h / 2) / 100) * rect.height,
        maxY: ((cocktail.y + cocktail.h / 2) / 100) * rect.height,
      });
    }
    const region = regionRef.current;
    const cell = inGuests && regionRef.current ? layoutRectOf(regionRef.current, canvasEl) : null;
    const px = (name: string) => (region ? parseFloat(getComputedStyle(region).getPropertyValue(name)) || 0 : 0);
    const fit: Parameters<typeof fitRoom>[0] = {
      room: { left: cell ? rect.left - cell.left : 0, top: cell ? rect.top - cell.top : 0, width: rect.width, height: rect.height },
      cell: cell && cell.width > 0 ? { width: cell.width, height: cell.height } : { width: rect.width, height: rect.height },
      inset: cell ? { top: px('--gs-stick-h'), bottom: Math.max(0, px('--sn-thumb-room') - px('--sn-bottomdock-h')) } : undefined,
      also,
      minZoom: ZOOM_MIN,
      // Fit opens no closer than it always did — only a pinch / + goes past the old cap (#7060).
      maxZoom: Math.min(PLAN_ZOOM_MAX_FLOOR, zoomMaxRef.current),
    };
    return { rect, fit, tableBoxes, shortSidesM };
  };
  const fitView = () => {
    const frame = roomFrame();
    if (!frame) return;
    const v = fitRoom(frame.fit);
    applyView(v.zoom, { x: v.x, y: v.y });
    bumpOverlay((n) => n + 1);
  };
  /** A sized room outside Guests opens on its overview: the room at zoom 1, zoomed out by what its wall labels need. */
  const overviewView = () => {
    const canvas = canvasRef.current;
    const world = worldRef.current;
    if (!canvas || !world) return;
    applyView(1, { x: 0, y: 0 });
    const box = canvas.getBoundingClientRect();
    const z = roomOverviewZoom(box, [...world.querySelectorAll('*')].map((el) => el.getBoundingClientRect()));
    applyView(z, { x: (box.width * (1 - z)) / 2, y: (box.height * (1 - z)) / 2 });
  };

  /* 🔍 THE PLAN OPENS READABLE, NEAR THE STAGE (seat plan BUILD-PLAN § 2 "Zoom" · § 4 row 7; ruling (8) of DECISION_LOG
     2026-12-02 "THE SEAT PLAN IS ONE ROOM IN THREE STEPS"; the fault, live at 375: the plan opened fitted, a table a few
     pixels wide). Every way the plan opens comes here — each step, a phone, an iPad, a desktop, a shop's Spaces. The
     shared core decides (`openRoom`): the readable scale measured on the screen, centred on the stage (the tables'
     middle with none, a hall's Spaces has none), never closer than readable and never farther than Fit; a room that
     already fits readably, or holds no table, opens fitted exactly as Fit draws it. A step the person already moved
     on in this visit opens where they left it. It lands at once — no long zoom (read moves, do stays still).
     🔒 lib/seat-plan-engine/the-plan-opens-readable.test.ts */
  const openView = () => {
    const kept = viewMemoRef.current[viewKeyRef.current];
    if (kept && !kept.auto) {
      applyView(kept.z, kept.p);
      bumpOverlay((n) => n + 1);
      return;
    }
    const frame = roomFrame();
    if (!frame) return;
    const { rect } = frame;
    const v = openRoom({
      ...frame.fit,
      ppm: rect.width / roomM.w,
      tableShortSidesM: frame.shortSidesM,
      focus: isVenue ? null : { x: (stage.x / 100) * rect.width, y: (stage.y / 100) * rect.height },
      tables: frame.tableBoxes,
    });
    autoViewRef.current = true;
    try {
      if (!v.fitted) applyView(v.zoom, { x: v.x, y: v.y });
      else if (venueScaled && !inGuests) overviewView();
      else applyView(v.zoom, { x: v.x, y: v.y });
    } finally {
      autoViewRef.current = false;
    }
    bumpOverlay((n) => n + 1);
  };

  /* 🔎 Find (seat plan C): bring ONE table to the middle of the floor, close enough that its chairs are drawn
     (`DETAIL_AT`) — so the found guest's seat can light. Never zooms OUT a floor already closer than that. */
  const zoomToTable = (tableId: string) => {
    const canvasEl = canvasRef.current;
    const rect = canvasEl ? layoutRectOf(canvasEl) : null;
    const i = tables.findIndex((t) => t.table_id === tableId);
    if (!canvasEl || !rect || rect.width === 0 || i < 0) return;
    const pos = positions[tableId] ?? defaultGrid(i, tables.length, !venueScaled);
    const cx = (pos.x / 100) * rect.width;
    const cy = (pos.y / 100) * rect.height;
    const z1 = clampZoom(Math.max(zoomRef.current, DETAIL_AT * 1.15));
    applyView(z1, { x: rect.width / 2 - z1 * cx, y: rect.height / 2 - z1 * cy });
    bumpOverlay((n) => n + 1);
  };

  // Reset to a clean whole-room overview (zoom 1, no pan) whenever to-scale mode
  // toggles — the height-capped canvas then shows every table at once. The
  // couple zooms in (smooth pan, or Fit) to work on individual tables.
  /* 📐 The overview keeps every label whole (owner, live walk 2026-10-05: the
     floor's own labels at the walls were cut — "OTO BOOTH", "CAKE T"; measured
     on the normal page too, so it is every view's, not the guided step's): the
     room at zoom 1, then zoomed out — centred — by exactly what the labels past
     a wall need (`roomOverviewZoom`, lib/seat-plan-overview.ts). Also when the
     plan comes into view (a phone opens on the List), so the canvas is there
     to measure. */
  useEffect(() => {
    if (!venueScaled || view !== 'plan') return;
    // Readable near the stage; a room that fits readably opens on its overview (Guests: Fit, clear of the chrome).
    const frame = requestAnimationFrame(() => openViewRef.current());
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venueScaled, view]);

  // Free (no room size) mode: the board auto-grows as tables are added, so
  // auto-fit to keep them all framed at comfortable spacing. Fires on the
  // table count changing (the deliberate "board grew" moment) — not while
  // seating guests — so it never yanks the view mid-work.
  const prevFreeCountRef = useRef(-1);
  useEffect(() => {
    if (view !== 'plan' || venueScaled) {
      prevFreeCountRef.current = -1;
      return;
    }
    if (tables.length === 0) {
      applyView(1, { x: 0, y: 0 });
      return;
    }
    if (prevFreeCountRef.current !== tables.length) {
      const opening = prevFreeCountRef.current === -1;
      prevFreeCountRef.current = tables.length;
      if (opening) openView();
      else fitView();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tables.length, venueScaled, view]);

  // When the cocktail room is first enabled it docks OUTSIDE the reception walls
  // (off the 0–100 canvas), so frame it or it'd open out of view.
  const prevCocktailEnabledRef = useRef(cocktail.enabled);
  useEffect(() => {
    if (cocktail.enabled && !prevCocktailEnabledRef.current) fitView();
    prevCocktailEnabledRef.current = cocktail.enabled;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cocktail.enabled]);

  const layoutDirty = dirty.size > 0 || floorDirty || boothsDirty || signsDirty;
  /* 💾 THE LAYOUT'S WRITES, ONE PLACE (walk fault 1, 5 Dec 2026): Save (a venue), Done, ⌘S, the 3D switch and the leave
     question's Save all send the same writes. Since 10 Dec 2026 leaving writes nothing on its own: with changes not
     saved yet it asks first (Save · Discard · Keep editing). A step that fails throws to its caller, which says it. */
  const writeLayoutNow = async () => {
    const ids = Array.from(dirty);
    const fdDirty = floorDirty;
    const bDirty = boothsDirty;
    const sDirty = signsDirty;
    const lockId = lock.lockId ?? '';
    if (bDirty) {
      const fd = new FormData();
      fd.set('event_id', eventId);
      fd.set('lock_id', lockId);
      fd.set('booths', boothsPayload(booths));
      fd.set(MERGE_BASE_FIELD, boothsPayload(boothsBase.current));
      const res = await answerOrGiveUp(saveBooths(fd));
      if (res?.refusedWhy) throw new FloorSaveRefused(res.refusedWhy);
      boothsBase.current = booths;
      setBoothsDirty(false);
    }
    if (sDirty) {
      const fd = new FormData();
      fd.set('event_id', eventId);
      fd.set('lock_id', lockId);
      fd.set('signs', signsPayload(signs));
      fd.set(MERGE_BASE_FIELD, signsPayload(signsBase.current));
      const res = await answerOrGiveUp(saveSigns(fd));
      if (res?.refusedWhy) throw new FloorSaveRefused(res.refusedWhy);
      signsBase.current = signs;
      setSignsDirty(false);
    }
    for (const id of ids) {
      const pos = positions[id];
      if (!pos) continue;
      const fd = new FormData();
      fd.set('event_id', eventId);
      fd.set('lock_id', lockId);
      fd.set('table_id', id);
      fd.set('x_pos', String(pos.x));
      fd.set('y_pos', String(pos.y));
      await answerOrGiveUp(updateTablePosition(fd));
    }
    if (fdDirty) {
      const fd = new FormData();
      fd.set('event_id', eventId);
      fd.set('lock_id', lockId);
      fd.set('stage_x', String(stage.x));
      fd.set('stage_y', String(stage.y));
      fd.set('stage_w', String(stage.w));
      fd.set('stage_h', String(stage.h));
      fd.set('entrance_enabled', entrance.enabled ? 'true' : 'false');
      fd.set('entrance_x', String(entrance.x));
      fd.set('entrance_y', String(entrance.y));
      fd.set('entrance_kind', entrance.kind);
      fd.set('entrance_depth_m', String(entrance.depthM));
      fd.set('dance_enabled', dance.enabled ? 'true' : 'false');
      fd.set('dance_x', String(dance.x));
      fd.set('dance_y', String(dance.y));
      fd.set('dance_w', String(dance.w));
      fd.set('dance_h', String(dance.h));
      fd.set('service_entrance_enabled', serviceDoor.enabled ? 'true' : 'false');
      fd.set('service_entrance_x', String(serviceDoor.x));
      fd.set('service_entrance_y', String(serviceDoor.y));
      const speakersMoved =
        speakers.enabled !== speakersSaved.current.enabled || speakers.x !== speakersSaved.current.x || speakers.y !== speakersSaved.current.y;
      if (speakersMoved) {
        fd.set('speakers_enabled', speakers.enabled ? 'true' : 'false');
        fd.set('speakers_x', String(speakers.x));
        fd.set('speakers_y', String(speakers.y));
      }
      const sizesChanged = floorSizes !== floorSizesSaved.current;
      if (sizesChanged) {
        const m = (v: number | null) => (v === null ? '' : String(v));
        fd.set('speakers_width_m', m(floorSizes.speakers.w));
        fd.set('speakers_length_m', m(floorSizes.speakers.l));
        fd.set('entrance_width_m', m(floorSizes.entrance.w));
        fd.set('service_entrance_width_m', m(floorSizes.service.w));
      }
      fd.set('cocktail_enabled', cocktail.enabled ? 'true' : 'false');
      fd.set('cocktail_x', String(cocktail.x));
      fd.set('cocktail_y', String(cocktail.y));
      fd.set('cocktail_w', String(cocktail.w));
      fd.set('cocktail_h', String(cocktail.h));
      fd.set('cocktail_label', cocktail.label);
      fd.set('cocktail_vendor_edit', cocktail.vendorEdit ? 'true' : 'false');
      fd.set('cocktail_linked', cocktail.linked ? 'true' : 'false');
      if (venue.enabled && venue.width > 0 && venue.length > 0) {
        fd.set('venue_width_m', String(venue.width));
        fd.set('venue_length_m', String(venue.length));
      }
      // 🏛 The six venue parts: only what changed here (a second host's doors or truss are never put back).
      const vpSent = !isVenue ? venuePartsChanged(vpartsBase.current, vparts) : {};
      for (const [k, v] of Object.entries(vpSent)) fd.set(k, v);
      // 👥 …and the floor it started from: only the columns this editor changed are written.
      // (the venue parts' base rides in the same floor base: the parts this editor last saved or read).
      if (!isVenue) floorBase.current = { ...floorBase.current, ...venuePartsPostFields(vpartsBase.current) };
      fd.set(MERGE_BASE_FIELD, JSON.stringify(floorBase.current));
      await answerOrGiveUp(saveFloorPlan(fd));
      if (!isVenue) vpartsBase.current = vparts;
      if (speakersMoved) speakersSaved.current = speakers;
      if (sizesChanged) floorSizesSaved.current = floorSizes;
      const sent: Record<string, string> = {};
      for (const [k, v] of fd.entries()) if (k !== 'event_id' && k !== 'lock_id' && k !== MERGE_BASE_FIELD && typeof v === 'string') sent[k] = v;
      floorBase.current = sent;
    }
    setDirty(new Set());
    setFloorDirty(false);
    setSavedAt(manilaTime(new Date()));
  };
  const saveLayout = () => {
    if (!canEdit) return;
    startTransition(async () => {
      // Multi-step save — if any step reports the lock was lost (a peer took
      // over mid-save), drop to view-only and stop instead of erroring out the
      // remaining writes. Other errors propagate as before.
      try {
        await writeLayoutNow();
      } catch (err) {
        if (handleLockLost(err)) {
          sayRefused(turnEndedWords('Your unsaved layout changes weren’t saved.'));
          return;
        }
        /* 📵 A step that never answered (no signal, a 5xx) is SAID — thrown into this transition it replaced the whole
           plan with the app's error screen, and every unsaved move with it. The steps that landed are no longer
           marked unsaved; the rest still are, so Save sends exactly what is left. A save the server refused for a reason
           (`FloorSaveRefused`: too many booths) says that reason. Either is a failure, never the ✓. */
        sayRefused(err instanceof FloorSaveRefused ? err.message : SEAT_PLAN_NOT_SAVED);
      }
    });
  };

  // ── Scroll-less frame plumbing (council verdict 2026-07-15) ───────────────
  const router = useRouter();
  // L6 (R5): the 3D room's home is Guests › Seats › 3D — straight there, not through the retired lab's forward.
  const labUrl = guestsViewHref(eventId, 'seats', { seat: '3d' });

  // The canvas cell now absorbs all remaining height (verdict §1). Measure it so
  // to-scale mode can letterbox the room ratio INSIDE the fill (not a vh guess),
  // and re-frame on mount + resize.
  const regionRef = useRef<HTMLDivElement>(null);
  const [region, setRegion] = useState({ w: 0, h: 0 });
  useIsoLayoutEffect(() => {
    const el = regionRef.current;
    if (!el || view !== 'plan') return;
    // 📐 The LAYOUT size, never the painted one: opened in a full screen that zooms in (a hall's floor plan in Spaces),
    // `getBoundingClientRect` reads the first, scaled-down frame — and a transform never fires the observer again, so
    // the room stayed a postage stamp at 390. `offset*` first (no transform in it), then the observer's exact box.
    setRegion({ w: el.offsetWidth, h: el.offsetHeight });
    const ro = new ResizeObserver(([entry]) => {
      const box = entry?.borderBoxSize?.[0];
      if (box) setRegion({ w: box.inlineSize, h: box.blockSize });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [view]);
  // Re-fit whenever the region size changes (mount + every resize).
  const fitViewRef = useRef<() => void>(() => {});
  fitViewRef.current = fitView;
  const openViewRef = useRef<() => void>(() => {});
  openViewRef.current = openView;
  useEffect(() => {
    if (view !== 'plan' || region.w === 0) return;
    openViewRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region.w, region.h, view]);
  // 🔍 A step opens where the person left it in this visit, else readable near the stage.
  useEffect(() => {
    if (view !== 'plan') return;
    const f = requestAnimationFrame(() => openViewRef.current());
    return () => cancelAnimationFrame(f);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the step, never every render
  }, [viewKey]);
  /* 🔍 While the view is still the plan's own (no pinch, pan, −/+ or Fit yet), it follows the floor as the floor settles:
     the room's box, the floor's box, and the rows over its foot (measured a beat after the first paint) can each move
     after the first open, and an opening worked out from a box mid-change left a 24 × 18 room at 375 sometimes at Fit,
     sometimes at its width. A view the person made is never moved. */
  useEffect(() => {
    if (view !== 'plan') return;
    let f = 0;
    const again = () => {
      cancelAnimationFrame(f);
      f = requestAnimationFrame(() => {
        const kept = viewMemoRef.current[viewKeyRef.current];
        if (!kept || kept.auto) openViewRef.current();
      });
    };
    const ro = new ResizeObserver(again);
    for (const el of [canvasRef.current, regionRef.current]) if (el) ro.observe(el);
    const settle = window.setTimeout(again, 400);
    return () => {
      cancelAnimationFrame(f);
      window.clearTimeout(settle);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the plan and the step, never every render
  }, [view, viewKey]);
  // To-scale letterbox box: the largest room-aspect rectangle that fits the
  // measured cell. GUN B (Sync verdict 2026-07-16 · § 2): the FREE board now
  // letterboxes to the DEFAULT 20×30 aspect exactly like a sized room — so the
  // canvas carries the room aspect and `(x/100)·rect.width` / `(y/100)·rect.height`
  // become ISOTROPIC and canvas-INDEPENDENT (the anisotropic fill-the-cell shear
  // that made a free-board percent mean different things on each axis is gone).
  const scaledBox =
    region.w > 0 && region.h > 0
      ? (() => {
          const ratio = roomM.w / roomM.d;
          let w = region.w;
          let h = w / ratio;
          if (h > region.h) {
            h = region.h;
            w = h * ratio;
          }
          return { w: Math.floor(w), h: Math.floor(h) };
        })()
      : null;

  const unsavedCount =
    dirty.size + (floorDirty ? 1 : 0) + (boothsDirty ? 1 : 0) + (signsDirty ? 1 : 0);
  /* 🪑 THE CHANGES CHIP (owner 10 Dec 2026, drawing PR #8958 board 2 + § 3 step 3): one NET count for everything not
     saved yet — each guest whose seat (or lock) differs from the saved one, each chair taken away or back, plus the
     layout's unsaved moves; a guest moved away and back again is 0. Its words are always shown ("3 changes"); its press
     opens the changes sheet. The tables a waiting change touches wear the dashed ring (`waitingTables`). */
  const changedChairs = useMemo(() => changedChairKeys(tablesSaved, tablesBase), [tablesSaved, tablesBase]);
  const changeCount = seatChangeCount(guestsSaved, tablesSaved, waiting) + unsavedCount;
  const waitingTables = useMemo(
    () => (waiting.length > 0 ? changedTableIds(guestsSaved, guests, changedChairs) : new Set<string>()),
    [waiting.length, guestsSaved, guests, changedChairs],
  );
  const [changesOpen, setChangesOpen] = useState(false);
  const [askDiscard, setAskDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  // Permanent save-status chip state (no autosave in v1 — sign-off S2).
  const saveState: SaveState = saving || (isPending && layoutDirty) ? 'saving' : changeCount > 0 ? 'dirty' : 'saved';
  /** Done's own line when it could not save everything (with Try again), and a kept draft's line on return. */
  const [doneSay, setDoneSay] = useState<SeatToastSay | null>(null);
  /** ⏱ The one seat write the last Done gave up on: which change, which of its calls, and the answer still awaited. */
  const hungSave = useRef<{ id: string; at: number; answer: Promise<unknown>; calls: string } | null>(null);
  /** The writes the list sends, by the call's own name — the ONE resolver's (`useSeatingWrites`). */
  const seatWrites: Record<Exclude<PendingCallName, 'acceptArrange'>, (fd: FormData) => Promise<unknown>> = {
    assignGuest,
    unassignGuest,
    swapSeats,
    swapTableOccupants,
    assignGroup,
    seatRoleAtTable,
    toggleSeatLock,
    lockAndFill,
    autoArrange,
    setTableSeat,
    setGuestSeatingPriority,
  };
  /* 📤 Send the list IN ORDER, each change's calls in turn, under the lock held now. The first change refused or failed
     stops the run: it and every change after it stay in the list (an order the later ones may lean on), and Done says
     how many were saved — never a ✓ for a part (board 8). */
  const sendWaiting = async () => {
    const list = waitingRef.current;
    const sent = new Set<string>();
    let reason: string | null = null;
    let lost = false;
    let timedOut = false;
    /** Guests the server left off because they declined after this window last read them. */
    let declined = 0;
    // ⏱ The call the last Done gave up on (`lib/seat-save-gives-up.ts`): its own answer is read first, never sent twice.
    const held = hungSave.current;
    hungSave.current = null;
    for (const c of list) {
      let refused: string | null = null;
      try {
        for (let i = 0; i < c.calls.length; i++) {
          const call = c.calls[i]!;
          // …only while the change still sends what it did (a table deleted since rewrites it: `settleSeatChanges`).
          const resume = held && held.id === c.id && held.calls === JSON.stringify(c.calls) ? held : null;
          if (resume && i < resume.at) continue; // answered before the one that hung
          const send = (): Promise<unknown> => {
            const fd = pendingForm(call, lock.lockId);
            return call.call === 'acceptArrange'
              ? (arrangeCalls?.accept ?? acceptArrange)(eventId, String(fd.get('plan_id') ?? ''), { lockId: lock.lockId, rebase: true })
              : seatWrites[call.call](fd);
          };
          // The held call that FAILED in the end is sent again; one still out, or answered, is never sent twice.
          const asked: Promise<unknown> = resume && i === resume.at ? resume.answer.catch(send) : send();
          const got = await answerWithin(asked);
          if (!got.answered) {
            asked.catch(() => undefined);
            hungSave.current = { id: c.id, at: i, answer: asked, calls: JSON.stringify(c.calls) };
            timedOut = true;
            refused = NOT_THROUGH;
            break;
          }
          const res = got.value;
          if (isSeatLockedRefusal(res)) refused = SEAT_LOCKED_WORDS;
          else if (res && typeof res === 'object' && typeof (res as { refusedWhy?: unknown }).refusedWhy === 'string') refused = (res as { refusedWhy: string }).refusedWhy;
          if (refused) break;
          declined += notComingOf(res);
        }
      } catch (err) {
        lost = isSeatingLockLost(err);
        refused = 'the save didn’t go through';
      }
      if (refused) {
        reason = refused;
        break;
      }
      sent.add(c.id);
    }
    if (sent.size > 0) setWaiting((w) => w.filter((c) => !sent.has(c.id)));
    return { list, sent: sent.size, failed: list.length - sent.size, reason, lost, timedOut, declined };
  };
  /* ✅ DONE · ⌘S · SAVE (owner 10 Dec 2026): Done saves everything — the waiting seat changes in order, then the layout —
     and gives the plan back (the lock is released; the next touch takes it again). ⌘S, the chip's sheet and the leave
     question's Save do the same and keep editing (`release: false`), then go on (`then`). A save that fails keeps the
     lock and every change that did not land. 🔒 seating/_components/a-seat-change-writes-nothing-before-done.test.ts */
  const saveAll = (opts: { release: boolean; then?: () => void }) => {
    if (!canEdit || saving) return;
    setSaving(true);
    setDoneSay(null);
    setChangesOpen(false);
    const hadLayout = layoutDirty;
    startTransition(async () => {
      const r = await sendWaiting();
      if (r.lost) {
        setSaving(false);
        lock.notifyLost();
        sayRefused(turnEndedWords('Your changes weren’t saved.'));
        return;
      }
      const again = () => saveAll(opts);
      /* ⏱ A write that never answered: the no-signal line with Try again — the changes it did not answer for stay in the
         list (the chip counts them) and in the draft on this device. 🔒 lib/a-save-that-never-answers-gives-up.test.ts */
      if (r.timedOut) {
        setSaving(false);
        setDoneSay({ text: NOT_THROUGH, onUndo: again, actionLabel: 'Try again', bad: true, lasting: true, onDismiss: () => setDoneSay(null) });
        if (!inGuests) setNotice(NOT_THROUGH);
        return;
      }
      if (r.failed > 0) {
        setSaving(false);
        // 🔢 In the chip's unit (`doneTally`): "Saved 6 of 7 changes" — and the chip then reads the 1 that is left.
        const tally = doneTally(guestsSaved, tablesSaved, r.list, r.sent, unsavedCount);
        const said = doneWords(tally.total, tally.left, r.reason);
        setDoneSay({ text: said, onUndo: again, actionLabel: 'Try again', bad: true, lasting: true, onDismiss: () => setDoneSay(null) });
        if (!inGuests) setNotice(said);
        return;
      }
      if (hadLayout) {
        try {
          await writeLayoutNow();
        } catch (err) {
          setSaving(false);
          if (handleLockLost(err)) return;
          const why = err instanceof FloorSaveRefused ? err.message : err instanceof SaveNeverAnswered ? NOT_THROUGH : SEAT_PLAN_NOT_SAVED;
          setDoneSay({ text: why, onUndo: again, actionLabel: 'Try again', bad: true, lasting: true, onDismiss: () => setDoneSay(null) });
          if (!inGuests) setNotice(why);
          return;
        }
      }
      setSaving(false);
      try {
        localStorage.removeItem(seatDraftKey(eventId));
      } catch {
        /* private mode — nothing was kept */
      }
      setAutoRun(null);
      setSeatNotice(null);
      if (opts.release) {
        lock.release();
        setNotice(`${r.list.length > 0 || hadLayout ? doneWords(r.list.length, 0, null) : 'Done. Others can edit the plan now.'}${notComingWords(r.declined)}`);
      } else if (r.list.length > 0 || hadLayout) {
        setNotice(`Saved.${notComingWords(r.declined)}`);
      }
      opts.then?.();
    });
  };
  const doneEditing = () => {
    clearSelection();
    setAddingTable(false);
    saveAll({ release: true });
  };
  /* 🗑 DISCARD CHANGES (board 4): asks once ("This can't be taken back"), then the plan goes back to how it was last
     saved — the list is dropped, the layout's unsaved moves go back to their saved spots. A floor part moved and not
     saved does not re-read from the page, so the plan is read again from the start for it. */
  /** Drops every change not saved yet; true when a floor part was among them (it re-reads only from the start). */
  const discardCore = (): boolean => {
    setAskDiscard(false);
    setChangesOpen(false);
    setDoneSay(null);
    const floorWas = floorDirty;
    const movedIds = [...dirty];
    setWaiting([]);
    try {
      localStorage.removeItem(seatDraftKey(eventId));
    } catch {
      /* private mode — nothing was kept */
    }
    setAutoRun(null);
    setSeatNotice(null);
    setMoveNote(null);
    setDirty(new Set());
    setFloorDirty(false);
    setBoothsDirty(false);
    setSignsDirty(false);
    setBooths(boothsBase.current);
    setSigns(signsBase.current);
    setPositions((p) => {
      const next = { ...p };
      for (const id of movedIds) {
        const t = tablesProp.find((x) => x.table_id === id);
        if (t && t.x_pos !== null && t.y_pos !== null) next[id] = { x: Number(t.x_pos), y: Number(t.y_pos) };
        else delete next[id];
      }
      return next;
    });
    return floorWas;
  };
  const discardAll = () => {
    if (discardCore()) {
      window.location.reload();
      return;
    }
    setNotice('Changes discarded');
  };
  /* 💾 KEPT ON THIS DEVICE (board 10): while changes wait, the list is kept in this browser, so a closed tab, a phone that
     slept or a back swipe loses nothing. On return (once Edit is held) the changes come back while the saved plan is
     still the one they were made on; if it was saved since, they are not put back, and the line says so. */
  const [draftChecked, setDraftChecked] = useState(false);
  useEffect(() => {
    if (draftChecked || isVenue || !canEdit) return;
    setDraftChecked(true);
    const key = seatDraftKey(eventId);
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(key);
    } catch {
      return;
    }
    const draft = parseSeatDraft(raw, eventId);
    if (!draft) return;
    const kept = new Date(draft.keptAt);
    const when = manilaDayKey(kept) === manilaDayKey() ? manilaTime(kept) : manilaStamp(kept);
    if (draftOutcome(draft, savedSeatsStamp(guestsSaved, tablesSaved)) === 'restore') {
      // The stamp says these are the tables it was made on, so one it names that is not here was deleted.
      for (const c of draft.changes) for (const id of tablesNamed(c)) seenTables.current.add(id);
      setWaiting(draft.changes);
      setDoneSay({ text: draftLine(draft.changes.length, when, 'restore', formatCount), onUndo: () => setAskDiscard(true), actionLabel: 'Discard', lasting: true, onDismiss: () => setDoneSay(null) });
    } else {
      try {
        localStorage.removeItem(key);
      } catch {
        /* nothing to clear */
      }
      setDoneSay({ text: draftLine(draft.changes.length, when, 'stale', formatCount), onUndo: null, lasting: true, onDismiss: () => setDoneSay(null) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when Edit is first held
  }, [canEdit]);
  useEffect(() => {
    if (!draftChecked || isVenue) return;
    const key = seatDraftKey(eventId);
    try {
      if (waiting.length === 0) localStorage.removeItem(key);
      else {
        const draft: SeatDraft = { v: SEAT_DRAFT_VERSION, eventId, stamp: savedSeatsStamp(guestsSaved, tablesSaved), keptAt: Date.now(), changes: waiting };
        localStorage.setItem(key, JSON.stringify(draft));
      }
    } catch {
      /* private mode or full — the list still waits in this window */
    }
  }, [draftChecked, isVenue, eventId, waiting, guestsSaved, tablesSaved]);
  /* ✕ LEAVING WITH CHANGES NOT SAVED (owner 10 Dec 2026, the amendments to the approved drawing): the X beside Done, the
     Guests | Seats switch, and a link to another page all ask ONCE — "Save your N changes?" · Save · Discard · Keep
     editing (never "Cancel"). Nothing waiting → they go at once. Done saves and STAYS. The ONE shared piece
     (`components/leave-ask.tsx`), which the Event Hub maker takes unchanged. `ctx.view`: the plan stays mounted
     (Guests › List), so a floor part discarded is read again from the start. */
  const leave = useLeaveAsk<{ view: boolean }>({
    dirty: !isVenue && canEdit && changeCount > 0,
    onSave: (go) => saveAll({ release: false, then: go }),
    onDiscard: (go, ctx) => {
      const floorWas = discardCore();
      go();
      if (floorWas && ctx?.view) window.location.reload();
    },
    links: !isVenue,
  });
  const askLeaveRef = useRef(leave.ask);
  askLeaveRef.current = leave.ask;
  /* 🛌 A window that heard LATE that this person was editing the plan in another window (`lock.steppedBackLate`: the lid
     was shut, the tab frozen, the socket gone while the other window edited and saved) wrote nothing on its way back:
     its unsaved moves are older than those saves (review, 7 Dec 2026 — written, they put the phone's saved table back
     where the laptop last had it, and nobody was told). They are dropped here, the plan is read again
     (`useSeatingLiveRefresh`'s `readAgain`) and drawn as saved, and the notice says how many. Declared after the
     "in another window" line above, so this fuller one is what is left on screen. */
  useEffect(() => {
    if (lock.steppedBackLate === 0 || changeCount === 0) return;
    setWaiting([]);
    setDirty(new Set());
    setFloorDirty(false);
    setBoothsDirty(false);
    setSignsDirty(false);
    setNotice(
      `${SEAT_EDITING_ELSEWHERE} ${seatUnsavedDroppedElsewhere(changeCount)} ${stepsOn ? 'Tap the plan' : 'Tap Edit at the top'} to edit here instead.`,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- on the change only
  }, [lock.steppedBackLate]);
  // Either seating policy Off → the closed Arrange menu shows a state badge.
  const arrangePolicyOff = !autoplaceEnabled || !adjacencyEnabled;

  // Day-of live? Drives banner priority (DayOf > capacity shortfall > walima).
  const [dayOfLive, setDayOfLive] = useState(false);
  const dayWhen: TheDayWhen = theDay ?? eventDate;
  const dayWhenKey = theDayWhenKey(dayWhen);
  useEffect(() => {
    if (!dayWhenKey) {
      setDayOfLive(false);
      return;
    }
    const tick = () => setDayOfLive(theDayIsOpenAt(dayWhen));
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the instants, not the object's identity
  }, [dayWhenKey]);

  // ⌘S / Ctrl+S saves the layout (menu-row shortcut suffices for v1 — no ⌘K).
  const cmdSaveRef = useRef<() => void>(() => {});
  cmdSaveRef.current = () => {
    // 🪑 ⌘S saves everything not saved yet — the waiting seat changes too — and keeps editing.
    if (canEdit && (waiting.length > 0 || layoutDirty)) saveAll({ release: false });
  };
  // 🪑 The same save, when Details hides the plan (see `seatPlanShowing`).
  saveOnHideRef.current = () => {
    if (details && layoutDirty && canEdit) saveLayout();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        cmdSaveRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // beforeunload guard on unsaved layout — the manual-save safety net. Plus the
  // DIRTY MARKER (Sync verdict 2026-07-16 · § 5 · GUN C · auto-save-on-exit door
  // audit): the SPA-nav door out of a dirty editor can't be intercepted (App
  // Router has no route events — verdict § 8.4), so instead of silent staleness
  // we make it VISIBLE. While the layout is dirty we stamp a localStorage marker
  // `seating-dirty:{eventId}`; the 3D lab (any tab) reads it and shows a
  // non-blocking "return to the editor to save" banner. Cleared the instant the
  // layout goes clean. `beforeunload` still covers hard unloads; `pagehide`
  // re-stamps so a tab-close leaves the marker for the next surface to surface.
  const dirtyMarkerKey = `seating-dirty:${eventId}`;
  useEffect(() => {
    const stamp = () => {
      try {
        localStorage.setItem(
          dirtyMarkerKey,
          JSON.stringify({ dirtyIds: Array.from(dirty), ts: Date.now() }),
        );
      } catch {
        /* private mode — best-effort only */
      }
    };
    const clear = () => {
      try {
        localStorage.removeItem(dirtyMarkerKey);
      } catch {
        /* ignore */
      }
    };
    if (layoutDirty) stamp();
    else clear();
    if (!layoutDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    const onPageHide = () => stamp();
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onPageHide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutDirty, dirty, dirtyMarkerKey]);

  // 2D/3D segment: 2D↔List swap in-page; 3D is an honest route swap to the lab
  // (same doc, same actions, same lock). Cross-projection editing rule
  // (2026-07-16): the switch is one-tap "Save & view" — auto-save-on-switch
  // replaces the blocking dirty guard. A clean switch goes straight through; a
  // dirty one saves first and hops when the save lands. On a save FAILURE the
  // layout stays dirty, so the effect never fires — we stay put and the error is
  // surfaced (saveLayout's own notice). A switch never loses work, never blocks.
  const switchAfterSaveRef = useRef(false);
  // 🪑 In Details the 3D lab is drawn IN the middle part, never a page away:
  // the same address with `seat=3d` streams the lab in beside this editor
  // (which stays mounted — its lock, its guests, its lists), and leaving 3D
  // drops it and re-reads the plan the lab may have changed. `scroll: false`
  // keeps the Maker where it is.
  /* 🗂 R4: the seat plan's home is Guests › Seats (the Maker's old item forwards there too). */
  const seatViewHref = (seat: '3d' | 'list' | null) => guestsViewHref(eventId, 'seats', { seat });
  /* 🗂 R4: Guests' switches change the address in place (`replaceState`) — a reload or a shared link lands on the same
     mode — and never ask the server again. Leaving the 3D room re-reads the plan ONCE (`router.refresh`): the room may
     have moved a table, and the 2D plan must draw saved truth. */
  const glideAllowed = () =>
    typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const go3d = (opts?: { glide?: boolean }) => {
    if (inGuests) {
      if (glideTimer.current) clearTimeout(glideTimer.current);
      // 🪑 2b: the room opened AT a table stands at its chair at once — no glide from the plan's top view.
      if (opts?.glide !== false && glideAllowed()) {
        if (leaving3d) {
          // A tap mid-glide: the room turns round from where it is.
          requestSeatGlide('in');
        } else {
          // From the 2D plan: the room starts flat under a straight-down camera and fades in over the plan.
          if (room3dRef.current) room3dRef.current.style.opacity = '0';
          requestSeatGlide('in', true);
          glideTimer.current = setTimeout(() => {
            // A room that never picked it up (still loading, or no WebGL) is shown as it is.
            if (seatGlide.pending?.dir === 'in') seatGlide.pending = null;
            if (room3dRef.current && room3dRef.current.style.opacity === '0') room3dRef.current.style.opacity = '';
          }, 2500);
        }
      }
      setLeaving3d(false);
      setShow3d(true);
      window.history.replaceState(null, '', seatViewHref('3d'));
    } else router.push(seatViewHref('3d'), { scroll: false });
  };
  /* ✨ Accents… (the ⋯'s 3D room row): the room, with its Accents sheet open over it — you see each accent while you
     switch it. `&accents=1` is read by the room (`seating-lab-3d.tsx`), which closes the sheet back to the room. */
  const openAccents = () => {
    setShow3d(true);
    window.history.replaceState(null, '', `${seatViewHref('3d')}&accents=1`);
  };
  const leave3d = (seat: 'list' | null) => {
    if (inGuests) {
      if (glideTimer.current) clearTimeout(glideTimer.current);
      if (glideAllowed() && room3dRef.current?.querySelector('canvas')) {
        requestSeatGlide('out');
        setLeaving3d(true);
        // A room that never says it landed still gets out of the way.
        glideTimer.current = setTimeout(() => setLeaving3d(false), GLIDE_OUT_TOTAL_MS + 1200);
      }
      setShow3d(false);
      // The next way into 3D starts from above again (2b).
      setRoomView({ kind: 'above' });
      window.history.replaceState(null, '', seatViewHref(seat));
      // one-render: keep (other-frame) — the 3D room saved its moves through its own lock; the 2D plan re-reads them once.
      router.refresh();
    } else router.push(seatViewHref(seat), { scroll: false });
  };
  useEffect(() => {
    const landed = () => {
      if (glideTimer.current) clearTimeout(glideTimer.current);
      setLeaving3d(false);
    };
    window.addEventListener(SEAT_GLIDE_LANDED_EVENT, landed);
    return () => window.removeEventListener(SEAT_GLIDE_LANDED_EVENT, landed);
  }, []);
  useIsoLayoutEffect(() => {
    // Hidden again: the next way in (a link, Accents…) opens at full strength.
    if (!in3d && !leaving3d && room3dRef.current) room3dRef.current.style.opacity = '';
  }, [in3d, leaving3d]);
  useEffect(() => {
    if (switchAfterSaveRef.current && !isPending && !layoutDirty) {
      switchAfterSaveRef.current = false;
      if (details) go3d();
      else router.push(labUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `seatViewHref` is rebuilt every render; the address it makes is fixed per event
  }, [isPending, layoutDirty, router, labUrl, details]);
  const onSelectView = (target: '2d' | '3d' | 'list') => {
    if (target === '3d') {
      if (layoutDirty && canEdit) {
        // Save & view: persist the pending layout, then the effect above hops to
        // the lab once the save settles clean (the 3D plan reads saved truth).
        switchAfterSaveRef.current = true;
        saveLayout();
        return;
      }
      if (details) go3d();
      else router.push(labUrl);
      return;
    }
    /* 🎚 People IS the List (owner 10 Dec 2026): the 2D plan never draws the People step, and the List is always it —
       whichever door led here (the counts, 3D's "Switch to 2D", the switch). */
    if (stepsOn) {
      /* 📐 F: People (seating in the list) edits on the first touch, so it is never the look-only view; coming back to
         the plan from it opens the view, or Edit while its changes wait for Done. */
      if (target === 'list') setPlanLook(false);
      else if (view === 'list') setPlanLook(!canEdit);
      if (target === 'list') setSeatStep('people');
      else {
        if (seatStep === 'people') setSeatStep('tables');
        // Seating happens only in the List: a guest picked there is not carried onto the 2D plan.
        setPickedId(null);
        setPickedGroupId(null);
      }
    }
    setView(target === 'list' ? 'list' : 'plan');
    if (in3d) leave3d(target === 'list' ? 'list' : null);
    else if (inGuests) window.history.replaceState(null, '', seatViewHref(target === 'list' ? 'list' : null));
  };

  /* 🪜 People: a table press on 2D opens that table's card in List — its people, the search and the fill (ruling (9)). */
  const openTablePeople = (tableId: string) => {
    const unit = displayUnits.find((u) => u.members.some((m) => m.table_id === tableId));
    onSelectView('list');
    if (!unit) return;
    // The list is drawn on the next frame; ONE key added to `faceOpen` then RAISES that table's sheet (`SeatList`'s
    // doorbell) — added at once, the list mounted already holding it and nothing rose (walkthrough PR #8695, 3 Dec).
    requestAnimationFrame(() => requestAnimationFrame(() => setFaceOpen(new Set([unit.key]))));
  };
  /** 🪜 Pick a step. List lives only in People, so leaving People on List lands on 2D; nothing picked is carried over. */
  const goStep = (to: SeatStep) => {
    setStepNote(null);
    clearSelection();
    setAddingTable(false);
    // The view first: `onSelectView` squares the step with the view, then the step picked here has the last word.
    if (to === 'people') onSelectView('list');
    else if (view === 'list' || in3d) onSelectView('2d');
    setSeatStep(to);
  };
  const goStepOrView = (to: SeatStep | '2d') => (to === '2d' ? onSelectView('2d') : goStep(to));
  /** 🎚 The one switch: Room and Tables are the 2D plan on that step, People is the List, 3D is the room to look at. */
  const goStop = (to: SeatStop) => {
    // 🟫 Room or Tables picked puts the room grid away (even the step it covers: that is the way back to the plan).
    setGridOn(false);
    setStepNote(null);
    clearSelection();
    setAddingTable(false);
    if (to === '3d') return onSelectView('3d');
    goStep(to);
  };
  /* 📐 F · VIEW ⇄ EDIT (drawing PR #9007 frames 4–6). Edit opens on the first step not done, else Tables, and asks for
     the lock at once (so Done is there); Done saves and releases, then the Plan is back in view. A plan someone else holds
     still answers with their name (`sayEditFirst`). */
  const lookPlan = () => {
    clearSelection();
    setAddingTable(false);
    setStepNote(null);
    setSeatStep('tables');
    setPlanLook(true);
  };
  const startEdit = () => {
    setLookTableKey(null);
    setPlanLook(false);
    goStep(editOpensOn({ roomSet: venueScaled, tables: tables.length }));
    if (canEdit) return;
    // ✏️ The Edit button always asks: a holder who has tapped Done since is found out now, not 90 s later (`editPressAsks`).
    if (lockTakeable() || editPressAsks(lock.status, lock.why, Boolean(roomHolder))) {
      lock.acquire();
      setNotice(SEAT_EDITING_STARTED);
    } else sayEditFirst();
  };
  const doneAndLook = () => {
    if (!canEdit) return lookPlan();
    clearSelection();
    setAddingTable(false);
    saveAll({ release: true, then: lookPlan });
  };
  /** 📐 F frame 7: the table a view-tap opened — the shipped 2b open table, over the plan. */
  const [lookTableKey, setLookTableKey] = useState<string | null>(null);
  /** 🪑 The chair picked in that table's list (its number on the whole table, from 1) — lit in the list, on the sheet's
   *  Guests' map and on the plan behind (owner, 15 Dec 2026: *"we can select a seat and it will show which seat is
   *  that"*). Another table, or none, forgets it. */
  const [lookSeat, setLookSeat] = useState<number | null>(null);
  useEffect(() => setLookSeat(null), [lookTableKey]);
  /* 📐 F frame 7 · "＋ SEAT A GUEST" ON AN EMPTY CHAIR (drawing PR #9007: "opens the same picker as the list's table bar.
     The seat becomes a waiting change, just like seating in the list, so the changes chip and Done appear on row 2").
     A seat is a write, so from view it starts Edit — the same lock Edit takes — and lands once the plan is this person's;
     the open table stays up, so the next chair is one more tap. Refused (someone else holds the plan) → the shipped
     "edit first" words, and nothing waits. */
  const [pendingSeat, setPendingSeat] = useState<{ tableId: string; guestId: string; seat: number } | null>(null);
  /** Chair n of a unit (from 1), in walking order — the ONE chair order (`unitChairsOf`). */
  const chairAt = (u: TableDisplayUnit, n: number): { table: EventTableRow; seat: number } | null => unitChairsOf(u)[n - 1] ?? null;
  const seatFromOpenTable = (unitKey: string, n: number, guestId: string) => {
    const u = displayUnits.find((x) => x.key === unitKey);
    const at = u ? chairAt(u, n) : null;
    if (!at) return;
    if (canEdit) {
      // Its one line once it is taken (a refusal says its own).
      return seatGuestHere(at.table, guestId, at.seat, [], (landed) => void (landed && noteSeated(guestId, at.table, at.seat)));
    }
    if (!lockTakeable()) return sayEditFirst();
    setPendingSeat({ tableId: at.table.table_id, guestId, seat: at.seat });
    setPlanLook(false);
    goStep(editOpensOn({ roomSet: venueScaled, tables: tables.length }));
    lock.acquire();
    setNotice(SEAT_EDITING_STARTED);
  };
  const seatGuestHereRef = useRef(seatGuestHere);
  seatGuestHereRef.current = seatGuestHere;
  /* ➕ A NEW GUEST FROM A CHAIR'S "SEAT A GUEST" (owner 17 Dec 2026, `seat-guest-pick.tsx`): the picker asked, the Guests
     list's own add saved them, and they take THIS chair once the page has read them back — through the same seat as a
     picked name (`seatFromOpenTable` / `seatGuestHere`), so it waits for Done like any other. The chair is checked as
     drawn then: already theirs (the add's auto-place put them there) → said; somebody else's → said, and nobody moves. */
  const [newSeat, setNewSeat] = useState<{ guestId: string; unitKey: string; n: number } | { guestId: string; tableId: string; seat: number } | null>(null);
  const seatNewGuest = (s: NonNullable<typeof newSeat>) => {
    const name = guestsById.get(s.guestId)?.name ?? 'The new guest';
    const unit = 'unitKey' in s ? displayUnits.find((x) => x.key === s.unitKey) : null;
    const table = 'tableId' in s ? tables.find((x) => x.table_id === s.tableId) : null;
    const at = 'unitKey' in s ? (unit ? chairAt(unit, s.n) : null) : table ? { table, seat: s.seat } : null;
    if (!at) return setNotice(`${name} was added. That table is gone — pick a seat for them.`);
    const sits = occupantsFor(at.table)[at.seat] ?? null;
    if (sits?.guest_id === s.guestId) return noteSeated(s.guestId, at.table, at.seat);
    if (sits) return setNotice(`${name} was added. That seat was taken meanwhile — pick another for them.`);
    if ('unitKey' in s) return seatFromOpenTable(s.unitKey, s.n, s.guestId);
    seatGuestHere(at.table, s.guestId, at.seat, [], (landed) =>
      void (landed ? noteSeated(s.guestId, at.table, at.seat) : setNotice(`${name} was added, but not seated yet — tap Edit, then seat them.`)),
    );
    setBlankAt((cur) => (cur && cur.tableId === at.table.table_id && cur.seat === at.seat ? null : cur));
  };
  const seatNewGuestRef = useRef(seatNewGuest);
  seatNewGuestRef.current = seatNewGuest;
  useEffect(() => {
    if (!newSeat || !guestsById.has(newSeat.guestId)) return;
    const s = newSeat;
    setNewSeat(null);
    seatNewGuestRef.current(s);
  }, [newSeat, guestsById]);
  useEffect(() => {
    if (!pendingSeat) return;
    if (canEdit) {
      const t = tables.find((x) => x.table_id === pendingSeat.tableId);
      setPendingSeat(null);
      if (t) {
        const { guestId: gid, seat } = pendingSeat;
        seatGuestHereRef.current(t, gid, seat, [], (landed) => void (landed && noteSeated(gid, t, seat)));
      }
    } else if (lock.status === 'view_only' || lock.status === 'stale_takeover_available') setPendingSeat(null);
    // `noteSeated` only words the line once the seat lands; it reads the guests it is called with then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingSeat, canEdit, lock.status, tables]);
  const openLookTable = (tableId: string) => {
    const unit = displayUnits.find((u) => u.members.some((m) => m.table_id === tableId));
    if (unit) setLookTableKey(unit.key);
  };
  /** The floor's view pill and the Guests row's View ▾ drive ONE mode; picking List from either is the People step. */
  const pickPlanView = (v: '2d' | '3d' | 'list') => {
    if (v === 'list' && stepsOn && seatStep !== 'people') setSeatStep('people');
    onSelectView(v);
  };

  // Banner slot (verdict §1, row 2): ONE single-line strip max. Priority
  // DayOf > capacity shortfall > walima; the losers collapse into a "N notices"
  // badge on the command bar that expands on tap. Never two stacked banners.
  const bannerItems: { key: string; node: React.ReactNode }[] = [];
  if (dayOfLive) {
    bannerItems.push({ key: 'dayof', node: <DayOfEditingBanner eventDate={dayWhen} /> });
  }
  // No tables at all is the empty floor's own card ("N guests to seat" · Add a table), not a second warning.
  if (seatShortfall > 0 && tables.length > 0) {
    bannerItems.push({
      key: 'capacity',
      node: (
        <div className="flex items-center gap-2 border-b border-warn-200/70 bg-warn-50/60 px-4 py-1.5 text-xs text-ink/80">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warn-700" />
          <span className="min-w-0 flex-1 truncate">
            <span className="font-medium text-warn-800">Not enough seats:</span>{' '}
            {formatCount(nonDeclinedCount)} guests, {formatCount(totalSeats)} {totalSeats === 1 ? 'seat' : 'seats'}.{deniedHere ? null : ' Add a table'}
            {autoplaceEnabled && !deniedHere ? <span className="hidden sm:inline"> (auto-seating fills it as you add)</span> : null}{deniedHere ? null : '.'}
          </span>
        </div>
      ),
    });
  }
  if (genderSeparationNote) {
    bannerItems.push({
      key: 'walima',
      node: (
        <div className="flex items-center gap-2 border-b border-success-200/70 bg-success-50/50 px-4 py-1.5 text-xs text-ink/80">
          <span className="min-w-0 flex-1 truncate">
            <span className="font-medium text-success-800">Walima seating:</span> {genderSeparationNote}
          </span>
        </div>
      ),
    });
  }
  const bannerWinner = bannerItems[0] ?? null;
  const collapsedNotices = bannerItems.slice(1);

  // --- sidebar member filtering --------------------------------------------
  const q = search.trim().toLowerCase();
  const memberVisible = (g: SeatingGuest) =>
    (!q || g.name.toLowerCase().includes(q)) && (!onlyUnseated || !g.seated_table_id);

  const individuals = guests.filter((g) => !g.group_id && memberVisible(g));
  // 🪑 Keyed on the shown names too (walk small fault, 5 Dec 2026): a seat move renames a table ("Table 2" → "Barkada")
  // without changing `tables`, and this map kept the old name while the card read the new one.
  const tableLabelById = useMemo(
    () => new Map(tables.map((t) => [t.table_id, nameOf(t)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nameOf reads shownNames
    [tables, shownNames],
  );

  // The link_group_id of the table currently being dragged (null when none /
  // ungrouped). Drives the rigid-move render: every member of the dragged unit
  // gets the no-transition + raised-z treatment, so the linked table moves in
  // lockstep instead of easing 140ms behind (the "tailing" bug).
  const dragGroupId = useMemo(
    () => (dragId ? tables.find((t) => t.table_id === dragId)?.link_group_id ?? null : null),
    [dragId, tables],
  );

  // ── Mobile drawer drag handlers (verdict §7) ──────────────────────────────
  // Force the drawer to its handle when the <768px per-table sheet is up, so the
  // two never stack (verdict §7 exclusion rule).
  // Force the mobile drawer to its handle whenever the phone Context Dock sheet
  // is up (a selected table OR marker), so the two never stack (§1.3 / §7).
  const drawerForcedPeek = isPhone && (highlightId !== null || selMarker !== null);
  const effectiveSnap: DrawerSnap = drawerForcedPeek ? 'peek' : drawerSnap;
  const DRAWER_PEEK_PX = 52;
  const drawerHeight =
    drawerDragPx !== null
      ? `${drawerDragPx}px`
      : effectiveSnap === 'full'
        ? '88dvh'
        : effectiveSnap === 'half'
          ? '50dvh'
          : `${DRAWER_PEEK_PX}px`;
  const onDrawerHandleDown = (e: React.PointerEvent) => {
    if (drawerForcedPeek) return;
    const h = drawerRef.current?.getBoundingClientRect().height ?? DRAWER_PEEK_PX;
    drawerDrag.current = { startY: e.clientY, startH: h, moved: false };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };
  const onDrawerHandleMove = (e: React.PointerEvent) => {
    const d = drawerDrag.current;
    if (!d) return;
    const dy = e.clientY - d.startY;
    if (Math.abs(dy) > 4) d.moved = true;
    const vh = window.innerHeight;
    setDrawerDragPx(Math.min(vh * 0.9, Math.max(DRAWER_PEEK_PX, d.startH - dy)));
  };
  const onDrawerHandleUp = () => {
    const d = drawerDrag.current;
    if (!d) return;
    if (d.moved) {
      const vh = window.innerHeight;
      const cur = drawerDragPx ?? d.startH;
      const snaps: [DrawerSnap, number][] = [
        ['peek', DRAWER_PEEK_PX],
        ['half', vh * 0.5],
        ['full', vh * 0.88],
      ];
      let best: DrawerSnap = 'peek';
      let bestD = Infinity;
      for (const [snap, px] of snaps) {
        const dist = Math.abs(cur - px);
        if (dist < bestD) {
          bestD = dist;
          best = snap;
        }
      }
      setDrawerSnap(best);
    } else {
      // A tap (no drag) cycles peek → half → full → peek.
      setDrawerSnap((s) => (s === 'peek' ? 'half' : s === 'half' ? 'full' : 'peek'));
    }
    setDrawerDragPx(null);
    drawerDrag.current = null;
  };

  // ── Left-panel content, shared by the desktop aside + the mobile drawer ────
  const searchRow = (
    <div className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink/70" />
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search people…"
        className="min-h-11 w-full rounded-xl border border-ink/15 bg-cream py-2 pl-8 pr-2 text-sm outline-none focus:border-terracotta"
      />
    </div>
  );

  // A group's two verbs — seat the whole group at a table (pick, then tap a
  // table), and hide its colour on the canvas. ONE definition, drawn by the
  // People pane here and by Details' guests part.
  const groupVerbs = (grp: SeatingGroup) => {
    const hidden = hiddenGroups.has(grp.group_id);
    return (
      <>
        {/* 👁 Not on 3D: it is for looking; groups are seated in the List (owner 10 Dec 2026). */}
        {in3d ? null : (
        <button
          type="button"
          onClick={() => {
            setPickedId(null);
            setNotice(null);
            setPickedGroupId((id) => (id === grp.group_id ? null : grp.group_id));
          }}
          aria-label={
            pickedGroupId === grp.group_id
              ? `Cancel seating ${grp.label}`
              : `Seat ${grp.label} at a table`
          }
          title="Seat this whole group at a table"
          className={`rounded p-1 ${
            pickedGroupId === grp.group_id
              ? 'bg-mulberry/10 text-mulberry'
              : 'text-ink/70 hover:bg-ink/5'
          }`}
        >
          <Armchair className="h-3.5 w-3.5" />
        </button>
        )}
        <button
          type="button"
          onClick={() =>
            setHiddenGroups((s) => {
              const n = new Set(s);
              n.has(grp.group_id) ? n.delete(grp.group_id) : n.add(grp.group_id);
              return n;
            })
          }
          aria-label={hidden ? 'Show colour on canvas' : 'Hide colour on canvas'}
          className="rounded p-1 text-ink/70 hover:bg-ink/5"
        >
          {hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
      </>
    );
  };

  const peoplePane = (
    <div className="flex flex-col gap-3">
      {/* "Only show unseated" filter — pinned at the top of the People pane. */}
      <label className="sticky top-0 z-10 -mx-3 -mt-3 flex items-center gap-2 border-b border-ink/10 bg-cream px-3 py-2 text-xs text-ink/70">
        <input
          type="checkbox"
          checked={onlyUnseated}
          onChange={(e) => setOnlyUnseated(e.target.checked)}
          className="h-3.5 w-3.5 rounded border-ink/30 text-terracotta focus:ring-terracotta"
        />
        Only show unseated
      </label>

      {/* Individual members */}
      <Section label={`Individual Members · ${individuals.length}`}>
        {individuals.length === 0 ? (
          <p className="px-1 py-2 text-xs text-ink/70">Everyone here is in a group.</p>
        ) : (
          <ul className="space-y-0.5">
            {individuals.map((g) => (
              <MemberRow
                key={g.guest_id}
                guest={g}
                color={colorFor(g)}
                picked={pickedId === g.guest_id}
                tableLabel={g.seated_table_id ? tableLabelById.get(g.seated_table_id) ?? null : null}
                onPick={() => setPickedId((id) => (id === g.guest_id ? null : g.guest_id))}
                onCyclePriority={() => cyclePriority(g)}
                roleSet={roleSet}
              />
            ))}
          </ul>
        )}
      </Section>

      {/* Member groups */}
      {groups.length > 0 ? (
        <Section label={`Member Groups · ${groups.length}`}>
          <ul className="space-y-1">
            {groups.map((grp) => {
              const members = guests.filter((g) => g.group_id === grp.group_id && memberVisible(g));
              const isOpen = openGroups.has(grp.group_id);
              return (
                <li key={grp.group_id} className="border-b border-ink/10 last:border-b-0">
                  <div className="flex min-h-11 items-center gap-2 px-1 py-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenGroups((s) => {
                          const n = new Set(s);
                          n.has(grp.group_id) ? n.delete(grp.group_id) : n.add(grp.group_id);
                          return n;
                        })
                      }
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: grp.color }} />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{grp.label}</span>
                      <span className="text-xs text-ink/70">{formatCount(grp.member_count)}</span>
                      <ChevronDown className={`h-3.5 w-3.5 text-ink/70 transition ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {groupVerbs(grp)}
                  </div>
                  {isOpen ? (
                    <ul className="space-y-0.5 pb-1 pl-3">
                      {members.length === 0 ? (
                        <li className="px-1 py-1 text-xs text-ink/70">No matching members.</li>
                      ) : (
                        members.map((g) => (
                          <MemberRow
                            key={g.guest_id}
                            guest={g}
                            color={colorFor(g)}
                            picked={pickedId === g.guest_id}
                            tableLabel={
                              g.seated_table_id ? tableLabelById.get(g.seated_table_id) ?? null : null
                            }
                            onPick={() => setPickedId((id) => (id === g.guest_id ? null : g.guest_id))}
                            onCyclePriority={() => cyclePriority(g)}
                            roleSet={roleSet}
                          />
                        ))
                      )}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Section>
      ) : null}
    </div>
  );

  // The new-table panel — ONE mount: the Tables pane draws it, or (the pane
  // is not drawn there) Details' right part.
  const addTablePanel =
    showAddTable && canEdit ? (
      <AddTablePanel
        eventId={eventId}
        lockId={lock.lockId}
        chineseTradition={chineseTradition}
        defaultLabel={nextTableName(tables.map((t) => t.table_label))}
        computeSpawn={computeSpawnFor}
        onTableFourWarning={() => setNotice(TABLE_FOUR_ADVISORY)}
        onDone={() => setShowAddTable(false)}
        onLockLost={handleLockLost}
        venue={isVenue}
        onNotSaved={() => sayRefused(SEAT_PLAN_NOT_SAVED)}
      />
    ) : null;

  const tablesPane = (
    <div className="flex flex-col gap-3">
      <ActionButton
        tone="brand"
        main
        icon={Plus}
        label="Table"
        name="Add a table"
        onClick={() => setShowAddTable((v) => !v)}
        aria-expanded={showAddTable}
        disabled={!canEdit}
        title={!canEdit ? 'View only — someone else is editing this seat plan' : undefined}
        className="w-full"
      />

      {addTablePanel}

      <Section label={`Tables · ${displayUnits.length}`}>
        {displayUnits.length === 0 ? (
          <p className="px-1 py-2 text-xs text-ink/70">
            {isVenue ? 'No tables yet — add the hall’s usual tables above.' : 'No tables yet — tap “Build my seating” on the floor, or add one above.'}
          </p>
        ) : (
          <ul className="space-y-1">
            {displayUnits.map((u) => {
              const occ = unitOcc(u);
              const filled = occ.filter(Boolean).length;
              const cap = u.capacity;
              const full = filled >= cap;
              return (
                /* 👈 A table's Delete is its row's swipe (owner 2026-11-03) — the same ask when people sit at it, then Undo. */
                <SwipeToDelete
                  key={u.key}
                  as="li"
                  label={`Delete ${u.label}`}
                  radiusClass="rounded-lg"
                  disabled={!canEdit}
                  onDelete={(close) => {
                    close();
                    requestRemoveUnit(u);
                  }}
                >
                <div
                  className={`flex min-h-11 items-center gap-2 border-b px-1 py-1.5 ${
                    pickedGroupId
                      ? 'cursor-pointer border-mulberry/30 bg-mulberry/5'
                      : highlightId === u.lead.table_id
                        ? 'border-terracotta bg-terracotta/5'
                        : 'border-ink/10 hover:bg-ink/[0.03]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      pickedGroupId
                        ? seatGroupAt(u.lead.table_id)
                        : setHighlightId((id) => (id === u.lead.table_id ? null : u.lead.table_id))
                    }
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: dominantColor(occ, colorFor) ?? NEUTRAL }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">
                        {u.isLinked ? (
                          <span title="Grouped (legacy)" className="mr-1 inline-flex">
                            <Link2 className="inline h-3 w-3 text-mulberry/70" aria-label="Grouped (legacy)" />
                          </span>
                        ) : null}
                        {u.label}
                      </span>
                      <span className="block text-xs text-ink/70">
                        {/* 🏛 A hall's row: its own shape and chairs ("Long · 12 chairs · 2 at the ends"), no one seated. */}
                        {isVenue ? (
                          venueRowWords(u.lead)
                        ) : (
                          <>
                            {formatCount(filled)}/{formatCount(cap)} {cap === 1 ? 'seat' : 'seats'} ·{' '}
                            {u.members.length > 1
                              ? `${u.members.length} tables joined`
                              : TABLE_SHAPE_WORD[u.lead.table_type]}
                          </>
                        )}
                      </span>
                    </span>
                    <Badge tone={full ? 'ok' : 'quiet'}>{full ? 'Filled' : 'Open'}</Badge>
                  </button>
                </div>
                </SwipeToDelete>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );

  const rulesPane = (
    <div className="flex flex-col gap-3">
      {/* Seating Priority (smart seat-plan Phase 2). The order decides who Auto
          Arrange seats nearest the stage. Drag to reorder on desktop; the
          up/down arrows do the same on touch / keyboard. */}
      <Section label="Seating Priority" tip="Who sits nearest the stage. Drag to reorder — Auto Arrange fills these tiers top to bottom.">
        <ul>
          {priorityOrder.map((t, i) => (
            <li
              key={t.tier}
              draggable={canEdit}
              onDragStart={() => setDragTierIndex(i)}
              onDragOver={(e) => {
                if (dragTierIndex !== null) e.preventDefault();
              }}
              onDrop={() => {
                if (dragTierIndex !== null) reorderPriorityTo(dragTierIndex, i);
                setDragTierIndex(null);
              }}
              onDragEnd={() => setDragTierIndex(null)}
              className={`flex min-h-11 items-center gap-2 border-b px-1 py-1 ${
                dragTierIndex === i ? 'border-mulberry/40 bg-mulberry/5' : 'border-ink/10'
              } ${canEdit ? 'cursor-grab active:cursor-grabbing' : ''}`}
            >
              <GripVertical className="h-3.5 w-3.5 shrink-0 text-ink/30" aria-hidden />
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink/5 text-xs font-semibold text-ink/70">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm text-ink">{t.label}</span>
              <div className="flex shrink-0 items-center">
                <button
                  type="button"
                  onClick={() => movePriorityTier(i, -1)}
                  disabled={i === 0 || !canEdit}
                  aria-label={`Move ${t.label} up`}
                  className="flex h-11 w-9 items-center justify-center rounded-full text-ink/70 hover:bg-ink/5 disabled:opacity-30"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => movePriorityTier(i, 1)}
                  disabled={i === priorityOrder.length - 1 || !canEdit}
                  aria-label={`Move ${t.label} down`}
                  className="flex h-11 w-9 items-center justify-center rounded-full text-ink/70 hover:bg-ink/5 disabled:opacity-30"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      {/* Seating Guide — keep-apart rules (smart seat-plan Phase 3). Couple-
          private: Auto Arrange seats these pairs (and their whole groups) at
          different tables. */}
      <Section label="Seating Guide" tip="Keep guests apart — Auto Arrange seats them at different tables (their whole groups too). Only you see this.">
        {keepApart.length > 0 ? (
          <ul className="mb-2">
            {keepApart.map((r) => {
              const violated = isRuleViolated(r);
              return (
                /* 👈 A rule's Remove is its row's swipe (owner 2026-11-03), with Undo. */
                <SwipeToDelete
                  key={`${r.guest_a_id}|${r.guest_b_id}`}
                  as="li"
                  label={`Remove the rule ${guestsById.get(r.guest_a_id)?.name ?? 'Guest'} and ${guestsById.get(r.guest_b_id)?.name ?? 'Guest'}`}
                  word="Remove"
                  radiusClass="rounded-lg"
                  disabled={!canEdit}
                  onDelete={() => removeKeepApart(r)}
                >
                <div
                  className={`flex min-h-11 items-center gap-2 border-b px-1 py-1.5 ${
                    violated ? 'border-l-2 border-b-ink/10 border-l-danger-600 pl-2' : 'border-ink/10'
                  }`}
                >
                  {/* §6.3 — text badge, not a chain glyph (Unlink retired). */}
                  <span aria-hidden className="shrink-0">
                    <Badge tone={violated ? 'no' : 'quiet'}>Keep apart</Badge>
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">
                    <span className="font-medium">{guestsById.get(r.guest_a_id)?.name ?? 'Guest'}</span>
                    <span className="text-ink/70"> can&apos;t sit with </span>
                    <span className="font-medium">{guestsById.get(r.guest_b_id)?.name ?? 'Guest'}</span>
                    {violated ? (
                      <span className="ml-1 text-xs font-semibold text-danger-700">
                        · seated together
                      </span>
                    ) : null}
                  </span>
                </div>
                </SwipeToDelete>
              );
            })}
          </ul>
        ) : (
          <p className="px-1 pb-1.5 text-xs text-ink/70">No keep-apart rules yet.</p>
        )}
        {violatedRules.length > 0 && canEdit ? (
          /* §6.3 — worded "Relax", no chain glyph. */
          <ActionButton tone="neutral" icon={Scale} label="Relax the lowest-priority rule" onClick={relaxLowest} className="mb-2" />
        ) : null}
        {canEdit ? <KeepApartAdder guests={guests} onAdd={addKeepApart} /> : null}
      </Section>
    </div>
  );

  // The tab strip + active pane. `panelBody` is rendered by EITHER the desktop
  // aside OR the mobile drawer (never both — `isNarrow` gates which).
  const panelTabs = isVenue ? null : (
    /* 🎚 THE ONE PILL SELECTOR (owner 2026-10-08: "adjust all pill selectors to this") — People · Tables · Rules
       were underlined tabs; they are the app's pill now, the thumb sliding to the picked one (`aria-selected`). */
    <div className="shrink-0 px-2 pb-1.5">
      <PillTrack role="tablist" aria-label="Seat-plan panel" grow data-seat-panel-tabs="">
      {([
        ['people', 'People', unseatedCount, false] as const,
        ['tables', 'Tables', 0, false] as const,
        ['rules', 'Rules', violatedRules.length, true] as const,
      ]).map(([key, label, count, warm]) => {
        const active = panelTab === key;
        return (
          <PillButton key={key} on={active} role="tab" aria-selected={active} onClick={() => selectPanelTab(key)} className="gap-1.5">
            {label}
            {count > 0 ? (
              <span
                className={`rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums ${
                  warm ? 'bg-danger-100 text-danger-700' : active ? 'bg-sn-on-accent/25 text-sn-on-accent' : 'bg-ink/8 text-ink/70'
                }`}
              >
                {formatCount(count)}
              </span>
            ) : null}
          </PillButton>
        );
      })}
      </PillTrack>
    </div>
  );

  const panelBody = (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 🏛 The search finds people; a hall has none, so it would be a box that finds nothing. */}
      {isVenue ? null : <div className="shrink-0 p-3 pb-2">{searchRow}</div>}
      {panelTabs}
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {isVenue || panelTab === 'tables' ? tablesPane : panelTab === 'people' ? peoplePane : rulesPane}
      </div>
    </div>
  );

  // ── Command-bar menu bodies, shared by the desktop `+ Add / Arrange / Share`
  //    dropdowns and the mobile `⋯` overflow sheet (verdict §7). One source of
  //    truth for the rows so nothing drifts between the two surfaces. ──────────
  const addMenuBody = (
    <>
      <MenuCaption>Place on the floor</MenuCaption>
      <MenuRow icon={Plus} label="New table…" hint="Pick from the 13-type catalog" onClick={() => { selectPanelTab('tables'); setShowAddTable(true); if (details) { setGuestsMode('guests'); openDetailsEditor(); } }} disabled={!canEdit} />
      <MenuRow icon={DoorOpen} label="Entrance" onClick={addEntrance} disabled={!canEdit || view !== 'plan' || entrance.enabled} />
      <MenuRow icon={Truck} label="Service door" hint="Optional load-in / caterer door" onClick={addServiceDoor} disabled={!canEdit || view !== 'plan' || serviceDoor.enabled} />
{isVenue ? null : (
<>
      <MenuRow icon={Speaker} label="Speakers" hint="Elders tables sit away from them" onClick={addSpeakers} disabled={!canEdit || view !== 'plan' || speakers.enabled} />
      <MenuRow icon={Footprints} label="Dance floor" onClick={addDanceFloor} disabled={!canEdit || view !== 'plan' || dance.enabled} />
      <MenuRow icon={Martini} label="Cocktail area" hint="A second room — booths only, no tables" onClick={addCocktailArea} disabled={!canEdit || view !== 'plan' || cocktail.enabled} />
      <MenuRow icon={Signpost} label="Sign" badge={`${signs.length}/24`} onClick={addSign} disabled={!canEdit || view !== 'plan' || signs.length >= 24} />
      <MenuRow icon={Store} label="Supplier booth" onClick={() => addBooth()} disabled={!canEdit || view !== 'plan'} />
</>
)}
      {/* §5.4 — "+ Add" is purely additive now; Room size & scale moved to
          Arrange (it's a policy, not a placeable). */}
    </>
  );
  // 🏛 LINE UP (PlanMaker's tool, now the one editor's in venue mode): the hall's tables in name order, in rows that
  //    face away from the main door — the engine's `lineUpPlan`, the same one PlanMaker ran. The spots are drafted like
  //    a drag (marked unsaved), and Save keeps them.
  const lineUpVenueTables = () => {
    if (!canEdit || tables.length === 0) return;
    const door = entrance.enabled ? snapDoor(entrance.x, entrance.y) : null;
    const next = lineUpPlan({
      room: { widthM: venueScaled ? venue.width : null, depthM: venueScaled ? venue.length : null },
      doors: door ? [{ id: 'main', kind: 'main', wall: door.wall, at: door.at }] : [],
      tables: tables.map((t) => ({
        id: t.table_id,
        label: nameOf(t),
        kind: t.plan_shape ?? t.table_type,
        chairs: t.capacity,
        chairsAtEnds: t.chairs_at_ends === true,
        x: positions[t.table_id]?.x ?? null,
        y: positions[t.table_id]?.y ?? null,
        rotationDeg: rotationOf(t),
      })),
    });
    const at = Object.fromEntries(next.tables.flatMap((t) => (t.x === null || t.y === null ? [] : [[t.id, { x: t.x, y: t.y }]])));
    setPositions((p) => ({ ...p, ...at }));
    setDirty((d) => new Set([...d, ...Object.keys(at)]));
  };
  /* 🗂 The ⋯ menu's pieces (owner 2026-12-02, *"organize the content of this menu… simple and easy"*): each one is
     drawn ONCE here and composed twice — the desktop Arrange dropdown (`arrangeMenuBody`, unchanged order) and the ⋯
     (`phoneMore`, grouped by what a person is doing: seats · the room · who sits together · what guests see · share). */
  const lineUpRow = (
    <>
      {isVenue ? (
        <MenuRow icon={LayoutGrid} label="Line up the tables" hint="In name order, in rows · Save keeps them" onClick={lineUpVenueTables} disabled={!canEdit || tables.length === 0} />
      ) : null}
    </>
  );
  /** Auto-seating · Keep groups together. */
  const seatingPoliciesBlock = (
    <>
{isVenue ? null : (
<>
      <MenuCaption>Seating policies</MenuCaption>
      <form action={setSeatingAutoplace} className="px-1">
        <input type="hidden" name="event_id" value={eventId} />
        <input type="hidden" name="enabled" value={autoplaceEnabled ? 'false' : 'true'} />
        <button
          type="submit"
          className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left hover:bg-ink/[0.04]"
        >
          <Wand2 className="mt-0.5 h-4 w-4 shrink-0 text-ink/70" strokeWidth={1.75} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex items-center gap-2 text-sm font-medium text-ink">
              Auto-seating
              <Badge tone={autoplaceEnabled ? 'ok' : 'quiet'}>{autoplaceEnabled ? 'On' : 'Off'}</Badge>
            </span>
            <span className="text-xs leading-snug text-ink/70">
              {autoplaceEnabled ? 'New guests get a provisional seat; role/group changes re-seat them.' : 'Seat guests manually with Auto Arrange or drag.'}
            </span>
          </span>
        </button>
      </form>
      <form action={setSeatingGroupAdjacency} className="px-1">
        <input type="hidden" name="event_id" value={eventId} />
        <input type="hidden" name="enabled" value={adjacencyEnabled ? 'false' : 'true'} />
        <button
          type="submit"
          className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left hover:bg-ink/[0.04]"
        >
          <Users className="mt-0.5 h-4 w-4 shrink-0 text-ink/70" strokeWidth={1.75} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex items-center gap-2 text-sm font-medium text-ink">
              Keep groups together
              <Badge tone={adjacencyEnabled ? 'ok' : 'quiet'}>{adjacencyEnabled ? 'On' : 'Off'}</Badge>
            </span>
            <span className="text-xs leading-snug text-ink/70">
              {adjacencyEnabled ? 'An overflowing group spills to the nearest table.' : 'Classic stage-order fill.'}
            </span>
          </span>
        </button>
      </form>
      <MenuDivider />
</>
)}
    </>
  );
  /** The one Walkway width (metric). 📐 PR B2: a couple's walkway lives in the Room size sheet (`RoomSizeSheet`), beside
   *  the size — the drawing keeps them together. This block stays only for a venue's hall, which has no Room size sheet
   *  (the hall is sized in Spaces). */
  const walkwayBlock = !isVenue ? null : (
    <>
      {/* Council verdict § 3 — the one global Walkway width (metric). The clear
          space kept between any two table footprints (chair-back to chair-back).
          Drives live collision + Auto Arrange. Disabled on a free board. */}
      <MenuCaption>Gap between chairs</MenuCaption>
      <div className="px-3 pb-1.5">
        {venueScaled ? (
          <>
            {/* 🎚 The app's one pill selector (`PillTrack`) — the three walkway presets, the thumb on the picked one. */}
            <PillTrack aria-label="Walkway presets" grow>
              {([
                { m: 0.6, label: 'Tight' },
                { m: 0.9, label: 'Service' },
                { m: 1.5, label: 'Comfort' },
              ] as const).map((o) => {
                const on = Math.abs(aisleM - o.m) < 0.05;
                return (
                  <PillButton
                    key={o.m}
                    on={on}
                    aria-pressed={on}
                    onClick={() => setAisleM(o.m)}
                    disabled={!canEdit}
                    className="flex-col !gap-0 leading-tight"
                  >
                    {o.label}
                    <span className="block text-xs tabular-nums">{o.m.toFixed(1)} m</span>
                  </PillButton>
                );
              })}
            </PillTrack>
            <div className="mt-1.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAisleM((v) => stepWalkway(v, -1))}
                disabled={!canEdit || aisleM <= WALKWAY_MIN_M}
                className="sn-press inline-flex h-11 w-11 items-center justify-center rounded-full border border-ink/15 text-base text-ink hover:bg-ink/[0.04] disabled:opacity-40"
                aria-label="Smaller gap"
              >
                −
              </button>
              <span className="min-w-[3.5rem] text-center text-xs font-semibold tabular-nums text-ink">
                {walkwayMetres(aisleM)} m
              </span>
              <button
                type="button"
                onClick={() => setAisleM((v) => stepWalkway(v, 1))}
                disabled={!canEdit || aisleM >= WALKWAY_MAX_M}
                className="sn-press inline-flex h-11 w-11 items-center justify-center rounded-full border border-ink/15 text-base text-ink hover:bg-ink/[0.04] disabled:opacity-40"
                aria-label="Bigger gap"
              >
                +
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-snug text-ink/70">
              {aisleM < 0.6
                ? 'Chairs tuck under the tables — guests step around, staff go another way.'
                : aisleM <= 0.6
                ? 'Single-file — staff can’t pass with trays.'
                : aisleM < 0.95
                  ? 'Room for staff with trays (PH banquet minimum).'
                  : aisleM < 1.5
                    ? 'Comfortable service aisle.'
                    : 'Guest aisle — gowns and easy passing.'}
            </p>
            {mountAudit.size > 0 ? (
              <p className="mt-1 text-xs leading-snug text-terracotta">
                {mountAudit.size} table{mountAudit.size === 1 ? '' : 's'} too close at this walkway — drag them apart or narrow the walkway to heal.
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-xs leading-snug text-ink/70">
            Set your room size to control walkway width.
          </p>
        )}
      </div>
    </>
  );
  /** Room size & scale… — opens the popover over the plan. */
  const roomSizeRow = (
    <>
      {/* §5.2 — Room size & scale lives here now (policy, not a placeable). The
          auto verbs (Build draft / Fill-around-locked) moved to the gold
          split-button caret (§5.3). */}
      {/* 🏛 A venue's hall is sized in its own Spaces sheet, so the editor does not size it again. */}
      {isVenue ? null : (
      <MenuRow
        icon={Ruler}
        label="Room size…"
        hint={!canEdit ? 'Tap Edit first' : venueScaled ? `${venue.width} × ${venue.length} m · chair gap ${walkwayMetres(aisleM)} m` : 'Not set yet · tap to set the size and the chair gap'}
        onClick={() => setShowRoomPanel((v) => !v)}
        disabled={!canEdit || view !== 'plan'}
      />
      )}
    </>
  );
  /** Seating Priority & Guide (the Rules pane). */
  const priorityRow = (
    <>
      {details ? (
        <>
          <MenuDivider />
          {/* 🪑 Details: the Rules pane (Seating Priority · Seating Guide) is not a
              tab of a panel any more — it opens in the right part, beside the plan. */}
          <MenuRow
            icon={ListOrdered}
            label="Seating Priority & Guide"
            hint="Who sits nearest the stage · who sits apart"
            badge={violatedRules.length > 0 ? `${formatCount(violatedRules.length)} broken` : undefined}
            onClick={() => {
              setShowAddTable(false);
              setGuestsMode('rules');
              openDetailsEditor();
            }}
          />
        </>
      ) : null}
    </>
  );
  /** The 3D room's own switches. */
  const room3dBlock = (
    <>
      {/* ✨ THE 3D ROOM'S SETTINGS (owner 2026-10-30 — the room is view-only; what it adds on is switched here or in its
          own Accents tool, and nothing is placed). */}
      {details?.lab || ghostBoothsEnabled !== undefined ? (
        <>
          <MenuDivider />
          <MenuCaption>3D room</MenuCaption>
          {details?.lab && inGuests ? (
            <MenuRow icon={Sparkles} label="Accents…" hint="Switch the room's ceiling, backdrop, walls… on or off" onClick={openAccents} />
          ) : null}
          {PLAN3D_BOOTH_ADS_ENABLED && ghostBoothsEnabled !== undefined ? (
            <form action={setGhostBoothsEnabled} className="px-1" data-ghost-booths-switch="">
              <input type="hidden" name="event_id" value={eventId} />
              <input type="hidden" name="enabled" value={ghostBoothsEnabled ? 'false' : 'true'} />
              <button type="submit" className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left hover:bg-ink/[0.04]">
                <Store className="mt-0.5 h-4 w-4 shrink-0 text-ink/70" strokeWidth={1.75} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2 text-sm font-medium text-ink">
                    Show supplier suggestions in 3D
                    <Badge tone={ghostBoothsEnabled ? 'ok' : 'quiet'}>{ghostBoothsEnabled ? 'On' : 'Off'}</Badge>
                  </span>
                  <span className="text-xs leading-snug text-ink/70">Dashed booths for the suppliers you have not booked yet.</span>
                </span>
              </button>
            </form>
          ) : null}
          {/* 🏷 EACH SUGGESTION'S OWN "NOT NEEDED" (owner-locked 2026-07-08, "per-booth dismissible"; U13, 7 Dec 2026). Through
              the switch's own action (`ghost=dismiss` / `ghost=restore`): every exported action is a route. Listed only
              from a booking list that was read — null lists nothing. */}
          {PLAN3D_BOOTH_ADS_ENABLED && ghostBoothsEnabled === true && (ghostBoothSuggestions?.length || ghostBoothsHidden > 0) ? (
            <div className="px-4 pb-2" data-ghost-booths-not-needed="">
              {ghostBoothSuggestions?.length ? (
                <>
                  <p className="text-xs leading-snug text-ink/70">Not needed? Tap one and we stop suggesting it.</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {ghostBoothSuggestions.map((g) => (
                      <form key={g.category} action={setGhostBoothsEnabled}>
                        <input type="hidden" name="event_id" value={eventId} />
                        <input type="hidden" name="ghost" value="dismiss" />
                        <input type="hidden" name="category" value={g.category} />
                        <button
                          type="submit"
                          aria-label={`${g.label}: not needed`}
                          className={`${chipClass(false)} gap-1.5`}
                        >
                          {g.label}
                          <X className="h-3 w-3 text-ink/70" strokeWidth={2} aria-hidden />
                        </button>
                      </form>
                    ))}
                  </div>
                </>
              ) : null}
              {ghostBoothsHidden > 0 ? (
                <form action={setGhostBoothsEnabled} className="mt-1.5">
                  <input type="hidden" name="event_id" value={eventId} />
                  <input type="hidden" name="ghost" value="restore" />
                  <button type="submit" className="text-xs font-medium text-ink underline-offset-2 hover:underline">
                    {ghostBoothsHidden === 1 ? 'Show the one you hid again' : `Show the ${ghostBoothsHidden} you hid again`}
                  </button>
                </form>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
    </>
  );
  const arrangeMenuBody = (
    <>
      {lineUpRow}
      {seatingPoliciesBlock}
      {walkwayBlock}
      <MenuDivider />
      {roomSizeRow}
      {priorityRow}
      {room3dBlock}
    </>
  );
  const shareMenuBody = (
    <>
      <MenuCaption>Seat plan · A3</MenuCaption>
      <MenuRow icon={FileDown} label="In your colours" hint="Every table with its chairs · who sits where" href={`/dashboard/${eventId}/seating/export?mode=moodboard`} />
      <MenuRow icon={FileDown} label="Blueprint" hint="The same page as a clean line drawing" href={`/dashboard/${eventId}/seating/export?mode=blueprint`} />
      <MenuRow icon={FileDown} label="Caterer meal counts" hint="Meals per table + dietary · print or CSV" href={`/dashboard/${eventId}/seating/caterer`} target="_blank" />
      {/* ✍ The BLANK SEATING SHEET (owner 14 Dec 2026, drawing build-sessions/2026-12-15-blank-seating-sheet): a tap saves it in Blank lines, on A4. */}
      <MenuRow icon={Pencil} label="Blank seating sheet" hint="A numbered line for every chair · write names by hand" href={`/dashboard/${eventId}/seating/print?sheet=blank&format=pdf`} badge="New" />
      <MenuDivider />
      <MenuCaption>Guest photos in the 3D walk</MenuCaption>
      <MenuRow icon={Eye} label="Own table only" badge={photoVis === 'table' ? '✓' : undefined} onClick={() => setPhotoVisibility('table')} disabled={!canEdit} keepOpen />
      <MenuRow icon={Camera} label="All guests" badge={photoVis === 'all' ? '✓' : undefined} onClick={() => setPhotoVisibility('all')} disabled={!canEdit} keepOpen />
      <MenuRow icon={EyeOff} label="No photos" badge={photoVis === 'none' ? '✓' : undefined} onClick={() => setPhotoVisibility('none')} disabled={!canEdit} keepOpen />
      <MenuDivider />
      <MenuRow icon={Video} label="Walkthrough videos" href={`/dashboard/${eventId}/seating/walkthrough`} />
      <MenuRow icon={Printer} label="Publish & print" hint="Freeze a snapshot + printable signs / place cards" onClick={publishAndPrint} disabled={isPending || tables.length === 0} emphasized />
      {/* 🪧 The ENTRANCE SEATING CHART (owner 2026-10-13, #6503) — one sheet for the door, By table · A to Z, beside the pack it is printed with. */}
      <MenuRow icon={ListOrdered} label="Entrance seating chart" hint="One sheet for the door · by table or A to Z" href={`/dashboard/${eventId}/seating/chart`} />
    </>
  );

  // ═══════════ The Context Dock (verdict §1) — one contextual surface ═══════════
  // Precedence: picked-guest > picked-group > selected-table (edit-chairs is a
  // variant) > selected-marker > notice. A notice displaced by a higher state
  // falls back to the command-bar "N notices" expander.
  const selTable = view === 'plan' && highlightId ? tables.find((t) => t.table_id === highlightId) ?? null : null;
  const selM = view === 'plan' ? selMarker : null;
  const dockPrimary: 'picked-guest' | 'picked-group' | 'table' | 'marker' | 'notice' | null =
    pickedGuest ? 'picked-guest'
    : pickedGroup ? 'picked-group'
    : selTable ? 'table'
    : selM ? 'marker'
    : !inGuests && (notice || (autoRun && !isPhone)) ? 'notice' // Guests: the thumb row's toast says it (`seatToast`), clear of the zoom
    : null;
  const displacedNotice = notice && dockPrimary !== 'notice' && dockPrimary !== null ? notice : null;

  // §1.1 occlusion flip — deterministic bottom→top when the selection's screen
  // AABB (region-local) intersects the bottom dock rect. No measurement of the
  // object beyond its known footprint; two positions, zero auto-pan.
  const selectionAABB = (): { x0: number; y0: number; x1: number; y1: number } | null => {
    const regionRect = regionRef.current?.getBoundingClientRect();
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    if (!regionRect || !canvasRect) return null;
    const ox = canvasRect.left - regionRect.left;
    const oy = canvasRect.top - regionRect.top;
    const z = zoomRef.current;
    const toRegion = (xPct: number, yPct: number) => ({
      x: ox + (xPct / 100) * canvasRect.width * z + panRef.current.x,
      y: oy + (yPct / 100) * canvasRect.height * z + panRef.current.y,
    });
    if (selTable) {
      const pos = positions[selTable.table_id];
      if (!pos) return null;
      const geo = rowGeometry(selTable);
      const tScale = pxPerMeter ? M_PER_PX * pxPerMeter : 1;
      const hw = (geo.box.w / 2) * tScale * z;
      const hh = (geo.box.h / 2) * tScale * z;
      const c = toRegion(pos.x, pos.y);
      return { x0: c.x - hw, y0: c.y - hh - 28, x1: c.x + hw, y1: c.y + hh };
    }
    if (selM) {
      let xPct = 50;
      let yPct = 50;
      let hwPct = 6;
      let hhPct = 4;
      if (selM.kind === 'stage') { xPct = stage.x; yPct = stage.y; hwPct = stage.w / 2; hhPct = stage.h / 2; }
      else if (selM.kind === 'dance') { xPct = dance.x; yPct = dance.y; hwPct = dance.w / 2; hhPct = dance.h / 2; }
      else if (selM.kind === 'cocktail') { xPct = cocktail.x; yPct = cocktail.y; hwPct = cocktail.w / 2; hhPct = cocktail.h / 2; }
      else if (selM.kind === 'entrance') { xPct = entrance.x; yPct = entrance.y; }
      else if (selM.kind === 'service') { xPct = serviceDoor.x; yPct = serviceDoor.y; }
      else if (selM.kind === 'speakers') { xPct = speakers.x; yPct = speakers.y; }
      else if (selM.kind === 'booth') { const b = booths.find((x) => x.booth_id === selM.id); if (b) { xPct = b.x_pos; yPct = b.y_pos; } }
      else if (selM.kind === 'sign') { const s = signs.find((x) => x.sign_id === selM.id); if (s) { xPct = s.x_pos; yPct = s.y_pos; } }
      const c = toRegion(xPct, yPct);
      const hw = (hwPct / 100) * canvasRect.width * z;
      const hh = (hhPct / 100) * canvasRect.height * z;
      return { x0: c.x - hw, y0: c.y - hh, x1: c.x + hw, y1: c.y + hh };
    }
    return null;
  };
  const computeDockEdge = (): DockEdge => {
    if (dockPrimary !== 'table' && dockPrimary !== 'marker') return 'bottom';
    const region = regionRef.current?.getBoundingClientRect();
    const aabb = selectionAABB();
    if (!region || !aabb) return 'bottom';
    const DOCK_H = 68;
    const halfW = Math.min(region.width - 32, 512) / 2;
    const cxDock = region.width / 2;
    const dock = {
      x0: cxDock - halfW,
      x1: cxDock + halfW,
      y0: region.height - 16 - DOCK_H,
      y1: region.height - 16,
    };
    const intersects =
      aabb.x0 < dock.x1 && aabb.x1 > dock.x0 && aabb.y0 < dock.y1 && aabb.y1 > dock.y0;
    return intersects ? 'top' : 'bottom';
  };

  // ── Verb-row pieces (desktop dock density) ──────────────────────────────────
  /* 🔢 THE SEAT COUNTER — the shared Counter (kind 17), on the phone's sheet and the desktop dock alike. */
  const dockSeatsStepper = (t: EventTableRow) => {
    // 🪑 A joined set or a serpentine: one count for the whole table, shared evenly (`unitSeatsStepper`).
    const unit = unitOfTable(t.table_id);
    if (countsAsUnit(unit)) return unitSeatsStepper(unit);
    // ⬛ A square chooses its count (4–12): −/+ change the table's capacity and the chairs re-spread on four sides.
    if (t.table_type === 'square') {
      const q = squareCounter(sanitizeCapacity(t.capacity), occupantsFor(t).filter((g) => g !== null).length);
      return (
        <Counter
          label="Seats at this table"
          data="seats"
          value={q.value}
          onLess={() => q.less !== null && resizeTableCapacity(t, q.less)}
          onMore={() => q.more !== null && resizeTableCapacity(t, q.more)}
          lessDisabled={q.less === null || !canEdit}
          moreDisabled={q.more === null || !canEdit}
          lessLabel={q.lessLabel}
          moreLabel={q.moreLabel}
        />
      );
    }
    const c = counterFor(t);
    return (
      <Counter
        label="Seats at this table"
        data="seats"
        value={c.value}
        onLess={() => decSeat(t)}
        onMore={() => incSeat(t)}
        lessDisabled={c.less === null || !canEdit}
        moreDisabled={c.more === null || !canEdit}
        lessLabel={c.lessLabel}
        moreLabel={c.moreLabel}
      />
    );
  };
  // 🏛 A VENUE'S OWN TABLE (Spaces): its shape and its ONE chair count save together through the venue store
  //    (`venueTable` → Spaces `updateTable`), the way PlanMaker saved them. An event's table never comes here.
  const saveVenueTable = (t: EventTableRow, next: { shape?: PlanTableShape; ends?: boolean; chairs?: number }) => {
    const save = venueStore?.venueTable;
    if (!canEdit || !save || !t.plan_shape) return;
    const shape = next.shape ?? t.plan_shape;
    const ends = shape === 'long' && (next.ends ?? t.chairs_at_ends === true);
    const chairs = clampChairs(next.chairs ?? t.capacity);
    startTransition(async () => {
      const res = await save({ id: t.table_id, name: t.table_label, shape, chairs, ends });
      if (!res.ok) sayRefused(res.error ?? 'Couldn’t save that table. Try again.');
    });
  };
  const venueChairsStepper = (t: EventTableRow) => (
    <Counter
      label="Chairs at this table"
      data="seats"
      value={t.capacity}
      onLess={() => saveVenueTable(t, { chairs: t.capacity - 1 })}
      onMore={() => saveVenueTable(t, { chairs: t.capacity + 1 })}
      lessDisabled={!canEdit || t.capacity <= 1}
      moreDisabled={!canEdit || t.capacity >= PLAN_MAX_CHAIRS}
      lessLabel="One chair fewer"
      moreLabel="One chair more"
    />
  );
  const pickVenueShape = (t: EventTableRow, key: string) => {
    const pick = VENUE_TABLE_PICKS.find((p) => p.key === key);
    if (pick) saveVenueTable(t, { shape: pick.shape, ends: pick.ends });
  };
  const dockRotateCluster = (t: EventTableRow, step: number) => {
    const deg = rotationOf(t);
    return (
      <div className="flex items-center rounded-full border border-ink/15">
        <HoldButton
          onFire={() => rotateTable(t, -step)}
          disabled={!canEdit}
          ariaLabel={`Rotate ${step}° left`}
          className="flex h-11 w-11 items-center justify-center rounded-l-full text-ink/70 hover:bg-ink/5 disabled:opacity-40"
        >
          <RotateCcw className="h-4 w-4" />
        </HoldButton>
        {degEdit !== null && highlightId === t.table_id ? (
          <input
            autoFocus
            aria-label="Rotation degrees"
            value={degEdit}
            onChange={(e) => setDegEdit(e.target.value.replace(/[^0-9-]/g, ''))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const v = Number(degEdit);
                if (Number.isFinite(v)) commitRotationExact(t, v);
                setDegEdit(null);
              }
              if (e.key === 'Escape') setDegEdit(null);
            }}
            onBlur={() => {
              const v = Number(degEdit);
              if (Number.isFinite(v)) commitRotationExact(t, v);
              setDegEdit(null);
            }}
            className="w-9 bg-transparent text-center text-xs tabular-nums text-ink outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => canEdit && setDegEdit(String(deg))}
            title="Click to type an exact angle"
            className="w-9 text-center text-xs tabular-nums text-ink/70 hover:text-ink"
          >
            {deg}°
          </button>
        )}
        <HoldButton
          onFire={() => rotateTable(t, step)}
          disabled={!canEdit}
          ariaLabel={`Rotate ${step}° right`}
          className="flex h-11 w-11 items-center justify-center rounded-r-full text-ink/70 hover:bg-ink/5 disabled:opacity-40"
        >
          <RotateCw className="h-4 w-4" />
        </HoldButton>
      </div>
    );
  };
  const dockOverflowMenu = (t: EventTableRow) => (
    <div ref={dockOverflowRef} className="relative">
      <button
        type="button"
        onClick={() => setDockOverflow((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={dockOverflow}
        aria-label="More table options"
        className={`flex h-11 w-11 items-center justify-center rounded-lg text-ink/70 hover:bg-ink/5 ${dockOverflow ? 'bg-ink/5' : ''}`}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {dockOverflow ? (
        <>
          <div
            role="menu"
            className="absolute bottom-full right-0 z-50 mb-1 w-48 overflow-hidden rounded-2xl bg-cream p-1 shadow-lg ring-1 ring-ink/10"
          >
            {isVenue ? null : (
            <button type="button" role="menuitem" onClick={() => { setDockOverflow(false); setShapePickerOpen(true); setPickerOpen(false); }} className="flex min-h-11 w-full items-center rounded-full px-3 py-2 text-left text-sm text-ink hover:bg-ink/[0.04]">
              Change shape…
            </button>
            )}
            {isVenue ? null : (
            <button type="button" role="menuitem" onClick={() => { setDockOverflow(false); setEditChairs(true); setPickerOpen(false); setShapePickerOpen(false); }} className="flex min-h-11 w-full items-center rounded-full px-3 py-2 text-left text-sm text-ink hover:bg-ink/[0.04]">
              Edit chairs…
            </button>
            )}
            {isVenue ? null : (
            <button type="button" role="menuitem" data-table-name-open="" onClick={() => { setDockOverflow(false); setNameSheetFor(t.table_id); }} className="flex min-h-11 w-full items-center rounded-full px-3 py-2 text-left text-sm text-ink hover:bg-ink/[0.04]">
              Name…
            </button>
            )}
            <button type="button" role="menuitem" onClick={() => { setDockOverflow(false); rotateTable(t, 180); }} className="flex min-h-11 w-full items-center rounded-full px-3 py-2 text-left text-sm text-ink hover:bg-ink/[0.04]">
              Rotate 180°
            </button>
            {isVenue ? null : (
              <>
            <button type="button" role="menuitem" data-seat-plan-swap="" onClick={() => { setDockOverflow(false); armSwap(t); }} className="flex min-h-11 w-full items-center rounded-full px-3 py-2 text-left text-sm text-ink hover:bg-ink/[0.04]">
              Swap with another table…
            </button>
            {t.link_group_id ? (
              <button type="button" role="menuitem" onClick={() => { setDockOverflow(false); doUnlink(t.table_id); }} className="flex min-h-11 w-full items-center gap-1.5 rounded-full px-3 py-2 text-left text-sm text-mulberry hover:bg-mulberry/[0.06]">
                <Ungroup className="h-4 w-4" /> Break apart
              </button>
            ) : null}
              </>
            )}
          </div>
        </>
      ) : null}
    </div>
  );

  // ═══════════ THE CONTEXT DOCK (verdict §1) — one contextual surface ═══════════
  // Replaces the four competing chromes (popover · floating pills · marker
  // scatter · seat × chips). Precedence resolved above; bottom↔top flip is
  // deterministic; the phone sheet is the dock's sibling density.
  // 🪑 Built ONCE, placed by the shell: over the canvas (a dock) — or, in
  // Details on a phone, IN THE FLOW at the top of the guests part (`inline`),
  // never a sheet fixed over the Maker.
  const sheetVariant: 'sheet' | 'inline' = details ? 'inline' : 'sheet';
  /* 🪪 What the picked piece is called — one answer for the read-only dock and for the Guests sheet's heading. */
  const pieceName = (): string => {
    if (selTable) return nameOf(selTable);
    if (!selM) return '';
    if (selM.kind === 'booth') return booths.find((x) => x.booth_id === selM.id)?.label ?? 'Booth';
    if (selM.kind === 'sign') return signs.find((x) => x.sign_id === selM.id)?.label ?? 'Sign';
    if (selM.kind === 'dance') return 'Dance floor';
    if (selM.kind === 'service') return 'Service door';
    if (selM.kind === 'speakers') return 'Speakers';
    if (selM.kind === 'cocktail') return cocktail.label;
    if (selM.kind === 'entrance') return entrance.kind === 'tunnel' ? 'Walk-through' : 'Entrance';
    if (selM.kind === 'vpart') {
      const vs = vpSelOf(selM.id);
      return vs ? venuePartName(vs, vparts, cocktail.label) : 'Venue part';
    }
    return selM.kind.charAt(0).toUpperCase() + selM.kind.slice(1);
  };
  /* 🧾 IN GUESTS › SEATS ON A PHONE THE PIECE'S CONTROLS LIVE IN THE PEOPLE SHEET (owner, live iPhone 2026-10-29: the
     Stage showed TWO ✕). That sheet names the piece in its own heading and owns the ✕ — so the dock drawn inside it
     draws neither its name row nor a second ✕. */
  const dockInSheet = inGuests && isPhone;
  /* 👆 A PICKED PART'S SMALL MENU (drawing PR #8920, approved 9 Dec 2026) — filled below when 2D is the room
     (`roomOnly`): what it is (`TapKind`), each action's press or number line, and what More holds. The same handlers the
     part's bar pressed; nothing new writes. `tapMenuFor` (lib/seat-plan-tap-menu.ts) decides which actions show. */
  let tapPart = null as TapPart | null;
  /** More's last row for a part: Remove (the stage has none). The sheet shuts first, then the part goes. */
  const tapRemove = (close: () => void) => (
    <ActionButton tone="danger" icon={Trash2} label="Remove" disabled={!canEdit} onClick={() => { close(); removeSelectedMarker(); }} data-seat-part-remove="" />
  );
  const dockNode: React.ReactNode = (() => {
    if (dockPrimary === null) return null;
    // 🗺 2D is the room: a picked table's verbs are its small menu on the floor (`tableMenu`), never a dock or a sheet over the map.
    if (roomOnly && dockPrimary === 'table') return null;
    const edge = computeDockEdge();

    // §1.5 view-only honesty — when a table/marker is selected but a peer
    // holds the editor lock, the dock is a READ-ONLY summary + exactly one
    // Take-over button. Disabled looks disabled; the old silent no-op dies.
    if (!canEdit && (dockPrimary === 'table' || dockPrimary === 'marker')) {
      let glyph: React.ReactNode = null;
      const name = pieceName();
      let summary: string | null = null;
      if (selTable) {
        glyph = <ShapeGlyph shape={shapeHintFor(selTable.table_type)} className="h-3.5 w-3.5" />;
        summary = `${seatedAt(selTable.table_id)}/${effectiveCapacity(selTable.capacity, selTable.removed_seats)}`;
      }
      const takeOver = <ActionButton tone="neutral" icon={Eye} label={lock.status === 'stale_takeover_available' ? 'Take over' : 'Edit'} disabled={lock.status === 'acquiring'} onClick={lock.acquire} />;
      /* 🗺 2D is the room: a picked part that cannot be edited yet still wears its small menu (never the people sheet, which
         no longer rises over a pick in 2D) — its name and Take over. */
      if (roomOnly) {
        // Someone else holds the plan: the menu's one action is Take over (drawing § 3, "Every state").
        tapPart = {
          kind: 'mark',
          glyph,
          name,
          viewOnly: true,
          act: { 'take-over': { onClick: lock.acquire, label: lock.status === 'stale_takeover_available' ? 'Take over' : 'Edit' } },
          more: null,
        };
        return null;
      }
      return (
        <ContextDock variant={isPhone ? sheetVariant : 'dock'} edge={isPhone ? 'bottom' : edge} tone="neutral" glyph={dockInSheet ? undefined : glyph} name={dockInSheet ? undefined : name} boundsRef={regionRef} onDismiss={isPhone && !dockInSheet ? clearSelection : undefined}>
          {summary ? <span className="px-1 text-xs tabular-nums text-ink/70">{summary} seated</span> : null}
          {takeOver}
          {!isPhone ? (
            <button type="button" onClick={clearSelection} aria-label="Done" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink/70 hover:bg-ink/5">
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </ContextDock>
      );
    }

    // ── Pill states (bottom, no flip; shown in both plan + list views) ──
    if (dockPrimary === 'picked-guest' && pickedGuest && !inGuests) {
      return (
        <ContextDock variant="dock" edge="bottom" tone="picked-guest" boundsRef={regionRef}>
          <ChairAvatar guest={pickedGuest} color={colorFor(pickedGuest)} size={24} />
          <span className="min-w-0 flex-1 truncate px-1 text-sm">
            Seating <span className="font-semibold text-ink">{pickedGuest.name}</span> — {SEAT_PICK_HINT}
          </span>
          {pickedGuest.seated_table_id ? (
            <button
              type="button"
              onClick={() => unseat(pickedGuest.guest_id)}
              className="inline-flex h-11 items-center gap-1 rounded-lg border border-ink/15 px-2 text-xs text-ink hover:border-danger-400 hover:text-danger-600"
            >
              <UserMinus className="h-3.5 w-3.5" /> Unseat
            </button>
          ) : null}
          <button type="button" onClick={() => setPickedId(null)} aria-label="Cancel" className="flex h-11 w-11 items-center justify-center rounded-full text-ink/70 hover:bg-ink/5">
            <X className="h-4 w-4" />
          </button>
        </ContextDock>
      );
    }
    if (dockPrimary === 'picked-group' && pickedGroup) {
      return (
        <ContextDock variant="dock" edge="bottom" tone="picked-group" boundsRef={regionRef}>
          <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: pickedGroup.color }} />
          <span className="min-w-0 flex-1 truncate px-1 text-sm">
            Seating <span className="font-semibold text-ink">{pickedGroup.label}</span> ({pickedGroupMemberIds.length}{' '}
            {pickedGroupMemberIds.length === 1 ? 'member' : 'members'}) — tap a table.
          </span>
          <button type="button" onClick={() => setPickedGroupId(null)} aria-label="Cancel" className="flex h-11 w-11 items-center justify-center rounded-full text-ink/70 hover:bg-ink/5">
            <X className="h-4 w-4" />
          </button>
        </ContextDock>
      );
    }

    // ── Selected TABLE (edit-chairs is a variant of this state) ──
    if (dockPrimary === 'table' && selTable) {
      const st = selTable;
      const variant = isPhone ? sheetVariant : 'dock';
      const seated = seatedAt(st.table_id);
      const panel = shapePickerOpen ? (
        <ShapePicker
          value={st.table_type}
          seatedCount={seated}
          onApply={(tt) => { changeStyle(st, tt); setShapePickerOpen(false); }}
          onPreview={setPreviewType}
          onCancel={() => { setShapePickerOpen(false); setPreviewType(null); }}
        />
      ) : pickerOpen ? (
        <SeatPeoplePanel
          table={st}
          occ={occupantsFor(st)}
          guests={guests}
          groups={groups}
          tab={pickerTab}
          onTab={setPickerTab}
          q={pickerQ}
          onQ={setPickerQ}
          colorFor={colorFor}
          tableLabelById={tableLabelById}
          onSeatGuest={(gid) => seatGuestHere(st, gid)}
          onSeatGroup={(grpId) => seatGroupMembers(grpId, st.table_id)}
          onSeatTier={(tier) => seatTierHere(st, tier)}
          onUnseat={(gid) => unseat(gid)}
          roleSet={roleSet}
        />
      ) : null;

      const nameField = (big: boolean) => (
        <input
          key={st.table_id}
          defaultValue={nameOf(st)}
          aria-label="Table name"
          maxLength={64}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') { e.currentTarget.value = nameOf(st); e.currentTarget.blur(); }
          }}
          onBlur={(e) => renameTable(st.table_id, e.currentTarget.value)}
          className={
            big
              ? 'h-11 min-w-0 flex-1 rounded-xl border border-ink/15 bg-cream px-3 text-base font-medium text-ink outline-none focus:border-terracotta'
              : 'w-24 rounded-lg border border-transparent bg-ink/[0.04] px-2 py-1 text-sm font-medium text-ink outline-none focus:border-terracotta focus:bg-cream'
          }
        />
      );
      const seatPeopleBtn = (big: boolean) => (
        <button
          type="button"
          onClick={() => { setPickerOpen((v) => !v); setShapePickerOpen(false); }}
          aria-pressed={pickerOpen}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 font-medium ${big ? 'h-11 text-sm' : 'h-11 text-sm'} ${
            pickerOpen ? 'border-terracotta bg-terracotta/10 text-terracotta-700' : 'border-ink/15 text-ink/75 hover:bg-ink/5'
          }`}
        >
          <UserPlus className={big ? 'h-5 w-5' : 'h-4 w-4'} /> Seat people
        </button>
      );

      // Edit-chairs banner variant (§3).
      if (editChairs) {
        const banner = (
          <>
            <span className="min-w-0 flex-1 px-1 text-[13px] text-ink/80">
              Editing chairs — tap a chair to remove, a ghost to restore.
              {seatNotice && seatNotice.tableId === st.table_id ? ` · ${seatStepWords(editChairNo(seatNotice.tableId, seatNotice.seat), seatNotice.removed)} · not saved yet` : null}
            </span>
            <button
              type="button"
              onClick={() => setEditChairs(false)}
              className={`inline-flex shrink-0 items-center rounded-lg bg-mulberry px-3 font-semibold text-cream hover:bg-mulberry-600 ${isPhone ? 'h-11 text-sm' : 'h-11 text-sm'}`}
            >
              Done
            </button>
          </>
        );
        return (
          <ContextDock variant={variant} edge={variant === 'dock' ? edge : 'bottom'} tone="edit-chairs" glyph={<ShapeGlyph shape={shapeHintFor(st.table_type)} className="h-3.5 w-3.5" />} name={variant !== 'dock' ? nameOf(st) : undefined} boundsRef={regionRef}>
            {banner}
          </ContextDock>
        );
      }

      /* The counter's last step, said where it was pressed (kind 12 status line). No Undo (owner 10 Dec 2026): it waits
         for Done, and Discard changes takes it back. */
      const seatNote = seatNotice && seatNotice.tableId === st.table_id ? { words: `${seatStepWords(editChairNo(seatNotice.tableId, seatNotice.seat), seatNotice.removed)} · not saved yet` } : null;
      const undoStrip = seatNote ? (
        <span data-seat-note="" className="inline-flex h-11 shrink-0 items-center gap-1 rounded-lg bg-ink/[0.05] px-2 text-xs text-ink/75">
          {seatNote.words}
        </span>
      ) : null;

      const body = isPhone ? (
        // 📱 THE PHONE DOCK (owner 2026-10-01, the approved frame 3) — drawn by `PhoneTableDock` (`seat-plan-phone.tsx`), which holds the markup and takes every handler from
        // here untouched: the table's name, Type ▾, then the shipped verbs — − seats +, Rotate, Edit chairs…, Link… (the next table tapped joins it) or Unlink, Done.
        // Its guests and empty seats follow under it (Details' guests part).
        <PhoneTableDock
          tableId={st.table_id}
          tableLabel={nameOf(st)}
          typeValue={st.table_type}
          typeOptions={TABLE_TYPE_CATALOG.map((c) => ({ key: c.type, label: c.label, group: TABLE_KIND_WORD[c.shapeHint] }))}
          typeWord={TABLE_KIND_WORD[shapeHintFor(st.table_type)]}
          onRename={(label) => renameTable(st.table_id, label)}
          onPickType={(k) => changeStyle(st, k as TableType)}
          seats={dockSeatsStepper(st)}
          seatsLine={counterFor(st).line}
          seatNote={seatNote}
          canEdit={canEdit}
          onRotate={() => rotateTable(st, 90)}
          onEditChairs={() => { setEditChairs(true); setPickerOpen(false); setShapePickerOpen(false); }}
          linked={Boolean(st.link_group_id)}
          onUnlink={() => doUnlink(st.table_id)}
          linkPressed={linkFrom === st.table_id}
          onLink={() => {
            setLinkFrom((cur) => (cur === st.table_id ? null : st.table_id));
            if (linkFrom !== st.table_id) setNotice(`Now tap the table to join to “${nameOf(st)}”.`);
          }}
          swapPressed={swapFrom === st.table_id}
          onSwap={() => armSwap(st)}
          seatPeople={!details ? seatPeopleBtn(true) : null}
          onDone={() => { setLinkFrom(null); setSwapFrom(null); clearSelection(); }}
          onDelete={() => requestRemoveTable(st)}
        />
      ) : (
        // §1.2 — desktop dock, one row, exact order.
        <>
          <ShapeGlyph shape={shapeHintFor(st.table_type)} className="ml-1 h-3.5 w-3.5 shrink-0 text-ink/70" />
          {nameField(false)}
          {seatPeopleBtn(false)}
          {dockSeatsStepper(st)}
          {undoStrip}
          {dockRotateCluster(st, 15)}
          {dockOverflowMenu(st)}
          <span className="mx-0.5 h-6 w-px shrink-0 bg-ink/15" />
          <button type="button" onClick={() => requestRemoveTable(st)} aria-label="Delete table" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink/70 hover:bg-danger-50 hover:text-danger-600">
            <Trash2 className="h-4 w-4" />
          </button>
          <button type="button" onClick={clearSelection} aria-label="Done" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink/70 hover:bg-ink/5">
            <X className="h-4 w-4" />
          </button>
        </>
      );
      /* 🏛 A VENUE'S OWN TABLE (Spaces): the same dock, its Shape pick the venue's four and its counter the ONE chair
         count; no guests, no chairs to mark, no linking or swapping (those are an event's). The couple's body above is
         untouched. */
      const venueBody = isPhone ? (
        <PhoneTableDock
          tableId={st.table_id}
          tableLabel={st.table_label}
          typeValue={venuePickFor(st).key}
          typeOptions={VENUE_TABLE_PICKS.map((p) => ({ key: p.key, label: p.label }))}
          typeWord={venuePickFor(st).label}
          onRename={(label) => renameTable(st.table_id, label)}
          onPickType={(k) => pickVenueShape(st, k)}
          seats={venueChairsStepper(st)}
          seatsLine={venueRowWords(st)}
          seatNote={null}
          canEdit={canEdit}
          onRotate={() => rotateTable(st, 90)}
          onEditChairs={() => {}}
          linked={false}
          onUnlink={() => {}}
          linkPressed={false}
          onLink={() => {}}
          swapPressed={false}
          seatPeople={null}
          venue
          onDone={clearSelection}
          onDelete={() => requestRemoveTable(st)}
        />
      ) : (
        <>
          <ShapeGlyph shape={shapeHintFor(st.table_type)} className="ml-1 h-3.5 w-3.5 shrink-0 text-ink/70" />
          {nameField(false)}
          <PickMenu
            label="Table shape"
            value={venuePickFor(st).key}
            options={VENUE_TABLE_PICKS.map((p) => ({ key: p.key, label: p.label }))}
            onPick={(k) => pickVenueShape(st, k)}
            dataAttr="data-seat-plan-type"
            compact
            className="shrink-0 border border-ink/15"
          />
          {venueChairsStepper(st)}
          {dockRotateCluster(st, 15)}
          {dockOverflowMenu(st)}
          <span className="mx-0.5 h-6 w-px shrink-0 bg-ink/15" />
          <ActionButton tone="danger" quiet iconOnly icon={Trash2} label="Delete table" onClick={() => requestRemoveTable(st)} className="!h-11 !w-11 shrink-0" />
          <ActionButton tone="neutral" quiet iconOnly icon={X} label="Done" onClick={clearSelection} className="!h-11 !w-11 shrink-0" />
        </>
      );
      return (
        <ContextDock
          variant={variant}
          edge={variant === 'dock' ? edge : 'bottom'}
          tone="neutral"
          glyph={undefined}
          boundsRef={regionRef}
          panel={panel}
        >
          {isVenue ? venueBody : body}
        </ContextDock>
      );
    }

    // ── Selected MARKER (§1.4) ──
    if (dockPrimary === 'marker' && selM) {
      const big = isPhone;
    
      /* 📱 On a phone the marker's two steps are THE shared ActionButton — Done the filled step, as on the table's sheet
         (`PhoneTableDock`) — never a bare bordered box, which in the sheet's column read as a text field (owner 2026-10-29). */
      /* 🧰 ONE BAR FOR EVERY SELECTED THING (owner 6 Dec 2026, on a booth's bar: *"look at the inconsistent toolbar of
         the item selected"*). On a computer a part's last two steps are the TABLE's: a divider, then the quiet icon
         Remove and the quiet icon Done (`!h-11 !w-11`) — never two bordered word-pills of their own size. */
      const removeBtn = big ? (
        <ActionButton tone="danger" icon={Trash2} label="Remove" onClick={removeSelectedMarker} />
      ) : (
        <>
          <span className="mx-0.5 ml-auto h-6 w-px shrink-0 bg-ink/15" />
          <ActionButton tone="danger" quiet iconOnly icon={Trash2} label="Remove" onClick={removeSelectedMarker} className="!h-11 !w-11 shrink-0" data-seat-part-remove="" />
        </>
      );
      const doneBtn = big ? (
        <span className="ml-auto inline-flex">
          <ActionButton tone="brand" main icon={Check} label="Done" onClick={clearSelection} />
        </span>
      ) : (
        <>
          {/* The stage has no Remove: its Done still stands behind the divider. */}
          {selM.kind === 'stage' ? <span className="mx-0.5 ml-auto h-6 w-px shrink-0 bg-ink/15" /> : null}
          <ActionButton tone="neutral" quiet iconOnly icon={X} label="Done" onClick={clearSelection} className="!h-11 !w-11 shrink-0" data-seat-part-done="" />
        </>
      );
      const seg = (opts: { key: string; label: string; active: boolean; onClick: () => void }[], label: string) => (
        /* The app's ONE pill selector (owner 2026-10-08) — at its own height, the same on a phone and a computer, beside
           the bar's 44-px steppers and buttons (a 26-px squeeze here made it the one short thing in the bar). */
        <PillTrack role="group" aria-label={label} className="shrink-0">
          {opts.map((o) => (
            <PillButton key={o.key} on={o.active} onClick={o.onClick} aria-pressed={o.active}>
              {o.label}
            </PillButton>
          ))}
        </PillTrack>
      );

      let glyph: React.ReactNode = null;
      let name: string | undefined;
      let panel: React.ReactNode = null;
      let mBody: React.ReactNode = null;

      if (selM.kind === 'booth') {
        const b = booths.find((x) => x.booth_id === selM.id);
        if (!b) return null;
        glyph = <BoothIcon type={b.booth_type} className="h-3.5 w-3.5 text-terracotta-700" />;
        name = b.booth_type === 'unassigned' ? 'Pick type' : boothPresenceLabel(b);
        /* 🏪 ONE ROW, THE LIST ON ASK (owner 8 Dec 2026, mid-wedding: *"i cannot control the elements anymore. the whole
           seatplan is covered"*). The supplier list is never the bar's attached panel: "Pick a supplier" (or "Change"
           once one is set) opens it in a Sheet (`boothPicker`), so the plan stays visible and draggable. */
        const pickBtn = (
          <ActionButton
            tone="neutral"
            icon={b.event_vendor_id ? ArrowLeftRight : Store}
            label={b.event_vendor_id ? 'Change' : 'Pick a supplier'}
            onClick={() => setBoothPickId(b.booth_id)}
            className="shrink-0"
            data-seat-booth-pick=""
          />
        );
        // 🏪 A booked supplier's booth, selected while the Room step is edited: their card is one press from here.
        const cardBtn = roomOnly && boothHasSupplier(b) ? (
          <ActionButton tone="neutral" icon={Store} label="Supplier" quiet={!big} iconOnly={!big} className={big ? undefined : '!h-11 !w-11 shrink-0'} onClick={() => setBoothCardId(b.booth_id)} data-seat-booth-card="" />
        ) : null;
        const boothRound = b.shape === 'round';
        const setBoothShape = (shape: 'rect' | 'round') => {
          setBooths((bs) => bs.map((x) => (x.booth_id === b.booth_id ? { ...x, shape } : x)));
          setBoothsDirty(true);
        };
        const boothShapeSeg = seg(
          [
            { key: 'rect', label: 'Rectangle', active: !boothRound, onClick: () => setBoothShape('rect') },
            { key: 'round', label: 'Round', active: boothRound, onClick: () => setBoothShape('round') },
          ],
          'Booth shape',
        );
        mBody = (
          <>
            {boothShapeSeg}
            {pickBtn}
            {partSizeDock('booth', b.booth_id)}
            {cardBtn}
            {removeBtn}
            {doneBtn}
          </>
        );
        /* 👆 The booth's menu: Pick a supplier (or Change) · Size; More holds its name (a custom booth prints it on the
           plan, decision 3), what it offers, its shape, the supplier's card and Remove. */
        tapPart = {
          kind: 'booth',
          glyph,
          name,
          hasSupplier: Boolean(b.event_vendor_id),
          act: {
            'pick-supplier': { onClick: () => setBoothPickId(b.booth_id) },
            'change-supplier': { onClick: () => setBoothPickId(b.booth_id) },
            size: { strip: partSizeDock('booth', b.booth_id) },
          },
          more: (close) => (
            <>
              {b.event_vendor_id ? null : (
                <FormRows data="seat-booth-name">
                  <TypedRow
                    key={b.booth_id}
                    data="seat-booth-name"
                    attrs={{ 'data-seat-booth-name': '' }}
                    name="Name"
                    value={b.label}
                    maxLength={BOOTH_LABEL_MAX}
                    required
                    onKeep={(label) => {
                      renameBooth(b.booth_id, label);
                      return { ok: true as const };
                    }}
                  />
                </FormRows>
              )}
              <BoothOfferingsField booth={b} onSetOfferings={(v) => setBoothOfferings(b.booth_id, v)} />
              {boothShapeSeg}
              {boothHasSupplier(b) ? (
                <ActionButton tone="neutral" icon={Store} label="See their card" onClick={() => { close(); setBoothCardId(b.booth_id); }} data-seat-booth-card="" />
              ) : null}
              {tapRemove(close)}
            </>
          ),
        };
      } else if (selM.kind === 'vpart') {
        // 🏛 One of the six venue parts (5 Dec): its own steps (`VenuePartsDock`), then Remove and Done.
        const vs = vpSelOf(selM.id);
        if (!vs) return null;
        glyph = <DoorOpen className="h-3.5 w-3.5 text-terracotta-700" />;
        name = venuePartName(vs, vparts, cocktail.label);
        mBody = (
          <>
            <VenuePartsDock
              sel={vs}
              parts={vparts}
              rooms={vroomsNow()}
              secondName={cocktail.label}
              canEdit={canEdit}
              big={big}
              onChange={changeVparts}
              onRefuse={sayRefused}
              onAddStanding={addStandingBeside}
              onAddTunnel={addTunnelAt}
            />
            {removeBtn}
            {doneBtn}
          </>
        );
        /* 👆 The venue part's menu: the SAME `VenuePartsDock`, a slice at a time (`show`) — a number line for Slide,
           Width or Size, the rest under More. */
        const dock = (...only: VenueDockGroup[]) => (
          <VenuePartsDock
            sel={vs}
            parts={vparts}
            rooms={vroomsNow()}
            secondName={cocktail.label}
            canEdit={canEdit}
            big={false}
            onChange={changeVparts}
            onRefuse={sayRefused}
            onAddStanding={addStandingBeside}
            onAddTunnel={addTunnelAt}
            show={(g) => only.includes(g)}
          />
        );
        const vpMore = (...only: VenueDockGroup[]) =>
          function vpMoreSheet(close: () => void) {
            return (
              <>
                {only.length ? <div className="flex min-w-0 flex-wrap items-center gap-1.5">{dock(...only)}</div> : null}
                {tapRemove(close)}
              </>
            );
          };
        if (vs.kind === 'door') {
          const hasTunnel = vparts.tunnels.some((t) => t.doorId === vs.id);
          tapPart = {
            kind: 'door',
            glyph,
            name,
            act: {
              slide: { strip: dock('slide') },
              width: { strip: dock('width') },
              tunnel: { onClick: () => addTunnelAt(vs.id), label: hasTunnel ? 'Tunnel' : 'Add tunnel', icon: hasTunnel ? ChevronRight : Plus },
            },
            more: vpMore('kind', 'wall'),
          };
        } else if (vs.kind === 'divider') {
          const dv = vparts.sections.dividers.find((x) => x.id === vs.id);
          tapPart = {
            kind: 'divider',
            glyph,
            name,
            act: {
              'open-close': dv
                ? {
                    label: dv.open ? 'Close it' : 'Open it',
                    onClick: () => {
                      const cur = vpartsRef.current;
                      changeVparts({ ...cur, sections: { ...cur.sections, dividers: cur.sections.dividers.map((x) => (x.id === dv.id ? { ...x, open: !x.open } : x)) } });
                    },
                  }
                : undefined,
              slide: { strip: dock('slide') },
            },
            more: vpMore(),
          };
        } else if (vs.kind === 'tunnel') {
          tapPart = { kind: 'tunnel', glyph, name, act: { size: { strip: dock('size') }, 'leads-to': { strip: dock('leads-to') } }, more: vpMore('stands-in') };
        } else if (vs.kind === 'standing') {
          tapPart = { kind: 'standing', glyph, name, act: { 'one-more': { onClick: () => addStandingBeside(vs.id) } }, more: vpMore('note', 'turn') };
        } else {
          tapPart = { kind: 'truss', glyph, name, act: { size: { strip: dock('size') } }, more: vpMore('from') };
        }
      } else if (selM.kind === 'entrance') {
        glyph = <DoorOpen className="h-3.5 w-3.5 text-terracotta-700" />;
        name = entrance.kind === 'tunnel' ? 'Walk-through' : 'Entrance';
        const entranceStyle = (
          <>
            {seg(
              [
                { key: 'door', label: 'Door', active: entrance.kind === 'door', onClick: () => { setEntrance((en) => ({ ...en, kind: 'door' })); setFloorDirty(true); } },
                { key: 'tunnel', label: 'Walk-through', active: entrance.kind === 'tunnel', onClick: () => { setEntrance((en) => ({ ...en, kind: 'tunnel' })); setFloorDirty(true); } },
              ],
              'Entrance style',
            )}
            {entrance.kind === 'tunnel' ? (
              <div className="flex shrink-0 items-center rounded-full border border-ink/15">
                <button type="button" aria-label="Decrease depth" onClick={() => { setEntrance((en) => ({ ...en, depthM: Math.max(1.5, Math.round((en.depthM - 0.5) * 2) / 2) })); setFloorDirty(true); }} className={`flex ${big ? 'h-11 w-11' : 'h-11 w-11'} items-center justify-center rounded-l-full text-ink/70 hover:bg-ink/5`}>
                  <Minus className="h-4 w-4" />
                </button>
                <span className="px-1 text-xs tabular-nums text-ink/70">{entrance.depthM.toFixed(1)}m</span>
                <button type="button" aria-label="Increase depth" onClick={() => { setEntrance((en) => ({ ...en, depthM: Math.min(8, Math.round((en.depthM + 0.5) * 2) / 2) })); setFloorDirty(true); }} className={`flex ${big ? 'h-11 w-11' : 'h-11 w-11'} items-center justify-center rounded-r-full text-ink/70 hover:bg-ink/5`}>
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            ) : null}
          </>
        );
        mBody = (
          <>
            {entranceStyle}
            {partSizeDock('entrance', null)}
            {removeBtn}
            {doneBtn}
          </>
        );
        tapPart = {
          kind: 'mark',
          glyph,
          name,
          act: { size: { strip: partSizeDock('entrance', null) } },
          more: (close) => (
            <>
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">{entranceStyle}</div>
              {tapRemove(close)}
            </>
          ),
        };
      } else if (selM.kind === 'cocktail') {
        glyph = <Martini className="h-3.5 w-3.5 text-terracotta-700" />;
        name = cocktail.label;
        const cocktailPlace = (
          <>
            {/* 🔒 A locked room says its size and keeps no placement control (`roomsLocked`): re-docking it to the entrance
                would move it. Its size is typed in the Room size sheet. */}
            {roomsLocked ? (
              venueScaled ? (
                <span className="shrink-0 text-sn-xs tabular-nums text-ink/70" data-room-locked="cocktail">
                  {`${((cocktail.w / 100) * venue.width).toFixed(1)} × ${((cocktail.h / 100) * venue.length).toFixed(1)} m`}
                </span>
              ) : null
            ) : (
              seg(
                [
                  { key: 'linked', label: 'With entrance', active: cocktail.linked, onClick: () => { if (!cocktail.linked) toggleCocktailLink(); } },
                  { key: 'separate', label: 'Separate', active: !cocktail.linked, onClick: () => { if (cocktail.linked) toggleCocktailLink(); } },
                ],
                'Cocktail room placement',
              )
            )}
          </>
        );
        mBody = (
          <>
            {cocktailPlace}
            {removeBtn}
            {doneBtn}
          </>
        );
        // 👆 The second room (the Foyer at Cale-Ice): Room size opens the room's own sheet; More holds where it stands.
        tapPart = {
          kind: 'foyer',
          glyph,
          name,
          act: { 'room-size': isVenue ? undefined : { onClick: () => setShowRoomPanel(true) } },
          more: (close) => (
            <>
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">{cocktailPlace}</div>
              {tapRemove(close)}
            </>
          ),
        };
      } else if (selM.kind === 'dance') {
        glyph = <Footprints className="h-3.5 w-3.5 text-mulberry/70" />;
        name = 'Dance floor';
        // 💃 Venue part 4 (5 Dec): Rectangle or Round ("Across" in metres), Flat or Raised (0.1–1 m).
        const dW = venue.enabled ? venue.width : 0;
        const dD = venue.enabled ? venue.length : 0;
        const acrossM = dW && dD ? Math.round(Math.min((dance.w / 100) * dW, (dance.h / 100) * dD) * 2) / 2 : null;
        const setAcross = (m: number) => {
          if (!dW || !dD) return;
          const a = Math.max(2, Math.min(dW, dD, m));
          // 🧱 It grows about its middle until a wall or another part stops it (`partResizeTo`).
          const q = round ? partResizeTo('dance', { w: a, l: a }) : null;
          if (q?.stop) sayResizeStopped('dance floor', q.stop, q.partId);
          const across = q ? q.w : a;
          setDance((dz) => ({ ...dz, ...(q ? { x: q.x, y: q.y } : {}), w: (across / dW) * 100, h: (across / dD) * 100 }));
          setFloorDirty(true);
        };
        const round = vparts.danceShape === 'round';
        const raise = vparts.danceRaiseM;
        const danceShapeSeg = seg(
          [
            { key: 'rect', label: 'Rectangle', active: !round, onClick: () => commitVparts({ ...vpartsRef.current, danceShape: 'rect' }) },
            { key: 'round', label: 'Round', active: round, onClick: () => { commitVparts({ ...vpartsRef.current, danceShape: 'round' }); if (acrossM !== null) setAcross(acrossM); } },
          ],
          'Dance floor shape',
        );
        mBody = (
          <>
            {seg(
              [
                { key: 'rect', label: 'Rectangle', active: !round, onClick: () => commitVparts({ ...vpartsRef.current, danceShape: 'rect' }) },
                { key: 'round', label: 'Round', active: round, onClick: () => { commitVparts({ ...vpartsRef.current, danceShape: 'round' }); if (acrossM !== null) setAcross(acrossM); } },
              ],
              'Dance floor shape',
            )}
            {round && acrossM !== null ? (
              <Counter
                label="Across, in metres"
                data="dance-across"
                value={acrossM}
                onLess={() => setAcross(acrossM - 0.5)}
                onMore={() => setAcross(acrossM + 0.5)}
                lessDisabled={!canEdit || acrossM <= 2}
                moreDisabled={!canEdit || acrossM >= Math.min(dW, dD)}
                lessLabel="Smaller across"
                moreLabel="Wider across"
              />
            ) : null}
            {seg(
              [
                { key: 'flat', label: 'Flat', active: raise === null, onClick: () => commitVparts({ ...vpartsRef.current, danceRaiseM: null }) },
                { key: 'raised', label: 'Raised', active: raise !== null, onClick: () => { if (raise === null) commitVparts({ ...vpartsRef.current, danceRaiseM: DANCE_HEIGHT_M.standard }); } },
              ],
              'Dance floor height',
            )}
            {raise !== null ? (
              <Counter
                label="Height, in metres"
                data="dance-height"
                value={raise}
                onLess={() => commitVparts({ ...vpartsRef.current, danceRaiseM: Math.max(DANCE_HEIGHT_M.min, Math.round((raise - 0.1) * 10) / 10) })}
                onMore={() => commitVparts({ ...vpartsRef.current, danceRaiseM: Math.min(DANCE_HEIGHT_M.max, Math.round((raise + 0.1) * 10) / 10) })}
                lessDisabled={!canEdit || raise <= DANCE_HEIGHT_M.min}
                moreDisabled={!canEdit || raise >= DANCE_HEIGHT_M.max}
                lessLabel="Lower"
                moreLabel="Higher"
              />
            ) : null}
            {removeBtn}
            {doneBtn}
          </>
        );
        // 👆 The dance floor's menu: Size · Height, each one number line; More holds its shape and Remove.
        tapPart = {
          kind: 'dance',
          glyph,
          name,
          act: {
            size: {
              strip: round ? (
                <>
            {round && acrossM !== null ? (
              <Counter
                label="Across, in metres"
                data="dance-across"
                value={acrossM}
                onLess={() => setAcross(acrossM - 0.5)}
                onMore={() => setAcross(acrossM + 0.5)}
                lessDisabled={!canEdit || acrossM <= 2}
                moreDisabled={!canEdit || acrossM >= Math.min(dW, dD)}
                lessLabel="Smaller across"
                moreLabel="Wider across"
              />
            ) : null}
                </>
              ) : venueScaled ? (
                <>
                  <MetreSizeField label="Dance W (m)" metres={(dance.w / 100) * venue.width} onMetres={(m) => typeFloorSize('dance', 'w', m)} />
                  <MetreSizeField label="Dance L (m)" metres={(dance.h / 100) * venue.length} onMetres={(m) => typeFloorSize('dance', 'l', m)} />
                </>
              ) : undefined,
            },
            height: {
              strip: (
                <>
            {seg(
              [
                { key: 'flat', label: 'Flat', active: raise === null, onClick: () => commitVparts({ ...vpartsRef.current, danceRaiseM: null }) },
                { key: 'raised', label: 'Raised', active: raise !== null, onClick: () => { if (raise === null) commitVparts({ ...vpartsRef.current, danceRaiseM: DANCE_HEIGHT_M.standard }); } },
              ],
              'Dance floor height',
            )}
            {raise !== null ? (
              <Counter
                label="Height, in metres"
                data="dance-height"
                value={raise}
                onLess={() => commitVparts({ ...vpartsRef.current, danceRaiseM: Math.max(DANCE_HEIGHT_M.min, Math.round((raise - 0.1) * 10) / 10) })}
                onMore={() => commitVparts({ ...vpartsRef.current, danceRaiseM: Math.min(DANCE_HEIGHT_M.max, Math.round((raise + 0.1) * 10) / 10) })}
                lessDisabled={!canEdit || raise <= DANCE_HEIGHT_M.min}
                moreDisabled={!canEdit || raise >= DANCE_HEIGHT_M.max}
                lessLabel="Lower"
                moreLabel="Higher"
              />
            ) : null}
                </>
              ),
            },
          },
          more: (close) => (
            <>
              {danceShapeSeg}
              {tapRemove(close)}
            </>
          ),
        };
      } else if (selM.kind === 'service') {
        glyph = <Truck className="h-3.5 w-3.5 text-ink/70" />;
        name = 'Service door';
        mBody = (<>{partSizeDock('service', null)}{removeBtn}{doneBtn}</>);
        tapPart = { kind: 'mark', glyph, name, act: { size: { strip: partSizeDock('service', null) } }, more: (close) => tapRemove(close) };
      } else if (selM.kind === 'speakers') {
        glyph = <Speaker className="h-3.5 w-3.5 text-ink/70" />;
        name = 'Speakers';
        mBody = (<>{partSizeDock('speakers', null)}{removeBtn}{doneBtn}</>);
        tapPart = { kind: 'mark', glyph, name, act: { size: { strip: partSizeDock('speakers', null) } }, more: (close) => tapRemove(close) };
      } else if (selM.kind === 'sign') {
        const s = signs.find((x) => x.sign_id === selM.id);
        if (!s) return null;
        glyph = <Navigation className="h-3.5 w-3.5 text-mulberry/70" />;
        name = undefined;
        const signSet = (
          <>
            <input
              key={s.sign_id}
              defaultValue={s.label}
              aria-label="Sign label"
              maxLength={24}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = s.label; e.currentTarget.blur(); } }}
              onBlur={(e) => relabelSign(s.sign_id, e.currentTarget.value)}
              className={big ? 'h-11 min-w-0 flex-1 rounded-xl border border-ink/15 bg-cream px-3 text-base font-medium text-ink outline-none focus:border-terracotta' : 'w-28 rounded-lg border border-transparent bg-ink/[0.04] px-2 py-1 text-sm font-medium text-ink outline-none focus:border-terracotta focus:bg-cream'}
            />
            <div className="flex shrink-0 items-center rounded-full border border-ink/15">
              <button type="button" aria-label="Rotate 45° left" onClick={() => rotateSignBy(s.sign_id, -45)} className={`flex ${big ? 'h-11 w-11' : 'h-11 w-11'} items-center justify-center rounded-l-full text-ink/70 hover:bg-ink/5`}>
                <RotateCcw className="h-4 w-4" />
              </button>
              <span className="w-9 text-center text-xs tabular-nums text-ink/70">{s.rotation_deg}°</span>
              <button type="button" aria-label="Rotate 45° right" onClick={() => rotateSignBy(s.sign_id, 45)} className={`flex ${big ? 'h-11 w-11' : 'h-11 w-11'} items-center justify-center rounded-r-full text-ink/70 hover:bg-ink/5`}>
                <RotateCw className="h-4 w-4" />
              </button>
            </div>
          </>
        );
        mBody = (
          <>
            {signSet}
            {partSizeDock('sign', s.sign_id)}
            {removeBtn}
            {doneBtn}
          </>
        );
        tapPart = {
          kind: 'mark',
          glyph,
          name: s.label || 'Sign',
          act: { size: { strip: partSizeDock('sign', s.sign_id) } },
          more: (close) => (
            <>
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">{signSet}</div>
              {tapRemove(close)}
            </>
          ),
        };
      } else {
        // stage — honest permanence: no remove. Said as a sentence beside Done, never an orphan "· permanent" line.
        glyph = <span className="text-xs font-semibold uppercase tracking-wide text-ink/70">Stage</span>;
        name = 'Stage';
        mBody = (
          <>
            <span data-seat-stage-stays="" className={big ? 'min-w-0 flex-1 text-[13.5px] text-ink/70' : 'px-1 text-xs text-ink/70'}>
              {big ? 'The stage stays on the plan — drag it to move it.' : '· permanent'}
            </span>
            {doneBtn}
          </>
        );
        // 👆 The stage's menu: Size only — it cannot be removed, so it has no More.
        tapPart = {
          kind: 'stage',
          glyph: null,
          name: 'Stage',
          act: {
            size: venueScaled
              ? {
                  strip: (
                    <>
                      <MetreSizeField label="Stage W (m)" metres={(stage.w / 100) * venue.width} onMetres={(m) => typeFloorSize('stage', 'w', m)} />
                      <MetreSizeField label="Stage L (m)" metres={(stage.h / 100) * venue.length} onMetres={(m) => typeFloorSize('stage', 'l', m)} />
                    </>
                  ),
                }
              : undefined,
          },
          more: null,
        };
      }

      /* 🗺 2D is the room: a picked part's steps are the TABLE's own small menu (`partMenu`, `SeatTapMenu`), never a pill floating over
         the plan (owner 6 Dec 2026: *"look at the inconsistent toolbar of the item selected"* — a table got the card
         under the plan, a booth a pill whose steps ran out of it and a supplier list lying on the tables). */
      if (roomOnly) return null;
      return (
        <ContextDock
          variant={isPhone ? sheetVariant : 'dock'}
          edge={isPhone ? 'bottom' : edge}
          tone="neutral"
          glyph={dockInSheet ? undefined : glyph}
          name={dockInSheet ? undefined : name}
          boundsRef={regionRef}
          panel={panel}
          onDismiss={isPhone && !dockInSheet ? clearSelection : undefined}
        >
          {/* 📱 One wrapping row on a phone — the sheet's column would stretch each step into its own full-width line. */}
          {big ? <div className="flex flex-wrap items-center gap-2">{mBody}</div> : mBody}
        </ContextDock>
      );
    }

    // ── Notice (lowest precedence) ──
    // The last change to many seats' one line (desktop; a phone shows it in its head). No Undo: it waits for Done.
    if (dockPrimary === 'notice' && !notice && autoRun) {
      return (
        <ContextDock variant="dock" edge="bottom" tone="notice" boundsRef={regionRef}>
          <span data-seat-plan-toast="" className="min-w-0 flex-1 px-1 text-sm text-warn-900">{autoRun.text}</span>
          <button type="button" onClick={() => setAutoRun(null)} aria-label="Dismiss" className="flex h-11 w-11 items-center justify-center rounded-full text-warn-700 hover:bg-warn-100">
            <X className="h-4 w-4" />
          </button>
        </ContextDock>
      );
    }
    if (dockPrimary === 'notice' && notice) {
      return (
        <ContextDock variant="dock" edge="bottom" tone="notice" boundsRef={regionRef}>
          <span className="min-w-0 flex-1 px-1 text-sm text-warn-900">{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" className="flex h-11 w-11 items-center justify-center rounded-full text-warn-700 hover:bg-warn-100">
            <X className="h-4 w-4" />
          </button>
        </ContextDock>
      );
    }
    return null;
  })();
  const dockInline = details !== null && isPhone && (dockPrimary === 'table' || dockPrimary === 'marker');

  // ══════════════ 🪑 DETAILS › YOUR EVENT › SEAT PLAN — THE SHELL, RE-SPLIT ══════════════
  // Owner 2026-09-28, DECISION_LOG "THE SEAT PLAN MOVES INTO DETAILS AND WEARS
  // THE THREE COLUMNS" (+ 2026-09-29 "THE SEAT PLAN IS LIVE BEHIND ONE DOOR").
  // Everything below READS this editor's state and CALLS its handlers — no
  // second copy of a rule or a save ("extract the shell, don't fork the logic").
  //   LEFT   the place's elements (`seatPlanPlaceRows`) — the navigator's pieces;
  //          a row selects that object on the plan, a tap on the plan picks the row.
  //   MIDDLE this frame — the plan (2D · 3D · List), the command bar, the dock.
  //   RIGHT  the guests (`seatPlanGuestSections`): Unseated first, "Seat at… ▾",
  //          a picked table's own guests and empty seats, "+ Seat next unseated".
  const [, setSeatPiece] = useDetailsPiece('seating');
  /* 🧭 STUDIO › SEAT PLAN on a phone (owner 2026-10-08, studio round 3): the map gets the screen —
     one compact head row, the tools in the thumb zone, the people list a pull-up sheet over the map
     (`seat-plan-phone.tsx`). Every opener of the Details editor (the people, a table, the rules,
     a new table) raises that sheet instead; the guests are drawn there, not in the lower third. */
  /* 🗂 R4 (owner 2026-10-28/29, *"follow the screen"*): Guests › Seats wears this chrome at EVERY width — the pinned head,
     the map filling the view, the verbs in the thumb row at the foot. Only a phone puts the people in a sheet; from 768
     they are the side panel (`seat-plan-in-guests.tsx`). */
  const studioSeat = details !== null && ((isPhone && maker?.stagesStudio === true) || inGuests);
  const peopleInSheet = studioSeat && isPhone;
  const [peopleOpen, setPeopleOpen] = useState(false);
  const openDetailsEditorShipped = useDetailsEditorOpener();
  const openDetailsEditor = () => (peopleInSheet ? setPeopleOpen(true) : openDetailsEditorShipped());
  /* 📐 Studio: the WHOLE room on open — fitted to the map's own box, and fitted again while that box
     settles (the head, the tools and the sheet arrive after the first frame), until the couple moves
     the view themselves (the zoom or pan then differs from the last fit, and it is left alone). */
  const studioFitRef = useRef<{ z: number; x: number; y: number } | null>(null);
  const addSeenRef = useRef(false);
  useEffect(() => {
    if (!studioSeat || view !== 'plan') return;
    const region = regionRef.current;
    if (!region) return;
    let frame = 0;
    const fit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const last = studioFitRef.current;
        const moved = last && (last.z !== zoomRef.current || last.x !== panRef.current.x || last.y !== panRef.current.y);
        if (moved) return;
        const canvas = canvasRef.current;
        const world = worldRef.current;
        if (!canvas || !world) return;
        openView();
        studioFitRef.current = { z: zoomRef.current, x: panRef.current.x, y: panRef.current.y };
      });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(region);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fit once per open of the plan; the observer refits while the box settles
  }, [studioSeat, view, venueScaled]);
  /* 📐 AFTER EVERY ADD AND EVERY DRAFT THE PLAN OPENS FITTED TO THE ROOM (owner 2026-11-20) — and when the Add box
     opens or closes, since the foot of the floor it leaves free changes (the box's height is measured a beat later). */
  useEffect(() => {
    if (!inGuests || view !== 'plan') return;
    const t = setTimeout(() => {
      // 🔍 The first pass is the plan opening (readable near the stage); every later add or draft shows the room.
      if (!addSeenRef.current) {
        addSeenRef.current = true;
        openViewRef.current();
      } else fitViewRef.current();
      studioFitRef.current = { z: zoomRef.current, x: panRef.current.x, y: panRef.current.y };
    }, 80);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the count and the box, never every render
  }, [tables.length, addingTable]);
  // A venue part is the editor's own pick, not a navigator piece.
  const seatPieceKey = seatPlanPieceKey({ table: highlightId, marker: selMarker && selMarker.kind !== 'vpart' ? { kind: selMarker.kind, id: selMarker.id } : null });
  /* 🗺 2D IS THE ROOM: A PICK NEVER RAISES THE PEOPLE SHEET THERE — a table's verbs are `tableMenu`, a part's (the stage, a
     booth, a sign, the foyer, a door…) are `partMenu`, both small menus on the floor (drawing #8920). The sheet is modal: raised over a picked part
     it covered that bar and made it inert, and closing it cleared the pick — so on a phone a part could not be resized,
     reshaped or removed, and a picked foyer's parts could not be dragged (review of #8827 and #8831, 7 Dec 2026). */
  useEffect(() => {
    if (!details) return;
    // The picked object is the navigator's picked piece; on a phone its part opens.
    setSeatPiece(seatPieceKey, seatPieceKey ? { openEditor: true } : undefined);
    if (peopleInSheet && seatPieceKey && !roomOnly) setPeopleOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the setter is rebuilt every render; only the pick matters
  }, [seatPieceKey]);
  // 🏛 A venue part is not a navigator piece, but on a phone its steps live in the same sheet: a pick opens it (not in 2D).
  const vpartPicked = selMarker?.kind === 'vpart' ? selMarker.id : null;
  useEffect(() => {
    if (details && peopleInSheet && vpartPicked && !roomOnly) setPeopleOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the pick matters
  }, [vpartPicked]);
  // The right part shows the guests, the rules, the Guests' map (the Indoor
  // Blueprint), or the new-table panel.
  const [guestsMode, setGuestsMode] = useState<'guests' | 'rules' | 'map'>(details?.part === 'map' ? 'map' : 'guests');

  // 🚪 "SHOW GUESTS THEIR SEATS EARLY" (owner 2026-09-30: "seatplan will show
  // on the date of the event"). Guests' seats open BY THEMSELVES from 00:00
  // Manila on the event's day — the one rule, `guestsMaySeeSeats` in
  // lib/guests-may-see-seats.ts, which Find your seat, the seat passes and the
  // 3D walk all ask. This switch is `event_floor_plan.published_at`: on =
  // `publishSeating` (the Publish & print action, which also stamps the table
  // signs) opens seats BEFORE the day; off = `unpublishSeating` hides them
  // again before the day. From the day on it no longer hides anything.
  // Saves immediately; never drafted.
  const [doorOpen, setDoorOpen] = useState(Boolean(floorPlan.published_at));
  useEffect(() => {
    setDoorOpen(Boolean(floorPlan.published_at));
  }, [floorPlan.published_at]);
  const [doorNote, setDoorNote] = useState<string | null>(null);
  /* 🪑 HOW GUESTS SEE THEIR SEAT (owner 2026-11-01, DECISION_LOG "SEATS: WHAT EACH VIEW DOES" item 3) — beside the switch
     above, live like it; a refusal puts the last saved choice back and says so (a save never resets the screen). */
  const [seatView, setSeatView] = useState<GuestSeatView>(parseGuestSeatView(floorPlan.guest_seat_view));
  useEffect(() => {
    setSeatView(parseGuestSeatView(floorPlan.guest_seat_view));
  }, [floorPlan.guest_seat_view]);
  const [seatViewNote, setSeatViewNote] = useState<string | null>(null);
  const pickSeatView = (next: string) => {
    const v = parseGuestSeatView(next);
    const was = seatView;
    if (v === was) return;
    setSeatView(v);
    setSeatViewNote(null);
    startTransition(async () => {
      try {
        const res = await guestSeatView(eventId, { kind: 'set', view: v });
        if (!res.ok) {
          setSeatView(was);
          setSeatViewNote(res.error);
        }
      } catch {
        setSeatView(was);
        setSeatViewNote('That did not save — nothing changed. Please try again.');
      }
    });
  };
  const flipDoor = (open: boolean) => {
    const was = doorOpen;
    setDoorOpen(open);
    setDoorNote(null);
    const fd = new FormData();
    fd.set('event_id', eventId);
    startTransition(async () => {
      try {
        if (open) await publishSeating(fd);
        else await unpublishSeating(fd);
      } catch {
        setDoorOpen(was);
        setDoorNote('That did not save — nothing changed. Please try again.');
      }
    });
  };
  /* 🧩 THE SWITCH IS THE FORM ROW'S (owner 2026-10-09, the templates): the name with its ⓘ, the status line under it, a refusal under that — the SAME write
     (`flipDoor`: `publishSeating` / `unpublishSeating`, live, never drafted). */
  const doorStrip = details ? (
    <div data-seat-plan-door={doorOpen || seatDayHasCome ? 'open' : 'closed'} className="shrink-0 border-b border-ink/10 bg-cream px-3">
      <FormRows data="seat-plan-door" width="auto">
        <SwitchRow
          name="Show guests their seats early"
          about={{
            words:
              'Guests see their seats on the day. Want them to see it earlier? Turn this on. Turn it off before the day and they are hidden again. From the day itself guests always see their seats — this switch no longer hides them then. Find your seat, the seat passes and the 3D walk of your room all follow this. Printing the table signs does not turn it on. Apply in the Maker does not cover the seat plan.',
          }}
          on={doorOpen}
          onChange={(open) => flipDoor(open)}
          note={
            seatDayHasCome
              ? 'It’s the day — guests see their seats.'
              : doorOpen
                ? 'Guests see their seats now.'
                : 'Guests see their seats on the day.'
          }
          problem={doorNote}
          attrs={{ 'data-seat-plan-door-switch': '' }}
        />
        <ChosenRow
          name="How guests see their seat"
          about={{
            words:
              'What a guest’s seat page shows them. Both: the 2D map first, with the 3D walk beside it. 2D map: the map only. 3D walk: they walk to their seat in 3D (the map shows instead if your room has no 3D walk). Their guest card shows you the same.',
          }}
          value={seatView}
          options={GUEST_SEAT_VIEWS.map((k) => ({ key: k, label: GUEST_SEAT_VIEW_LABEL[k] }))}
          onPick={pickSeatView}
          buttonText={GUEST_SEAT_VIEW_SHORT[seatView]}
          dataAttr="data-seat-plan-guest-view"
          problem={seatViewNote}
          attrs={{ 'data-seat-plan-guest-view-row': '' }}
        />
      </FormRows>
    </div>
  ) : null;
  /* 🧊 THE 3D PLAN'S FACTS, BEHIND ⓘ (owner 2026-10-29, *"put it behind (i)"*) — the four facts the retired 3D Plan page
     showed (`lib/plan3d-control.ts`, restored as it was), counted from the plan this editor holds and the page's reads.
     The status follows the switch above as it flips. Next to that switch in the Seats ⋯ menu; the switch stays the one
     way to show the seats early. */
  const plan3dFacts = details
    ? resolvePlan3dFacts(
        { measured: plan3d?.eventMeasured ?? true, slug: plan3d?.slug ?? null, eventDate, timezone: plan3d?.timezone ?? null },
        {
          measured: true,
          published: doorOpen || seatDayHasCome,
          publishedAt: doorOpen ? floorPlan.published_at ?? null : null,
          tables: tables.length,
          seated: seatedCount,
        },
        { shared: true, measured: true, total: guests.length, withAvatar: plan3d?.withAvatar ?? null },
      )
    : null;
  const plan3dFactsRow = plan3dFacts ? <SeatPlanFacts facts={plan3dFacts} /> : null;

  // LEFT — the place. Tapping a row picks it on the plan (the 2D plan: leaving
  // 3D or the list for it). A guest or group picked on the right is SEATED by
  // tapping a table row, exactly as tapping the table on the plan does.
  const placeRows = details
    ? seatPlanPlaceRows({
        // 🪑 A joined set or a serpentine of many pieces is ONE row: its name, everyone at it and all its seats (its
        // first piece picks it, and the plan lights the whole set) — so "Tables · N" is the header's own count.
        tables: seatPlanPlaceUnits(
          displayUnits.map((u) => ({
            serpentine: unitKindOf(u.members) === 'serpentine',
            pieces: u.members.map((t) => ({ id: t.table_id, label: nameOf(t), shape: TABLE_SHAPE_WORD[t.table_type], seated: seatedAt(t.table_id), seats: effectiveCapacity(t.capacity, t.removed_seats) })),
          })),
        ),
        dance: dance.enabled,
        entrance: { enabled: entrance.enabled, walkThrough: entrance.kind === 'tunnel' },
        service: serviceDoor.enabled,
        speakers: speakers.enabled,
        cocktail: { enabled: cocktail.enabled, label: cocktail.label },
        booths: booths.map((b) => ({ id: b.booth_id, label: b.booth_type === 'unassigned' ? 'Booth' : boothPresenceLabel(b) })),
        signs: signs.map((x) => ({ id: x.sign_id, label: x.label })),
      })
    : [];
  const pickPlace = (key: string) => {
    if (key === SEAT_PLAN_MAP_PIECE) {
      clearSelection();
      setShowAddTable(false);
      setGuestsMode((m) => (m === 'map' ? 'guests' : 'map'));
      openDetailsEditor();
      return;
    }
    const sel = parseSeatPlanPiece(key);
    if (stepsOn) {
      /* 🎚 The one switch (owner 10 Dec 2026): a table row opens Tables, a part's row opens Room — the 2D step that moves
         it. The column only points; seating happens only in the List. */
      onSelectView('2d');
      setSeatStep(sel.table ? 'tables' : 'room');
      if (sel.table) selectTable(sel.table);
      else if (sel.marker) selectMarker(sel.marker.kind, sel.marker.id);
      return;
    }
    if (in3d) leave3d(null);
    if (view !== 'plan') setView('plan');
    if (sel.table) {
      const t = tables.find((x) => x.table_id === sel.table);
      if (t && pickedId) {
        seatGuestAtUnit(t, pickedId);
        setPickedId(null);
        return;
      }
      if (t && pickedGroupId) {
        seatGroupAt(t.table_id);
        return;
      }
      selectTable(sel.table);
    } else if (sel.marker) {
      selectMarker(sel.marker.kind, sel.marker.id);
    }
  };
  const placeList = (
    <>
      {(['tables', 'place'] as const).map((grp) => {
        const rows = placeRows.filter((r) => r.group === grp);
        return (
          <Fragment key={grp}>
            <p className="hidden px-2.5 pb-0.5 pt-2 text-xs font-semibold uppercase tracking-[0.06em] text-ink/70 lg:block">
              {grp === 'tables' ? `Tables · ${formatCount(rows.length)}` : 'The place'}
            </p>
            {grp === 'tables' && rows.length === 0 ? (
              <p className="hidden px-2.5 text-xs text-ink/70 lg:block">No tables yet — Add, or Auto Arrange.</p>
            ) : null}
            {rows.map((r) => (
              <DetailsPieceButton key={r.key} on={r.key === seatPieceKey} onPick={() => pickPlace(r.key)} data={r.key}>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">{r.label}</span>
                  {r.sub ? <small className="truncate text-xs opacity-70">{r.sub}</small> : null}
                </span>
              </DetailsPieceButton>
            ))}
          </Fragment>
        );
      })}
      <p className="hidden px-2.5 pb-0.5 pt-2 text-xs font-semibold uppercase tracking-[0.06em] text-ink/70 lg:block">For your guests</p>
      <DetailsPieceButton
        on={guestsMode === 'map' && seatPieceKey === null && !showAddTable}
        onPick={() => pickPlace(SEAT_PLAN_MAP_PIECE)}
        data={SEAT_PLAN_MAP_PIECE}
      >
        <span className="flex min-w-0 flex-col">
          <span className="truncate">Guests&rsquo; map</span>
          <small className="truncate text-xs opacity-70">Find my table · the way in</small>
        </span>
      </DetailsPieceButton>
    </>
  );

  // RIGHT — the guests.
  const freeSeatsAt = (t: EventTableRow) => {
    const removed = removedSeatSet(t.removed_seats, t.capacity);
    return occupantsFor(t).filter((g, i) => g === null && !removed.has(i)).length;
  };
  const seatAtOptions = details
    ? // 🪑 A joined set is ONE choice (its name, the free chairs over all its pieces); a pick seats into its first free one.
      seatAtChoices(displayUnits.map((u) => ({ id: u.lead.table_id, label: nameOf(u.lead), free: u.members.reduce((n, m) => n + freeSeatsAt(m), 0) }))).map((o) => ({
        key: o.id,
        label: o.label,
      }))
    : [];
  const guestSections = details
    ? seatPlanGuestSections(guests, { query: search, onlyUnseated, sides: details.sides, groups })
    : null;
  const nextUp = nextUnseatedGuest(guests, pickedId);
  const unseatedComing = countStillToSeat(guests);
  const detailsTable = details && highlightId ? tables.find((t) => t.table_id === highlightId) ?? null : null;
  const togglePick = (g: SeatingGuest) => setPickedId((id) => (id === g.guest_id ? null : g.guest_id));
  /* 👁 THE COLUMN IS READ-ONLY ON 3D (owner 10 Dec 2026, the one switch): seating happens only in the List. A name tapped
     beside the room shows where they sit — the room's own Guide me walks them to their seat (the same as the search). */
  const showSeatIn3d = (g: SeatingGuest) => {
    if (g.seated_table_id) setRoomGuide((c) => ({ guestId: g.guest_id, at: (c?.at ?? 0) + 1 }));
  };
  const seatAtMenu = (g: SeatingGuest) =>
    seatAtOptions.length === 0 ? (
      <span className="shrink-0 text-xs text-ink/70">No free seats</span>
    ) : (
      <PickMenu
        label="Seat at…"
        value={null}
        options={seatAtOptions}
        onPick={(id) => {
          const t = tables.find((x) => x.table_id === id);
          if (t) seatGuestAtUnit(t, g.guest_id);
        }}
        dataAttr="data-seat-at"
        className="shrink-0 px-2.5 text-xs"
      />
    );
  const back = (label: string, onBack: () => void) => (
    <button
      type="button"
      onClick={onBack}
      className="sn-press inline-flex min-h-11 items-center self-start text-[13px] font-medium text-ink/70 underline-offset-2 hover:underline"
    >
      ‹ {label}
    </button>
  );
  // ══════════════ 📱 MOVE ONE GUEST (owner 2026-10-01, the approved frame 4) ══════════════
  // Tap a guest → a sheet with ONE Table ▾: only tables with room for them and
  // the +1 who moves with them (a linked unit is one row), or + New table (the
  // room's default Round, placed in open space and seated in the same tap).
  // (2026-11-16: a guest is also DRAGGED from the tray under the floor — `seat-face-tray.tsx`; a tap there opens this.)
  const firstNameOf = (name: string) => name.replace(/^(Mr|Mrs|Ms|Miss|Dr|Atty|Engr|Hon)\.?\s+/i, '').split(/\s+/)[0] ?? name;
  /* 🔢 "Antonio’s +2" under a "+2 · TBA" seat — the seat's own number among its guest's seats, never a fixed "+1"
     (owner 2026-11-01, DECISION_LOG "SEATS 2D IS THE ROOM"). 🔒 lib/a-second-plus-one-says-plus-two.test.ts */
  const plusOneIdx = useMemo(() => plusOneSeatIndexes(guests), [guests]);
  const plusOneHint = (g: SeatingGuest) => {
    const by = g.plus_one_of ? guestsById.get(g.plus_one_of) : null;
    return by ? `${firstNameOf(by.name)}’s ${plusOneMark(plusOneIdx.get(g.guest_id) ?? 0)}` : null;
  };
  const openMove = (id: string) => {
    setMoveGuestId(id);
    setMoveTo(null);
  };
  const moveGuest = moveGuestId ? guestsById.get(moveGuestId) ?? null : null;
  // Who moves: the guest, and their +1s who sit with them (or have no seat yet).
  const moveParty = moveGuest
    ? [
        moveGuest,
        ...guests.filter(
          (x) =>
            x.plus_one_of === moveGuest.guest_id &&
            x.rsvp_status !== 'declined' &&
            (x.seated_table_id === null || x.seated_table_id === moveGuest.seated_table_id),
        ),
      ]
    : [];
  /** A unit's free chairs in walking order, chair 1 first (`unitChairsSat`, the ONE chair order). */
  const freeChairsOf = (u: TableDisplayUnit) => unitChairsSat(u).flatMap((c) => (c.guest === null ? [{ tableId: c.table.table_id, seat: c.seat }] : []));
  /** 🪑 Seat a party (its lead first) at a unit's free chairs — ONE change in the waiting list (owner 10 Dec 2026), sent on
   *  Done as one write per table the party lands at (`along`), so a refusal never moves a +1 without them. False when
   *  there is no chair. The move sheet, a table made for someone and a grown serpentine all queue through this. */
  const queuePartyAt = (unit: TableDisplayUnit, party: readonly SeatingGuest[], at?: ReadonlyArray<{ tableId: string; seat: number }>): boolean => {
    const lead = party[0];
    if (!lead) return false;
    // `at`: the chairs picked for them (the bar's run of chairs together); absent = the free chairs from chair 1 on.
    const chairs = at ?? freeChairsOf(unit);
    const legs = new Map<string, Array<{ guestId: string; seat: number }>>();
    party.slice(0, chairs.length).forEach((g, i) => {
      const c = chairs[i]!;
      legs.set(c.tableId, [...(legs.get(c.tableId) ?? []), { guestId: g.guest_id, seat: c.seat }]);
    });
    const calls = [...legs].map(([tableId, seats]) => {
      const [first, ...rest] = seats;
      const fd = new FormData();
      fd.set('event_id', eventId);
      fd.set('table_id', tableId);
      fd.set('guest_id', first!.guestId);
      fd.set('seat_number', String(first!.seat));
      if (rest.length) fd.set('along', JSON.stringify(rest.map((x) => ({ guest_id: x.guestId, seat_number: x.seat }))));
      return { call: 'assignGuest' as const, fd };
    });
    if (calls.length === 0) return false;
    const firstLeg = [...legs][0]!;
    queueSeat({
      label: party.length > 1 ? `${lead.name} and ${formatCount(party.length - 1)} more` : lead.name,
      detail: `${seatWords(lead.seated_table_id, lead.seat_number)} → ${seatWords(firstLeg[0], firstLeg[1][0]!.seat)}`,
      calls,
      ops: [...legs].flatMap(([tableId, seats]) => seats.map((x) => ({ type: 'seat' as const, guestId: x.guestId, tableId, seat: x.seat }))),
    });
    return true;
  };
  /* 🪑 A TABLE MADE OR GROWN FOR SOMEONE (controller review of #8967: no seat is written before Done). The table is the
     layout and is made now, as Accept's new tables are; the people it was made for wait in the list like any move —
     queued once the fresh tables draw its chairs (`seats`: the unit's size it was made or grown to). */
  const [seatWhenMade, setSeatWhenMade] = useState<{ tableId: string; ids: string[]; seats: number } | null>(null);
  useEffect(() => {
    if (!seatWhenMade) return;
    const unit = unitOfTable(seatWhenMade.tableId);
    if (!unit || unit.capacity < seatWhenMade.seats) return; // its chairs are not drawn yet — the fresh tables bring them
    setSeatWhenMade(null);
    const party = seatWhenMade.ids.map((id) => guestsById.get(id)).filter((g): g is SeatingGuest => Boolean(g));
    if (!queuePartyAt(unit, party)) setNotice(`${unit.label} has no free chair, so nobody was seated there.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the made table's chairs arrive
  }, [seatWhenMade, displayUnits]);
  const NEW_TABLE_KEY = '__new_table';
  const newTableType = TABLE_TYPE_CATALOG.find((c) => c.type === 'round_10')!;
  const moveOptions = moveGuest
    ? [
        ...moveTargets(
          displayUnits
            .filter((u) => shapeHintFor(u.lead.table_type) !== 'sweetheart' || u.members.some((m) => m.table_id === moveGuest.seated_table_id))
            .map((u) => ({ id: u.key, label: u.label, free: freeChairsOf(u).length, tableIds: u.members.map((m) => m.table_id) })),
          { currentTableId: moveGuest.seated_table_id, party: moveParty.length },
        ).map((o) => ({
          key: o.id,
          label: o.label,
          trail: o.current
            ? { text: 'their table now', tone: 'muted' as const }
            : { text: `${formatCount(o.free)} free`, tone: 'ok' as const },
        })),
        { key: NEW_TABLE_KEY, label: '+ New table', trail: { text: `${TABLE_KIND_WORD.round} · ${formatCount(newTableType.defaultCapacity)}`, tone: 'muted' as const } },
      ]
    : [];
  const doMove = () => {
    if (!moveGuest || !moveTo || !canEdit) return;
    const party = moveParty;
    setMoveGuestId(null);
    // 🔒 #17: the phone's "Move to…" never moves a locked guest (nor their +1 away from them).
    if (refuseLocked(...party.map((g) => g.guest_id))) return;
    if (moveTo === NEW_TABLE_KEY) {
      const fd = new FormData();
      fd.set('event_id', eventId);
      fd.set('lock_id', lock.lockId ?? '');
      fd.set('table_label', nextTableName(tables.map((t) => t.table_label)));
      fd.set('table_type', newTableType.type);
      fd.set('capacity', String(newTableType.defaultCapacity));
      const spawn = computeSpawnFor(newTableType.type, newTableType.defaultCapacity);
      if (spawn) {
        fd.set('x_pos', String(spawn.x));
        fd.set('y_pos', String(spawn.y));
      }
      // 🪑 The table is made now (the layout); the party waits in the list for Done (`seatWhenMade`), like any move.
      startTransition(async () => {
        const made = await runGated(() => createTable(fd));
        // A table that landed is redrawn by `createTable`'s own answer (it revalidates); only a refused one re-reads.
        // one-render: keep (after-failure) — the refused create revalidated nothing; re-read what the plan really holds.
        if (made === null) return router.refresh();
        if (saidLocked(made)) return;
        const tableId = (made as { tableId?: string | null } | undefined)?.tableId;
        if (!tableId) return sayRefused('The new table wasn’t made, so nobody moved. Try again.');
        setSeatWhenMade({ tableId, ids: party.map((g) => g.guest_id), seats: newTableType.defaultCapacity });
      });
      return;
    }
    const unit = displayUnits.find((u) => u.key === moveTo);
    if (!unit || unit.members.some((m) => m.table_id === moveGuest.seated_table_id)) return;
    queuePartyAt(unit, party);
  };
  const moveSheet =
    moveGuest && isPhone ? (
      <MoveGuestSheet
        firstName={firstNameOf(moveGuest.name)}
        fullName={moveGuest.name}
        initial={moveGuest.initials.slice(0, 1)}
        sub={moveGuest.seated_table_id ? `now at ${tableLabelById.get(moveGuest.seated_table_id) ?? 'a table'}` : 'not seated yet'}
        options={moveOptions}
        value={moveTo}
        onPick={setMoveTo}
        partyNote={
          moveParty.length > 1
            ? `${firstNameOf(moveGuest.name)}’s +1${moveParty.length > 2 ? 's' : ''}, ${moveParty
                .slice(1)
                .map((g) => g.name)
                .join(' and ')}, ${moveParty.length > 2 ? 'move' : 'moves'} too.`
            : null
        }
        onMove={doMove}
        onClose={() => setMoveGuestId(null)}
        busy={isPending}
      />
    ) : null;

  const tableGuests = (t: EventTableRow) => {
    const occ = occupantsFor(t);
    const removed = removedSeatSet(t.removed_seats, t.capacity);
    const seatedHere = occ.filter(Boolean).length;
    const cap = effectiveCapacity(t.capacity, t.removed_seats);
    const nextForSeat = pickedGuest ?? nextUp;
    return (
      <section data-seat-plan-table={t.table_id} className="flex flex-col gap-1.5">
        <p className="flex items-baseline justify-between gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">
          <span className="min-w-0 truncate">{nameOf(t)}</span>
          <span className="shrink-0 tabular-nums">
            {formatCount(seatedHere)}/{formatCount(cap)}
          </span>
        </p>
        <ul className="space-y-0.5">
          {occ.map((g, i) =>
            removed.has(i) ? null : g ? (
              <MemberRow
                key={g.guest_id}
                guest={g}
                color={colorFor(g)}
                picked={pickedId === g.guest_id}
                tableLabel={null}
                // 📱 Tap a guest → "Move … to…" (one Table ▾); a desk keeps tap-to-pick.
                onPick={() => (isPhone ? openMove(g.guest_id) : togglePick(g))}
                hint={isPhone ? plusOneHint(g) ?? 'tap · move' : null}
                onCyclePriority={() => cyclePriority(g)}
                roleSet={roleSet}
                /* The templates' ICON-ONLY ActionButton (`iconOnly`): the guest's name keeps its room — a labelled pill took 80 px of it. 44 px to tap (`!w-11`, the height is the app's 44), named for the guest. */
                trailing={
                  canEdit ? (
                    <ActionButton tone="neutral" quiet iconOnly icon={UserMinus} label="Unseat" name={`Unseat ${g.name}`} className="!w-11" onClick={() => unseat(g.guest_id)} />
                  ) : undefined
                }
              />
            ) : (
              <li key={`empty-${i}`}>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center gap-2 border-b border-ink/10 px-1 text-left text-[13px] text-ink/70 hover:bg-ink/[0.03] disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={!canEdit || !nextForSeat}
                  data-seat-plan-empty-seat={i}
                  onClick={() => {
                    if (!nextForSeat) return;
                    seatGuestHere(t, nextForSeat.guest_id, i);
                    if (pickedGuest) setPickedId(null);
                  }}
                >
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-dashed border-ink/30 text-xs text-ink/70">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">Empty seat</span>
                  <span className="min-w-0 truncate text-xs text-ink/70">
                    {pickedGuest
                      ? `Seat ${pickedGuest.name} here`
                      : nextUp
                        ? `Tap · ${nextUp.name}`
                        : 'Everyone is seated'}
                  </span>
                </button>
              </li>
            ),
          )}
        </ul>
        <div className="flex flex-wrap gap-1.5 pt-1">
          <ActionButton
            tone="brand"
            icon={UserPlus}
            label="Seat next unseated"
            data-seat-plan-next=""
            disabled={!canEdit || !nextUp || seatedHere >= cap}
            onClick={() => nextUp && seatGuestHere(t, nextUp.guest_id)}
          />
          <ActionButton tone="neutral" quiet icon={Users} label="All guests" onClick={clearSelection} />
        </div>
      </section>
    );
  };
  // The Indoor Blueprint's preview list — one row per seated guest, by name.
  const blueprintGuests = details
    ? guests
        .filter((g) => g.seated_table_id)
        .map((g) => ({ tableId: g.seated_table_id!, guestName: g.name, tableLabel: tableLabelById.get(g.seated_table_id!) ?? 'Table' }))
        .sort((a, b) => a.guestName.localeCompare(b.guestName))
    : [];
  /* The Seat plan's right part (Details) — a NODE, not a count. */
  const guestsNode = details ? (
    <div data-seat-plan-guests="" className="flex flex-col gap-3">
      {/* The table's (or element's) own controls, on a phone — in the flow. */}
      {dockInline ? dockNode : null}
      {showAddTable && canEdit ? (
        <>
          {back('Guests', () => setShowAddTable(false))}
          {addTablePanel}
        </>
      ) : guestsMode === 'rules' ? (
        <>
          {back('Guests', () => setGuestsMode('guests'))}
          {rulesPane}
        </>
      ) : guestsMode === 'map' && !detailsTable ? (
        /* 🗺 The Indoor Blueprint, its shipped studio whole — drawn from this
           plan's own tables and seats; its entrance is the plan's entrance
           (`saveEntrance` writes `event_floor_plan`, the column this editor's
           Entrance marker reads), so the plan re-reads it after a save. */
        <>
          {back('Guests', () => setGuestsMode('guests'))}
          <p className="text-xs text-ink/70">
            Each guest taps Find my table and sees this map — their table, and the way from the entrance.
          </p>
          <BlueprintStudio
            key={`${entrance.x}:${entrance.y}`}
            eventId={eventId}
            tables={tables}
            initialEntrance={{ x: entrance.x, y: entrance.y }}
            guestOptions={blueprintGuests}
            saveAction={async (fd) => {
              await saveEntrance(fd);
            }}
            noSeatsNote="Seat a guest on the plan and you can preview their map here."
          />
        </>
      ) : detailsTable ? (
        tableGuests(detailsTable)
      ) : (
        <>
          <p className="text-xs text-ink/70" data-seat-plan-counts="">
            {formatCount(guests.length)} {guests.length === 1 ? 'guest' : 'guests'} ·{' '}
            <span className={unseatedComing > 0 ? 'font-semibold text-terracotta-700' : ''}>
              {formatCount(unseatedComing)} unseated
            </span>
          </p>
          {searchRow}
          <FormRows data="seat-plan-only-unseated">
            <SwitchRow name="Only unseated" on={onlyUnseated} onChange={setOnlyUnseated} attrs={{ 'data-seat-plan-only-unseated': '' }} />
          </FormRows>
          {guestSections?.sections.map((sec) => (
            <section key={sec.key} data-seat-plan-section={sec.key} className="flex flex-col gap-1">
              <p
                className={`text-xs font-semibold uppercase tracking-[0.06em] ${sec.unseated ? 'text-terracotta-700' : 'text-ink/70'}`}
              >
                {sec.label} · {formatCount(sec.guestIds.length)}
              </p>
              {sec.unseated && sec.guestIds.length === 0 ? (
                <p className="text-xs text-ink/70">{search.trim() ? 'No one unseated matches.' : 'Everyone who is coming has a seat.'}</p>
              ) : null}
              <ul className="space-y-0.5">
                {sec.guestIds.map((id) => {
                  const g = guestsById.get(id);
                  if (!g) return null;
                  return (
                    <MemberRow
                      key={id}
                      guest={g}
                      color={colorFor(g)}
                      picked={pickedId === id}
                      tableLabel={g.seated_table_id ? tableLabelById.get(g.seated_table_id) ?? null : null}
                      onPick={() => (in3d ? showSeatIn3d(g) : togglePick(g))}
                      onCyclePriority={() => cyclePriority(g)}
                      roleSet={roleSet}
                      trailing={!g.seated_table_id && canEdit && !in3d ? seatAtMenu(g) : undefined}
                    />
                  );
                })}
              </ul>
            </section>
          ))}
          {guestSections && guestSections.notComing > 0 ? (
            <p className="text-xs text-ink/70">
              {formatCount(guestSections.notComing)} not coming — not listed.
            </p>
          ) : null}
          {groups.length > 0 ? (
            <section data-seat-plan-section="groups" className="flex flex-col gap-1">
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">Groups · {formatCount(groups.length)}</p>
              <ul className="space-y-0.5">
                {groups.map((grp) => (
                  <li key={grp.group_id} className="flex min-h-11 items-center gap-2 border-b border-ink/10 px-1">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: grp.color }} />
                    <span className="min-w-0 flex-1 truncate text-sm text-ink">{grp.label}</span>
                    <span className="text-xs text-ink/70">{formatCount(grp.member_count)}</span>
                    {groupVerbs(grp)}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </div>
  ) : null;

  // ══════════════ 📱 THE PHONE'S HEAD + FOOT (owner 2026-10-01, frames 1–3) ══════════════
  // Every number is counted here, never typed: units (linked tables once, the
  // sweetheart not a guest table), seated guests, the Unseated section's own
  // count (the chip opens that list), the room from its size.
  const roomName = seatPlanRoomName(venueScaled ? { width: venue.width, length: venue.length } : null);
  const headline = seatPlanHeadline({
    units: displayUnits.map((u) => ({ sweetheart: shapeHintFor(u.lead.table_type) === 'sweetheart' })),
    seated: seatedCount,
    roomName,
    dayHasCome: seatDayHasCome,
    showingEarly: doorOpen,
  });
  const openUnseated = () => {
    selectPanelTab('people');
    setOnlyUnseated(true);
    if (details) {
      clearSelection();
      setShowAddTable(false);
      setGuestsMode('guests');
      openDetailsEditor();
    } else if (isNarrow) setDrawerSnap('half');
  };
  /* 🗂 R4 · A FACE OPENS THE GUEST'S CARD; A BLANK ASKS WHO SITS THERE (owner 2026-10-29: *"tapping a seat can show a guest
     card"* · *"tapping picks a guest or removes that guest or swaps it to another"*). In Guests › Seats — on the plan and
     in the list alike — a face opens the shipped guest card with Remove · Swap over it; Swap picks them up, and the next
     seat tapped is theirs (a blank: they move there; a face: the two trade). A blank tapped with nobody picked raises
     the pop-up bar: Pick a guest ▾. While someone is picked the bar says so, with Cancel. */
  const [faceCard, setFaceCard] = useState<{ id: string; name: string; seated: boolean } | null>(null);
  /* ⇕ The Seats › List's OPEN (= picked) headers, held here so the thumb row's ⇕ opens or folds them all. One opens on
     arrival, as on Guests › List (`firstOpen`): "To seat" while anyone coming has no seat, else the first table — so a
     ✎ is never on every header at rest (owner 2026-11-01, "Edit icon only shows when the group is picked"). */
  const [faceOpen, setFaceOpen] = useState<ReadonlySet<string>>(() => {
    const first = guests.some((g) => !g.seated_table_id && g.rsvp_status !== 'declined') ? SEAT_LIST_UNSEATED : displayUnits[0]?.key;
    return new Set(first ? [first] : []);
  });
  const toggleFaceFold = (k: string) =>
    setFaceOpen((c) => {
      const n = new Set(c);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const [blankAt, setBlankAt] = useState<{ tableId: string; seat: number } | null>(null);
  /* 🔁 R4 slice 6a — BEFORE A SEAT CHANGES HANDS (owner 2026-10-29, prototype `assess` / `requestMove`): a swap always
     asks "Swap Ana (Table 2) with Ben (Table 5)?" — each person, where they sit and why (who placed it), the tickable side
     effects (their +1 comes along) and the plain warnings (lib/seat-move-assess.ts); a move to a free seat asks only when
     there is something to say. Done → one line with Undo (swap again / put back). */
  const [askMove, setAskMove] = useState<{ moverId: string; otherId: string | null; tableId: string; seat: number | null; a: MoveAssessment; on: Record<string, boolean> } | null>(null);
  const [moveNote, setMoveNote] = useState<{ text: string; undo: (() => void) | null } | null>(null);
  /* 🔔 One line at a time: the newest wins. A seat move's line replaces the floor's ("Table 2 added…"), and the floor's
     replaces a move's — never an older line coming back when the newer one leaves. */
  useEffect(() => {
    if (moveNote) setFloorNote(null);
  }, [moveNote]);
  useEffect(() => {
    if (floorNote) setMoveNote(null);
  }, [floorNote]);
  /* 🪑 No Undo on a guest drop since 10 Dec 2026 (owner: seat changes wait for Done): the line still says what moved;
     Discard changes puts it back. */
  const moveGuestOf = (g: SeatingGuest): MoveGuest => ({
    guest_id: g.guest_id,
    name: g.name,
    plus_one_of: g.plus_one_of ?? null,
    seated_table_id: g.seated_table_id,
    seat_number: g.seat_number,
    tier: guestTier(g.role, g.group_category, g.seating_priority, roleSet),
    seat_placed_by: g.seat_placed_by ?? null,
    seat_placed_at: g.seat_placed_at ?? null,
  });
  const assessFor = (moverId: string, tableId: string, seat: number | null, otherId: string | null): MoveAssessment | null => {
    const mover = guestsById.get(moverId);
    if (!mover) return null;
    const other = otherId ? guestsById.get(otherId) ?? null : null;
    const tableMap = new Map(
      tables.map((t) => {
        const removed = removedSeatSet(t.removed_seats, t.capacity);
        const free = occupantsFor(t).flatMap((g, i) => (g === null && !removed.has(i) ? [i] : []));
        return [t.table_id, { label: nameOf(t), freeSeats: free }] as const;
      }),
    );
    return assessSeatMove({
      mover: moveGuestOf(mover),
      target: { tableId, seat },
      other: other ? moveGuestOf(other) : null,
      guests: guests.map(moveGuestOf),
      tables: tableMap,
      keepApart,
      tierLabel: (t) => roleSet.tierLabels[t],
      chairNo,
    });
  };
  const doAskedMove = () => {
    const ask = askMove;
    setAskMove(null);
    if (!ask || !canEdit) return;
    const mover = guestsById.get(ask.moverId);
    const target = tables.find((t) => t.table_id === ask.tableId);
    if (!mover || !target) return;
    const other = ask.otherId ? guestsById.get(ask.otherId) ?? null : null;
    const along = ask.a.sideEffects.filter((x) => ask.on[x.key]);
    setPickedId(null);
    if (other) tradeSeats(mover.guest_id, other.guest_id);
    else seatGuestHere(target, mover.guest_id, ask.seat ?? undefined);
    for (const x of along) seatGuestHere(target, x.guestId, x.seat);
    setMoveNote({
      text: seatMoveDoneWords(ask.a, moveGuestOf(mover), other ? moveGuestOf(other) : null, nameOf(target), ask.seat === null ? null : chairNo(target.table_id, ask.seat) ?? ask.seat, along.map((x) => guestsById.get(x.guestId)?.name ?? '')),
      undo: null,
    });
  };
  const askBefore = (moverId: string, tableId: string, seat: number | null, otherId: string | null): boolean => {
    // 🔒 #17: a locked guest (the mover, or the one in the seat) is refused before anything is asked.
    if (refuseLocked(moverId, otherId)) return true;
    const a = assessFor(moverId, tableId, seat, otherId);
    if (!a || a.quiet) return false;
    setAskMove({ moverId, otherId, tableId, seat, a, on: Object.fromEntries(a.sideEffects.map((x) => [x.key, x.on])) });
    return true;
  };
  const tapFace = (guestId: string) => {
    const g = guests.find((x) => x.guest_id === guestId);
    if (!g) return;
    if (pickedId && pickedId !== guestId) {
      // 🧑‍🤝‍🧑 "tap · move" onto someone's chair is the drag's own answer (units of the same size trade, R3).
      if (g.seated_table_id && g.seat_number !== null) return dropSeat(pickedId, { kind: 'seat', tableId: g.seated_table_id, seat: g.seat_number, occupantId: guestId });
      if (g.seated_table_id && askBefore(pickedId, g.seated_table_id, g.seat_number, guestId)) return;
      tradeSeats(pickedId, guestId);
      return;
    }
    setBlankAt(null);
    setFaceCard({ id: g.guest_id, name: g.name, seated: g.seated_table_id !== null });
  };
  const tapBlank = (tableId: string, seat: number) => {
    if (pickedId) {
      // 🧑‍🤝‍🧑 The drag's own answer (`dropSeat` → `seatDropUnit`): a picked +1 moves their bringer's unit.
      dropSeat(pickedId, { kind: 'seat', tableId, seat, occupantId: null });
      return;
    }
    setBlankAt({ tableId, seat });
  };
  /* ═══ 🪑 GUESTS › PLAN: ADD, SWAP AND REMOVE AT A TABLE (owner, 14 Dec 2026: *"how do hosts add, swap and remove guests
     at a table?"* — the R4 pieces above were built and could not be reached from the plan) ═══
     A chair's tap (`chairUnder`) is R4's own: a seated chair opens the guest's card (Remove · Swap), an empty one raises
     Pick a guest; with someone picked up it is where they go (`tapFace` / `tapBlank`: a move, or "Swap … ?" then the
     trade). The open table's sheet adds Take off · Move on each guest and Clear this table. Every change waits for Done.
     In view, the tap takes Edit first, as "＋ Seat a guest" does (`seatFromOpenTable`), and lands once the plan is this
     person's; refused (someone else holds it) → the shipped words, and nothing waits. 🔒 lib/the-plan-chairs-take-a-tap.test.ts */
  type PlanSeatAct =
    | { kind: 'chair'; tableId: string; seat: number; guestId: string | null }
    | { kind: 'off'; guestId: string }
    | { kind: 'move'; guestId: string }
    | { kind: 'clear'; tableId: string }
    /* 🪑 One more chair at a full table, from the room grid — the counter's own + (never past the shape's most). */
    | { kind: 'more'; tableId: string }
    /* ✋ A name dragged in the open table's list onto another chair: the plan's own drop (move, or swap). */
    | { kind: 'drop'; guestId: string; target: SeatDropTarget };
  const [editThen, setEditThen] = useState<PlanSeatAct | null>(null);
  const runPlanSeatAct = (a: PlanSeatAct) => {
    if (a.kind === 'chair') return a.guestId ? tapFace(a.guestId) : tapBlank(a.tableId, a.seat);
    // The People bar's own take-off (`dropSeat` → unseated): a guest's +1s leave with them; a locked seat is refused.
    if (a.kind === 'off') {
      const said = offWords(a.guestId);
      dropSeat(a.guestId, { kind: 'unseated' });
      if (said) setMoveNote({ text: said, undo: null });
      return;
    }
    if (a.kind === 'clear') return clearTable(a.tableId);
    if (a.kind === 'more') {
      const t = tables.find((x) => x.table_id === a.tableId);
      if (t) incSeat(t);
      return;
    }
    // ✋ The drag's answer is the plan's one drop (`dropSeat`): a move, a swap, a +1 along, a locked seat refused.
    if (a.kind === 'drop') return dropSeat(a.guestId, a.target);
    // ⇄ again on the one moving: put down.
    if (pickedId === a.guestId) return setPickedId(null);
    // Move: picked up, as the card's Swap does — the bar says so (Move to table… · Cancel), the next chair or table is theirs.
    // 🪑 The open table stays open (owner, 15 Dec 2026): its rows are where they go here; ✕ or "Another table" lets the
    // plan take them.
    if (refuseLocked(a.guestId)) return;
    setFaceCard(null);
    setBlankAt(null);
    setPickedId(a.guestId);
  };
  /** The one line a take-off says ("Tess → To seat (was Table 3)"), as a move's does — null when nothing will leave
   *  (not seated, or a locked seat, which says its own refusal). */
  function offWords(guestId: string): string | null {
    const g = guestsById.get(guestId);
    if (!g?.seated_table_id) return null;
    const u = unitOf(guestId);
    if ([u.leadId, ...u.party].some((id) => guestsById.get(id)?.seat_locked === true)) return null;
    const t = tables.find((x) => x.table_id === g.seated_table_id);
    return `${shortOf(guestId) || g.name} → To seat${t ? ` (was ${nameOf(t)})` : ''}`;
  }
  /** …and the line a seat taken from a picker says ("Ben → Table 3 · seat 10"), as a move's does — said once the seat is
   *  taken (`seatGuestHere`'s `onDone`); a refused one says its own refusal. */
  function noteSeated(guestId: string, t: EventTableRow, seat: number | undefined) {
    const g = guestsById.get(guestId);
    if (!g) return;
    const was = g.seated_table_id ? tables.find((x) => x.table_id === g.seated_table_id) : undefined;
    // The chair's number on its whole table (`chairNo`, the ONE chair order — lib/seat-plan-engine/chair-order.ts).
    const at = seat !== undefined && seat !== null ? ` · seat ${formatCount((chairNo(t.table_id, seat) ?? seat) + 1)}` : '';
    setMoveNote({ text: `${shortOf(guestId) || g.name} → ${nameOf(t)}${at}${was ? ` (was ${nameOf(was)})` : ''}`, undo: null });
  }
  const runPlanSeatActRef = useRef(runPlanSeatAct);
  runPlanSeatActRef.current = runPlanSeatAct;
  /** Do it now (Edit held), or take Edit and do it once the plan is this person's. False = refused, nothing waits. */
  const planSeatAct = (a: PlanSeatAct): boolean => {
    const toEdit = () => {
      // Edit, on Tables: the changes chip and Done show, and the bar over the thumb row says who is picked up.
      setPlanLook(false);
      if (seatStep !== 'tables') goStep('tables');
    };
    if (canEdit) {
      if (planLook) toEdit();
      runPlanSeatAct(a);
      return true;
    }
    if (!lockTakeable()) {
      sayEditFirst();
      return false;
    }
    setEditThen(a);
    toEdit();
    lock.acquire();
    setNotice(SEAT_EDITING_STARTED);
    return true;
  };
  useEffect(() => {
    if (!editThen) return;
    if (canEdit) {
      const a = editThen;
      setEditThen(null);
      runPlanSeatActRef.current(a);
    } else if (lock.status === 'view_only' || lock.status === 'stale_takeover_available') setEditThen(null);
  }, [editThen, canEdit, lock.status]);
  /** 🪑 A chair tapped on the plan (`chairUnder`). A seated chair's card opens at once (to look needs no Edit); its
   *  Remove · Swap come with Edit. */
  const tapChair = (c: { tableId: string; seat: number; guestId: string | null }) => {
    clearSelection();
    setLookTableKey(null);
    if (c.guestId && !canEdit && !pickedId) {
      setBlankAt(null);
      const g = guestsById.get(c.guestId);
      if (g) setFaceCard({ id: g.guest_id, name: g.name, seated: g.seated_table_id !== null });
      if (lockTakeable()) planSeatAct({ kind: 'chair', ...c });
      else sayEditFirst();
      return;
    }
    planSeatAct({ kind: 'chair', ...c });
  };
  /** 🪑 The picked guest to a table (a tap on it, or the picker's Move to table…): its first free chair — a joined set's or
   *  a serpentine's, whichever piece has one — through the floor's own drop (`floorDrop`: a full serpentine grows, a full
   *  table says so). */
  const moveToTable = (tableId: string) => {
    const gid = pickedId;
    const g = gid ? guestsById.get(gid) : undefined;
    if (!g) return;
    const u = unitOfTable(tableId);
    // The first free chair in walking order (`freeChairsOf`, the ONE chair order), else the tapped piece (full: it says so).
    const free = u && countsAsUnit(u) ? freeChairsOf(u)[0] : undefined;
    floorDrop({ kind: 'guest', id: g.guest_id, name: g.name }, { tableId: free?.tableId ?? tableId, seat: null });
  };
  /* ═══ 🟫 THE ROOM GRID — EVERY SEAT A NAME CELL AROUND ITS TABLE (owner, 15 Dec 2026, on their own spreadsheet seat
     plan: *"this seatplan maker that i just sent you feels a lot easier. we just need to keep that interface with the
     graphics that we made to make them function properly"*) ═══
     A third way of looking at the plan, beside 2D and 3D (`seat-room-grid.tsx`; its model is
     `lib/seat-plan-engine/seat-grid.ts`, numbered by the ONE chair order). It writes nothing of its own: a tap or a drag
     is the plan's own drop (`planSeatAct` → `dropSeat`), so it takes Edit first, moves a +1 with their bringer, refuses a
     locked seat (`sayRefused`) and waits for Done like every other seat change.
     ↩ Its Undo puts the waiting list back as it stood before the last change made here — nothing is saved before Done,
     so there is nothing else to undo. 🔒 lib/the-room-grid-is-the-seat-maker.test.ts */
  /* 🟫 The plan OPENS ON THE GRID (owner, 17 Dec 2026: "yes open seat plan straight into Grid"). Not for a blank floor
     (nothing to show yet — the floor's own start card builds it) and not when a link asked for a place of its own
     (`details.seat` / `details.open3d`). 2D and 3D are one tap away on the same row. 🔒 lib/the-room-grid-is-the-seat-maker.test.ts */
  const [gridOn, setGridOn] = useState(() => tables.length > 0 && !details?.seat && !details?.open3d);
  const gridShown = gridOn && inGuests && stepsOn && view === 'plan' && !in3d;
  const gridUndoStack = useRef<PendingSeatChange[][]>([]);
  const gridBefore = useRef<PendingSeatChange[] | null>(null);
  const gridUndoing = useRef(false);
  const [gridUndoCount, setGridUndoCount] = useState(0);
  const gridAsking = useRef(false);
  gridAsking.current = Boolean(askMove || editThen);
  useEffect(() => {
    const before = gridBefore.current;
    gridBefore.current = null;
    if (gridUndoing.current) gridUndoing.current = false;
    else if (before && before !== waiting) gridUndoStack.current = [...gridUndoStack.current, before].slice(-30);
    // A change made elsewhere (Done sent some, Discard, another view) leaves nothing here to put back.
    else gridUndoStack.current = [];
    setGridUndoCount(gridUndoStack.current.length);
  }, [waiting]);
  const gridPlanDrop = (guestId: string, target: SeatDropTarget) => {
    gridBefore.current = waitingRef.current;
    // Off their seat is the plan's own take-off (it says "Tess → To seat (was Table 3)"); a seat is the plan's one drop.
    const went = planSeatAct(target.kind === 'unseated' ? { kind: 'off', guestId } : { kind: 'drop', guestId, target });
    // Refused, or nothing changed and nothing is being asked: no Undo is owed for it.
    const clear = () => {
      if (!gridAsking.current && gridBefore.current === waitingRef.current) gridBefore.current = null;
    };
    if (!went) gridBefore.current = null;
    else requestAnimationFrame(() => requestAnimationFrame(clear));
  };
  const gridUndo = () => {
    const back = gridUndoStack.current[gridUndoStack.current.length - 1];
    if (!back || !canEdit) return;
    gridUndoStack.current = gridUndoStack.current.slice(0, -1);
    gridUndoing.current = true;
    gridBefore.current = null;
    setWaiting(back);
    setMoveNote({ text: 'Undone — the seats are as they were.', undo: null });
  };
  /* ＋ A new guest typed into an open seat's picker: the Guests list's own add (`quickAddGuest`), then the seat — once
     the page has read them back. A lost signal is said, never thrown (`notThrough`). */
  const [gridNewSeat, setGridNewSeat] = useState<{ guestId: string; tableId: string; seat: number } | null>(null);
  const gridAddGuest = (name: string, cell: { tableId: string; seat: number }) => {
    const parts = parsePersonName(name);
    const words = name.trim().split(/\s+/);
    const first_name = parts.firstName || words.slice(0, -1).join(' ') || words[0] || '';
    const last_name = parts.lastName || (words.length > 1 ? words[words.length - 1]! : '');
    if (!first_name || !last_name) return sayRefused('Type a first and a last name to add a new guest.');
    startTransition(async () => {
      const res = await quickAddGuest(eventId, { first_name, last_name, name_prefix: parts.prefix || null, middle_name: parts.middleName || null, name_suffix: parts.suffix || null, side: 'both', role: 'guest' }).catch(notThrough);
      if (!res || !res.ok) return sayRefused(res?.error ?? SEAT_PLAN_NOT_SAVED);
      // The add's own answer carries the page (it revalidates): they take the seat once the list has read them back.
      setGridNewSeat({ guestId: res.guest.guest_id, ...cell });
    });
  };
  const gridPlanDropRef = useRef(gridPlanDrop);
  gridPlanDropRef.current = gridPlanDrop;
  useEffect(() => {
    if (!gridNewSeat || !guestsById.has(gridNewSeat.guestId)) return;
    const { guestId, tableId, seat } = gridNewSeat;
    setGridNewSeat(null);
    const taken = guests.find((g) => g.seated_table_id === tableId && g.seat_number === seat)?.guest_id ?? null;
    // The seat was taken meanwhile: they stay on the list, with no seat, and it says so.
    if (taken) return setNotice(`${guestsById.get(guestId)?.name ?? 'The new guest'} was added. That seat was taken — pick another for them.`);
    gridPlanDropRef.current(guestId, { kind: 'seat', tableId, seat, occupantId: null });
  }, [gridNewSeat, guestsById, guests]);
  const roomGrid = (() => {
    if (!gridShown) return null;
    const occ = new Map(tables.map((t) => [t.table_id, occupantsFor(t)] as const));
    const meta = new Map<string, RoomGridTable>();
    const items = displayUnits.map((u) => {
      const at = u.members.map((m) => positions[m.table_id] ?? defaultGrid(tables.indexOf(m), tables.length, !venueScaled));
      const sat = u.members.flatMap((m) => occ.get(m.table_id) ?? []).filter((g): g is SeatingGuest => g !== null);
      const bride = sat.filter((g) => g.side === 'bride').length;
      const groom = sat.filter((g) => g.side === 'groom').length;
      meta.set(u.key, {
        key: u.key,
        label: u.members.length > 1 ? u.label : nameOf(u.lead),
        tone: u.lead.table_type === 'sweetheart_2' ? 'sweetheart' : kindOf(u.lead) === 'vip' ? 'vip' : bride > groom ? 'bride' : groom > bride ? 'groom' : 'plain',
        seated: sat.length,
        seats: u.capacity,
        // 🪑 A round takes 10–12 (owner, 15 Dec 2026): one more chair only while the shape has room for it.
        max: u.members.length === 1 ? maxSeatsOfType(u.lead.table_type) : u.capacity,
        more: u.members.length === 1 && counterFor(u.lead).more !== null,
      });
      return {
        block: seatGridBlock(u.key, u.members, metrePoseOf),
        at: { x: at.reduce((n, p) => n + p.x, 0) / at.length, y: at.reduce((n, p) => n + p.y, 0) / at.length },
      };
    });
    return (
      <SeatRoomGrid
        room={seatGridRoom(items, { aspect: roomM.d > 0 ? roomM.w / roomM.d : 1.6 })}
        tables={meta}
        guests={guests}
        occupantOf={(tableId, seat) => occ.get(tableId)?.[seat] ?? null}
        canUndo={canEdit && gridUndoCount > 0}
        onUndo={gridUndo}
        onDrop={gridPlanDrop}
        viewOnly={deniedHere}
        onAddGuest={isVenue || deniedHere ? null : gridAddGuest}
        onAddChair={(key) => {
          const u = displayUnits.find((x) => x.key === key);
          if (u && u.members.length === 1) planSeatAct({ kind: 'more', tableId: u.lead.table_id });
        }}
        onOpenCard={(id) => {
          const g = guestsById.get(id);
          if (g) setFaceCard({ id: g.guest_id, name: g.name, seated: g.seated_table_id !== null });
        }}
        pickedUp={pickedId}
        onPickedUp={() => setPickedId(null)}
        note={moveNote?.text ?? null}
        onNoteDone={() => setMoveNote(null)}
        onClose={() => setGridOn(false)}
        // The same test the picker itself stands on (`planCorners`: in view, on the plan, 3D offered) — said here, above them.
        lookPicker={planLook && inGuests && stepsOn && !isVenue && process.env.NEXT_PUBLIC_SEATING_3D !== 'false'}
        status={canEdit ? null : lock.status === 'acquiring' ? 'Opening…' : null}
      />
    );
  })();
  const comingUnseated = guests.filter((g) => !g.seated_table_id && g.rsvp_status !== 'declined').sort((a, b) => a.name.localeCompare(b.name));
  /* ➕ The Guests search bar's add, when this plan is drawn inside Guests by someone who may write (`guest-add-door.tsx`):
     a chair's picker then offers a new name, asking first — even when everyone coming already has a seat. */
  const canAddFromChair = useContext(GuestAddDoorContext) !== null;
  const seatPickListed = useMemo<SeatPickListed[]>(
    () => guests.map((g) => ({ name: g.name, rsvp_status: g.rsvp_status, table: g.seated_table_id ? (tableLabelById.get(g.seated_table_id) ?? 'a table') : null })),
    [guests, tableLabelById],
  );
  /* ✦ SEAT PLAN S · THE SMART LAYER (`lib/seat-check.ts`, `seat-check.tsx`): the engine's dry run, read when the plan
     opens and again whenever who-sits-where changes; a failed read is said, never shown as "All good". */
  const [seatCheck, setSeatCheck] = useState<SeatCheckState>(() => (dryRun?.first ? seatCheckFromView(dryRun.first) : { status: 'idle' }));
  const [checkOpen, setCheckOpen] = useState(false);
  /* ⋯ "Suggest seats on the cards" left with the People step's table cards (seat plan 2a, 10 Dec 2026): there are no
     cards to draw a suggestion on. The seat check's Fix and Fix all still seat through the engine's plan. */
  const checkRun = useRef(0);
  // 🔌 The loader: the feed's own `load` (the lab), else the shipped `dryRun(eventId)` — the engine (L11) through the
  // existing `autoArrange` action's dry-run intent. No feed → no loader → nothing drawn.
  const hasDryRun = dryRun != null;
  const feedLoad = dryRun?.load ?? null;
  // 🪑 While changes wait for Done the check reads the plan AS DRAWN (`seats`), never the seats last saved.
  const loadDryRun = useMemo(
    () => (hasDryRun ? (feedLoad ?? (() => askDryRun(eventId, waitingRef.current.length > 0 ? overlaySeats(guestsNowRef.current) : null))) : null),
    [hasDryRun, feedLoad, eventId],
  );
  const runSeatCheck = useCallback(() => {
    if (!loadDryRun) return;
    const n = ++checkRun.current;
    loadDryRun()
      .then((view) => {
        if (n === checkRun.current) setSeatCheck(seatCheckFromView(view));
      })
      .catch(() => {
        if (n === checkRun.current) setSeatCheck({ status: 'failed' });
      });
  }, [loadDryRun]);
  const seatingKey = guests.map((g) => `${g.guest_id}:${g.seated_table_id ?? ''}:${g.seat_number ?? ''}`).join('|');
  /** The plan the shown check answers: the page's own read answered the first one, so the first paint asks nothing. */
  const checkedKey = useRef<string | null>(dryRun?.first ? seatingKey : null);
  // Debounced: a run of drops asks the engine once, after the plan settles (and a fresh read clears `justTaken`).
  useEffect(() => {
    if (checkedKey.current === seatingKey) return;
    const t = setTimeout(() => {
      runSeatCheck();
      checkedKey.current = seatingKey;
      setJustTaken((c) => (c.size ? new Set() : c));
    }, SEARCH_WAIT_MS);
    return () => clearTimeout(t);
  }, [runSeatCheck, seatingKey]);
  const checkRunData = seatCheck.status === 'read' ? seatCheck.run : null;
  /** Guests a press has just seated — gone from every strip at once, before the plan re-reads. */
  const [justTaken, setJustTaken] = useState<ReadonlySet<string>>(() => new Set());
  /** Each guest with the +1s who move with them (`unitOf`, the drag's own rule), once each. */
  const withUnits = (ids: readonly string[]) => [...new Set(ids.flatMap((id) => { const u = unitOf(id); return [u.leadId, ...u.party]; }))];
  const shortOf = (id: string) => {
    const g = guestsById.get(id);
    return g ? g.short_name || firstNameOf(g.name) : '';
  };
  /** ✦ One tap takes a card's suggestion (the guest and their +1s / household as one unit). */
  /** Without Edit held the press says why — never a press that does nothing. */
  const needsEdit = () => {
    if (canEdit) return false;
    setNotice('Tap Edit first — only one person arranges at a time');
    return true;
  };
  /* ✦ Take, Fix and Fix all save through the engine's plan (`acceptArrange`, seat plan § 4.6 · D): the SAME path as the
     preview's Accept — one transaction, one Undo. The guests leave every strip at once; a refused plan gives them back. */
  const takePlan = (planId: string, ids: readonly string[], words: (res: AutoArrangeResult) => string, done?: () => void) => {
    if (needsEdit()) return;
    setJustTaken((c) => new Set([...c, ...ids]));
    acceptPlan(planId, words, {
      done,
      // Not saved: the guests go back to their strips at once.
      failed: () => setJustTaken((c) => new Set([...c].filter((id) => !ids.includes(id)))),
    });
  };
  const seatedWords = (tableId: string) => (res: AutoArrangeResult) => `${res.seatedGuestIds.map(shortOf).filter(Boolean).join(', ')} → ${shownNames.get(tableId) ?? ''}`;
  /** A seat check's Fix: seat them (one write, one Undo), or open the table to look. */
  const fixProblem = (p: SeatProblem) => {
    if (p.fix.kind === 'review') {
      const unit = displayUnits.find((u) => u.members.some((m) => m.table_id === p.fix.tableId));
      setCheckOpen(false);
      if (unit) setFaceOpen(new Set([unit.key]));
      return;
    }
    if (!p.fix.planId) return;
    takePlan(p.fix.planId, withUnits(p.fix.guestIds), seatedWords(p.fix.tableId), () => setCheckOpen(false));
  };
  /** "Fix all": every problem with a seat fix, then ONE Undo that puts everyone back. */
  const fixAllProblems = () => {
    if (!checkRunData?.fixAllPlanId) return;
    const ids = checkRunData.problems.flatMap((p) => (p.fix.kind === 'seat' ? withUnits(p.fix.guestIds) : []));
    // The count is what the ONE transaction wrote (`seatedGuestIds`), never every planned guest.
    takePlan(checkRunData.fixAllPlanId, ids, (res) => fixAllWords(res.seatedGuestIds.length, formatCount), () => setCheckOpen(false));
  };
  const faceOf = (g: SeatingGuest): SeatListGuest => ({
    id: g.guest_id,
    name: g.name,
    initials: g.initials,
    photo: g.photo_url,
    side: g.side,
    placed: seatPlacedShort(g.seat_placed_by),
    short: g.short_name ?? null,
    plusOneOf: g.plus_one_of ?? null,
    bringer: g.plus_one_of ? (guestsById.get(g.plus_one_of)?.short_name ?? guestsById.get(g.plus_one_of)?.name ?? null) : null,
    // 🧑‍🤝‍🧑 Under "+1s of VIP guests: nearest" a principal sponsor and their +1 move (and are drawn) apart.
    movesAlone: vipPlusOnes === 'nearest' && g.role.startsWith('principal_sponsor'),
    nearestPlusOne:
      vipPlusOnes === 'nearest' && Boolean(g.plus_one_of) && (guestsById.get(g.plus_one_of ?? '')?.role.startsWith('principal_sponsor') ?? false),
    locked: g.seat_locked === true,
    // 🪑 People step: the guest list's own group and role words — the table sheet's Group / Role filter.
    group: g.group_id ? (groupLabelById.get(g.group_id) ?? null) : null,
    role: g.role_label ?? null,
  });
  /* 🪑 PEOPLE STEP · SEAT ALL HERE (seat plan PR D): the sheet's plan (`planSeatAll`, whole units that fit), sent by the
     shipped group seating (`assignGroup`, which plans the same units again on the server, so a +1 is never split), one
     write per table of the card — ONE change in the waiting list, sent on Done (owner 10 Dec 2026). One line after,
     naming who did not fit. */
  const seatAllHere = (plan: SeatAllPlan, table: string, leftNames: string[]) => {
    if (needsEdit()) return;
    const ids = plan.byTable.flatMap((b) => b.units.flat());
    if (ids.length === 0) return;
    setNotice(null);
    const calls = plan.byTable.map((b) => {
      const fd = new FormData();
      fd.set('event_id', eventId);
      fd.set('table_id', b.tableId);
      fd.set('guest_ids', JSON.stringify(b.units.flat()));
      fd.set('units', JSON.stringify(b.units));
      return { call: 'assignGroup' as const, fd };
    });
    queueSeat({
      label: 'Seat all here',
      detail: `${formatCount(ids.length)} → ${table}`,
      calls,
      ops: plan.byTable.map((b) => ({ type: 'seatGroup' as const, ids: b.units.flat(), tableId: b.tableId })),
    });
    setMoveNote({ text: seatAllDoneWords(ids.length, table, leftNames, formatCount), undo: null });
  };
  /* 🧹 CLEAR THIS TABLE (owner 10 Dec 2026): every unlocked guest at the table (a joined set or a serpentine: all of it)
     leaves their seat — ONE change in the waiting list, sent on Done in writes of at most SEAT_WRITE_MAX. Locked seats
     stay (#17). Its home: People › a table › More, the table's people sheet, and the list's table sheet. */
  const clearTableFacts = (tableId: string) => {
    const u = unitOfTable(tableId);
    const members = u && countsAsUnit(u) ? u.members : tables.filter((t) => t.table_id === tableId);
    const ids = new Set(members.map((m) => m.table_id));
    const at = guests.filter((g) => g.seated_table_id && ids.has(g.seated_table_id));
    const off = at.filter((g) => !g.seat_locked);
    const name = shownNames.get(tableId) ?? (members[0] ? nameOf(members[0]) : 'This table');
    return { name, off, stay: at.length - off.length };
  };
  const clearTableLine = (tableId: string): string => {
    const { off, stay } = clearTableFacts(tableId);
    if (off.length === 0) return stay > 0 ? 'Every seat here is locked.' : 'Nobody sits here yet.';
    const leave = `${formatCount(off.length)} ${off.length === 1 ? 'guest leaves their seat' : 'guests leave their seats'}.`;
    return stay > 0 ? `${leave} ${formatCount(stay)} locked ${stay === 1 ? 'seat stays' : 'seats stay'}.` : leave;
  };
  const clearTable = (tableId: string) => {
    if (needsEdit()) return;
    const { name, off, stay } = clearTableFacts(tableId);
    if (off.length === 0) return;
    const calls: Array<{ call: PendingCallName; fd: FormData }> = [];
    for (let i = 0; i < off.length; i += SEAT_WRITE_MAX) {
      const [head, ...tail] = off.slice(i, i + SEAT_WRITE_MAX);
      const fd = new FormData();
      fd.set('event_id', eventId);
      fd.set('guest_id', head!.guest_id);
      if (tail.length) fd.set('also', tail.map((g) => g.guest_id).join(','));
      calls.push({ call: 'unassignGuest', fd });
    }
    const words = `${name} cleared · ${formatCount(off.length)} to seat${stay > 0 ? ` · ${formatCount(stay)} locked ${stay === 1 ? 'stays' : 'stay'}` : ''}`;
    queueSeat({ label: `Clear ${name}`, detail: words, calls, ops: off.map((g) => ({ type: 'unseat' as const, guestId: g.guest_id })) });
    setAutoRun({ text: `${words} · not saved yet` });
  };
  /** The part every home draws: the plain line, then the button (gone when nothing here can leave). `viaEdit`: a home
   *  that shows in view too (the plan's open table) — the press takes Edit first, then clears (`planSeatAct`). */
  const clearTablePart = (tableId: string, close?: () => void, viaEdit?: (tableId: string) => void) => {
    const look = tapActionLook('clear-table');
    const { off } = clearTableFacts(tableId);
    return (
      <div className="flex min-w-0 flex-col gap-1.5" data-seat-clear-table={tableId}>
        <p className="text-sn-md text-ink/70">{clearTableLine(tableId)}</p>
        {off.length > 0 ? (
          <ActionButton
            tone="danger"
            icon={look.icon}
            label={look.label}
            disabled={!canEdit && !viaEdit}
            onClick={() => {
              close?.();
              if (!canEdit && viaEdit) viaEdit(tableId);
              else clearTable(tableId);
            }}
            data-seat-clear-table-go=""
          />
        ) : null}
      </div>
    );
  };
  /* 🪑 S1c · Seats › List = the Guests list grouped by table: one row per seat that exists (a removed chair is no row),
     in seat order, "8 of 10 seats" counted from those rows — never typed. */
  const faceUnits: SeatListUnit[] = inGuests
    ? displayUnits.map((u) => {
        // 🪑 In walking order, each row with its number on the whole table (`unitChairsSat`, the ONE chair order).
        const seats = unitChairsSat(u).map((c, i) => ({ tableId: c.table.table_id, seat: c.seat, n: i + 1, guest: c.guest ? faceOf(c.guest) : null }));
        // The name the table SHOWS (`nameOf`, its auto name) — the side list and 2D say "Barkada", so its card and sheet do
        // too, not the stored "Table 2" (walkthrough PR #8695, 3 Dec). A joined set keeps its set's name.
        return { key: u.key, label: u.members.length > 1 ? u.label : nameOf(u.lead), seated: seats.filter((x) => x.guest).length, capacity: seats.length, seats, vip: u.members.some((m) => m.is_vip === true), kindLine: tableKindCardLine(u.lead) };
      })
    : [];
  /* ✋ A guest let go on a seat row, or "To seat" (`planSeatDrop`, the ONE answer the drag and "tap · move" share): the
     plan's own moves, with "before a seat changes hands" asked first where it asks. */
  /* 🧑‍🤝‍🧑 R3 · A UNIT MOVES AS ONE (`seatDropUnit`): the guest and the +1s they bring; a +1 dragged moves their bringer's
     unit; a principal sponsor under "+1s of VIP guests: nearest" moves alone (their +1 sits at the nearest table). */
  // Only a PRINCIPAL sponsor (Ninong · Ninang; the plain legacy role too) — never anyone else with a role.
  const isNearestSponsor = (id: string): boolean => guestsById.get(id)?.role.startsWith('principal_sponsor') === true;
  const unitOf = (guestId: string) =>
    seatDropUnit(
      guestId,
      guests.map((x) => ({ guest_id: x.guest_id, plus_one_of: x.plus_one_of ?? null, seated_table_id: x.seated_table_id, declined: x.rsvp_status === 'declined' })),
      { isSponsor: isNearestSponsor, vipPlusOnes },
    );
  /** A table's free chairs, in order (a removed chair is none). */
  const freeChairsAt = (t: EventTableRow): number[] => {
    const removed = removedSeatSet(t.removed_seats, t.capacity);
    return occupantsFor(t).flatMap((x, i) => (x === null && !removed.has(i) ? [i] : []));
  };
  /** 🪑 Seat a guest (and the +1s who move with them) at a FULL serpentine by growing it. False when `t` is no serpentine. */
  const growSerpentineFor = (t: EventTableRow, guestId: string): boolean => {
    const u = unitOfTable(t.table_id);
    if (!u || unitKindOf(u.members) !== 'serpentine' || isVenue) return false;
    const party = unitOf(guestId);
    const comers = [party.leadId, ...party.party].filter((id) => !u.members.some((m) => m.table_id === guestsById.get(id)?.seated_table_id));
    if (comers.length === 0) return false;
    const free = unitOcc(u).filter((g) => g === null).length;
    setPickedId(null);
    resizeUnit(u, u.capacity + Math.max(0, comers.length - free), { newcomers: comers });
    return true;
  };
  const dropSeat = (draggedId: string, target: SeatDropTarget) => {
    if (!canEdit) return;
    if (!guestsById.get(draggedId)) return;
    // The unit's lead moves (a +1 dragged moves their bringer); `party` comes along.
    const unit = unitOf(draggedId);
    const guestId = unit.leadId;
    const g = guestsById.get(guestId);
    if (!g) return;
    const t = target.kind === 'seat' ? tables.find((x) => x.table_id === target.tableId) : undefined;
    const lockedAny = (ids: readonly string[]) => ids.some((id) => guestsById.get(id)?.seat_locked === true);
    // The unit in the target seat: a trade swaps two units of the SAME size only (§ 4.1).
    const occupantUnit = target.kind === 'seat' && target.occupantId ? unitOf(target.occupantId) : null;
    const plan = planSeatDrop(
      { id: guestId, seated: g.seated_table_id !== null, party: unit.party, locked: lockedAny([guestId, ...unit.party]) },
      target,
      target.kind === 'seat' && t
        ? {
            freeSeats: freeChairsAt(t),
            occupantLocked: occupantUnit ? lockedAny([occupantUnit.leadId, ...occupantUnit.party]) : false,
            ...(occupantUnit ? { occupantUnit } : {}),
          }
        : {},
    );
    if (plan.kind === 'refused') {
      // 🪑 No chair left for the +1s at a serpentine: it grows a piece for them (ruling 5), or says why not.
      if (plan.reason === 'no-room' && t && growSerpentineFor(t, guestId)) return;
      // 🚫 A refusal wears the refusal's look (the Guests toast's failure, never a ✓).
      sayRefused(seatDropRefusalWords(plan.reason, Math.max(unit.party.length, occupantUnit?.party.length ?? 0) + 1));
      return;
    }
    if (plan.kind === 'unseat') {
      // The whole unit leaves in ONE write (one change in the list), so a pair never splits.
      if (plan.along?.length) return unseat(guestId, plan.along);
      return unseat(guestId);
    }
    if (plan.kind === 'trade') {
      const pairs = plan.pairs ?? [];
      if (pairs.length) {
        // Two units of the same size trade (judged here — the sheet's own "+1 comes along" would ask it again), in ONE
        // write; the Undo is the same trade again.
        tradeSeats(guestId, plan.otherId, pairs);
        return noteDrop(g, guestsById.get(plan.otherId) ?? null, plan.tableId, plan.seat);
      }
      if (askBefore(guestId, plan.tableId, plan.seat, plan.otherId)) return;
      tradeSeats(guestId, plan.otherId);
      return noteDrop(g, guestsById.get(plan.otherId) ?? null, plan.tableId, plan.seat);
    }
    if (plan.kind === 'place') {
      if (!t) return;
      const along = plan.along ?? [];
      if (along.length) {
        // A unit's move was judged here (a chair each, together) — the sheet's own "+1 comes along" would ask it again.
        // ONE write for the whole unit (`along`), so a failure never leaves the pair split.
        setPickedId(null);
        seatGuestHere(t, guestId, plan.seat, along);
        return noteDrop(g, null, plan.tableId, plan.seat, along.map((x) => x.guestId));
      }
      if (askBefore(guestId, plan.tableId, plan.seat, null)) return;
      setPickedId(null);
      seatGuestHere(t, guestId, plan.seat);
      noteDrop(g, null, plan.tableId, plan.seat);
    }
  };
  /* ↩ The drop that asked nothing still says what it did, with its Undo — the asked one's own line (`seatMoveDoneWords`). */
  const noteDrop = (mover: SeatingGuest, other: SeatingGuest | null, tableId: string, seat: number, alongIds: readonly string[] = []) => {
    const a = assessFor(mover.guest_id, tableId, seat, other?.guest_id ?? null);
    const t = tables.find((x) => x.table_id === tableId);
    if (!a || !t) return;
    const along = alongIds.map((id) => guestsById.get(id)).filter((x): x is SeatingGuest => Boolean(x));
    setMoveNote({ text: seatMoveDoneWords(a, moveGuestOf(mover), other ? moveGuestOf(other) : null, nameOf(t), chairNo(t.table_id, seat) ?? seat, along.map((x) => x.name)), undo: null });
  };
  /* ✋ A FACE (OR A GROUP) LET GO ON THE FLOOR — the tray under the 2D floor on a phone (`seat-face-tray.tsx`, owner
     2026-11-16 "Yes, phone too"). A chair → that chair; only a table (zoomed out, or a group) → its first free chair /
     the shipped group seating (`seatGroupMembers`). Then the SAME drop Seats › List gives (`dropSeat`). */
  const floorDrop = (item: TrayItem, at: FloorDrop) => {
    if (!canEdit) return;
    const t = tables.find((x) => x.table_id === at.tableId);
    if (!t) return;
    const label = nameOf(t);
    if (item.kind === 'group') {
      seatGroupMembers(item.id, t.table_id);
      setMoveNote({ text: `${item.name} → ${label}`, undo: null });
      return;
    }
    const occ = occupantsFor(t);
    const removed = removedSeatSet(t.removed_seats, t.capacity);
    const seat = at.seat !== null && at.seat < occ.length && !removed.has(at.seat) ? at.seat : occ.findIndex((g, i) => g === null && !removed.has(i));
    if (seat < 0) {
      // 🪑 Seating more people at a full serpentine grows it (ruling 5) — up to 20, where it fits, said if not.
      if (growSerpentineFor(t, item.id)) return;
      setNotice(`${label} is full — drop on someone’s chair to swap, or pick another table.`);
      return;
    }
    dropSeat(item.id, { kind: 'seat', tableId: t.table_id, seat, occupantId: occ[seat]?.guest_id ?? null });
  };
  /** Pan the floor by screen px (the tray's edge pan) — the same straight-to-the-DOM view the pan and pinch use. It stops
   *  once the room's far side has reached the middle of the floor: a held finger never pans the room away. */
  const panPlanBy = (dx: number, dy: number) => {
    const w = worldRef.current?.getBoundingClientRect();
    const r = regionRef.current?.getBoundingClientRect();
    if (w && r) {
      const midX = r.left + r.width / 2;
      const midY = r.top + r.height / 2;
      if ((dx > 0 && w.right - dx < midX) || (dx < 0 && w.left - dx > midX)) dx = 0;
      if ((dy > 0 && w.bottom - dy < midY) || (dy < 0 && w.top - dy > midY)) dy = 0;
    }
    if (dx || dy) applyView(zoomRef.current, { x: panRef.current.x - dx, y: panRef.current.y - dy });
  };
  /* The tray: the faces still to seat (as many as fit its row, "+N" for the rest → Seats › List, "To seat" open), and
     their groups. */
  const trayGroups = groups.flatMap((gr) => {
    const n = comingUnseated.filter((g) => g.group_id === gr.group_id).length;
    return n > 0 ? [{ id: gr.group_id, label: gr.label, count: n }] : [];
  });
  /* 🪑 THE EMPTY FLOOR'S FIRST STEP IS A CARD IN THE LOWER THIRD — never on the plan (owner 2026-11-20, pick 2 and
     "nothing depends on pressing the floor"; `seat-floor-start.tsx`). On a phone it is the "To seat" card itself, the
     two buttons under the faces; with no faces to draw (a computer, or nobody left to seat) it is the card alone.
     🏛 "Start from this hall" comes first when the event booked a hall its venue drew (`venueHall`, the page's
     `readBookedHall`); "Start empty" puts these two buttons back. */
  const floorEmpty = tables.length === 0 && view === 'plan' && !in3d;
  const { draftable, hint: draftHint } = starterDraftHint({ guests, coupleRoles: roleSet.coupleRoles });
  const startProps = {
    toSeat: comingUnseated.length,
    hall: hallSkipped ? null : venueHall,
    canEdit,
    busy: isPending,
    seatEveryoneNote: draftable === 0 ? draftHint : null,
    onSeatEveryone: buildDraft,
    onAddTable: () => addTable(),
    onStartFromHall: startFromHall,
    onStartEmpty: () => setHallSkipped(true),
    venue: isVenue,
  };
  const startCard = inGuests && floorEmpty && !addingTable && !(isPhone && comingUnseated.length > 0 && !stepsOn) ? (
      <OverThumbRow mark="start">
        <FloorStartCard {...startProps} />
      </OverThumbRow>
    ) : null;
  /* ＋ What the plan can add — the thumb row's ＋ menu and the Add box's "Table ▾" are this ONE list and handler. */
  const seatAddOptions: PickOption[] = [
    { key: 'table', label: 'New table…', disabledNote: canEdit ? undefined : 'Tap Edit first' },
    { key: 'entrance', label: 'Entrance', disabledNote: !canEdit ? 'Tap Edit first' : view !== 'plan' ? 'On the 2D plan' : entrance.enabled ? 'Already on the plan' : undefined },
    { key: 'service', label: 'Service door', disabledNote: !canEdit ? 'Tap Edit first' : view !== 'plan' ? 'On the 2D plan' : serviceDoor.enabled ? 'Already on the plan' : undefined },
    { key: 'dance', label: 'Dance floor', disabledNote: !canEdit ? 'Tap Edit first' : view !== 'plan' ? 'On the 2D plan' : dance.enabled ? 'Already on the plan' : undefined },
    { key: 'speakers', label: 'Speakers', disabledNote: !canEdit ? 'Tap Edit first' : view !== 'plan' ? 'On the 2D plan' : speakers.enabled ? 'Already on the plan' : undefined },
    { key: 'cocktail', label: 'Cocktail area', disabledNote: !canEdit ? 'Tap Edit first' : view !== 'plan' ? 'On the 2D plan' : cocktail.enabled ? 'Already on the plan' : undefined },
    { key: 'sign', label: `Sign · ${signs.length}/24`, disabledNote: !canEdit ? 'Tap Edit first' : view !== 'plan' ? 'On the 2D plan' : signs.length >= 24 ? 'All 24 placed' : undefined },
    { key: 'booth', label: 'Supplier booth', disabledNote: !canEdit ? 'Tap Edit first' : view !== 'plan' ? 'On the 2D plan' : undefined },
    { key: 'buffet', label: 'Buffet', disabledNote: !canEdit ? 'Tap Edit first' : view !== 'plan' ? 'On the 2D plan' : undefined },
    /* 🏛 The six venue parts (5 Dec): "Entrance" and "Service door" become ONE row, "Door" (Main or Service, any
       number), and the Room step gains Section divider · Standing table · Tunnel · Truss. A venue's own hall keeps its
       two door rows (its doors live in Spaces). */
    ...VENUE_PART_ROWS.map((r) => ({ key: r.key, label: r.label, disabledNote: !canEdit ? 'Tap Edit first' : view !== 'plan' ? 'On the 2D plan' : undefined })),
  ].filter((o) => (isVenue ? VENUE_ADD_KINDS.has(o.key) : o.key !== 'entrance' && o.key !== 'service'));
  /* 🪜 THE THUMB ROW'S MENU FOLLOWS THE STEP (drawing: Room · "Room size" + "Part"; Tables · "Table"; People · "Auto
     arrange"): the SAME options and handlers as the ＋ menu, cut to what the step moves. A pick while nobody holds the
     lock takes it first, then runs (`pendingAdd`). */
  /* ↩ "Put the venue's layout back" — only when the booked venue drew its hall and the floor already has tables (an
     empty floor has "Start from this hall"). */
  const layoutBackOption: PickOption[] =
    venueHall && tables.length > 0 && !isVenue ? [{ key: LAYOUT_BACK_KEY, label: 'Put the venue’s layout back', group: venueHall.name?.trim() || venueHall.shop }] : [];
  /* With the steps on, a pick while nobody holds the lock TAKES it (ruling (3)), so "Tap Edit first" is not true there. */
  const stepParts = !stepsOn || (lock.status !== 'idle' && !editingElsewhere) ? seatAddOptions : seatAddOptions.map((o) => (o.disabledNote === 'Tap Edit first' ? { ...o, disabledNote: undefined } : o));
  /* 🧹 Seats from the Tables step too (owner 14 Dec 2026, on his phone in Tables: "how to remove everyone from the seat …
     where?" — it lived only under People). The same keys, handlers and ask as People's Arrange. */
  const tableStepSeats: PickOption[] = [
    { key: 'auto', label: isPending ? 'Arranging…' : 'Auto arrange', group: 'Seats', disabledNote: tables.length === 0 ? 'Add tables first' : undefined },
    { key: 'clear', label: 'Clear all seats', group: 'Seats', disabledNote: seatedNow === 0 ? 'Nobody is seated' : undefined },
  ];
  const stepAddOptions: PickOption[] = !stepsOn
    ? seatAddOptions
    : seatStep === 'room'
      ? [{ key: 'roomsize', label: venueScaled ? `Room size · ${formatCount(venue.width)} × ${formatCount(venue.length)} m` : 'Room size…' }, ...stepParts.filter((o) => o.key !== 'table')]
      : seatStep === 'tables'
        ? [...stepParts.filter((o) => o.key === 'table'), ...layoutBackOption, ...tableStepSeats]
        : [
            /* 👥 The people still to seat are under Add in People (drawing #8920): the tray no longer lies on the floor. */
            { key: 'toseat', label: `People to seat · ${formatCount(comingUnseated.length)}`, disabledNote: comingUnseated.length === 0 ? 'Everyone has a seat' : undefined },
            { key: 'auto', label: isPending ? 'Arranging…' : 'Auto arrange', disabledNote: tables.length === 0 ? 'Add tables first' : undefined },
            { key: 'clear', label: 'Clear all seats', disabledNote: seatedNow === 0 ? 'Nobody is seated' : undefined },
          ];
  const stepAddLabel = !stepsOn ? 'Add to the plan' : seatStep === 'room' ? 'The room' : seatStep === 'tables' ? 'Add a table' : 'Arrange';
  const pendingAdd = useRef<string | null>(null);
  const onStepAdd = (k: string) => {
    // Looking at who is still to seat needs no lock: their list, already narrowed (the count door's own way in).
    if (k === 'toseat') {
      onSelectView('list');
      openUnseated();
      return;
    }
    if (stepsOn && !canEdit) {
      if (lock.status === 'idle' || editingElsewhere) pendingAdd.current = k;
      touchTakes();
      return;
    }
    if (k === 'roomsize') {
      if (view !== 'plan') onSelectView('2d');
      return setShowRoomPanel(true);
    }
    if (k === LAYOUT_BACK_KEY) return putLayoutBack();
    if (k === 'auto') return askAutoArrange();
    if (k === 'clear') {
      setClearLocked('keep');
      return setAskClear(true);
    }
    return onSeatAdd(k);
  };
  useEffect(() => {
    if (!canEdit || !pendingAdd.current) return;
    const k = pendingAdd.current;
    pendingAdd.current = null;
    onStepAdd(k);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when the lock taken for the pick lands
  }, [canEdit]);
  const onSeatAdd = (k: string) => {
    if (k === 'table') return addTable();
    if (k === 'entrance') return addEntrance();
    if (k === 'service') return addServiceDoor();
    if (k === 'dance') return addDanceFloor();
    if (k === 'speakers') return addSpeakers();
    if (k === 'cocktail') return addCocktailArea();
    if (k === 'sign') return addSign();
    if (k === 'booth') return addBooth();
    if (k === 'buffet') return addBooth({ type: 'custom', label: 'Buffet' });
    if (k === 'door' || k === 'divider' || k === 'standing' || k === 'coffee' || k === 'chair' || k === 'tunnel' || k === 'truss') return addVpart(k);
  };
  const addBar =
    inGuests && addingTable && canEdit ? (
      <OverThumbRow mark="add">
       <div className="sn-frame px-2.5 py-2">
        <AddTableBar
          defaultLabel={nextTableName(tables.map((t) => t.table_label))}
          busy={isPending}
          onDraft={setAddDraft}
          onAdd={commitAddTable}
          withKind={!isVenue}
          onCancel={() => setAddingTable(false)}
          /* ▾ "Table ▾" at the box's right end (drawing § 9): the ＋ menu's own list and handler. A table is what the box
             adds already; anything else closes the box and is added the way the ＋ menu adds it. */
          kinds={{
            options: seatAddOptions.map((o) => (o.key === 'table' ? { ...o, label: 'New table' } : o)),
            onPick: (k) => {
              if (k === 'table') return;
              setAddingTable(false);
              onSeatAdd(k);
            },
          }}
        />
       </div>
      </OverThumbRow>
    ) : null;
  /* 🪜 The faces still to seat belong to the People step (Ship's review of #8735: the dock starved the Room and Tables
     floors); they stay one tap away there. Without the steps, as before. */
  const trayHere = !stepsOn;
  const seatTray =
    roomOnly && isPhone && trayHere && comingUnseated.length > 0 ? (
      <SeatFaceTray
        faces={comingUnseated.map((g) => ({ id: g.guest_id, name: g.name, initials: g.initials, photo: g.photo_url }))}
        groups={trayGroups}
        canEdit={canEdit}
        onLockedPress={stepsOn ? () => void touchTakes() : undefined}
        hasTables={tables.length > 0}
        title={floorEmpty && !addingTable ? <FloorStartTitle toSeat={comingUnseated.length} hall={hallSkipped ? null : venueHall} /> : undefined}
        foot={floorEmpty && !addingTable ? <FloorStartButtons {...startProps} /> : undefined}
        onTapFace={openMove}
        onMore={() => {
          setFaceOpen((c) => (c.has(SEAT_LIST_UNSEATED) ? c : new Set([...c, SEAT_LIST_UNSEATED])));
          onSelectView('list');
        }}
        onDrop={floorDrop}
        onPan={panPlanBy}
      />
    ) : null;
  const unitOfKey = (key: string) => displayUnits.find((u) => u.key === key) ?? null;
  /* ＋ An empty seat's Add ▾ — who comes and has no seat yet (the shared dropdown; the plan's own `seatGuestHere`). */
  const seatListAdd = (tableId: string, seat: number) => {
    const t = tables.find((x) => x.table_id === tableId);
    if (!t) return null;
    return (
      <SeatPickMenu
        label={`Add a guest to ${nameOf(t)}, seat ${(chairNo(tableId, seat) ?? seat) + 1}`}
        value={null}
        buttonText="Add"
        options={
          comingUnseated.length
            ? comingUnseated.map((g) => ({ key: g.guest_id, label: g.name }))
            : [{ key: '-', label: 'Everyone coming has a seat', disabledNote: 'Nobody to add' }]
        }
        /* 👥 THE LIST STAYS OPEN (owner 2026-11-20, pick 5: *the list stays open so you tap name after name*). A multi
           pick never closes on a tap (`picked`); each name takes this seat — or, once it is taken, the table's next
           free one. */
        picked={[]}
        onPick={(k) => {
          if (k === '-') return;
          const occ = occupantsFor(t);
          const gone = removedSeatSet(t.removed_seats, t.capacity);
          const free = occ[seat] == null && !gone.has(seat) ? seat : occ.findIndex((g, i) => g === null && !gone.has(i));
          if (free >= 0) seatGuestHere(t, k, free);
        }}
        dataAttr="data-seat-row-add"
        compact
        className="shrink-0 border border-ink/15"
      />
    );
  };
  /* ✎ Only on the PICKED (open) table — and only where one name renames it (a linked set is named on 2D). */
  const seatListPencil = (key: string) => {
    const u = unitOfKey(key);
    if (!u || !canEdit || u.members.length !== 1) return null;
    return (
      <ActionButton
        tone="neutral"
        quiet
        iconOnly
        icon={Pencil}
        label={`Rename ${u.label}`}
        onClick={() => setRenamingTable((cur) => (cur === u.lead.table_id ? null : u.lead.table_id))}
        data-testid="seat-table-rename"
      />
    );
  };
  const seatListRename = (key: string) => {
    const u = unitOfKey(key);
    if (!u || view !== 'list' || renamingTable !== u.lead.table_id || u.members.length !== 1) return null;
    return (
      <div className="min-w-0 py-1">
        <FormRows data="seat-list-name">
          <TypedRow
            key={u.lead.table_id}
            data="seat-list-table-name"
            attrs={{ 'data-seat-list-table-name': '' }}
            name="Table name"
            value={nameOf(u.lead)}
            maxLength={64}
            required
            onKeep={(label) => {
              renameTable(u.lead.table_id, label);
              setRenamingTable(null);
              return { ok: true as const };
            }}
          />
        </FormRows>
      </div>
    );
  };
  /* Type ▾ · seats − N + — each table of the unit (a linked set names each), the 2D bar's own Shape list and Counter. */
  const seatListTools = (key: string) => {
    const u = unitOfKey(key);
    if (!u) return null;
    return u.members.map((m) => (
      <span key={m.table_id} className="flex min-w-0 flex-wrap items-center gap-1.5" data-seat-list-table={m.table_id}>
        {u.members.length > 1 ? <span className="text-[12.5px] text-ink/70">{nameOf(m)}</span> : null}
        <PickMenu
          label="Table type"
          value={m.table_type}
          options={TABLE_TYPE_CATALOG.map((c) => ({ key: c.type, label: c.label, group: TABLE_KIND_WORD[c.shapeHint], disabledNote: canEdit ? undefined : 'Tap Edit first' }))}
          onPick={(k) => {
            if (canEdit) changeStyle(m, k as TableType);
          }}
          buttonText={TABLE_SHAPE_WORD[m.table_type]}
          dataAttr="data-seat-list-type"
          compact
          className="shrink-0 border border-ink/15"
        />
        {!countsAsUnit(u) || m === u.members[0] ? dockSeatsStepper(m) : null}
        {kindPick(m, 'data-seat-list-kind')}
      </span>
    ));
  };
  const blankTable = blankAt ? tables.find((t) => t.table_id === blankAt.tableId) ?? null : null;
  /* 🪑 ONE "SEATING" BAR (seat plan part 2a): in Guests the dock's pill is not drawn — this pop says it once. On the
     People step the dark table bar (`SeatTableBar`) stands here instead (`overThumb`). */
  const seatPop =
    inGuests && (pickedGuest || (blankAt && blankTable)) ? (
      <div data-seat-plan-pop={pickedGuest ? 'moving' : 'blank'} className="pointer-events-auto flex min-h-12 flex-wrap items-center gap-2 rounded-2xl bg-cream px-3 py-1.5 shadow-lg">
        {pickedGuest ? (
          <>
            <span className="min-w-0 flex-1 text-[13.5px] text-ink">
              Seating <b className="font-semibold">{pickedGuest.name}</b> — {SEAT_PICK_HINT}
            </span>
            {/* 🪑 Guests › Plan: or pick the table from the list — the People step's own table picker (`SeatTablePicker`). */}
            {roomOnly ? (
              <ActionButton tone="neutral" icon={Armchair} label="Move to table…" aria-haspopup="dialog" onClick={() => openTablePicker(pickedGuest.guest_id)} data-seat-pop-move="" />
            ) : null}
            <ActionButton tone="neutral" icon={X} label="Cancel" onClick={() => setPickedId(null)} />
          </>
        ) : blankAt && blankTable ? (
          <>
            <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink">
              {nameOf(blankTable)} · seat {(chairNo(blankTable.table_id, blankAt.seat) ?? blankAt.seat) + 1}
            </span>
            <SeatGuestPick
              label="Pick a guest"
              buttonText="Pick a guest"
              options={comingUnseated.map((g) => ({ key: g.guest_id, label: g.name }))}
              onPick={(k) => {
                const seat = blankAt.seat;
                seatGuestHere(blankTable, k, seat, [], (landed) => void (landed && noteSeated(k, blankTable, seat)));
                setBlankAt(null);
              }}
              dataAttr="data-seat-pick-guest"
              addTo={`seat ${(chairNo(blankTable.table_id, blankAt.seat) ?? blankAt.seat) + 1}`}
              everyone={seatPickListed}
              onAdded={(id) => setNewSeat({ guestId: id, tableId: blankTable.table_id, seat: blankAt.seat })}
            />
            <ActionButton tone="neutral" iconOnly icon={X} label="Close" onClick={() => setBlankAt(null)} />
          </>
        ) : null}
      </div>
    ) : null;
  /* ═══ 🪑 SEATING HAPPENS IN THE GUESTS LIST (seat plan part 2a — owner approved 10 Dec 2026, spec PR #8979) ═══
     On People the plan draws no table cards: the Guests screen draws ITS OWN list into `peopleSlot` (the same rows,
     search and Show & sort — `lens.reportPeople`), and the dark table bar (`SeatTableBar`) holds one table at the thumb.
     A tap on a row seats them here with their +1s (the plan's own `dropSeat`); it asks only when they don't fit. A tap on
     a face takes them off. Every write is the plan's own, so it waits for Done like any other change. */
  const peopleOn = inGuests && view === 'list' && !in3d && lens !== null;
  const [peopleSlot, setPeopleSlot] = useState<HTMLElement | null>(null);
  const [barKey, setBarKey] = useState<string | null>(null);
  /* 2b: the table picker — open, the guest picked for it (null = just looking), the ONE open table, and a guest to seat at
     the bar's table once it has moved there (`seatNext`, so the seat reads the new table). */
  const [tablePickerOpen, setTablePickerOpen] = useState(false);
  const [tablePickerFor, setTablePickerFor] = useState<string | null>(null);
  const [openTableKey, setOpenTableKey] = useState<string | null>(null);
  const [seatNext, setSeatNext] = useState<string | null>(null);
  /* 🖥 2b: THE PEOPLE STEP ON A WIDE SCREEN (drawing `desktop-light`): the list on the left, the tables on the right — when
     both fit. Width-driven (the cell itself, not the window), so a tablet keeps the two columns until they no longer fit,
     then takes the phone's form. */
  const [peopleCell, setPeopleCell] = useState<HTMLDivElement | null>(null);
  const [peopleWide, setPeopleWide] = useState(false);
  useEffect(() => {
    if (!peopleCell || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setPeopleWide(peopleTwoColumns(e?.contentRect.width ?? 0)));
    ro.observe(peopleCell);
    return () => ro.disconnect();
  }, [peopleCell]);
  const [deskCard, setDeskCard] = useState(true);
  const openTablePicker = (guestId: string | null) => {
    setBarAsk(null);
    setBarLine(null);
    setTablePickerFor(guestId);
    setOpenTableKey(null);
    setTablePickerOpen(true);
  };
  const closeTablePicker = () => {
    setTablePickerOpen(false);
    setTablePickerFor(null);
    setOpenTableKey(null);
  };
  /* 🔒 The open table JOINS one-open: a peer opening — the guest card's map above all — closes it (owner, 11 Dec: one open
     at a time). lib/one-open-table-one-3d.test.ts */
  useOneOpen(openTableKey !== null, () => setOpenTableKey(null));
  // Leaving the People step closes the picker, so it never comes back on its own.
  useEffect(() => {
    if (!peopleOn) closeTablePicker();
  }, [peopleOn]);
  const [seatingOn, setSeatingOn] = useState(true);
  const [barAsk, setBarAsk] = useState<{ guestId: string; ids: string[]; free: number } | null>(null);
  const [barLine, setBarLine] = useState<string | null>(null);
  /** Guests seated at the bar's table since it was picked — "No seat yet" keeps them in view, with the tag. */
  const [justSeated, setJustSeated] = useState<ReadonlySet<string>>(() => new Set());
  const barIndex = Math.max(0, displayUnits.findIndex((u) => u.key === barKey));
  const barUnit = displayUnits[barIndex] ?? null;
  /** The bar's chairs in order (a removed chair is none) — each member of a joined unit, one after the other. */
  const barChairs = barUnit
    ? barUnit.members.flatMap((m) => {
        const removed = removedSeatSet(m.removed_seats, m.capacity);
        return occupantsFor(m).filter((_, i) => !removed.has(i));
      })
    : [];
  const barSeated = barChairs.filter((g) => g !== null).length;
  const barFull = barUnit !== null && barSeated >= barUnit.capacity;
  const moveBar = (key: string | null) => {
    setBarKey(key);
    setBarAsk(null);
    setBarLine(null);
    setJustSeated(new Set());
  };
  const stepBar = (by: 1 | -1) => {
    if (displayUnits.length === 0) return;
    const next = displayUnits[(barIndex + by + displayUnits.length) % displayUnits.length];
    moveBar(next?.key ?? null);
  };
  /** 🪑 A unit's free chairs, in walking order (`freeChairsOf`, the ONE chair order): a party fills them from chair 1 on,
   *  across the pieces of a serpentine, never one piece's chairs in that piece's own order. */
  const roomIn = (u: TableDisplayUnit) => ({ free: freeChairsOf(u) });
  const unitHolding = (tableId: string | null) => (tableId ? displayUnits.find((u) => u.members.some((m) => m.table_id === tableId)) ?? null : null);
  /** Seat `ids` (a lead first, then the +1s who come) at the bar's table — ONE write, so a party never splits. */
  const seatIdsAtBar = (ids: readonly string[]) => {
    if (!barUnit || ids.length === 0) return;
    if (roomIn(barUnit).free.length === 0) return;
    if (refuseLocked(...ids)) return;
    // 🪑 Together along the table: the first run of chairs next to each other in walking order (`partyChairs`), one change.
    const party = ids.map((id) => guestsById.get(id)).filter((g): g is SeatingGuest => Boolean(g));
    const seats = partyChairs(unitChairsSat(barUnit), party.length, (c) => c.guest === null);
    setPickedId(null);
    if (!queuePartyAt(barUnit, party, seats.map((c) => ({ tableId: c.table.table_id, seat: c.seat })))) return;
    setJustSeated((prev) => new Set([...prev, ...ids]));
  };
  /** A tap on a guest's row while seating. */
  const barSeat = (guestId: string) => {
    if (!barUnit) return;
    // ✋ First touch takes the plan (the shipped `touchTakes`); a peer holding it gets the shipped answer.
    if (!touchTakes()) return;
    const unit = unitOf(guestId);
    const ids = [unit.leadId, ...unit.party];
    const here = (id: string) => barUnit.members.some((m) => m.table_id === guestsById.get(id)?.seated_table_id);
    const comers = ids.filter((id) => !here(id));
    const leadName = guestsById.get(unit.leadId)?.name ?? 'They';
    setBarAsk(null);
    if (comers.length === 0) {
      setBarLine(`${leadName} is already at ${barUnit.label}.`);
      return;
    }
    const room = roomIn(barUnit);
    const free = room.free.length;
    if (free === 0) {
      setBarLine(`${barUnit.label} is full. › goes to the next table.`);
      return;
    }
    setBarLine(null);
    if (comers.length > free) {
      // 🙋 THEY DON'T FIT: ask, inside the bar — "Seat Miguel + 1" · "Pick another table" (spec #8979, the owner's +1 case).
      setBarAsk({ guestId: unit.leadId, ids: comers, free });
      return;
    }
    if (comers.length === 1 && ids.length === 1) {
      // One guest comes: the plan's own drop at the first free chair in walking order (locks, the "before a seat changes
      // hands" ask, the done line).
      const at = room.free[0]!;
      dropSeat(unit.leadId, { kind: 'seat', tableId: at.tableId, seat: at.seat, occupantId: null });
      setJustSeated((prev) => new Set([...prev, ...ids]));
      return;
    }
    seatIdsAtBar(comers);
  };
  const askFor = barAsk && barUnit ? guestsById.get(barAsk.guestId) ?? null : null;
  const barAskView: SeatBarAsk | null =
    barAsk && barUnit && askFor
      ? (() => {
          const others = barAsk.ids.length - 1;
          const fit = barAsk.free - 1;
          const first = askFor.name.split(' ')[0] ?? askFor.name;
          const chairs = `${formatCount(barAsk.free)} free ${barAsk.free === 1 ? 'chair' : 'chairs'}`;
          return {
            head: `${barUnit.label} has ${chairs}.`,
            line:
              fit > 0
                ? `Seat ${first} and ${formatCount(fit)} of the ${formatCount(others)} +1s?`
                : `Seat ${first} alone, without the ${formatCount(others)} ${others === 1 ? '+1' : '+1s'}?`,
            yes: { label: fit > 0 ? `Seat ${first} + ${formatCount(fit)}` : `Seat ${first} alone`, onClick: () => {
              const ids = barAsk.ids.slice(0, barAsk.free);
              setBarAsk(null);
              seatIdsAtBar(ids);
            } },
            other: {
              label: 'Pick another table',
              // 2b: the table picker, with this guest picked ("Seat Miguel + 1 at…").
              onClick: () => openTablePicker(barAsk.guestId),
            },
          };
        })()
      : null;
  /* The rows read the plan's live seats; `barSeatRef` keeps the row's tap on the latest closure without changing the
     context on every render (the list re-draws only when the seats, the bar's table or the mode change). */
  const barSeatRef = useRef(barSeat);
  barSeatRef.current = barSeat;
  useEffect(() => {
    if (!seatNext) return;
    setSeatNext(null);
    barSeatRef.current(seatNext);
  }, [seatNext, barKey]);
  const seatingRows = useMemo<SeatingRows>(() => {
    const byId = new Map(guests.map((g) => [g.guest_id, g] as const));
    return {
      on: seatingOn && displayUnits.length > 0,
      tableOf: (id) => {
        const t = byId.get(id)?.seated_table_id;
        return t ? tableLabelById.get(t) ?? null : null;
      },
      canSeat: (id) => {
        const g = byId.get(id);
        return Boolean(g) && g!.rsvp_status !== 'declined';
      },
      seat: (id) => barSeatRef.current(id),
      showTableOf: (id) => {
        const u = unitHolding(byId.get(id)?.seated_table_id ?? null);
        setSeatingOn(true);
        if (u) moveBar(u.key);
      },
      barTable: barUnit?.label ?? null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the seats, the bar's table and the mode are what it reads
  }, [guests, seatingOn, displayUnits, tableLabelById, barUnit?.label]);
  const reportPeople = lens?.reportPeople;
  useEffect(() => {
    if (!reportPeople) return;
    reportPeople(peopleOn && peopleSlot ? { slot: peopleSlot, rows: seatingRows, keep: justSeated } : null);
  }, [reportPeople, peopleOn, peopleSlot, seatingRows, justSeated]);
  useEffect(() => () => reportPeople?.(null), [reportPeople]);
  /* 🪪 THE GUEST CARD INSIDE SEATING (seat plan 2a, spec #8979): while Guests › Seats is on screen, a card opened from
     the list or a face reads this plan's live table and priority, and its Table and Priority picks become changes in
     the waiting list — they wait for Done like every seat change. Off Seats (the card from Guests › List) the card
     saves as it always has. `seat-card-store.ts` */
  const cardPlanRef = useRef<{ move: (id: string, t: string | null) => void; priority: (id: string, v: number | null) => void }>({ move: () => {}, priority: () => {} });
  cardPlanRef.current = {
    move: (id, tableId) => {
      if (!touchTakes()) return;
      if (tableId === null) {
        if (guestsById.get(id)?.seated_table_id) unseat(id);
        return;
      }
      const t = tables.find((x) => x.table_id === tableId);
      if (!t || guestsById.get(id)?.seated_table_id === tableId) return;
      seatGuestHere(t, id);
    },
    priority: (id, v) => {
      if (!touchTakes()) return;
      setPriority(id, v);
    },
  };
  const cardPlanOn = inGuests && lens?.view === 'seats';
  useEffect(() => {
    if (!cardPlanOn) return;
    const byId = new Map(guests.map((g) => [g.guest_id, g] as const));
    setSeatCardPlan({
      canEdit,
      tables: tables.map((t) => ({ tableId: t.table_id, label: nameOf(t) })),
      tableOf: (id) => byId.get(id)?.seated_table_id ?? null,
      // 🪑 The chair's number on its whole table (`chairNo`, walking order), as the plan says it.
      seatOf: (id) => {
        const g = byId.get(id);
        return g?.seated_table_id && g.seat_number !== null && g.seat_number !== undefined ? chairNo(g.seated_table_id, g.seat_number) ?? g.seat_number : null;
      },
      priorityOf: (id) => byId.get(id)?.seating_priority ?? null,
      moveTo: (id, t) => cardPlanRef.current.move(id, t),
      setPriority: (id, v) => cardPlanRef.current.priority(id, v),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the seats, the tables and the edit are what it reads
  }, [cardPlanOn, guests, tables, canEdit, shownNames, positions]);
  useEffect(() => (cardPlanOn ? () => setSeatCardPlan(null) : undefined), [cardPlanOn]);
  /* 🏷 "Open seating at this guest's table" — a Guests row's Table tag, or the guest card's Seat line (`lens.seatAt`). A
     guest with no seat: the first table where their party fits, and one line that says to tap them. */
  const seatAsk = lens?.seatAt ?? null;
  const clearSeatAsk = lens?.clearSeatAt;
  useEffect(() => {
    if (!seatAsk || !peopleOn) return;
    clearSeatAsk?.();
    const g = guestsById.get(seatAsk.guestId);
    setSeatingOn(true);
    if (!g) return;
    const at = unitHolding(g.seated_table_id);
    if (at) {
      moveBar(at.key);
      return;
    }
    // 2b: no seat yet — the table picker, with them picked ("Seat Lorna + 1 at…"); a tap on a table seats them there.
    if (displayUnits.length > 0) openTablePicker(g.guest_id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per ask (its tick)
  }, [seatAsk?.tick, peopleOn]);
  // 🖥 2b: on the wide form the "Seating at" head over the open table plays the bar (drawing `desktop-light`).
  const seatBar = peopleOn && !peopleWide ? (
    <SeatTableBar
      state={displayUnits.length === 0 ? 'no-tables' : seatingOn ? 'on' : 'off'}
      label={barUnit?.label ?? ''}
      seated={barSeated}
      capacity={barUnit?.capacity ?? 0}
      faces={barChairs.map((g) => (g ? { id: g.guest_id, name: g.name, initials: g.initials, photo: g.photo_url ?? null, color: colorFor(g) } : null))}
      full={barFull}
      ask={barAskView}
      line={barLine}
      canEdit={canEdit}
      onPrev={() => stepBar(-1)}
      onNext={() => stepBar(1)}
      onClose={() => {
        setSeatingOn(false);
        setBarAsk(null);
        setBarLine(null);
        setJustSeated(new Set());
      }}
      onOpen={() => setSeatingOn(true)}
      onFace={(id) => {
        if (!canEdit) return;
        setBarAsk(null);
        setBarLine(null);
        dropSeat(id, { kind: 'unseated' });
      }}
      onAddTables={() => goStop('tables')}
      onPick={() => openTablePicker(null)}
    />
  ) : null;
  /* ═══ 🪑 THE TABLE PICKER AND THE ONE OPEN TABLE (seat plan part 2b — owner approved 10 Dec 2026, spec PR #8979) ═══
     The bar's title opens every table; ▾ opens ONE of them (owner, 11 Dec: *"we must not allow multiple rows expanded.
     Just keep 1 so it will not be graphic intensive."*) — one `openTableKey`, so opening B closes A by construction.
     🔒 lib/one-open-table-one-3d.test.ts */
  /** Who sits in each chair of a unit, chair 1 first, in walking order (`unitChairsSat`). */
  const chairsOf = (u: TableDisplayUnit) => unitChairsSat(u).map((c) => c.guest);
  const pickerRows: PickerRow[] =
    tablePickerOpen
      ? displayUnits.map((u) => {
          const chairs = chairsOf(u);
          const seated = chairs.filter((g) => g !== null).length;
          let fit: PickerRow['fit'];
          if (tablePickerFor) {
            const unit = unitOf(tablePickerFor);
            const need = [unit.leadId, ...unit.party].filter((id) => !u.members.some((m) => m.table_id === guestsById.get(id)?.seated_table_id)).length;
            const free = roomIn(u).free.length;
            fit = free === 0 ? { kind: 'full' } : free < need ? { kind: 'some', free } : { kind: 'seat', chair: chairs.findIndex((g) => g === null) + 1 };
          }
          return {
            key: u.key,
            label: u.label,
            vip: u.members.some((m) => parseTableKind(m.table_kind, m.is_vip) === 'vip'),
            dots: chairs.map((g) => (g ? colorFor(g) : null)),
            seated,
            capacity: u.capacity,
            here: u.key === barUnit?.key,
            fit,
          };
        })
      : [];
  const pickerGuest = tablePickerFor ? guestsById.get(tablePickerFor) ?? null : null;
  const pickerHead = pickerGuest
    ? (() => {
        const more = unitOf(pickerGuest.guest_id).party.length;
        return `Seat ${pickerGuest.name.split(' ')[0] ?? pickerGuest.name}${more > 0 ? ` + ${formatCount(more)}` : ''} at…`;
      })()
    : 'Tables';
  /** The room from above, from what the plan holds (no read): tables in percent, the stage, the dance floor, the door. */
  const openTableMap = (u: TableDisplayUnit): OpenTableMap => ({
    aspect: venueScaled && venue.length > 0 ? venue.width / venue.length : 1.6,
    tables: tables.map((t, i) => {
      const p = positions[t.table_id] ?? defaultGrid(i, tables.length, !venueScaled);
      return { id: t.table_id, x: p.x, y: p.y, round: shapeHintFor(t.table_type) === 'round' };
    }),
    lit: u.members.map((m) => m.table_id),
    stage: isVenue ? null : stage,
    dance: dance.enabled ? dance : null,
    door: entrance.enabled ? { x: entrance.x, y: entrance.y } : null,
    // 🪑 Each chair where the plan draws it (its piece's spot + its turned offset, metres → percent of the room), in the
    // ONE chair order — so "seat n" picked in the list is marked on its own chair.
    chairs: unitChairsOf(u).map(({ table: m, seat }) => {
      const p = positions[m.table_id] ?? defaultGrid(tables.indexOf(m), tables.length, !venueScaled);
      const s0 = rowGeometry(m, m.link_group_id != null).seats[seat] ?? { x: 0, y: 0 };
      const rot = rotationOf(m);
      const o = rot ? rotatePoint(s0, rot) : s0;
      return { tableId: m.table_id, x: p.x + ((o.x * M_PER_PX) / roomM.w) * 100, y: p.y + ((o.y * M_PER_PX) / roomM.d) * 100 };
    }),
  });
  /** "See it in 3D" (and a tap on the small picture): the 3D step, the room from this table — look around, don't travel. */
  const seeTableIn3d = (u: TableDisplayUnit) => {
    const at = { tableId: u.lead.table_id, label: u.label };
    setSeeFrom(at);
    setRoomView({ kind: 'table', ...at, preview: false });
    closeTablePicker();
    go3d({ glide: false });
  };
  // The 3D step's switch names the bar's table until "See it in 3D" names another.
  useEffect(() => {
    if (barUnit) setSeeFrom({ tableId: barUnit.lead.table_id, label: barUnit.label });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the bar's table, by its key and name
  }, [barUnit?.key, barUnit?.label]);
  const openTableBody = (
    key: string,
    o: {
      onMap?: () => void;
      mapOn?: boolean;
      showHub?: boolean;
      side?: boolean;
      head?: React.ReactNode;
      onUnseat?: ((id: string) => void) | null;
      onMove?: ((id: string) => void) | null;
      seatChair?: ((n: number) => React.ReactNode) | null;
      selected?: number | null;
      onRow?: ((n: number) => void) | null;
      movingId?: string | null;
      onDrop?: ((guestId: string, n: number) => void) | null;
    } = {},
  ) => {
    const u = displayUnits.find((x) => x.key === key);
    if (!u) return null;
    const chairs = chairsOf(u);
    const shown: OpenChair[] = chairs.map((g, i) => ({
      n: i + 1,
      guest: g
        ? {
            id: g.guest_id,
            name: g.name,
            initials: g.initials,
            photo: g.photo_url ?? null,
            color: colorFor(g),
            plusOne: Boolean(g.plus_one_of),
            diet: Boolean(g.dietary_restrictions?.trim()),
          }
        : null,
    }));
    const firstName = (n: string) => n.split(' ')[0] ?? n;
    const seatedHere = chairs.filter((g): g is SeatingGuest => g !== null);
    const map = openTableMap(u);
    return (
      <SeatOpenTable
        label={u.label}
        chairs={shown}
        map={map}
        /* One host for the one room: the picker's open table while the picker is up, else the computer's open table —
           never both, even when they show the same table (lib/one-open-table-one-3d.test.ts). */
        roomSlot={roomThumbFor === u.key && (o.side ? !tablePickerOpen : tablePickerOpen) ? setRoomThumb : null}
        roomStill={
          <div className="h-full w-full opacity-40">
            <OpenTableMapPicture map={map} label={u.label} />
          </div>
        }
        onSee3d={() => seeTableIn3d(u)}
        hub={seatedHere.length ? { first: firstName(seatedHere[0]!.name), others: seatedHere.slice(1).map((g) => firstName(g.name)) } : null}
        showHub={o.showHub ?? true}
        onMap={o.onMap}
        mapOn={o.mapOn}
        side={o.side}
        head={o.head}
        onUnseat={o.onUnseat}
        onMove={o.onMove}
        seatChair={o.seatChair}
        selected={o.selected}
        onRow={o.onRow}
        movingId={o.movingId}
        onDrop={o.onDrop}
      />
    );
  };
  /* 🪑 THE ONE ROOM'S HOST (2b): the 3D step, the open table's small picture, or nowhere — `roomHost`'s one answer, so
     the page never holds two live canvases. The small picture is the open table in the picker (phone); the guest card's
     map pauses it. */
  const [roomThumb, setRoomThumb] = useState<HTMLDivElement | null>(null);
  const roomThumbFor = !peopleOn ? null : tablePickerOpen ? openTableKey : peopleWide ? barUnit?.key ?? null : null;
  const cardMapOpen = useCardMapOpen();
  const roomAt: RoomHost = inGuests ? roomHost({ in3d: in3d || leaving3d, openTable: roomThumbFor && roomThumb ? roomThumbFor : null, cardMapOpen }) : 'step';
  const thumbUnit = roomAt === 'thumb' && roomThumbFor ? displayUnits.find((u) => u.key === roomThumbFor) ?? null : null;
  const thumbTableId = thumbUnit?.lead.table_id ?? null;
  const thumbLabel = thumbUnit?.label ?? null;
  const roomLinkHere = useMemo<SeatRoomLink>(
    () =>
      thumbTableId && thumbLabel
        ? { ...roomLink, view: { kind: 'table', tableId: thumbTableId, label: thumbLabel, preview: true }, onView: null }
        : roomLink,
    [roomLink, thumbTableId, thumbLabel],
  );
  roomPreviewTapRef.current = () => {
    if (thumbUnit) seeTableIn3d(thumbUnit);
  };
  const roomNode = details?.lab ? (
    <SeatRoomLinkContext.Provider value={inGuests ? roomLinkHere : null}>{details.lab}</SeatRoomLinkContext.Provider>
  ) : null;
  const deskTables =
    peopleOn && peopleWide ? (
      <div className="flex min-w-0 flex-col gap-3 pb-4" data-seat-desk-tables="">
        {displayUnits.length === 0 ? (
          <ActionButton tone="neutral" icon={Armchair} label="Add tables first" onClick={() => goStop('tables')} data-seat-bar="no-tables" />
        ) : (
          <div className="grid min-w-0 grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2" role="list" aria-label="Tables">
            {displayUnits.map((u) => {
              const chairs = chairsOf(u);
              const n = chairs.filter((g) => g !== null).length;
              const on = u.key === barUnit?.key && seatingOn;
              return (
                <button
                  key={u.key}
                  type="button"
                  role="listitem"
                  onClick={() => {
                    setSeatingOn(true);
                    moveBar(u.key);
                  }}
                  aria-current={on ? 'true' : undefined}
                  aria-label={`Seat at ${u.label}, ${formatCount(n)} of ${formatCount(u.capacity)} seats`}
                  className={`grid min-h-12 min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-[var(--sn-frame-radius)] bg-frame shadow-sn-frame px-4 text-left ${on ? 'ring-[1.5px] ring-inset ring-ink' : ''}`}
                  data-seat-desk-tile={u.key}
                >
                  <span className="flex min-w-0 items-baseline gap-1.5">
                    <b className="truncate text-sn-lg font-semibold text-ink">{u.label}</b>
                    {u.members.some((m) => parseTableKind(m.table_kind, m.is_vip) === 'vip') ? <VipMark /> : null}
                  </span>
                  <span aria-hidden className="grid h-1.5 min-w-0 auto-cols-fr grid-flow-col gap-0.5">
                    {chairs.map((g, i) =>
                      g ? <i key={i} className="block rounded-sm" style={{ backgroundColor: colorFor(g) }} /> : <i key={i} className="block rounded-sm ring-1 ring-inset ring-ink/25" />,
                    )}
                  </span>
                  <span className="shrink-0 text-sn-md tabular-nums text-ink/70">
                    {formatCount(n)}/{formatCount(u.capacity)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {barUnit
          ? openTableBody(barUnit.key, {
              side: true,
              onMap: () => setDeskCard((v) => !v),
              mapOn: deskCard,
              showHub: deskCard,
              onUnseat: canEdit
                ? (id) => {
                    setBarAsk(null);
                    setBarLine(null);
                    dropSeat(id, { kind: 'unseated' });
                  }
                : null,
              head: (
                <div className="flex min-w-0 flex-col gap-2">
                  <p className="flex min-w-0 flex-wrap items-center gap-2" aria-live="polite" data-seat-desk-head="">
                    {seatingOn ? <span className="rounded-full bg-ink px-3 py-1 text-sn-md font-semibold text-cream">Seating at</span> : null}
                    <b className="text-sn-3xl font-semibold text-ink">{barUnit.label}</b>
                    <span className="text-sn-base tabular-nums text-ink/70">
                      {barFull ? 'Full' : `${formatCount(barSeated)} of ${formatCount(barUnit.capacity)} seats`}
                    </span>
                  </p>
                  {barAskView ? (
                    <div className="flex min-w-0 flex-wrap items-center gap-2" role="group" aria-label={barAskView.head} data-seat-bar-ask="">
                      <p className="w-full text-sn-base text-ink">
                        <b className="font-semibold">{barAskView.head}</b> {barAskView.line}
                      </p>
                      {barAskView.yes ? <ActionButton tone="brand" icon={Armchair} label={barAskView.yes.label} onClick={barAskView.yes.onClick} data-seat-bar-ask-yes="" /> : null}
                      <ActionButton tone="neutral" icon={ArrowLeftRight} label={barAskView.other.label} onClick={barAskView.other.onClick} data-seat-bar-ask-other="" />
                    </div>
                  ) : null}
                  {barLine ? (
                    <p className="text-sn-md text-ink/70" role="status" data-seat-bar-line="">
                      {barLine}
                    </p>
                  ) : null}
                </div>
              ),
            })
          : null}
      </div>
    ) : null;
  const tablePicker = peopleOn || roomOnly ? (
    <SeatTablePicker
      open={tablePickerOpen}
      onClose={closeTablePicker}
      head={pickerHead}
      seated={seatedCount}
      base={seatedCount + unseatedCount}
      rows={pickerRows}
      openKey={openTableKey}
      onToggle={(key) => setOpenTableKey((k) => toggleOpenTable(k, key))}
      onChoose={(key) => {
        const gid = tablePickerFor;
        closeTablePicker();
        // 🪑 Guests › Plan (Move to table…): the picked guest goes to that table's first free chair.
        if (roomOnly) {
          const u = displayUnits.find((x) => x.key === key);
          if (u && gid && gid === pickedId) moveToTable(u.lead.table_id);
          return;
        }
        setSeatingOn(true);
        moveBar(key);
        if (gid) setSeatNext(gid);
      }}
      renderOpen={(key) => openTableBody(key)}
    />
  ) : null;
  const faceCardSheet =
    inGuests && faceCard ? (
      <GuestCardSheet
        eventId={eventId}
        person={{ id: faceCard.id, name: faceCard.name }}
        open={SHIPPED_GUEST_CARD.seats}
        onClose={() => setFaceCard(null)}
        onSaved={() => {
          // one-render: keep (other-frame) — the guest card saved in its own sheet; the faces re-read its name and photo.
          router.refresh();
        }}
        actions={
          canEdit ? (
            <>
              {faceCard.seated ? (
                <ActionButton
                  tone="neutral"
                  icon={UserMinus}
                  label="Remove"
                  onClick={() => {
                    // 🪑 Its one line, as a move says one (Guests › Plan, 14 Dec 2026); a locked seat says its refusal instead.
                    const said = offWords(faceCard.id);
                    unseat(faceCard.id);
                    if (said && !guestsById.get(faceCard.id)?.seat_locked) setMoveNote({ text: said, undo: null });
                    setFaceCard(null);
                  }}
                  data-seat-face-remove=""
                />
              ) : null}
              <ActionButton
                tone="brand"
                icon={faceCard.seated ? ArrowLeftRight : Armchair}
                label={faceCard.seated ? 'Swap' : 'Seat'}
                onClick={() => {
                  setPickedId(faceCard.id);
                  setFaceCard(null);
                }}
                data-seat-face-swap=""
              />
            </>
          ) : null
        }
      />
    ) : null;
  /* The head's three menus — one copy, drawn by the shipped phone head and by the Studio's. */
  const phoneRules = (
    <>
      <p className="px-1 pb-1 text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">Who sits together</p>
      {roleRulesList}
      {details ? (
        <button
          type="button"
          data-close=""
          onClick={() => {
            setShowAddTable(false);
            setGuestsMode('rules');
            openDetailsEditor();
          }}
          className="mt-1 flex min-h-11 w-full items-center px-1 text-left text-[13px] text-mulberry-700"
        >
          Seating priority &amp; who sits apart ›
        </button>
      ) : null}
    </>
  );
  const phoneMore = (
    <>
      {/* ✨ Owner 2026-10-30 (*"The menu does not work properly"* → ONE top row on every view): the old count row's
          ✨ Auto arrange tile is GONE in Guests, so its run lives here, first in the ⋯ — the SAME `openArrangePreview` (seat plan D: a preview first), the
          same refusal (Edit first · no tables), its one line + Undo still rising over the thumb row (`seatToast`). */}
      {inGuests ? (
        <>
          <MenuRow
            icon={Sparkles}
            label={isPending ? 'Arranging…' : 'Auto arrange'}
            hint={canEdit ? 'Shows the plan first · nothing is saved until you accept' : 'Tap Edit first — only one person arranges at a time'}
            onClick={askAutoArrange}
            disabled={!canEdit || tables.length === 0 || isPending}
            emphasized
          />
          <MenuRow
            icon={UserMinus}
            label="Clear all seats"
            hint={canEdit ? 'Everyone comes off their seat · Undo after' : 'Tap Edit first'}
            onClick={() => {
              setClearLocked('keep');
              setAskClear(true);
            }}
            disabled={!canEdit || seatedNow === 0 || isPending}
          />
          <MenuDivider />
        </>
      ) : null}
      {/* 📐 THE ROOM comes second (owner 2026-12-02, *"how to set room size?"* — it sat last, under every add and print
          row): its size, the walkway, then what goes on the floor. */}
      <MenuCaption>The room</MenuCaption>
      {lineUpRow}
      {roomSizeRow}
      {walkwayBlock}
      <MenuCaption>Add a table or element</MenuCaption>
      {addMenuBody}
      <MenuDivider />
      {/* ⇅ R4 slice 1: in Guests the thumb row is the shared one — who sits together lives here, in the head's ⋯. */}
      {inGuests ? (
        <>
          {phoneRules}
          {seatingPoliciesBlock}
        </>
      ) : (
        <>
          {seatingPoliciesBlock}
          {priorityRow}
          <MenuDivider />
        </>
      )}
      {/* What guests see: the early-seats switch, how they see it, the 3D Plan's facts. */}
      {doorStrip}
      {plan3dFactsRow}
      {room3dBlock}
      {isVenue ? null : (
        <>
          <MenuDivider />
          <MenuCaption>Share &amp; print</MenuCaption>
          {shareMenuBody}
        </>
      )}
    </>
  );
  /* 🪑 The ONE changes chip, wherever the plan draws its save state: "3 changes" opens the changes sheet (an event); a
     venue's plan keeps its layout Save. */
  const changesChip = (
    <SaveStatusChip
      state={saveState}
      unsavedCount={unsavedCount}
      savedAt={savedAt}
      onSave={isVenue ? saveLayout : () => setChangesOpen(true)}
      disabled={!canEdit}
      words={isVenue ? undefined : changesWords(changeCount, formatCount)}
    />
  );
  const phoneTrailing = (
    <>
      {!canEdit ? (
        <ActionButton tone="neutral" main icon={Pencil} label={lock.status === 'acquiring' ? 'Opening…' : lock.status === 'stale_takeover_available' ? 'Take over' : 'Edit'} waiting={lock.status === 'acquiring'} onClick={lock.acquire} data-seat-plan-edit="" />
      ) : saveState !== 'saved' ? (
        changesChip
      ) : null}
    </>
  );
  const phoneHead = isPhone ? (
    <PhoneSeatPlanHead
      countLabel={headline.count}
      status={headline.status}
      unseated={unseatedComing}
      onUnseated={openUnseated}
      onAutoArrange={askAutoArrange}
      autoDisabled={!canEdit || tables.length === 0}
      autoBusy={isPending}
      rules={phoneRules}
      more={phoneMore}
      view={in3d ? '3d' : view === 'list' ? 'list' : '2d'}
      onView={onSelectView}
      show3D={!isVenue && process.env.NEXT_PUBLIC_SEATING_3D !== 'false'}
      toast={autoRunToast}
      trailing={phoneTrailing}
      venue={isVenue}
    />
  ) : null;
  /* 🧭 Studio: the compact head, the thumb-zone tools, the people sheet — the SAME handlers and
     counts as the shipped head above; the 3D door card is gone (View ▾ holds 3D). */
  const studioView = in3d ? '3d' : view === 'list' ? 'list' : '2d';
  const show3D = process.env.NEXT_PUBLIC_SEATING_3D !== 'false';
  /* 🎚 R4 slice 2 (owner 2026-10-29, "Guests ▾ List·Map · Seats ▾ List·2D·3D · March"): in Guests the "Seat plan · 2D ▾"
     head is GONE — its mode is the Guests top row's Seats ▾, and its Edit · ⋯ ride that row as rounds, left of the ⚙ (a
     portal into `lens.toolsSlot`). The mode's ONE state stays here: the plan tells the screen its mode and how to change
     it (`lens.registerSeats`) — never a second state. The Studio keeps its head as it was. */
  const studioHead = studioSeat && !inGuests ? (
    <StudioSeatPlanHead countLabel={headline.count} more={phoneMore} trailing={phoneTrailing} />
  ) : null;
  /* 🪜 ⚙ and Share replace the ⋯ in Guests › Seats (drawing: "⚙ holds who sits together and what guests see. Share
     holds the prints. The ⋯ menu is gone."). Every row is the shipped piece, drawn once (#8682's named blocks). Room size
     and the parts moved to the Room step's thumb menu, Auto arrange to People's; the walkway moved into the Room step's
     size sheet (PR B2, `RoomSizeSheet`). The Edit / Done button moved into the steps strip. */
  const seatSettings = (
    <>
      {phoneRules}
      {seatingPoliciesBlock}
      <MenuDivider />
      <MenuCaption>What guests see</MenuCaption>
      {doorStrip}
      {plan3dFactsRow}
      {room3dBlock}
    </>
  );
  const seatShare = (
    <>
      <MenuCaption>Share &amp; print</MenuCaption>
      {shareMenuBody}
    </>
  );
  /* 📏 ONE LINE AT 390 PX WHILE EDITING (controller, 3 Dec): Share, the Guests ⓘ and the Guests ⚙ step aside while the plan
     is being edited (Done ends it and they come back); the seat-plan ⚙ stays. The Guests row hears it on the lens. */
  const stepEditing = stepsOn && canEdit && !isVenue;
  /* 📐 F · ROW 1 IS THE PAGE (drawing PR #9007 frame 4): Guests | Plan and ⚙ alone at the right. On the Plan that ⚙ is
     the seat plan's own — who sits together, seating policies, what guests see, and Share & print as its last group
     (the controller's ruling on E, 12 Dec). The ✕ retired: Guests sits on the same switch and asks the same leave
     question. The changes chip and Done moved to row 2 (`stepsStrip`). On People (seating in the list) Guests is the
     half picked, so the Guests ⚙ stands there and this one steps aside. */
  const seatToolRounds =
    inGuests && lens?.toolsSlot && !(stepsOn && peopleOn)
      ? createPortal(
          stepsOn ? (
            <SeatPlanToolRounds
              settings={
                <>
                  {seatSettings}
                  <MenuDivider />
                  {seatShare}
                </>
              }
            />
          ) : (
            <SeatPlanToolRounds more={phoneMore} trailing={phoneTrailing} />
          ),
          lens.toolsSlot,
        )
      : null;
  /* 🪜 THE STEPS STRIP — "For the Reception" · Room · Tables · People · the step's one line and Edit / Done. Its counts
     are the editor's own (the same the pinned row's doors show), never a second reader. */
  const partsOnFloor =
    1 + [entrance.enabled, serviceDoor.enabled, dance.enabled, speakers.enabled, cocktail.enabled].filter(Boolean).length + booths.length + signs.length;
  /* 🔢 ONE SEATED COUNT (controller review of #8967): the summary, the top row's doors and the line under the plan all
     read these two — guests coming, as the plan draws them (saved + waiting). A declined guest still in a chair is not
     "seated" anywhere on the screen. 🔒 seating/_components/a-seat-change-writes-nothing-before-done.test.ts */
  const seatedComing = seatedCount;
  const seatStop = seatStopOf({ in3d, list: view === 'list', step: seatStep });
  const stepStatus =
    seatStop === 'people' || seatStop === '3d'
      ? `${formatCount(seatedComing)} seated · ${formatCount(unseatedComing)} not seated · ${formatCount(displayUnits.length)} ${displayUnits.length === 1 ? 'table' : 'tables'}`
      : seatStop === 'room'
      ? `${venueScaled ? (roomName.endsWith(' m room') ? roomName : `${roomName} · ${formatCount(venue.width)} × ${formatCount(venue.length)} m`) : 'Room size not set yet'} · ${formatCount(partsOnFloor)} ${partsOnFloor === 1 ? 'part' : 'parts'}`
      : displayUnits.length
        ? `${formatCount(displayUnits.length)} ${displayUnits.length === 1 ? 'table' : 'tables'} · ${formatCount(totalSeats)} seats for ${formatCount(nonDeclinedCount)}`
        : `No tables yet · ${formatCount(nonDeclinedCount)} guests to fit`;
  /* 📐 F · ROW 2 (drawing PR #9007 frames 4–6). VIEW: the plan's one-line status and Edit. EDIT: the small Room · Tables
     choice (walls never shift while tables are placed — the reason for the 2 Dec steps), the changes chip in its held
     seat and Done, the one main button (the shipped Done, no Undo). PEOPLE (seating in the list): its status, and the
     chip and Done while changes wait. 3D is a way of looking, so it wears the view's row. */
  const lookRow = planLook || in3d;
  const lockLine = canEdit ? '' : lock.status === 'acquiring' ? ' · opening…' : seatLockWords(lock.why, roomHolder, lock.status === 'stale_takeover_available');
  const viewStatus =
    in3d || peopleOn
      ? `${formatCount(seatedComing)} seated · ${formatCount(unseatedComing)} not seated · ${formatCount(displayUnits.length)} ${displayUnits.length === 1 ? 'table' : 'tables'}`
      : displayUnits.length
        ? `${formatCount(displayUnits.length)} ${displayUnits.length === 1 ? 'table' : 'tables'} · ${formatCount(totalSeats)} seats`
        : `No tables yet · ${formatCount(nonDeclinedCount)} guests to fit`;
  const doneSeat =
    canEdit && !isVenue && (!in3d || saveState !== 'saved') ? (
      <>
        {/* 📏 THE CHIP'S SEAT IS HELD WHILE EDITING (owner 10 Dec 2026, the 22 px jump): the seat is there from the first
            touch, so a change only fills it. 🔒 seating/_components/the-plan-holds-still-when-a-change-arrives.test.ts */}
        <span data-seat-changes-seat="" className="inline-flex min-w-28 shrink-0 justify-end">
          {saveState !== 'saved' ? changesChip : null}
        </span>
        <ActionButton tone="brand" main icon={Check} label="Done" waiting={saving} onClick={doneAndLook} data-seat-plan-done="" />
      </>
    ) : null;
  const statusLine = (words: string) => (
    <p data-seat-plan-step-status="" className="min-w-0 flex-1 truncate whitespace-nowrap text-sn-sm leading-snug text-ink/70">
      {chapterLine(seatChapter) ? (
        <>
          <span data-seat-plan-chapter="" className="font-semibold">
            {chapterLine(seatChapter)}
          </span>
          {' · '}
        </>
      ) : null}
      {words}
    </p>
  );
  const stepsStrip = stepsOn ? (
    <div className={view === 'list' && !in3d ? 'shrink-0' : 'mt-[var(--gs-stick-h,0px)] shrink-0'} data-seat-plan-steps-hold="">
      {peopleOn ? (
        <div data-seat-plan-steps="" data-seat-step="people" data-plan-mode="people" className="flex min-h-11 shrink-0 items-center gap-2 px-4 pb-2 pt-1">
          {statusLine(`${viewStatus}${lockLine}`)}
          {doneSeat}
        </div>
      ) : lookRow ? (
        <div data-seat-plan-steps="" data-seat-step={seatStop} data-plan-mode="view" className="flex min-h-11 shrink-0 items-center gap-2 px-4 pb-2 pt-1">
          {statusLine(`${viewStatus}${lockLine}`)}
          {canEdit && saveState !== 'saved' ? (
            doneSeat
          ) : (
            <ActionButton
              tone="neutral"
              icon={Pencil}
              label={lock.status === 'acquiring' ? 'Opening…' : lock.status === 'stale_takeover_available' ? 'Take over' : 'Edit'}
              waiting={lock.status === 'acquiring'}
              onClick={startEdit}
              data-seat-plan-edit=""
            />
          )}
        </div>
      ) : (
        <SeatPlanSteps
          stop={seatStop}
          onStop={goStop}
          /* 🟫 Edit › Grid: the room grid is opened while editing too — on Tables, the step seats are made in. The lock is
             Edit's own, untouched: a change there is still `planSeatAct`. 🔒 lib/the-room-grid-opens-from-edit.test.ts */
          grid={
            inGuests
              ? {
                  on: gridShown,
                  onPick: () => {
                    if (seatStep !== 'tables') goStep('tables');
                    else clearSelection();
                    setAddingTable(false);
                    setLookTableKey(null);
                    setGridOn(true);
                  },
                }
              : null
          }
          /* Done is always Edit's way back: with the plan held it saves and releases; without it (someone else holds it,
             or it could not be opened) there is nothing to save, and it returns to the view. */
          trailing={doneSeat ?? <ActionButton tone="brand" main icon={Check} label="Done" onClick={lookPlan} data-seat-plan-done="" />}
          status={canEdit ? null : statusLine(`${stepStatus}${lockLine}`)}
        />
      )}
      {/* 🔝 The tools row's seat on 2D (ruling 1): Find · Fit, −, + · Show (· ＋ in Edit), under row 2 (`toolsOnTop`). */}
      {roomOnly ? <div ref={setTopTools} data-seat-tools-top="" className={`${gridShown ? 'hidden' : 'flex'} min-w-0 flex-col px-2 pb-2 pt-1`} /> : null}
    </div>
  ) : null;
  /* 📐 F · ON THE PLAN, IN VIEW (frames 4–5): the small 2D | 3D toggle at the top left (3D is a way of looking, not a
     place; it steps away in Edit, because edits are 2D) and the ruled door "N not seated ›" at the top right, to Guests
     narrowed to who has no seat yet (`lens.showUnseated`). */
  /* 🔢 The door counts what it opens: Guests' "No seat yet" (`replyFilterMatches` › `noseat` — coming, no table), by the
     plan's own seats (waiting changes included). Never the plan's wider "not seated" (anyone not declined), or "9 not
     seated" would open a list of 5. */
  /* The plan's guests carry neither `entry_source` nor `passed_away`: requests never reach the plan (the seat page reads
     `.neq('entry_source', REQUEST_ENTRY_SOURCE)`), and the plan's own `countStillToSeat` counts the rest the same way.
     `role` and `rsvp_status` are the plan's own copies of the guest's, typed as plain strings there. */
  const noSeatYet = guests.filter((g) => replyFilterMatches({ guest_id: g.guest_id, role: g.role as GuestRow['role'], rsvp_status: g.rsvp_status as GuestRow['rsvp_status'] }, 'noseat', { tableOf: () => g.seated_table_id ?? null })).length;
  const notSeated = notSeatedWords(noSeatYet);
  /** 2D, 3D, or the room grid (every seat a name cell, `SeatRoomGrid`). */
  const lookNow = in3d ? '3d' : gridOn ? 'grid' : '2d';
  /* 🏷 The room's name steps clear of the switch when the room's corner stands under it (a wide screen: the room is
     centred, the switch floats at the frame's top left) — `roomNameStep`, measured where both are drawn now, after each
     render (the view's own renders included: open, Fit, a pan that settled). The step is kept in the plan's own scale. */
  const lookToggleRef = useRef<HTMLDivElement>(null);
  const roomNameRef = useRef<HTMLSpanElement>(null);
  const [roomNameAt, setRoomNameAt] = useState({ x: 0, y: 0 });
  useIsoLayoutEffect(() => {
    const name = roomNameRef.current;
    const over = lookToggleRef.current;
    let next = { x: 0, y: 0 };
    if (name && over && name.offsetWidth > 0) {
      const r = name.getBoundingClientRect();
      const scale = r.width / name.offsetWidth || 1;
      const dx = roomNameAt.x * scale;
      const dy = roomNameAt.y * scale;
      const step = roomNameStep({ left: r.left - dx, top: r.top - dy, right: r.right - dx, bottom: r.bottom - dy }, over.getBoundingClientRect());
      next = { x: Math.round(step.x / scale), y: Math.round(step.y / scale) };
    }
    if (next.x !== roomNameAt.x || next.y !== roomNameAt.y) setRoomNameAt(next);
  });
  const planCorners =
    inGuests && stepsOn && !peopleOn && lookRow ? (
      <>
        {show3D && !isVenue ? (
          /* 🔀 ONE PICKER IN ALL THREE (owner, 17 Dec 2026, on a phone: *"i have an issue with picking between 2d 3d and grid.
             the 2d loses the option to choose on mobile"*): the Grid shows this same 2D · 3D · Grid pill — under its own
             toolbar, where it does not cover a tool — in place of the lone "‹ 2D" it had. */
          <div ref={lookToggleRef} className={`pointer-events-auto absolute left-2 ${gridShown ? 'top-14' : 'top-2'} z-[46] rounded-full bg-paper shadow-sn-frame`} data-plan-look-toggle="">
            <PillSelector
              label="Look at the plan"
              grow={false}
              value={lookNow}
              data="plan-look"
              options={[
                { key: '2d', label: '2D' },
                { key: '3d', label: '3D' },
                { key: 'grid', label: 'Grid' },
              ]}
              onPick={(k) => {
                if (k === lookNow) return;
                setLookTableKey(null);
                if (k === 'grid') {
                  clearSelection();
                  setGridOn(true);
                  if (in3d) onSelectView('2d');
                  return;
                }
                setGridOn(false);
                if (k !== (in3d ? '3d' : '2d')) onSelectView(k);
              }}
            />
          </div>
        ) : null}
        {notSeated && lens?.showUnseated && !gridShown ? (
          <span className="pointer-events-auto absolute right-2 top-2 z-[46] rounded-full bg-paper shadow-sn-frame" data-plan-not-seated="">
            {/* As drawn (F frame 4): the words, then ›. The shipped button, its icon put after the words. */}
            <ActionButton tone="neutral" icon={ChevronRight} label={notSeated} onClick={lens.showUnseated} className="flex-row-reverse" data-plan-not-seated-door="" />
          </span>
        ) : null}
      </>
    ) : null;
  /* 📐 F frame 7 · A TABLE TAPPED IN VIEW: 2b's open table, as live, over the plan (a sheet; the shipped body). */
  const lookTableUnit = lookTableKey ? displayUnits.find((u) => u.key === lookTableKey) ?? null : null;
  /* 🪑 THE OPEN TABLE'S ROWS (owner, 15 Dec 2026: *"we can select a seat and it will show which seat is that. we should
     also be able to drag names to move to a seat or swap a seat"*). Seat n is the ONE chair order's n (`chairAt`), so a
     serpentine's "1 … 20" is its walk. A row's tap picks the chair; with someone picked up (⇄) it is where they go —
     the plan's own chair tap (`planSeatAct` → `tapFace` / `tapBlank`). A drag is the plan's own drop (`dropSeat`). Both
     take Edit first in view, refuse a locked seat (`sayRefused`), and wait for Done as one change. */
  const movingHere = lookTableUnit && pickedId ? chairsOf(lookTableUnit).find((g) => g?.guest_id === pickedId) ?? null : null;
  const sheetRow = (u: TableDisplayUnit, n: number) => {
    const at = chairAt(u, n);
    if (!at) return;
    const occupant = chairsOf(u)[n - 1]?.guest_id ?? null;
    if (movingHere) {
      if (occupant === movingHere.guest_id) return setPickedId(null);
      setLookSeat(n);
      void planSeatAct({ kind: 'chair', tableId: at.table.table_id, seat: at.seat, guestId: occupant });
      return;
    }
    setLookSeat((s) => (s === n ? null : n));
  };
  const sheetDrop = (u: TableDisplayUnit, guestId: string, n: number) => {
    const at = chairAt(u, n);
    if (!at) return;
    const occupant = chairsOf(u)[n - 1]?.guest_id ?? null;
    if (occupant === guestId) return;
    setLookSeat(n);
    void planSeatAct({ kind: 'drop', guestId, target: { kind: 'seat', tableId: at.table.table_id, seat: at.seat, occupantId: occupant } });
  };
  /* 🪑 …and its people, each with ⇄ Move and ✕ Take off, then Clear this table (owner, 14 Dec 2026: the sheet alone adds,
     removes and moves people at this table). In view each takes Edit first (`planSeatAct`), as "＋ Seat a guest" does. */
  const lookTableSheet =
    lookTableUnit && stepsOn && (planLook || canEdit || pendingSeat || editThen) ? (
      <Sheet open onClose={() => setLookTableKey(null)} labelledById="seat-look-table-title" rise>
        <div className="flex min-w-0 flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3" data-seat-look-table={lookTableUnit.key}>
          <h2 id="seat-look-table-title" className="flex min-h-11 items-center gap-1.5 pr-10 text-sn-xl font-semibold leading-snug text-ink">
            <span className="min-w-0 truncate">{lookTableUnit.members.length > 1 ? lookTableUnit.label : nameOf(lookTableUnit.lead)}</span>
            <span className="shrink-0 text-sn-base font-normal tabular-nums text-ink/70">
              · {formatCount(chairsOf(lookTableUnit).filter((g) => g !== null).length)} of {formatCount(chairsOf(lookTableUnit).length)} seated
            </span>
          </h2>
          {/* 🪑 ⇄ picked someone up here: the sheet stays, its rows are where they go (above the rows, in sight). */}
          {movingHere ? (
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-terracotta/10 px-3 py-1.5 text-sn-md text-ink" data-seat-open-moving={movingHere.guest_id} role="status">
              <span className="min-w-0 flex-1">
                Moving <b className="font-semibold">{movingHere.name}</b> — pick a seat below, or another table.
              </span>
              <button
                type="button"
                className="min-h-11 font-semibold text-ink underline-offset-2 hover:underline"
                onClick={() => {
                  setLookTableKey(null);
                  openTablePicker(movingHere.guest_id);
                }}
                data-seat-open-moving-table=""
              >
                Another table
              </button>
              <button type="button" className="min-h-11 font-semibold text-ink/70 underline-offset-2 hover:underline" onClick={() => setPickedId(null)} data-seat-open-moving-cancel="">
                Cancel
              </button>
            </div>
          ) : null}
          {openTableBody(lookTableUnit.key, {
            showHub: false,
            seatChair:
              comingUnseated.length > 0 || canAddFromChair
                ? (n) => (
                    <SeatGuestPick
                      label={`Seat a guest in chair ${n}`}
                      options={comingUnseated.map((g) => ({ key: g.guest_id, label: g.name }))}
                      onPick={(k) => seatFromOpenTable(lookTableUnit.key, n, k)}
                      addTo={`chair ${n}`}
                      everyone={seatPickListed}
                      onAdded={(id) => setNewSeat({ guestId: id, unitKey: lookTableUnit.key, n })}
                      dataAttr="data-seat-open-seat"
                      className="min-h-11 shrink-0 whitespace-nowrap text-ink"
                      trigger={
                        <span className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap font-medium text-ink">
                          <Plus aria-hidden className="h-4 w-4 shrink-0" strokeWidth={2} />
                          <span className="max-[320px]:hidden">Seat a guest</span>
                          <span className="hidden max-[320px]:inline">Seat</span>
                        </span>
                      }
                    />
                  )
                : null,
            // Take off (✕) and Move (⇄) per seated guest — each takes Edit first when it is free (owner 14 Dec).
            onUnseat: (id) => void planSeatAct({ kind: 'off', guestId: id }),
            onMove: (id) => void planSeatAct({ kind: 'move', guestId: id }),
            // 🪑 A row's tap picks its chair (lit here, on the map, on the plan); with someone moving, it is where they go.
            selected: lookSeat,
            onRow: (n) => sheetRow(lookTableUnit, n),
            movingId: movingHere?.guest_id ?? null,
            // ✋ A name dragged onto another row: moved there, or the two swap — one waiting change, as ⇄ then a tap.
            onDrop: (id, n) => sheetDrop(lookTableUnit, id, n),
          })}
          {clearTablePart(lookTableUnit.lead.table_id, () => setLookTableKey(null), (id) => void planSeatAct({ kind: 'clear', tableId: id }))}
        </div>
      </Sheet>
    ) : null;
  /** 🪑 The chair picked in the open table's list, on the plan behind it (the ring drawn on that chair). */
  const lookSeatAt = lookTableSheet && lookTableUnit && lookSeat ? chairAt(lookTableUnit, lookSeat) : null;
  const onSelectViewRef = useRef(onSelectView);
  onSelectViewRef.current = onSelectView;
  const pickPlanViewRef = useRef(pickPlanView);
  pickPlanViewRef.current = pickPlanView;
  /* 👁 "Switch to 2D" from inside the view-only room (its ⓘ) — the room cannot reach `onSelectView`, so it asks. */
  useEffect(() => {
    if (!inGuests) return;
    const onAsk = (e: Event) => {
      const v = (e as CustomEvent<string>).detail;
      if (v === '2d' || v === 'list') onSelectViewRef.current(v);
    };
    window.addEventListener(SEAT_PLAN_SHOW_VIEW_EVENT, onAsk);
    return () => window.removeEventListener(SEAT_PLAN_SHOW_VIEW_EVENT, onAsk);
  }, [inGuests]);
  const registerSeats = inGuests ? lens?.registerSeats : undefined;
  useEffect(() => {
    if (!registerSeats) return;
    registerSeats({ mode: studioView, setMode: (m) => pickPlanViewRef.current(m), show3D, editing: stepEditing, confirmLeave: (go) => askLeaveRef.current(go, { view: true }) });
  }, [registerSeats, studioView, show3D, stepEditing]);
  /* 🗂 R4 · Guests › Seats' summary row — the Guests carousel's own cards (`view-summary-cards.tsx`), counted here from
     the plan this editor holds, never typed: the units (linked tables once), who is coming and seated, who is coming and
     still to seat (that count is the door to them). */
  /* 📌 THE COUNTS RIDE THE ONE TOP ROW (owner 2026-10-30, iPhone app: *"Seat ls should be pinned on top row and on map
     and 3d"* → *"Like this one"* — Guests › List's `✓ 80 ✗ 0 ? 152`). The fixed count row of four tiles (#7044) is GONE:
     its three counts are the row's own doors on EVERY Seats mode (List · 2D · 3D), drawn by the ONE count door
     (`PinCountDoor`) into the row's count seat (`lens.countsSlot`); each opens where its tile did — Seated the list,
     Unseated the list narrowed to who is left, Tables the 2D plan. ✨ Auto arrange moved into the ⋯ (`phoneMore`).
     Counted here from the plan this editor holds; guests who said no are not counted.
     🪑 Each shows its TRUE count at once (`atOnceOnLoad`, walkthrough 27 Nov item 12): the count-up's in-between frames
     ("6 · 0 · 2" on the way to "35 · 0 · 9") read as wrong numbers. A later real change still moves.
     🔒 lib/the-seat-counts-never-paint-a-number-they-are-not.test.ts */
  const seatCountsSlot =
    inGuests && lens?.countsSlot && !stepsOn
      ? createPortal(
          <>
            <PinCountDoor
              dot="seated"
              value={seatedComing}
              id="gs-seats-seated"
              word="seated"
              icon={<Armchair aria-hidden strokeWidth={2.2} />}
              onPress={() => onSelectView('list')}
              attrs={{ 'data-seat-count': 'seated' }}
              atOnceOnLoad
            />
            <PinCountDoor
              dot="unseated"
              value={unseatedComing}
              id="gs-seats-unseated"
              word="unseated"
              icon={<UserMinus aria-hidden strokeWidth={2.2} />}
              onPress={() => {
                onSelectView('list');
                openUnseated();
              }}
              attrs={{ 'data-seat-count': 'unseated' }}
              atOnceOnLoad
            />
            <PinCountDoor
              dot="tables"
              value={displayUnits.length}
              id="gs-seats-tables"
              word={displayUnits.length === 1 ? 'table' : 'tables'}
              icon={<CircleDot aria-hidden strokeWidth={2.2} />}
              onPress={() => onSelectView('2d')}
              attrs={{ 'data-seat-count': 'tables' }}
              atOnceOnLoad
            />
            {/* 🎚 The look left this line: it is the ONE switch, Room · Tables · People · 3D, under the row (owner 10 Dec 2026). */}
          </>,
          lens.countsSlot,
        )
      : null;
  const addTable = () => {
    /* ＋ NO NEW-TABLE SHEET IN GUESTS (owner 2026-11-20): the Add box opens over the thumb row — shape and seats one row
       above it — and the floor shows where the table lands. Nothing is picked meanwhile, so the box is what shows. */
    if (inGuests) {
      setHighlightId(null);
      setSelMarker(null);
      setFloorNote(null);
      setAddingTable(true);
      return;
    }
    selectPanelTab('tables');
    setShowAddTable(true);
    if (details) {
      setGuestsMode('guests');
      openDetailsEditor();
    }
  };
  /* ⇅ R4 slice 1 · GUESTS › SEATS' THUMB ROW — THE shared `ThumbRow` (owner 2026-10-29, prototype v12 `renderThumb`):
     ⇕ (the list's tables, folded or open) · Search guests (dims who it leaves out; Enter goes to the first found) · ⇅ (the
     shared Show, then the people to seat on a phone) · ＋ Add ▾ — the SAME placeables, handlers and refusals as the plan's
     own Add menu (`addMenuBody`). Drawn into the Guests screen's seat; the "Pick a guest" bar and the run's toast rise
     above it. Who-sits-together rules moved to the head's ⋯ (nothing lost). */
  const goToFound = (words: string) => {
    if (!lens) return;
    const hits = lens.find(words);
    /* 🧊 On 3D the room walks the first one found WITH a seat to it — the room's own Guide me (drawing § 6, "search a
       guest and the room flies to their seat"; `seat-room-link.ts`). */
    if (in3d) {
      const seated = guests.find((x) => hits.has(x.guest_id) && x.seated_table_id);
      if (seated) setRoomGuide((c) => ({ guestId: seated.guest_id, at: (c?.at ?? 0) + 1 }));
      return;
    }
    const list = guests.filter((x) => hits.has(x.guest_id));
    if (!list.length) return;
    // The same words again → the next one found ("1 of N" → "2 of N"); new words start at the first.
    const at = found && found.words === words ? (found.at + 1) % list.length : 0;
    setFound((c) => ({ words, at, tick: (c?.tick ?? 0) + 1 }));
    const g = list[at]!;
    if (view === 'list') {
      const unit = g.seated_table_id ? displayUnits.find((u) => u.members.some((m) => m.table_id === g.seated_table_id)) : null;
      const key = unit ? unit.key : 'unseated';
      setFaceOpen((c) => (c.has(key) ? c : new Set([...c, key])));
      requestAnimationFrame(() => document.querySelector(`[data-seat-guest="${CSS.escape(g.guest_id)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    } else if (!g.seated_table_id) {
      // 2D: a match with no seat — the last table found lets go, and the line says so (never a stale lit table).
      setHighlightId(null);
      setNotice(`${g.name} · Not seated yet`);
    } else if (g.seated_table_id) {
      // 2D: the table is picked, brought close enough to draw its chairs, AND the guest's own seat lights
      // (`foundSeatId`, the chair's `FoundSeatRing`).
      setSelMarker(null);
      setHighlightId(g.seated_table_id);
      const tid = g.seated_table_id;
      requestAnimationFrame(() => zoomToTable(tid));
    }
  };
  /** The seat lit on 2D — the found guest's, while their words are still the search. */
  const foundSeatId = roomOnly && foundGuest?.seated_table_id ? foundGuest.guest_id : null;
  /** The chair the plan DRAWS them on (`occupantsFor`) — the pill's "Seat N" and the lit chair are the same one; a
   *  guest the table cannot draw (over its chairs) gets no seat number and lights nothing. */
  const foundChair = (() => {
    const t = foundGuest?.seated_table_id ? tables.find((x) => x.table_id === foundGuest.seated_table_id) : null;
    if (!t || !foundGuest) return -1;
    return occupantsFor(t).findIndex((x) => x?.guest_id === foundGuest.guest_id);
  })();
  /** "1 of 4" in the search field — where Enter stands among the guests the words find. */
  const findCount = lens && seatQ && !in3d ? (foundList.length ? `${formatCount(foundAt + 1)} of ${formatCount(foundList.length)}` : 'No match') : null;
  /** The pill's tap: their table, risen in Seats › List (the card's own full-screen table). */
  const openFoundTable = () => {
    const g = foundGuest;
    if (!g?.seated_table_id) return;
    const unit = displayUnits.find((u) => u.members.some((m) => m.table_id === g.seated_table_id));
    if (!unit) return;
    onSelectView('list');
    // The list is drawn on the next frame; ONE key added to `faceOpen` then raises that table (`SeatList`'s doorbell).
    requestAnimationFrame(() => requestAnimationFrame(() => setFaceOpen(new Set([unit.key]))));
  };
  const foundPill =
    foundSeatId && foundGuest?.seated_table_id ? (
      <div className="pointer-events-auto flex justify-center" data-seat-found-pill={foundGuest.guest_id}>
        <ActionButton
          tone="neutral"
          icon={Armchair}
          label={`${foundGuest.name} · ${tableLabelById.get(foundGuest.seated_table_id) ?? 'Their table'}${foundChair >= 0 ? ` · Seat ${formatCount((chairNo(foundGuest.seated_table_id!, foundChair) ?? foundChair) + 1)}` : ''}`}
          name={`Open ${foundGuest.name}’s table`}
          onClick={openFoundTable}
        />
      </div>
    ) : null;
  /* 🔎 FIND FOLLOWS THE STEP (drawing PR #8920, decision 6, 9 Dec 2026): room parts first in Room, tables first in
     Tables, guests first in People — then the next nearest kind. Every name is the one the plan already draws (a
     table's shown name, a booth's printed name, a venue part's name); nothing new is read. */
  /** Every piece on the plan with the name the plan draws for it, in one order — Find's list and What is here's names. */
  const planPieces = (): Array<{ kind: FoundKind; key: string; id: string; name: string; alt?: string }> => {
    const out: Array<{ kind: FoundKind; key: string; id: string; name: string; alt?: string }> = [];
    for (const t of tables) out.push({ kind: 'table', key: `table:${t.table_id}`, id: t.table_id, name: shownNames.get(t.table_id) ?? nameOf(t) });
    const part = (key: string, n: string, alt?: string) => {
      out.push({ kind: 'part', key, id: key, name: n, alt });
    };
    for (const b of booths) part(`booth:${b.booth_id}`, b.booth_type === 'unassigned' ? 'Booth' : boothPresenceLabel(b), b.label);
    for (const sg of signs) part(`sign:${sg.sign_id}`, sg.label || 'Sign');
    const vpart = (sel: VenuePartSel) => part(`vpart:${sel.kind}:${sel.id}`, venuePartName(sel, vparts, cocktail.label));
    for (const d of vparts.doors) vpart({ kind: 'door', id: d.id });
    for (const dv of vparts.sections.dividers) vpart({ kind: 'divider', id: dv.id });
    for (const t of vparts.tunnels) vpart({ kind: 'tunnel', id: t.id });
    for (const st of vparts.standing) vpart({ kind: 'standing', id: st.id });
    for (const tr of vparts.trusses) vpart({ kind: 'truss', id: tr.id });
    part('stage:stage', 'Stage');
    if (dance.enabled) part('dance:dance', 'Dance floor');
    if (cocktail.enabled) part('cocktail:cocktail', cocktail.label);
    if (entrance.enabled) part('entrance:entrance', entrance.kind === 'tunnel' ? 'Walk-through' : 'Entrance');
    if (serviceDoor.enabled) part('service:service', 'Service door');
    if (speakers.enabled) part('speakers:speakers', 'Speakers');
    return out;
  };
  /** The plan's own name for a pick key (What is here). */
  const pieceNameByKey = (key: string): string => planPieces().find((p) => p.key === key)?.name ?? 'Piece';
  const findPieces = (words: string): Array<{ kind: FoundKind; key: string; id: string; name: string }> => {
    const hits: Array<{ kind: FoundKind; key: string; id: string; name: string }> = [];
    if (!words) return hits;
    for (const p of planPieces()) {
      if (findMatches(words, p.name) || (p.alt !== undefined && findMatches(words, p.alt))) hits.push({ kind: p.kind, key: p.key, id: p.id, name: p.name });
    }
    if (lens) {
      const g = lens.find(words);
      for (const x of guests) if (g.has(x.guest_id)) hits.push({ kind: 'guest', key: `guest:${x.guest_id}`, id: x.guest_id, name: x.name });
    }
    return rankFound(seatStep, hits);
  };
  /** Room and Tables on 2D find pieces; People (and List, 3D) keeps the guests' own Find (`goToFound`). */
  const findsPieces = roomOnly && stepsOn && seatStep !== 'people';
  const piecesFound = findsPieces && seatQ ? findPieces(seatQ) : [];
  /** Glide to what Enter found and pick it, so its menu shows (a guest: the guests' own Find). */
  const goToPiece = (words: string) => {
    const list = findPieces(words);
    if (!list.length) return setPieceFound({ words, at: 0 });
    const at = pieceFound && pieceFound.words === words ? (pieceFound.at + 1) % list.length : 0;
    setPieceFound({ words, at });
    const hit = list[at]!;
    if (hit.kind === 'guest') return goToFound(words);
    if (hit.kind === 'table') {
      setSelMarker(null);
      setHighlightId(hit.id);
      requestAnimationFrame(() => zoomToTable(hit.id));
      return;
    }
    const i = hit.key.indexOf(':');
    const kind = hit.key.slice(0, i) as MarkerKind;
    const rest = hit.key.slice(i + 1);
    setHighlightId(null);
    setSelMarker({ kind, id: kind === 'booth' || kind === 'sign' || kind === 'vpart' ? rest : null });
    requestAnimationFrame(() => centerOnPick(hit.key));
  };
  const pieceCount = findsPieces && seatQ ? (piecesFound.length ? `${formatCount((pieceFound && pieceFound.words === seatQ ? pieceFound.at : 0) + 1)} of ${formatCount(piecesFound.length)}` : 'No match') : null;
  /* 🔔 ONE toast line at a time, in the thumb row's own toast — never a strip across the floor's foot, where it covered
     the zoom (owner 2026-11-20, live: the draft's three-line notice sat on Zoom in / Zoom out). In Guests the plan's
     plain notices ride it too (`notice`), so the foot of the floor carries no strip at all. */
  const seatToast = doneSay
    ? doneSay
    : moveNote && gridShown
    ? null // the room grid's own bar says it, with its Undo
    : moveNote
    ? { text: moveNote.text, onUndo: moveNote.undo, onDismiss: () => setMoveNote(null) }
    : arrangeFailed
    ? { text: ARRANGE_FAILED_WORDS, onUndo: () => askPreview(arrangeFailed), actionLabel: 'Try again', bad: true, onDismiss: () => setArrangeFailed(null) }
    : stepNote
    ? { text: stepNote.text, onUndo: () => goStepOrView(stepNote.go), actionLabel: stepNote.button, onDismiss: () => setStepNote(null) }
    : floorNote
    ? {
        text: (() => {
          const n = floorNote.named;
          const name = n ? shownNames.get(n.tableId) : undefined;
          return n && name ? (n.beside ? `${name} added beside ${n.beside}` : `${name} added`) : floorNote.text;
        })(),
        onUndo: floorNote.undo,
        lasting: floorNote.lasting,
        onDismiss: () => setFloorNote(null),
      }
    : inGuests && notice
    ? { text: notice, onUndo: null, bad: notice === refusedNotice, onDismiss: () => setNotice(null) }
    : autoRunToast;
  /* 🗺 2D IS THE ROOM — a picked table's ONE slim bar in the thumb row: Rotate · Shape ▾ · Seats − N + · ⋯ (Name… ·
     Swap with another table… · Link… / Unlink · Delete). Every verb is the shipped one (`rotateTable` · `changeStyle` ·
     the Counter · `renameTable` · `armSwap` · the link gesture · `doUnlink` · `requestRemoveTable`); nothing new writes. */
  /* 🪑 THE SERPENTINE'S OWN ROW (2 Dec 2026 drawing, Tables step · style sheet "Shape of the serpentine"): its shape,
     Curve or S-curve (once it has two pieces, there is a bend to choose), and its chairs, one side or both. Each is a
     dropdown that opens its two choices; each choice is a real write (the pieces re-laid, or the seats re-spread). */
  const serpentineRow = (t: EventTableRow) => {
    const u = unitOfTable(t.table_id);
    if (!u || isVenue || unitKindOf(u.members) !== 'serpentine') return null;
    const rect = canvasRef.current?.getBoundingClientRect();
    const poses = rect && rect.width > 0 ? orderedUnit(u, rect).map((m) => pxPoseOf(m, rect)) : [];
    const bend = serpentineBendOf(poses);
    const sides = sidesOfUnit(u);
    // 🐍 Its pieces no longer meet end to end: said, with the one step that joins them (`mendSerpentine`).
    const apart = venueScaled && u.members.length > 1 && !serpentineIsWhole(u.members.map(metrePoseOf));
    return (
      <>
      {apart ? (
        <StatusLine tone="bad" data="seat-serpentine-apart" action={{ label: 'Join them', onClick: () => mendSerpentine(u), disabled: !canEdit }}>
          Its pieces don’t meet end to end.
        </StatusLine>
      ) : null}
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 px-1" data-seat-serpentine={u.key}>
        <span className="text-sn-sm text-ink/70">
          {formatCount(u.members.length)} {u.members.length === 1 ? 'piece' : 'pieces'} · grows every {formatCount(sides === 'both' ? 6 : 5)} seats
        </span>
        {bend ? (
          <PickMenu
            label="Shape of the serpentine"
            value={bend}
            options={[
              { key: 'curve', label: 'Curve' },
              { key: 's', label: 'S-curve' },
            ]}
            onPick={(k) => reshapeSerpentine(u, k as SerpentineBend)}
            buttonText={bend === 's' ? 'S-curve' : 'Curve'}
            dataAttr="data-seat-serpentine-bend"
            compact
            className="shrink-0 border border-ink/15"
          />
        ) : null}
        {/* 🔁 Flip: the set mirrored across its two ends — the curve bulges the other way (`flipSerpentine`). */}
        <ActionButton
          tone="neutral"
          quiet
          icon={FlipHorizontal2}
          label="Flip"
          disabled={!canEdit}
          onClick={() => flipSerpentine(u)}
          data-seat-serpentine-flip=""
          className="shrink-0 !px-2"
        />
        <PickMenu
          label="Chairs"
          value={sides}
          options={[
            { key: 'one', label: 'One side', hint: 'Five a piece, facing the room' },
            { key: 'both', label: 'Both sides', hint: 'Face to face: five outside, one inside a piece' },
          ]}
          onPick={(k) => {
            if (k !== sides) resizeUnit(u, u.capacity, { sides: k as SerpentineSides });
          }}
          buttonText={sides === 'both' ? 'Both sides' : 'One side'}
          dataAttr="data-seat-serpentine-sides"
          compact
          className="shrink-0 border border-ink/15"
        />
      </div>
      </>
    );
  };
  /* 👆 THE SMALL MENU ON WHAT YOU TAP (owner 8 Dec 2026; drawing PR #8920, approved 9 Dec 2026, DECISION_LOG
     2026-12-09 "SEAT PLAN TAP MENU — DRAWING APPROVED (#8920)"). Guests › Seats › 2D: the picked table's and the picked
     part's controls are ONE small card anchored to the piece (`SeatTapMenu`) — never a bar over the thumb row, never a
     panel over the plan. It is the Context Dock's new face (one home for the picked piece's controls): the table bar's
     and the part bar's own handlers, a row of at most three (`tapMenuFor`, by step and kind), the rest under More.
     `data-seat-table-bar` / `data-seat-part-bar` stay on the card. No dim behind it (decision 1). */
  const barTable = roomOnly && selTable ? selTable : null;
  const tapStep: SeatStep = stepsOn ? seatStep : barTable ? 'tables' : 'room';
  /** Keep the pick, change the step ("Edit in Room" / "Edit in Tables"). */
  const goStepKeep = (to: SeatStep) => {
    setStepNote(null);
    setAddingTable(false);
    setSeatStep(to);
  };
  /** Bring a piece that left the screen back to its middle (the off-screen chip's press). */
  const centerOnPick = (key: string) => {
    const floor = regionRef.current;
    const el = floor?.querySelector(`[data-pick="${CSS.escape(key)}"]`);
    if (!floor || !el) return;
    const f = floor.getBoundingClientRect();
    const a = el.getBoundingClientRect();
    applyView(zoomRef.current, {
      x: panRef.current.x + (f.left + f.width / 2 - (a.left + a.width / 2)),
      y: panRef.current.y + (f.top + f.height / 2 - (a.top + a.height / 2)),
    });
    bumpOverlay((n) => n + 1);
  };
  const tapDragging = dragId !== null && dragRef.current?.moved === true;
  /* 👆 "1 OF 2" AND WHAT IS HERE (drawing PR #8920 § 3, "Pieces that overlap"): while the pick came from a tap with more of
     this step's pieces under it, the menu says where it stands among them and lists them; a row picks that piece, as a
     tap on it would (the same `selectTable` / `selectMarker`), and the list stays the same spot's. */
  const pickByKey = (key: string) => {
    const k = splitPick(key);
    if (k.kind === 'table') return selectTable(k.id);
    return selectMarker(k.kind as MarkerKind, k.kind === 'booth' || k.kind === 'sign' || k.kind === 'vpart' ? k.id : null);
  };
  const herePlace = pickStack ? stackPlace(pickStack.keys, pickedKeyNow) : null;
  const tapHere: TapMenuHere | null =
    pickStack && herePlace
      ? {
          ...herePlace,
          rows: pickStack.keys.map((key) => ({ key, name: pieceNameByKey(key) })),
          onPick: (key) => {
            setPickStack({ keys: pickStack.keys, chosen: key });
            pickByKey(key);
          },
        }
      : null;
  /** ⌨ One key on the 2D plan: true when it was the plan's (the listener then keeps it from the page). */
  planKeysRef.current = (e: KeyboardEvent): boolean => {
    if (!roomOnly || e.metaKey || e.ctrlKey || e.altKey) return false;
    // `/` — Find: the top row's search, the step's own (decision 6).
    if (e.key === '/') {
      const box = document.querySelector<HTMLInputElement>('input[data-seats-search]');
      if (!box) return false;
      box.focus();
      return true;
    }
    // R — turn the picked table, where its menu has Turn (Tables), by the same 45° as the Turn button.
    if ((e.key === 'r' || e.key === 'R') && !e.shiftKey && highlightId && canEdit && tapMenuFor(tapStep, 'table').actions.includes('turn')) {
      const t = tables.find((x) => x.table_id === highlightId);
      if (!t) return false;
      rotateTable(t, 45);
      return true;
    }
    // Tab — the next of this step's pieces (Shift: the one before), picked and brought into view. Only while a piece is
    // picked and nothing on the page holds the focus, so Tab still walks the page's buttons everywhere else.
    if (e.key === 'Tab' && pickedKeyNow && (document.activeElement === null || document.activeElement.tagName === 'BODY')) {
      const keys = planPieces().map((p) => p.key).filter(stepLetsPick);
      if (keys.length < 2) return false;
      const at = keys.indexOf(pickedKeyNow);
      const next = keys[(at + (e.shiftKey ? keys.length - 1 : 1)) % keys.length]!;
      pickByKey(next);
      requestAnimationFrame(() => centerOnPick(next));
      return true;
    }
    return false;
  };
  const tapButtons = (kind: TapKind, act: TapPart['act'], facts: { viewOnly?: boolean; hasSupplier?: boolean }) => {
    const menu = tapMenuFor(tapStep, kind, facts);
    const buttons: TapMenuButton[] = [];
    for (const a of menu.actions) {
      const x = a === 'edit-in-room' ? { onClick: () => goStepKeep('room') } : a === 'edit-in-tables' ? { onClick: () => goStepKeep('tables') } : act[a];
      if (!x || (!x.onClick && !x.strip)) continue;
      const look = tapActionLook(a);
      buttons.push({
        key: a,
        label: x.label ?? look.label,
        icon: x.icon ?? look.icon,
        main: menu.main === a,
        // Only Take over, People and the step changes work while someone else holds the plan.
        disabled: !canEdit && a !== 'take-over' && a !== 'people' && a !== 'edit-in-room' && a !== 'edit-in-tables',
        onClick: x.onClick,
        strip: x.strip,
      });
    }
    return { buttons, more: menu.more };
  };
  /* 🫧 ONE FLOATING THING AT A TIME (owner 10 Dec 2026, *"this menu did not disappear when i had other menus opened. if
     we have a different element working on, that menu should be gone."* — said of the "Drop here?" bubble, which is gone:
     a drop lands at once, `landDrop`). Through `lib/one-open.ts`, the app's one mechanism: the dropdowns (＋, Show, ⋯) JOIN
     it; every sheet, picker and question below, the piece the person turns to and the guest or chair they start on TAKE
     OVER through it — each one opening closes what is open. A new floating thing goes in this list.
     🔒 seating/_components/one-floating-thing-at-a-time.test.ts */
  useOneOpenTakeover([
    highlightId && `table:${highlightId}`,
    selMarker && `part:${selMarker.kind}:${selMarker.id ?? ''}`,
    pickedId && `guest:${pickedId}`,
    blankAt && `chair:${blankAt.tableId}:${blankAt.seat}`,
    askMove && 'move',
    peopleSheetFor && `people:${peopleSheetFor}`,
    peopleOpen && 'people',
    styleSheetFor && `style:${styleSheetFor}`,
    nameSheetFor && `name:${nameSheetFor}`,
    boothPickId && `booth:${boothPickId}`,
    pickerOpen && 'seat-people',
    tablePickerOpen && 'table-picker',
    shapePickerOpen && 'shape',
    checkOpen && 'check',
    changesOpen && 'changes',
    askDiscard && 'discard',
    askArrange && 'arrange',
    askClear && 'clear',
    askLayoutBack && 'layout-back',
    confirmAuto && 'auto',
    confirmFill && 'fill',
    confirmSwap && 'swap',
    confirmDelete && 'delete',
    leave.open && 'leave',
  ]);
  /** The search taking the row is a take-over too: the field's focus closes the bubble and the open menus. */
  const searchTakesOver = useOneOpenAnnounce();
  const tableMenu = barTable
    ? (() => {
        const st = barTable;
        const seatNote = seatNotice && seatNotice.tableId === st.table_id ? { words: `${seatStepWords(editChairNo(seatNotice.tableId, seatNotice.seat), seatNotice.removed)} · not saved yet` } : null;
        const armed = linkFrom === st.table_id || swapFrom === st.table_id;
        const u = unitOfTable(st.table_id);
        const serp = !!u && unitKindOf(u.members) === 'serpentine';
        const styleAct: TapAct = {
          onClick: () => setStyleSheetFor(st.table_id),
          label: styleWord(st.table_type),
          icon: <ShapeGlyph shape={shapeHintFor(st.table_type)} className="h-4 w-4" />,
        };
        const { buttons, more } = tapButtons(serp ? 'serpentine' : 'table', {
          turn: { onClick: () => rotateTable(st, 45) },
          seats: { strip: dockSeatsStepper(st) },
          style: styleAct,
          flip: u ? { onClick: () => flipSerpentine(u) } : undefined,
          people: { onClick: () => setPeopleSheetFor(st.table_id) },
          'take-over': { onClick: lock.acquire, label: lock.status === 'stale_takeover_available' ? 'Take over' : 'Edit' },
        }, { viewOnly: !canEdit && tapStep !== 'people' });
        // A joined set or a serpentine is ONE table on the plan ("2 · 7 of 7"): its menu counts the whole of it, never the one piece tapped.
        const whole = countsAsUnit(u) ? u.members : [st];
        const seated = whole.reduce((n, m) => n + seatedAt(m.table_id), 0);
        const cap = unitSeats(whole);
        return (
          <SeatTapMenu
            pickKey={`table:${st.table_id}`}
            floor={regionRef.current}
            name={nameOf(st)}
            glyph={<ShapeGlyph shape={shapeHintFor(st.table_type)} className="h-3.5 w-3.5" />}
            fact={`${formatCount(seated)} of ${formatCount(cap)} seated`}
            buttons={buttons}
            hidden={tapDragging}
            unarmed={!tapArmed}
            onBringBack={() => zoomToTable(st.table_id)}
            marks={{ 'data-seat-table-bar': st.table_id }}
            here={tapHere}
            note={
              armed && notice ? (
                <StatusLine tone="info" data="seat-table-armed">
                  {notice}
                </StatusLine>
              ) : seatNote ? (
                <StatusLine tone="info" data="seat-step">
                  {seatNote.words}
                </StatusLine>
              ) : null
            }
            more={
              more && tapStep === 'people'
                ? (close) => clearTablePart(st.table_id, close)
                : more
                ? (close) => (
                    <>
                      <FormRows data="seat-table-bar-name">
                        <TypedRow
                          key={st.table_id}
                          data="seat-table-name"
                          attrs={{ 'data-seat-table-name': '' }}
                          name="Table name"
                          value={nameOf(st)}
                          maxLength={64}
                          required
                          onKeep={(label) => {
                            renameTable(st.table_id, label);
                            return { ok: true as const };
                          }}
                        />
                      </FormRows>
                      {/* 🪑 The table's kind (seat plan § 4.7 · E): the four kinds, ✓ on the table's own. */}
                      {kindPick(st, 'data-seat-table-kind')}
                      {serp ? (
                        <>
                          <ActionButton tone="neutral" icon={styleAct.icon ?? Shapes} label={styleAct.label ?? 'Style'} aria-haspopup="dialog" disabled={!canEdit} onClick={() => { close(); setStyleSheetFor(st.table_id); }} data-seat-table-style="" />
                          {serpentineRow(st)}
                        </>
                      ) : null}
                      {/* 🪑 Guests › Plan (14 Dec 2026): the table's people — the open table a view tap opens, with ＋ Seat a guest,
                          ⇄ Move, ✕ Take off and Clear this table — reached while editing too. */}
                      {inGuests ? (
                        <ActionButton
                          tone="neutral"
                          icon={tapActionLook('people').icon}
                          label={tapActionLook('people').label}
                          aria-haspopup="dialog"
                          onClick={() => {
                            close();
                            clearSelection();
                            openLookTable(st.table_id);
                          }}
                          data-seat-table-people-open=""
                        />
                      ) : null}
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <ActionButton
                          tone="neutral"
                          icon={ArrowLeftRight}
                          label={swapFrom === st.table_id ? 'Stop swapping' : 'Swap places'}
                          disabled={!canEdit}
                          onClick={() => { close(); armSwap(st); }}
                          data-seat-table-swap=""
                        />
                        {st.link_group_id ? (
                          <ActionButton tone="neutral" icon={Ungroup} label="Unlink" disabled={!canEdit} onClick={() => { close(); doUnlink(st.table_id); }} data-seat-table-unlink="" />
                        ) : (
                          <ActionButton
                            tone="neutral"
                            icon={Link2}
                            label={linkFrom === st.table_id ? 'Stop linking' : 'Join to another table'}
                            disabled={!canEdit}
                            onClick={() => {
                              close();
                              setSwapFrom(null);
                              setLinkFrom((cur) => (cur === st.table_id ? null : st.table_id));
                              if (linkFrom !== st.table_id) setNotice(`Now tap the table to join to “${nameOf(st)}”.`);
                            }}
                            data-seat-table-link=""
                          />
                        )}
                      </div>
                      <ActionButton tone="danger" icon={Trash2} label="Remove this table" disabled={!canEdit} onClick={() => { close(); requestRemoveTable(st); }} data-seat-table-delete="" />
                    </>
                  )
                : null
            }
          />
        );
      })()
    : null;
  const partMenu =
    roomOnly && tapPart && selM
      ? (() => {
          const tp = tapPart;
          const pickKey = selM.kind === 'vpart' ? `vpart:${selM.id}` : `${selM.kind}:${selM.id ?? selM.kind}`;
          const { buttons, more } = tapButtons(tp.kind, tp.act, { viewOnly: tp.viewOnly, hasSupplier: tp.hasSupplier });
          return (
            <SeatTapMenu
              pickKey={pickKey}
              floor={regionRef.current}
              name={tp.name ?? pieceName()}
              glyph={tp.glyph}
              buttons={buttons}
              more={more && tp.more ? tp.more : null}
              hidden={tapDragging}
              unarmed={!tapArmed}
              onBringBack={() => centerOnPick(pickKey)}
              marks={{ 'data-seat-part-bar': selM.kind }}
              here={tapHere}
            />
          );
        })()
      : null;
  /* 🏪 THE BOOTH'S SUPPLIER PICKER (owner 8 Dec 2026): booked suppliers, then Stations, then Offerings — in a Sheet that
     closes on a pick, on Done, or on a tap outside. Only while that booth is still the picked part. */
  const boothPickRow = boothPickId && selM?.kind === 'booth' && selM.id === boothPickId ? booths.find((b) => b.booth_id === boothPickId) ?? null : null;
  const closeBoothPick = () => setBoothPickId(null);
  const boothPicker = boothPickRow ? (
    <Sheet open onClose={closeBoothPick} labelledById="seat-booth-pick-title">
      <div className="flex min-w-0 flex-col gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3" data-seat-booth-picker="">
        <h2 id="seat-booth-pick-title" className="flex min-h-11 items-center gap-1.5 pr-10 text-sn-xl font-semibold leading-snug text-ink">
          <BoothIcon type={boothPickRow.booth_type} className="h-4 w-4 shrink-0 text-terracotta-700" />
          <span className="min-w-0 truncate">{boothPickRow.booth_type === 'unassigned' ? 'Pick type' : boothPresenceLabel(boothPickRow)}</span>
        </h2>
        <BoothPickerPanel
          booth={boothPickRow}
          booths={booths}
          bookedVendors={bookedVendors}
          eventId={eventId}
          onSetVendor={(v) => {
            setBoothVendor(boothPickRow.booth_id, v);
            closeBoothPick();
          }}
          onSetType={(t) => {
            setBoothType(boothPickRow.booth_id, t);
            closeBoothPick();
          }}
        />
        <ActionButton tone="brand" main icon={Check} label="Done" onClick={closeBoothPick} />
      </div>
    </Sheet>
  ) : null;
  /* 👥 A TABLE'S PEOPLE, OVER THE PLAN (drawing #8920, decision 2): People on a picked table in the People step lists
     who sits there — the shipped `SeatPeoplePanel` (seat a guest, a group, a tier; unseat) in the house Sheet, the room
     still behind it. "See in the list" is the way to the full table card (`openTablePeople`). */
  const peopleTable = roomOnly && peopleSheetFor ? tables.find((t) => t.table_id === peopleSheetFor) ?? null : null;
  const tablePeopleSheet = peopleTable ? (
    <Sheet open onClose={() => setPeopleSheetFor(null)} labelledById="seat-table-people-title">
      <div className="flex min-w-0 flex-col gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3" data-seat-table-people={peopleTable.table_id}>
        <h2 id="seat-table-people-title" className="flex min-h-11 items-center gap-1.5 pr-10 text-sn-xl font-semibold leading-snug text-ink">
          <span className="min-w-0 truncate">{nameOf(peopleTable)}</span>
          <span className="shrink-0 text-sn-base font-normal tabular-nums text-ink/70">
            · {formatCount(seatedAt(peopleTable.table_id))} of {formatCount(effectiveCapacity(peopleTable.capacity, peopleTable.removed_seats))} seated
          </span>
        </h2>
        <SeatPeoplePanel
          table={peopleTable}
          occ={occupantsFor(peopleTable)}
          guests={guests}
          groups={groups}
          tab={pickerTab}
          onTab={setPickerTab}
          q={pickerQ}
          onQ={setPickerQ}
          colorFor={colorFor}
          tableLabelById={tableLabelById}
          onSeatGuest={(gid) => seatGuestHere(peopleTable, gid)}
          onSeatGroup={(grpId) => seatGroupMembers(grpId, peopleTable.table_id)}
          onSeatTier={(tier) => seatTierHere(peopleTable, tier)}
          onUnseat={(gid) => unseat(gid)}
          roleSet={roleSet}
        />
        <ActionButton
          tone="neutral"
          quiet
          icon={List}
          label="See in the list"
          onClick={() => {
            const id = peopleTable.table_id;
            setPeopleSheetFor(null);
            openTablePeople(id);
          }}
          data-seat-table-people-list=""
        />
        {canEdit ? clearTablePart(peopleTable.table_id) : null}
      </div>
    </Sheet>
  ) : null;
  /* 🏪 The supplier card a 2D booth opens — the 3D walk's own, inspect-only (no walker here), "View" (they booked them). */
  const boothCardRow = roomOnly && boothCardId ? booths.find((b) => b.booth_id === boothCardId) ?? null : null;
  const boothCard = roomOnly ? (
    <BoothVendorCard booth={boothCardRow ? boothCardFromRow(boothCardRow) : null} onClose={() => setBoothCardId(null)} profileCta="view" />
  ) : null;
  /* 🟢 ONE LINE UNDER THE PLAN EXPLAINS THE RINGS (owner 2026-11-20, drawing § 5): "34 seated · 0 to seat · Full · Has
     room · Empty" — the words that replace the top row's sofa / person / target icons on 2D. It reserves its own height
     like everything else over the thumb row. The zoom is in the thumb row now, so the line runs to the right edge.
     🏪 "Supplier spots · N" ends it when the floor has any: its list is who is where, and a pick names that chip. */
  const floorSpots = supplierSpots(booths, venueScaled ? roomM : undefined);
  /* 🔢 ONE COUNT LINE (controller review of #8967, shot 03: "13 seated · 15 to seat" stood under "13 seated · 15 not seated"
     and the top row's doors said it a third time). With the three steps on, the step line and the top row carry the
     counts, so the line under the plan keeps only the rings' key and Supplier spots — and is not drawn with neither. */
  const legendCounts = !stepsOn;
  const legendSpots = floorSpots.length > 0 && (!stepsOn || seatStep === 'room');
  const seatLegend =
    roomOnly && tables.length > 0 && !addingTable && (foundPill || legendCounts || !chairsOn || legendSpots) ? (
      <OverThumbRow mark="legend">
        {/* 🔎 Find's pill ("Name · Table · Seat N", seat plan C) rides with the legend, above what is over the thumb row. */}
        {foundPill}
        {/* 📏 ONE line (Ship's review of #8735): the counts, the rings' key only while tables are rings (with their chairs
            drawn the chairs say it), and Supplier spots at its end — never a second row over the floor. */}
        {legendCounts || !chairsOn || legendSpots ? (
          <p data-seat-legend="" className="pointer-events-none flex flex-nowrap items-center gap-x-3 whitespace-nowrap px-1 text-[11px] leading-tight text-ink/70">
            {legendCounts ? (
              <span>
                <b className="font-semibold text-ink">{formatCount(seatedComing)}</b> seated · <b className="font-semibold text-ink">{formatCount(unseatedComing)}</b> to seat
              </span>
            ) : null}
            {chairsOn ? null : (
              <>
                <span className="inline-flex items-center gap-1"><i aria-hidden className="h-2.5 w-2.5 rounded-full border-2 border-success-600" />Full</span>
                <span className="inline-flex items-center gap-1"><i aria-hidden className="h-2.5 w-2.5 rounded-full border-2 border-gold" />Has room</span>
                <span className="inline-flex items-center gap-1"><i aria-hidden className="h-2.5 w-2.5 rounded-full border-2 border-ink/20" />Empty</span>
              </>
            )}
            {/* 🏪 THE ROOM'S PARTS ARE LISTED IN ROOM ONLY (owner 6 Dec 2026: *"tables are for tables only, room will be the
                other elements"*). In Tables the list of buffets, live cooking, screens… read as things to add there; the
                parts stay drawn on the floor (tables are placed around them), only their list waits for the Room step. */}
            {legendSpots ? <span className="pointer-events-auto ml-auto shrink-0"><SupplierSpotsLegend spots={floorSpots} onPick={setSpotNamed} /></span> : null}
          </p>
        ) : null}
      </OverThumbRow>
    ) : null;
  /* ✋ Over the thumb row: the picked seat's or table's bar — or, with neither picked, the people still to seat (the tray
     under the floor, `seatTray`, Guests › Seats › 2D on a phone). */
  /* While the Add box is open the people still to seat stay in sight above it (drawing § 9 frame 2). */
  /* 👆 The picked table's or part's controls are no longer here: they are the small menu ON the plan (`tableMenu`,
     `partMenu`, drawing #8920). Over the thumb row stays only what is not a pick: the seat pop, the Add box, the start. */
  // 📐 F · in view nothing is seated from the floor: the tray of people to seat steps away ("N not seated ›" says them).
  const overThumb = in3d ? null : peopleOn ? seatBar : planLook ? null : seatPop ?? (addBar ? <>{seatTray}{addBar}</> : startCard ?? seatTray);
  /* 🔝 THE TOOLS ARE AT THE TOP (owner 8 Dec 2026, ruling 1: *"maybe have the navigation on the upper part? so we still
     get to access the whole floor plan?"*). On 2D the SAME `ThumbRow` — the same controls — stands in the top block under
     the three steps (`topTools`), and nothing is pinned over the floor; the legend and Find's pill drop from the floor's
     top (`floorTop`). List and 3D keep the row at the foot. */
  const toolsOnTop = roomOnly && stepsOn && topTools !== null;
  const seatThumbRow = lens ? (
            <lens.ThumbRow
              name="guests-seats"
              /* 👥 Guests redesign pick 5 (20 Nov): Seats › List is table cards, each rising on its own — there are no
                 headers left to expand or fold, so the ⇕ left the row. */
              field={{
                placeholder: findsPieces ? findPlaceholderOf(seatStep) : 'Search guests',
                count: findsPieces ? pieceCount : findCount,
                input: {
                  defaultValue: seatQ,
                  enterKeyHint: 'search',
                  onFocus: searchTakesOver,
                  'data-seats-search': '',
                  'data-seats-search-count': (findsPieces ? pieceCount : findCount) ?? undefined,
                  onInput: (e) => {
                    const v = e.currentTarget.value.trim();
                    if (seatQTimer.current) clearTimeout(seatQTimer.current);
                    seatQTimer.current = setTimeout(() => setSeatQ(v), SEARCH_WAIT_MS);
                  },
                  onKeyDown: (e) => {
                    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                    e.preventDefault();
                    const v = e.currentTarget.value.trim();
                    setSeatQ(v);
                    if (v) {
                      if (findsPieces) goToPiece(v);
                      else goToFound(v);
                    }
                  },
                },
                /* ✕ — the words are gone: the seats are whole AT ONCE, not after the search's wait (owner 2026-10-31). */
                onClear: () => {
                  if (seatQTimer.current) clearTimeout(seatQTimer.current);
                  setSeatQ('');
                },
              }}
              /* 🔄 3D is for looking (owner 10 Dec 2026): only the search there (it guides a guest to their seat) — no ＋, no
                 filter. */
              right={in3d ? [] : [
                /* 🔍 2D: fit · − · + is a pill here, never a stack on the plan (drawing § 5; `seat-floor-zoom.tsx`). */
                ...(roomOnly ? [{ node: <SeatZoomPill onFit={fitView} onOut={() => zoomAround(0.8)} onIn={() => zoomAround(1.25)} atClosest={zoomAtClosest} atFarthest={zoomAtFarthest} /> }] : []),
                guestsFilterMenu({
                  view: 'seats',
                  filter: lens.filter,
                  onFilter: lens.setFilter,
                  hasSides: lens.hasSides,
                  label: 'Show, or open the people',
                  extras: peopleInSheet && !roomOnly ? [{ key: 'people', label: unseatedComing > 0 ? `People · ${formatCount(unseatedComing)} to seat` : 'People', group: 'Open' }] : [],
                  onExtra: (k) => {
                    if (k === 'people') setPeopleOpen(true);
                  },
                }),
                /* ＋ NEUTRAL, NOT TERRACOTTA (owner 10 Dec 2026, from his phone: *"too many similar colored buttons. hard to
                   differentiate from each other."* House rule: one terracotta fill per screen, and on the seat plan that is
                   Done). The add menu sits with the search and sliders as a white round with an ink ＋, not as the row's
                   terracotta main verb. 🔒 seating/_components/a-seat-change-writes-nothing-before-done.test.ts 10 */
                /* 📐 F · in view nothing is added: ＋ is Edit's (frame 6). */
                ...(planLook ? [] : [{
                  menu: stepAddOptions,
                  label: stepAddLabel,
                  value: null,
                  onPick: onStepAdd,
                  mark: 'data-seat-plan-add',
                  face: (
                    <span aria-hidden className="inline-flex">
                      <Plus className="h-5 w-5" strokeWidth={2} />
                    </span>
                  ),
                }]),
              ]}
              action={null}
            />
  ) : null;
  const seatThumb =
    lens && lens.slot
      ? createPortal(
          <>
            {/* The leave question covers the plan: its own words, never a toast over them (Done's line comes back after). */}
            {seatToast && !leave.open ? <SeatToast toast={seatToast} /> : null}
            {toolsOnTop ? null : seatLegend}
            {overThumb}
            {toolsOnTop || peopleOn ? null : seatThumbRow}
          </>,
          lens.slot,
        )
      : null;
  const seatThumbTop = toolsOnTop && topTools ? createPortal(seatThumbRow, topTools) : null;
  const askMoveSheet =
    inGuests && askMove ? (
      /* 🪑 Asked over the open table's sheet (a drag or ⇄ there): its Back entry stacks, so the table stays open after. */
      <Sheet open onClose={() => setAskMove(null)} labelledById="seat-move-ask-title" rise over={lookTableSheet !== null}>
        <div className="flex min-w-0 flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4" data-seat-move-ask={askMove.a.kind}>
          <h2 id="seat-move-ask-title" className="pr-10 text-[17px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">
            {askMove.a.title}
          </h2>
          <ul className="flex flex-col gap-2">
            {askMove.a.rows.map((r, i) => (
              <li key={r.guestId} className="flex items-start gap-2" data-seat-move-row={r.guestId}>
                {i > 0 ? <ArrowLeftRight aria-hidden className="mt-1 h-4 w-4 shrink-0 text-ink/70" strokeWidth={1.8} /> : <span aria-hidden className="w-4 shrink-0" />}
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-ink [overflow-wrap:anywhere]">
                    {r.name} <span className="font-normal text-ink/70">({r.where})</span>
                  </span>
                  {r.why ? <span className="block text-xs text-ink/70" data-seat-move-why="">{r.why}</span> : null}
                </span>
              </li>
            ))}
          </ul>
          {askMove.a.warnings.map((w) => (
            <p key={w} className="flex items-start gap-2 text-[13px] text-warn-800" data-seat-move-warn="">
              <AlertTriangle aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn-700" />
              <span className="[overflow-wrap:anywhere]">{w}</span>
            </p>
          ))}
          {askMove.a.sideEffects.length ? (
            <div className="flex flex-col gap-1.5">
              <SheetGroup name="Also" />
              {askMove.a.sideEffects.map((x) => (
                <button
                  key={x.key}
                  type="button"
                  aria-pressed={askMove.on[x.key] === true}
                  onClick={() => setAskMove((m) => (m ? { ...m, on: { ...m.on, [x.key]: !m.on[x.key] } } : m))}
                  data-seat-move-also={x.key}
                  className="sn-press flex min-h-11 items-center gap-3 rounded-xl border border-ink/10 px-3 py-2 text-left text-sm text-ink" // no-card-ok: a pressable choice row (a door), not a container
                >
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{x.text}</span>
                  <Badge tone={askMove.on[x.key] ? 'ok' : 'quiet'}>{askMove.on[x.key] ? 'Yes' : 'No'}</Badge>
                </button>
              ))}
            </div>
          ) : null}
          <div className="flex justify-end gap-2 pt-1">
            <ActionButton tone="neutral" icon={X} label="Cancel" onClick={() => setAskMove(null)} />
            <ActionButton tone="brand" main icon={askMove.a.kind === 'swap' ? ArrowLeftRight : Armchair} label={askMove.a.kind === 'swap' ? 'Swap' : 'Move'} onClick={doAskedMove} data-seat-move-go="" />
          </div>
        </div>
      </Sheet>
    ) : null;

  /* zoom controls — §5.9: Fit first/largest, every target ≥44px.
     🧭 Studio: the thumb-zone tools and the people peek own the foot of the map, so the zoom rides at the top of the room.
     🗺 Guests: NOT drawn — the plan is the whole screen, and its fit · − · + is a pill in the thumb row instead, so nothing
     stands on the plan (owner 2026-11-20, drawing § 5; `SeatZoomPill`, the same `fitView` · `zoomAround`).
     Fit wears corner brackets, never ⤢. */
  const zoomStack = (
    <div
      data-seat-plan-zoom=""
      className={`absolute right-3 z-20 flex flex-col overflow-hidden rounded-full border border-ink/15 bg-cream/90 shadow-sm backdrop-blur-sm ${studioSeat ? 'top-3' : 'bottom-[64px] lg:bottom-3'}`}
    >
      <button
        type="button"
        onClick={fitView}
        aria-label="Fit all tables in view"
        title="Fit"
        className="flex h-11 w-11 items-center justify-center text-ink/70 hover:bg-ink/5"
      >
        {/* Fit wears corner brackets, never ⤢ — ⤢ reads as "full screen", and the plan has none (owner 2026-10-30). */}
        <Scan className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => zoomAround(1.25)}
        disabled={zoomAtClosest}
        aria-label={zoomAtClosest ? 'Zoomed in all the way' : 'Zoom in'}
        className="flex h-11 w-11 items-center justify-center border-t border-ink/10 text-ink/70 hover:bg-ink/5 disabled:cursor-not-allowed disabled:text-ink/20 disabled:hover:bg-transparent"
      >
        <Plus className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => zoomAround(0.8)}
        disabled={zoomAtFarthest}
        aria-label={zoomAtFarthest ? 'Zoomed out all the way' : 'Zoom out'}
        className="flex h-11 w-11 items-center justify-center border-t border-ink/10 text-ink/70 hover:bg-ink/5 disabled:cursor-not-allowed disabled:text-ink/20 disabled:hover:bg-transparent"
      >
        <Minus className="h-4 w-4" />
      </button>
    </div>
  );

  const studioPeople = inGuests ? (
    <>
      {faceCardSheet}
      {askMoveSheet}
      {/* ✦ Seat plan S — the seat check's Sheet (each problem, one Fix or Review; All good; one Fix all). */}
      {checkRunData ? (
        <SeatCheckSheet
          run={checkRunData}
          open={checkOpen}
          onClose={() => setCheckOpen(false)}
          tableLabel={(id) => (id ? (tableLabelById.get(id) ?? 'Their table') : '')}
          onFix={fixProblem}
          onFixAll={fixAllProblems}
        />
      ) : null}
      {changesOpen && !askDiscard ? (
        /* 🪑 THE CHANGES SHEET (drawing PR #8958 board 3): every change not saved yet, newest first, then the layout's
           unsaved moves as one row; Discard changes (asks once) and Done. */
        <Sheet open onClose={() => setChangesOpen(false)} labelledById="seat-changes-title" rise>
          <div className="flex min-w-0 flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4" data-seat-changes-sheet="">
            <h2 id="seat-changes-title" className="pr-10 text-sn-xl font-semibold leading-snug text-ink">
              {changeCount > 0 ? `${changesWords(changeCount, formatCount)}, not saved yet` : 'Everything is saved'}
            </h2>
            <p className="text-sn-base text-ink/70">Done saves them. Guests see them only after that.</p>
            {changeCount > 0 ? (
              <ul className="flex max-h-[50vh] min-w-0 flex-col overflow-y-auto" data-seat-changes-list="">
                {[...waiting].reverse().map((c) => (
                  <li key={c.id} className="sn-row flex min-h-11 min-w-0 flex-col justify-center py-1.5" data-seat-change="">
                    <span className="truncate text-sn-base font-semibold text-ink">{c.label}</span>
                    <span className="truncate text-sn-md tabular-nums text-ink/70">{c.detail}</span>
                  </li>
                ))}
                {unsavedCount > 0 ? (
                  <li className="sn-row flex min-h-11 min-w-0 flex-col justify-center py-1.5" data-seat-change="layout">
                    <span className="truncate text-sn-base font-semibold text-ink">Tables and room</span>
                    <span className="truncate text-sn-md tabular-nums text-ink/70">
                      {formatCount(unsavedCount)} {unsavedCount === 1 ? 'move' : 'moves'} on the floor
                    </span>
                  </li>
                ) : null}
              </ul>
            ) : null}
            <div className="flex justify-end gap-2 pt-1">
              {changeCount > 0 ? <ActionButton tone="danger" icon={Trash2} label="Discard changes" onClick={() => setAskDiscard(true)} data-seat-changes-discard="" /> : null}
              <ActionButton tone="brand" main icon={Check} label="Done" waiting={saving} onClick={doneEditing} data-seat-changes-done="" />
            </div>
          </div>
        </Sheet>
      ) : null}
      {askDiscard ? (
        <Sheet open onClose={() => setAskDiscard(false)} labelledById="seat-discard-ask-title" rise>
          <div className="flex min-w-0 flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4" data-seat-discard-ask="">
            <h2 id="seat-discard-ask-title" className="pr-10 text-sn-xl font-semibold leading-snug text-ink">
              Discard {changesWords(changeCount, formatCount)}?
            </h2>
            <p className="text-sn-base text-ink/70">The plan goes back to how it was last saved. This can’t be taken back.</p>
            <div className="flex justify-end gap-2 pt-1">
              <ActionButton tone="neutral" icon={Pencil} label="Keep editing" onClick={() => setAskDiscard(false)} />
              <ActionButton tone="danger" main icon={Trash2} label="Discard" onClick={discardAll} data-seat-discard-go="" />
            </div>
          </div>
        </Sheet>
      ) : null}
      {/* ✕ THE LEAVE QUESTION (owner 10 Dec 2026): Save · Discard · Keep editing — the shared piece's words. */}
      <LeaveAskSheet leave={leave} title={`Save your ${changesWords(changeCount, formatCount)}?`} line="You’re leaving the seat plan. Changes you don’t save are lost." saving={saving} />
      {askArrange ? (
        <Sheet open onClose={() => setAskArrange(false)} labelledById="seat-arrange-ask-title" rise>
          <div className="flex min-w-0 flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4" data-seat-arrange-ask="">
            <h2 id="seat-arrange-ask-title" className="pr-10 text-[17px] font-semibold leading-snug text-ink">
              Auto arrange — who moves?
            </h2>
            <p className="text-sm text-ink/70">
              {formatCount(seatedNow)} {seatedNow === 1 ? 'guest has' : 'guests have'} a seat.
              {lockedCount > 0 ? ` ${formatCount(lockedCount)} locked ${lockedCount === 1 ? 'seat stays' : 'seats stay'} either way.` : ''} You see the plan first.
            </p>
            <div className="flex flex-col gap-2">
              <ActionButton tone="brand" main icon={Sparkles} label={`Only the unseated (${formatCount(unseatedComing)})`} onClick={() => openArrangePreview('unseated')} data-seat-arrange-scope="unseated" className="w-full" />
              <ActionButton tone="neutral" icon={RotateCcw} label="Seat everyone again" onClick={() => openArrangePreview('all')} data-seat-arrange-scope="all" className="w-full" />
            </div>
          </div>
        </Sheet>
      ) : null}
      {(() => {
        const st = styleSheetFor ? tables.find((t) => t.table_id === styleSheetFor) ?? null : null;
        if (!st) return null;
        return (
          <Sheet open onClose={() => setStyleSheetFor(null)} labelledById="seat-style-title" rise>
            <div className="flex min-w-0 flex-col gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4" data-seat-style-sheet="">
              <h2 id="seat-style-title" className="pr-10 text-sn-xl font-semibold leading-snug text-ink">
                Table style · {nameOf(st)}
              </h2>
              <ShapePicker
                value={st.table_type}
                seatedCount={seatedAt(st.table_id)}
                onApply={(tt) => {
                  changeStyle(st, tt);
                  setStyleSheetFor(null);
                }}
              />
            </div>
          </Sheet>
        );
      })()}
      {askClear ? (
        <Sheet open onClose={() => setAskClear(false)} labelledById="seat-clear-ask-title" rise>
          <div className="flex min-w-0 flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4" data-seat-clear-ask="">
            <h2 id="seat-clear-ask-title" className="pr-10 text-[17px] font-semibold leading-snug text-ink">
              Clear all seats?
            </h2>
            <p className="text-sm text-ink/70">
              {formatCount(clearLocked === 'keep' ? seatedNow - lockedCount : seatedNow)} {seatedNow === 1 ? 'guest comes' : 'guests come'} off their seat. Nothing is saved until Done.
            </p>
            {lockedCount > 0 ? (
              <div className="flex min-h-11 items-center gap-2">
                <span className="min-w-0 flex-1 text-sm text-ink">Locked seats <span className="text-xs text-ink/70">{formatCount(lockedCount)}</span></span>
                <PickMenu
                  label="Locked seats"
                  value={clearLocked}
                  options={[
                    { key: 'keep', label: 'Keep them' },
                    { key: 'clear', label: 'Clear them too' },
                  ]}
                  onPick={(k) => setClearLocked(k === 'clear' ? 'clear' : 'keep')}
                  dataAttr="data-seat-clear-locked"
                  compact
                  className="shrink-0 border border-ink/15"
                />
              </div>
            ) : null}
            <div className="flex justify-end gap-2 pt-1">
              <ActionButton tone="neutral" icon={X} label="Cancel" onClick={() => setAskClear(false)} />
              <ActionButton tone="danger" main icon={UserMinus} label="Clear seats" onClick={runClearAll} data-seat-clear-go="" />
            </div>
          </div>
        </Sheet>
      ) : null}
      {boothCard}
      {seatThumb}
      {seatThumbTop}
      {peopleInSheet ? (
        <Sheet
          open={peopleOpen}
          onClose={() => {
            setPeopleOpen(false);
            clearSelection();
          }}
          labelledById="seat-plan-people-title"
        >
          {/* 📐 THE SHEET'S OWN HEAD AND GUTTER (owner, live iPhone 2026-10-29): the heading sits on the ✕'s row (clear of it,
              `pr-14`) — the picked table's or piece's NAME when one is picked, the people's count otherwise — and the body
              keeps the house 16 px from both edges, so nothing runs flush to the glass or is clipped at the right. */}
          <div className="flex min-w-0 flex-col gap-2 px-4 pb-4" data-seat-plan-people="sheet">
            <div className="flex min-h-11 items-center pr-10 pt-3">
              <h2 id="seat-plan-people-title" className="min-w-0 text-[17px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">
                {dockInline ? pieceName() : `${formatCount(guests.length)} ${guests.length === 1 ? 'guest' : 'guests'} · ${formatCount(unseatedComing)} to seat`}
              </h2>
            </div>
            {guestsNode}
          </div>
        </Sheet>
      ) : null}
    </>
  ) : studioSeat ? (
      <PeopleSheet
        guests={guests.length}
        unseated={unseatedComing}
        open={peopleOpen}
        onOpen={() => setPeopleOpen(true)}
        onClose={() => {
          setPeopleOpen(false);
          clearSelection();
        }}
        tools={
          <StudioSeatPlanTools
            onAutoArrange={askAutoArrange}
            autoDisabled={!canEdit || tables.length === 0}
            autoBusy={isPending}
            rules={phoneRules}
            view={in3d ? '3d' : view === 'list' ? 'list' : '2d'}
            onView={onSelectView}
            show3D={process.env.NEXT_PUBLIC_SEATING_3D !== 'false'}
            toast={autoRunToast}
          />
        }
      >
        {guestsNode}
      </PeopleSheet>
    ) : null;
  const phoneFoot =
    isPhone && view === 'plan' && !in3d && !studioSeat ? (
      <PhoneSeatPlanFoot
        room={venueScaled ? `${roomName} · ${formatCount(venue.width)} × ${formatCount(venue.length)} m${pxPerMeter ? ` · chair gap ${walkwayMetres(aisleM)} m` : ''}` : roomName}
        onOpen3D={!isVenue && process.env.NEXT_PUBLIC_SEATING_3D !== 'false' ? () => onSelectView('3d') : null}
      />
    ) : null;

  return (
    <SeatingFrame fill={details !== null}>
      {/* 🪑 Details: the door guests' seats open on, above the plan. */}
      {/* 📱 A phone gets its own head (the approved frame 1) — the desk keeps the bar. */}
      {/* 🗂 R4 (owner 2026-10-29, top to bottom): the concept on top (the head — the mode ▾, Edit, ⋯), then the Guests
          summary row, then the editing space, the verbs at the foot. */}
      {studioSeat ? studioHead : isPhone ? phoneHead : doorStrip}
      {seatToolRounds}
      {seatCountsSlot}
      {stepsStrip}
      {/* ═══════════ ROW 1 — COMMAND BAR (the page's only blurred surface) ═══════════ */}
      {isPhone || inGuests ? null : (
      <CommandBar>
        {/* View axis — [2D · 3D · List] (verdict §4). Prefetch the lab on hover.
            🏛 A venue's hall has ONE view, its floor: no 3D room, and the List is guest seating (its tables are the
            Spaces sheet's own rows), so there is nothing to pick. */}
        {isVenue ? null : (
          <SeatingViewSegment
            active={in3d ? '3d' : view === 'list' ? 'list' : '2d'}
            onSelect={onSelectView}
            /* In Details, 3D is this same address re-read with the lab in it — no
               page to prefetch (a prefetch would render the whole Maker). */
            on3DHover={details ? undefined : () => router.prefetch(labUrl)}
          />
        )}

        {/* §5.5 — stats chip becomes a DOORWAY: one actionable number ("N to
            seat"). Tap flips the People pane to the unseated filter; the full
            readout is the hover/press title. (Phone: the count lives on the
            drawer peek handle instead.) */}
{isVenue ? null : (
<>
        <button
          type="button"
          className="hidden min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-ink/15 bg-cream px-4 text-sm text-ink/70 hover:border-terracotta sm:inline-flex"
          title={`${seatedCount}/${totalCapacity} seated · ${tables.length} tables · ${formatCount(unseatedCount)} unseated — tap to show who's left`}
          onClick={() => {
            selectPanelTab('people');
            setOnlyUnseated(true);
            if (details) {
              clearSelection();
              setShowAddTable(false);
              setGuestsMode('guests');
              openDetailsEditor();
            } else if (isNarrow) setDrawerSnap('half');
          }}
        >
          <span className={toSeatReserved > 0 ? 'font-semibold text-terracotta' : ''}>
            {toSeatReserved} to seat
          </span>
        </button>
</>
)}

        {/* Live peers + view-only lock pill (verdict §2). */}
        {/* §5.7 — peers collapse to an avatar stack + "+N" (still hidden <md). */}
        {peerList.length > 0 ? (
          <span
            className="hidden shrink-0 items-center md:inline-flex"
            title={peerList.map((p) => (p.table ? `${p.name} — editing ${tableLabelById.get(p.table) ?? 'a table'}` : `${p.name} is here`)).join(' · ')}
          >
            {peerList.slice(0, 3).map((p, i) => (
              <span
                key={p.id}
                className={`flex h-6 w-6 items-center justify-center rounded-full border-2 border-cream text-xs font-semibold text-cream ${i > 0 ? '-ml-1.5' : ''}`}
                style={{ backgroundColor: p.color }}
              >
                {p.name.trim().charAt(0).toUpperCase() || '·'}
              </span>
            ))}
            {peerList.length > 3 ? (
              <span className="-ml-1.5 flex h-6 items-center rounded-full border-2 border-cream bg-ink px-1.5 text-xs font-semibold text-cream">
                +{peerList.length - 3}
              </span>
            ) : null}
          </span>
        ) : null}
        {!canEdit ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-ink/70">
            <Badge tone="quiet">{lock.status === 'acquiring' ? 'Opening…' : 'Viewing only'}</Badge>
            <ActionButton tone="neutral" quiet icon={Eye} label={lock.status === 'stale_takeover_available' ? 'Take over' : 'Edit'} disabled={lock.status === 'acquiring'} onClick={lock.acquire} />
          </span>
        ) : null}

        {(() => {
          // §1.1 — a transient notice displaced by a higher dock state falls back
          // to this "N notices" expander (never lost, never fighting the dock).
          const count = collapsedNotices.length + (displacedNotice ? 1 : 0);
          if (count === 0) return null;
          return (
            <button
              type="button"
              onClick={() => setNoticesExpanded((v) => !v)}
              aria-expanded={noticesExpanded}
              className="sn-hit inline-flex shrink-0 items-center gap-1 rounded-full bg-warn-50 px-2.5 py-1 text-xs font-semibold text-warn-800 hover:bg-warn-100"
            >
              <AlertTriangle className="h-3 w-3" aria-hidden />
              {formatCount(count)} notice{count === 1 ? '' : 's'}
            </button>
          );
        })()}

        <div className="flex-1" />

        {/* Desktop: the three labeled menus (verdict §2). Below `lg` they collapse
            into the single `⋯` overflow sheet at the end of the bar (verdict §7). */}
        <div className="hidden items-center gap-2 lg:flex">
          {/* ── + Add ▾ — place objects + room size ── */}
          <BarMenu label="Add" icon={Plus} width="w-64" disabled={!canEdit}>
            {addMenuBody}
          </BarMenu>
          {/* ── Arrange ⚙▾ — policies + fill-around-locked + draft ── */}
          <BarMenu label="Arrange" icon={Wand2} width="w-72" stateBadge={arrangePolicyOff}>
            {arrangeMenuBody}
          </BarMenu>
          {/* ── Share & print ▾ — publish, PDFs, guest photos, walkthrough ── */}
{isVenue ? null : (
<>
          <BarMenu label="Share & print" icon={Printer} width="w-72" align="right" disabled={tables.length === 0}>
            {shareMenuBody}
          </BarMenu>
</>
)}
        </div>

        {/* ── Mobile `⋯` overflow sheet (verdict §7) — + Add / Arrange / Share in
            one menu; the save chip + Auto Arrange stay visible in the bar. ── */}
        <div className="lg:hidden">
          <BarMenu label="More" icon={MoreHorizontal} width="w-72" align="right" title="More seat-plan tools">
            {/* §5.10 — section headers over the 3-body concatenation. */}
            <MenuCaption>Add</MenuCaption>
            {addMenuBody}
            <MenuDivider />
            <MenuCaption>Arrange</MenuCaption>
            {arrangeMenuBody}
            {isVenue ? null : (
              <>
                <MenuDivider />
                <MenuCaption>Share</MenuCaption>
                {shareMenuBody}
              </>
            )}
          </BarMenu>
        </div>

        {/* Permanent save-status chip (verdict §2 SAVE). */}
        {changesChip}

        {/* §5.3 — the one gold: Auto Arrange split-button. Primary opens the
            one-dialog confirm; the caret holds Build-my-seating-draft + Fill-
            around-locked (moved out of Arrange). Empty floor disables the
            command-bar gold with a reason (gold transfers to the starter card). */}
{isVenue ? null : (
        <div ref={autoMenuRef} className="relative flex shrink-0">
          <button
            type="button"
            onClick={() => setConfirmAuto(true)}
            disabled={isPending || tables.length === 0 || !canEdit}
            title={
              tables.length === 0
                ? 'Add tables first'
                : !canEdit
                  ? 'View only — someone else is editing this seat plan'
                  : undefined
            }
            className="inline-flex h-11 items-center gap-1.5 rounded-l-full bg-mulberry pl-4 pr-3 text-sm font-semibold text-cream hover:bg-mulberry-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="sm:hidden">Auto</span>
            <span className="hidden sm:inline">Auto Arrange</span>
          </button>
          <button
            type="button"
            onClick={() => setAutoMenuOpen((v) => !v)}
            disabled={!canEdit}
            aria-haspopup="menu"
            aria-expanded={autoMenuOpen}
            aria-label="More auto-layout options"
            className="inline-flex h-11 items-center rounded-r-full border-l border-cream/25 bg-mulberry pl-2 pr-3 text-cream hover:bg-mulberry-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          {autoMenuOpen ? (
            <>
              <div role="menu" className="absolute right-0 top-full z-50 mt-1 w-56 overflow-hidden rounded-2xl bg-cream p-1 shadow-lg ring-1 ring-ink/10">
                <MenuRow icon={Sparkles} label="Build my seating draft" hint="Lay out the whole floor in one tap" onClick={() => { setAutoMenuOpen(false); buildDraft(); }} disabled={!canEdit || isPending || tables.length > 0} />
                {lockedCount > 0 ? (
                  <MenuRow icon={Lock} label={`Fill around ${formatCount(lockedCount)} locked`} hint="Keep locked seats; re-seat everyone else around them" onClick={() => { setAutoMenuOpen(false); setConfirmFill(true); }} disabled={isPending || !canEdit} />
                ) : null}
              </div>
            </>
          ) : null}
        </div>
)}
      </CommandBar>
      )}

      {/* ═══════════ ROW 2 — BANNER SLOT (one strip max + "N notices") ═══════════ */}
      <BannerSlot>
        {bannerWinner ? (
          <div key={bannerWinner.key}>{bannerWinner.node}</div>
        ) : null}
        {noticesExpanded ? (
          <>
            {collapsedNotices.map((n) => <div key={n.key}>{n.node}</div>)}
            {displacedNotice ? (
              <div className="flex items-center gap-2 border-b border-warn-200/70 bg-warn-50/60 px-4 py-1.5 text-xs text-ink/80">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warn-700" />
                <span className="min-w-0 flex-1">{displacedNotice}</span>
                <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-warn-700 hover:bg-warn-100">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}
          </>
        ) : null}
      </BannerSlot>

      {/* ═══════════ ROW 3 — BODY: [320px panel | canvas] ═══════════ */}
      <FrameBody single={details !== null}>
        {/* ---------------- Left panel — 3 tabs, full height (verdict §3) ---------------- */}
        {/* Desktop: the 320px grid column. Mobile (<lg): a bottom drawer renders
            the SAME `panelBody` instead — see after </FrameBody>. In Details the
            panel's lists are the Maker's own left and right parts (below). */}
        {isNarrow || details ? null : (
          <aside className="flex min-h-0 flex-col overflow-hidden bg-cream lg:h-full lg:border-r lg:border-ink/10">
            {panelBody}
          </aside>
        )}

      {/* ---------------- Canvas cell — fills all remaining height (verdict §1) ---------------- */}
      {/* ✋ `data-plan-floor`: the floor a face from the tray is dragged over (`seat-face-tray.tsx` pans it near its edges). */}
      {/* 📐 With the three steps on, the steps strip already stands under the pinned row (`mt-[var(--gs-stick-h)]`), so the
          floor starts below it: nothing pinned covers its top, and Fit, the opening and the tray's edge-pan read 0 there
          (they read the row's height twice — 104 px of a 375 phone's floor stood empty above the room). */}
      {/* ✂ `overflow-clip`, not `-hidden` (controller review of #8967, shot 03: the line on the floor's top read "eated · 15 to
          seat"): a hidden box can still be scrolled — a chair taking focus scrolled it 35 px sideways, and everything
          pinned on the floor went with it. A clipped box can't scroll; the plan pans by its own transform. */}
      <div
        ref={regionRef}
        data-plan-floor=""
        className={`relative min-h-0 flex-1 overflow-clip ${details ? '' : 'lg:flex-none'}`}
        style={stepsOn ? ({ ['--gs-stick-h' as string]: '0px' } as React.CSSProperties) : undefined}
      >
        {/* 👆 What stands ON the floor in 2D (drawing #8920): the picked piece's small menu, the mini map while part of the
            room is off screen, and — the tools being at the top — the legend and Find's pill dropping from its top. */}
        {roomOnly ? (
          <>
            {toolsOnTop && seatLegend ? (
              <div className="pointer-events-none absolute inset-x-0 top-0 z-sn-raised flex min-w-0 flex-col gap-1 px-2 pt-2" data-seat-floor-top="">
                {seatLegend}
              </div>
            ) : null}
            {tableMenu}
            {partMenu}
            <SeatMiniMap
              floor={regionRef.current}
              world={worldRef.current}
              dots={tables.map((t, i) => {
                const p = positions[t.table_id] ?? defaultGrid(i, tables.length, !venueScaled);
                return { id: t.table_id, x: p.x, y: p.y };
              })}
              aspect={venueScaled && venue.length > 0 ? venue.width / venue.length : 1.6}
              hidden={Boolean(seatToast) || boothPickRow !== null || peopleSheetFor !== null || Boolean(seatQ)}
              onGo={(fx, fy) => {
                const el = canvasRef.current;
                const rect = el ? layoutRectOf(el) : null;
                if (!rect || rect.width === 0) return;
                const z = zoomRef.current;
                applyView(z, { x: rect.width / 2 - z * fx * rect.width, y: rect.height / 2 - z * fy * rect.height });
                bumpOverlay((n) => n + 1);
              }}
            />
          </>
        ) : null}

        {/* 📐 Room size — the house sheet, as the drawing draws it (PR B2): a room or its width × length, and the walkway
            between tables. "Use this size" turns the room to scale, keeps the walkway and says so; the floor's Save
            writes the size as before. A venue's hall is sized in its own Spaces sheet. */}
        {isVenue ? null : (
          <RoomSizeSheet
            open={view === 'plan' && showRoomPanel}
            onClose={() => setShowRoomPanel(false)}
            width={venue.width}
            length={venue.length}
            walkwayM={aisleM}
            suggested={suggestedRoomSize}
            parts={
              venueScaled ? (
                <>
                  <MetreSizeField
                    label="Stage W (m)"
                    metres={(stage.w / 100) * venue.width}
                    onMetres={(m) => typeFloorSize('stage', 'w', m)}
                  />
                  <MetreSizeField
                    label="Stage L (m)"
                    metres={(stage.h / 100) * venue.length}
                    onMetres={(m) => typeFloorSize('stage', 'l', m)}
                  />
                  {dance.enabled ? (
                    <>
                      <MetreSizeField
                        label="Dance W (m)"
                        metres={(dance.w / 100) * venue.width}
                        onMetres={(m) => typeFloorSize('dance', 'w', m)}
                      />
                      <MetreSizeField
                        label="Dance L (m)"
                        metres={(dance.h / 100) * venue.length}
                        onMetres={(m) => typeFloorSize('dance', 'l', m)}
                      />
                    </>
                  ) : null}
                  {cocktail.enabled ? (
                    <>
                      <MetreSizeField
                        label="Cocktail W (m)"
                        metres={(cocktail.w / 100) * venue.width}
                        onMetres={(m) => {
                          setCocktail((c) => ({ ...c, w: Math.max(2, Math.min(100, (m / venue.width) * 100)) }));
                          setFloorDirty(true);
                        }}
                      />
                      <MetreSizeField
                        label="Cocktail L (m)"
                        metres={(cocktail.h / 100) * venue.length}
                        onMetres={(m) => {
                          setCocktail((c) => ({ ...c, h: Math.max(2, Math.min(100, (m / venue.length) * 100)) }));
                          setFloorDirty(true);
                        }}
                      />
                    </>
                  ) : null}
                  {/* 🏛 Venue part 1 (5 Dec): the hall's sections are named here ("names are in Room size"). */}
                  {!isVenue && vparts.sections.dividers.length > 0 ? (
                    <div className="col-span-2 flex flex-col gap-2" data-room-size-sections="">
                      {/* ✍ Each name is a row of the ONE Field template (TypedRow); its width in metres is its note. */}
                      <FormRows>
                        {sectionBounds(vparts.sections).map((sb, i) => (
                          <TypedRow
                            key={i}
                            name={`Section ${i + 1}`}
                            value={sb.name}
                            required
                            maxLength={24}
                            autoComplete="off"
                            readOnly={!canEdit}
                            note={`${(((sb.x1 - sb.x0) / 100) * venue.width).toFixed(1)} m wide`}
                            data={`section-name-${i + 1}`}
                            onKeep={(t) => {
                              const name = t.trim();
                              const cur = vpartsRef.current;
                              if (!name || cur.sections.names[i] === name) return;
                              commitVparts({ ...cur, sections: { ...cur.sections, names: cur.sections.names.map((n, j) => (j === i ? name : n)) } });
                            }}
                          />
                        ))}
                      </FormRows>
                    </div>
                  ) : null}
                </>
              ) : null
            }
            onUse={({ width, length, walkwayM }) => {
              setVenue({ enabled: true, width, length });
              setAisleM(walkwayM);
              setFloorDirty(true);
              setShowRoomPanel(false);
              setAutoRun({ text: `Room set to ${width} × ${length} m.` });
            }}
          />
        )}

        {/* The Context Dock (built above as `dockNode`). */}
        {dockInline ? null : dockNode}

        {view === 'plan' ? (
        <>
        <div
          ref={canvasRef}
          // 🤏 No `data-allow-zoom`: the editor runs its own pointer-event pan/pinch on `touch-none`, and WebKit's
          // gesture (the PAGE's zoom, which iOS lets past `touch-none`) is cancelled here like everywhere else —
          // let through, it took the plan's pinch over and sprang back (`lib/plan-pinch.ts`).
          onPointerDown={onCanvasPointerDown}
          onPointerMove={onCanvasPointerMove}
          onPointerUp={onCanvasPointerUp}
          onPointerCancel={onCanvasPointerUp}
          /* 🖼 Frameless in Guests (R4 slice 6, owner: "2D/3D frameless edge to edge") — the floor is the page; the Studio
             keeps its hairline. */
          /* 📐 EDGE TO EDGE IN GUESTS (owner 2026-10-29, live phone shot: "look at 2d seat, did not maximize width"). The
             canvas below stays the ROOM-ASPECT box — every percent → pixel step reads its rect, so positions stay isotropic
             and nothing about the coordinate math changes — but in Guests the FLOOR is the whole cell: the box does not
             clip (the cell does), and its floor (`::before`, the grid and the press area) reaches every edge of the cell,
             so a drag or a pinch on the side strips pans the plan like anywhere else. The Studio keeps its letterbox. */
          data-seat-floor={inGuests ? 'cell' : undefined}
          className={
            inGuests
              ? "absolute inset-0 m-auto cursor-grab touch-none before:pointer-events-auto before:absolute before:-inset-[200vmax] before:bg-ink/[0.02] before:content-[''] before:[background-image:radial-gradient(circle_at_1px_1px,rgb(var(--color-ink)/0.06)_1px,transparent_0)] before:[background-size:var(--seat-grid)_var(--seat-grid)] active:cursor-grabbing"
              : 'absolute inset-0 m-auto cursor-grab touch-none overflow-hidden border border-ink/15 bg-ink/[0.02] active:cursor-grabbing'
          }
          style={{
            ...(inGuests
              ? ({ '--seat-grid': `${gridPx}px` } as React.CSSProperties)
              : {
                  backgroundImage: 'radial-gradient(circle at 1px 1px, rgb(var(--color-ink) / 0.06) 1px, transparent 0)',
                  backgroundSize: `${gridPx}px ${gridPx}px`,
                }),
            // The canvas fills the cell (verdict §1 — no aspect-[7/5] box, no 64vh
            // cap). To-scale mode letterboxes the room ratio INSIDE the fill,
            // sized to the measured region so a portrait room doesn't distort.
            ...(scaledBox
              ? { width: `${scaledBox.w}px`, height: `${scaledBox.h}px` }
              : {}),
          }}
        >
          {/* world layer — pan/zoom applied to its transform directly via refs */}
          <div ref={worldRef} className={`absolute inset-0 ${roomPartsFaded ? ROOM_PARTS_FADED : ''}`} style={{ transformOrigin: '0 0' }}>
          {/* room outline (walls) + metric labels, when a venue size is set.
              🖼 In Guests (owner 2026-10-29, "remove it" — R4 slice 6): no rounded outline on the frameless floor; the edge
              is drawn only for a FIXED room (the couple's own saved size — then it is a wall), square, never for the
              suggested / free board. The Studio keeps its blueprint as it was. */}
          {/* 🏛 THE SAME FLOOR AS A SUPPLIER'S SPACES (owner 2026-11-20, verbatim: *"The Seat Plan here needs to have the
              same Floor Plan for Suppliers on their Spaces"*): in Guests the room is always drawn the Spaces way — an INK
              outline, SQUARE corners (`PlanMaker`'s wall), and in its top-left corner the hall's name and its size, the
              shared core's words (`planRoomWords`). The metre marks along the walls moved to ⋯ › Room size. */}
          {inGuests ? (
            <>
              <div className="pointer-events-none absolute inset-0 border-2 border-ink" data-seat-room-wall="spaces" />
              <span
                ref={roomNameRef}
                className="pointer-events-none absolute left-2 top-1.5 z-[6] flex flex-col leading-tight"
                style={roomNameAt.x || roomNameAt.y ? { transform: `translate(${roomNameAt.x}px, ${roomNameAt.y}px)` } : undefined}
                data-seat-room-name=""
              >
                <b className="text-[9px] font-semibold text-ink">{planRoomWords({ widthM: roomM.w, depthM: roomM.d }, venueHall?.name).name}</b>
                <span className="text-[8px] text-ink/70">{planRoomWords({ widthM: roomM.w, depthM: roomM.d }).size}</span>
              </span>
            </>
          ) : venueScaled ? (
            <>
              {/* Blueprint (directive 2026-07-15): hairline walls, mono dims. */}
              <div className={`pointer-events-none absolute inset-0 border border-ink/30 ${inGuests ? '' : 'rounded-lg'}`} data-seat-room-wall="" />
              <span className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 rounded bg-cream/80 px-1.5 font-mono text-[9px] font-medium tracking-tight text-ink/70">
                {venue.width} m
              </span>
              <span className="pointer-events-none absolute left-1 top-1/2 -translate-y-1/2 -rotate-90 rounded bg-cream/80 px-1.5 font-mono text-[9px] font-medium tracking-tight text-ink/70">
                {venue.length} m
              </span>
            </>
          ) : null}
          {/* 📐 THE WALL GRIPS SIT ON THE WALLS (walkthrough 27 Nov, item 12: the length grip drew a 40 × 44 grey block at the
              CANVAS edge, over the "Has room" legend, while the wall was elsewhere). They live in the world layer, so they
              ride the room through every pan and zoom, and they are scaled back by the zoom the layer publishes
              (`--seat-zoom`, `applyView`), so each stays a 44 px press at any zoom. The button itself paints nothing — the
              house touch floor (`button { min-height: 44px }`) is what had stretched the bar into a block — and a thin
              bar inside it marks the wall. Drag them to resize the ROOM; the typed Room-size inputs stay the precise way.
              🔒 lib/the-wall-grips-sit-on-the-walls.test.ts */}
          {venueScaled && !roomsLocked && partGrips ? (
            <>
              <button
                type="button"
                onPointerDown={onWallGripDown('e')}
                onPointerMove={onWallGripMove}
                onPointerUp={onWallGripUp}
                onPointerCancel={onWallGripUp}
                aria-label="Drag to change the room width"
                title="Drag to resize the room width"
                data-seat-wall-grip="e"
                className="group absolute right-0 top-1/2 z-20 flex h-11 w-11 cursor-ew-resize touch-none items-center justify-center"
                style={{ transform: 'translate(50%, -50%) scale(calc(1 / var(--seat-zoom, 1)))' }}
              >
                <span aria-hidden className="h-10 w-1.5 rounded-full border border-ink/50 bg-cream group-hover:border-terracotta group-hover:bg-terracotta" />
              </button>
              <button
                type="button"
                onPointerDown={onWallGripDown('s')}
                onPointerMove={onWallGripMove}
                onPointerUp={onWallGripUp}
                onPointerCancel={onWallGripUp}
                aria-label="Drag to change the room length"
                title="Drag to resize the room length"
                data-seat-wall-grip="s"
                className="group absolute bottom-0 left-1/2 z-20 flex h-11 w-11 cursor-ns-resize touch-none items-center justify-center"
                style={{ transform: 'translate(-50%, 50%) scale(calc(1 / var(--seat-zoom, 1)))' }}
              >
                <span aria-hidden className="h-1.5 w-10 rounded-full border border-ink/50 bg-cream group-hover:border-terracotta group-hover:bg-terracotta" />
              </button>
              <button
                type="button"
                onPointerDown={onWallGripDown('se')}
                onPointerMove={onWallGripMove}
                onPointerUp={onWallGripUp}
                onPointerCancel={onWallGripUp}
                aria-label="Drag to resize the room"
                title="Drag to resize the room"
                data-seat-wall-grip="se"
                className="group absolute bottom-0 right-0 z-20 flex h-11 w-11 cursor-nwse-resize touch-none items-center justify-center"
                style={{ transform: 'translate(50%, 50%) scale(calc(1 / var(--seat-zoom, 1)))' }}
              >
                <span aria-hidden className="flex h-5 w-5 items-center justify-center rounded-md border border-ink/50 bg-cream text-ink/70 group-hover:border-terracotta group-hover:text-terracotta-700">
                  <Maximize2 className="h-3 w-3 rotate-90" />
                </span>
              </button>
            </>
          ) : null}
          {/* alignment guide hairlines — drawn while a table drag snaps to
              another table's centre / the room centreline (guidesRef) */}
          {dragId && guidesRef.current.x !== null ? (
            <div
              aria-hidden
              className="pointer-events-none absolute bottom-0 top-0 z-[15] w-px bg-terracotta/60"
              style={{ left: `${guidesRef.current.x}%` }}
            />
          ) : null}
          {dragId && guidesRef.current.y !== null ? (
            <div
              aria-hidden
              className="pointer-events-none absolute left-0 right-0 z-[15] h-px bg-terracotta/60"
              style={{ top: `${guidesRef.current.y}%` }}
            />
          ) : null}

          {/* 📏 "Lined up with Table 1" — beside the table being moved, while a guide is drawn (drawing § 10). */}
          {dragId && linedWithRef.current && positions[dragId] && tables.some((t) => t.table_id === linedWithRef.current) ? (
            <span
              aria-hidden
              data-plan-lined-with=""
              className="pointer-events-none absolute z-[31] -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-2 py-0.5 text-[9px] font-semibold text-cream"
              style={{ left: `${positions[dragId]!.x}%`, top: `calc(${positions[dragId]!.y}% + 6%)` }}
            >
              Lined up with {shownNames.get(linedWithRef.current!) ?? ''}
            </span>
          ) : null}

          {/* live peer cursors (presence) — fade out after 5s of stillness */}
          {peerList.map((p) =>
            p.cursor && Date.now() - p.cursor.ts < 5000 ? (
              <div
                key={p.id}
                aria-hidden
                className="pointer-events-none absolute z-[35] -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${p.cursor.x}%`, top: `${p.cursor.y}%` }}
              >
                <span
                  className="block h-2.5 w-2.5 rounded-full border-2 border-cream shadow-sm"
                  style={{ backgroundColor: p.color }}
                />
                <span
                  className="absolute left-3 top-2 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[9px] font-semibold text-cream shadow-sm"
                  style={{ backgroundColor: p.color }}
                >
                  {p.name}
                </span>
              </div>
            ) : null,
          )}

          {/* dance-floor zone — a draggable, resizable no-table area. Rendered
              under the tables so it reads as floor, not furniture. */}
          {dance.enabled ? (
            <div
              className="absolute z-[5] [container-type:size]" data-room-part=""
              style={{
                left: `${dance.x}%`,
                top: `${dance.y}%`,
                width: `${dance.w}%`,
                height: `${dance.h}%`,
                transform: 'translate(-50%, -50%)',
              }}
            >
              <button
                type="button"
                onPointerDown={partPress('dance') === 'drag' ? onMarkerPointerDown('dance') : onTapDown('dance', 'dance')}
                data-pick="dance:dance"
                aria-label={`Dance floor${vparts.danceRaiseM !== null ? `, raised ${vparts.danceRaiseM} metres` : ''}${planEditWords('tap to edit, drag to move')}`}
                data-dance-shape={vparts.danceShape}
                data-dance-raised={vparts.danceRaiseM !== null ? '' : undefined}
                className={`flex h-full w-full select-none flex-col items-center justify-center ${vparts.danceShape === 'round' ? 'rounded-full' : 'rounded-lg'} ${vparts.danceRaiseM !== null ? 'border-2 bg-mulberry/[0.09] shadow-sn-frame' : 'border bg-mulberry/[0.04]'} font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-mulberry/70 ${
                  selMarker?.kind === 'dance'
                    ? 'border-mulberry ring-2 ring-mulberry/30'
                    : dragId === '__dance__'
                      ? 'border-mulberry border-dashed cursor-grabbing'
                      : 'border-mulberry/40 border-dashed cursor-grab'
                }`}
              >
                {/* The words fit the floor as drawn: a phone's small floor says "Dance", a roomy one the whole name and its height. */}
                <span className="[@container(min-width:96px)]:hidden">Dance</span>
                <span className="hidden [@container(min-width:96px)]:inline">Dance floor</span>
                {/* 📐 Its size: across for a round floor, width × length for a rectangle (a sized room only). */}
                {venueScaled ? (
                  <span className="hidden [@container(min-width:64px)]:contents">
                    <span data-part-size="dance" className="hidden font-sans text-sn-2xs font-medium normal-case tabular-nums tracking-normal [@container(min-height:36px)]:inline">
                      {boxSizeWords((dance.w / 100) * venue.width, (dance.h / 100) * venue.length, vparts.danceShape === 'round')}
                    </span>
                  </span>
                ) : null}
                {vparts.danceRaiseM !== null ? (
                  <span className="hidden font-sans text-sn-2xs normal-case tracking-normal [@container(min-width:96px)]:inline">Raised {vparts.danceRaiseM} m</span>
                ) : null}
              </button>
              {/* Resize grip renders ONLY while selected (§1.4). Ambient × deleted
                  — Remove now lives in the dock. */}
              {selMarker?.kind === 'dance' && partGrips ? (
                <button
                  type="button"
                  onPointerDown={onRectGripDown('dance')}
                  onPointerMove={onRectGripMove}
                  onPointerUp={onRectGripUp}
                  onPointerCancel={onRectGripUp}
                  aria-label="Resize dance floor"
                  title="Drag to resize the dance floor"
                  data-seat-resize-grip="dance"
                  className="absolute bottom-0 right-0 z-10 flex h-11 w-11 cursor-nwse-resize touch-none items-center justify-center"
                  style={{ transform: 'translate(50%, 50%) scale(calc(1 / var(--seat-zoom, 1)))' }}
                >
                  <span aria-hidden className="flex h-5 w-5 items-center justify-center rounded-md border-2 border-mulberry bg-cream text-mulberry shadow-sm">
                    <Maximize2 className="h-3 w-3 rotate-90" />
                  </span>
                </button>
              ) : null}
            </div>
          ) : null}

          {/* Cocktail / waiting-area room — a SECOND room on the same canvas
              (booths only; tables are blocked from it via overlapsAny). Unlike
              the dance floor it's a CONTAINER, so the body is pointer-events-
              none (booths inside stay clickable); move via the label chip,
              resize via the corner grip. */}
          {/* Doorway connector — drawn from the reception entrance to the docked
              cocktail room's near edge (arrive → register → enter). */}
          {cocktail.enabled && cocktail.linked && entrance.enabled ? (
            <svg
              aria-hidden
              className="pointer-events-none absolute inset-0 z-[3] h-full w-full overflow-visible text-terracotta" data-room-part=""
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              <line
                x1={entrance.x}
                y1={entrance.y}
                x2={Math.max(cocktail.x - cocktail.w / 2, Math.min(cocktail.x + cocktail.w / 2, entrance.x))}
                y2={Math.max(cocktail.y - cocktail.h / 2, Math.min(cocktail.y + cocktail.h / 2, entrance.y))}
                stroke="currentColor"
                strokeWidth={2}
                strokeDasharray="4 3"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                opacity={0.6}
              />
            </svg>
          ) : null}

          {cocktail.enabled ? (
            <div
              className="pointer-events-none absolute z-[4]" data-room-part=""
              style={{
                left: `${cocktail.x}%`,
                top: `${cocktail.y}%`,
                width: `${cocktail.w}%`,
                height: `${cocktail.h}%`,
                transform: 'translate(-50%, -50%)',
              }}
            >
              <div
                className={`h-full w-full rounded-xl border bg-terracotta/[0.04] ${
                  selMarker?.kind === 'cocktail'
                    ? 'border-terracotta ring-2 ring-terracotta/25'
                    : 'border-dashed border-terracotta/45'
                }`}
              />
              <button
                type="button"
                onPointerDown={!roomsLocked && partPress('cocktail') === 'drag' ? onMarkerPointerDown('cocktail') : onTapDown('cocktail', 'cocktail')}
                data-pick="cocktail:cocktail"
                aria-label={roomsLocked ? `${cocktail.label} — tap to select` : `${cocktail.label}${planEditWords('tap to edit, drag to move')}`}
                className={`pointer-events-auto absolute left-1.5 top-1.5 inline-flex select-none items-center gap-1 rounded-md border bg-cream px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-terracotta shadow-sm ${
                  dragId === '__cocktail__'
                    ? 'border-terracotta cursor-grabbing'
                    : 'border-terracotta/40 cursor-grab'
                }`}
              >
                {/* ✋ A 44 px press over the plan's zoom, the chip drawn as it was. */}
                <span aria-hidden data-press-floor="" className="absolute inset-x-0 top-1/2 -translate-y-1/2" style={{ height: `max(100%, ${PLAN_PRESS})` }} />
                <Martini className="h-3 w-3" />
                {cocktail.label}
                {venueScaled ? (
                  <span data-part-size="cocktail" className="font-sans font-medium normal-case tabular-nums tracking-normal text-ink/60">
                    · {boxSizeWords((cocktail.w / 100) * venue.width, (cocktail.h / 100) * venue.length)}
                  </span>
                ) : null}
              </button>
              {/* Ambient link toggle + × deleted — the worded
                  [With entrance | Separate] segmented + Remove live in the dock
                  now (§1.4 / §6.3). Resize grip only while selected. */}
              {selMarker?.kind === 'cocktail' && !roomsLocked && partGrips ? (
                <button
                  type="button"
                  onPointerDown={onRectGripDown('cocktail')}
                  onPointerMove={onRectGripMove}
                  onPointerUp={onRectGripUp}
                  onPointerCancel={onRectGripUp}
                  aria-label="Resize cocktail area"
                  title="Drag to resize the cocktail area"
                  data-seat-resize-grip="cocktail"
                  className="pointer-events-auto absolute bottom-0 right-0 z-10 flex h-11 w-11 cursor-nwse-resize touch-none items-center justify-center"
                  style={{ transform: 'translate(50%, 50%) scale(calc(1 / var(--seat-zoom, 1)))' }}
                >
                  <span aria-hidden className="flex h-5 w-5 items-center justify-center rounded-md border-2 border-terracotta bg-cream text-terracotta-700 shadow-sm">
                    <Maximize2 className="h-3 w-3 rotate-90" />
                  </span>
                </button>
              ) : null}
            </div>
          ) : null}

          {/* resizable stage (auto-seat anchors its rings here) — drag the body
              to move, the corner grip to resize */}
          {isVenue ? null : (
          <div
            className="absolute z-10"
            data-room-part=""
            style={{
              left: `${stage.x}%`,
              top: `${stage.y}%`,
              width: `${stage.w}%`,
              height: `${stage.h}%`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            {/* The card is drawn at the stage's own size, and its word shows only when the card can hold it: the 44 px
                press below is see-through, so on a phone the stage never grows over the dance floor in front of it. */}
            <span
              aria-hidden
              className={`pointer-events-none absolute inset-0 flex select-none flex-col items-center justify-center overflow-hidden rounded-md border bg-cream/85 font-mono text-[10px] font-semibold uppercase tracking-[0.25em] text-ink/70 shadow-sm backdrop-blur-sm [container-type:size] ${
                selMarker?.kind === 'stage'
                  ? 'border-terracotta ring-2 ring-terracotta/25'
                  : dragId === '__stage__'
                    ? 'border-terracotta'
                    : 'border-ink/25'
              }`}
            >
              <span className="hidden [@container(min-height:14px)]:inline">Stage</span>
              {/* 📐 Its size, under its word, once the card is tall enough for a second line (a sized room only). */}
              {venueScaled ? (
                <span data-part-size="stage" className="hidden font-sans text-sn-2xs font-medium normal-case tabular-nums tracking-normal text-ink/60 [@container(min-height:36px)]:inline">
                  {boxSizeWords((stage.w / 100) * venue.width, (stage.h / 100) * venue.length)}
                </span>
              ) : null}
            </span>
            <button
              type="button"
              onPointerDown={partPress('stage') === 'drag' ? onMarkerPointerDown('stage') : onTapDown('stage', 'stage')}
              data-pick="stage:stage"
              aria-label={`Stage${planEditWords('tap to select, drag to move')}`}
              className={`absolute inset-x-0 top-1/2 min-h-11 -translate-y-1/2 select-none rounded-md ${dragId === '__stage__' ? 'cursor-grabbing' : 'cursor-grab'}`}
              style={{ height: '100%', minHeight: PLAN_PRESS }}
            />
            {/* Resize grip only while selected (§1.4). Stage keeps NO remove. */}
            {selMarker?.kind === 'stage' && partGrips ? (
              <button
                type="button"
                onPointerDown={onRectGripDown('stage')}
                onPointerMove={onRectGripMove}
                onPointerUp={onRectGripUp}
                onPointerCancel={onRectGripUp}
                aria-label="Resize stage"
                title="Drag to resize the stage"
                data-seat-resize-grip="stage"
                className="absolute bottom-0 right-0 z-10 flex h-11 w-11 cursor-nwse-resize touch-none items-center justify-center"
                style={{ transform: 'translate(50%, 50%) scale(calc(1 / var(--seat-zoom, 1)))' }}
              >
                <span aria-hidden className="flex h-5 w-5 items-center justify-center rounded-md border-2 border-terracotta bg-cream text-terracotta-700 shadow-sm">
                  <Maximize2 className="h-3 w-3 rotate-90" />
                </span>
              </button>
            ) : null}
          </div>
          )}

          {/* Walk-through entrance footprint — a deeper rectangle whose back edge
              is flush to the nearest wall, extending inward by the couple's
              chosen depth. Only when kind==='tunnel'; the DoorOpen pill below
              stays the mouth label. Sits under the pill (z-0). */}
          {/* 🏛 The couple's plan draws its doors, tunnels, sections, standing tables and truss from the six-parts layer
              (5 Dec); the single Entrance / Service door / Walk-through below stay for a venue's own hall (Spaces). */}
          {!isVenue ? <VenuePartsLayer layer="floor" parts={vparts} rooms={vroomsNow()} selected={selM?.kind === 'vpart' ? vpSelOf(selM.id) : null} onPress={onVpartPress} /> : null}
          {!isVenue ? <VenuePartsLayer layer="overhead" parts={vparts} rooms={vroomsNow()} selected={selM?.kind === 'vpart' ? vpSelOf(selM.id) : null} onPress={onVpartPress} /> : null}
          {isVenue && entrance.enabled && entrance.kind === 'tunnel'
            ? (() => {
                // Nearest wall (argmin distance) — the shared engine's rule (`nearestWall`, lib/seat-plan-engine), ties
                // top · bottom · left · right exactly as this block always tested them. A supplier's door uses it too.
                const wall = nearestWall(entrance.x, entrance.y);
                // Depth as a % of the room dimension along the inward axis; a
                // free board (no metre size) uses a fixed ~12% fallback.
                const vertical = wall === 'top' || wall === 'bottom';
                const roomDim = venueScaled ? (vertical ? venue.length : venue.width) : 0;
                const depthPct = roomDim > 0 ? Math.min(60, (entrance.depthM / roomDim) * 100) : 12;
                const MOUTH = 13; // clear width of the walk-through, % of canvas
                let left: number;
                let top: number;
                let width: number;
                let height: number;
                if (wall === 'top') {
                  width = MOUTH;
                  height = depthPct;
                  left = entrance.x - MOUTH / 2;
                  top = 0;
                } else if (wall === 'bottom') {
                  width = MOUTH;
                  height = depthPct;
                  left = entrance.x - MOUTH / 2;
                  top = 100 - depthPct;
                } else if (wall === 'left') {
                  width = depthPct;
                  height = MOUTH;
                  left = 0;
                  top = entrance.y - MOUTH / 2;
                } else {
                  width = depthPct;
                  height = MOUTH;
                  left = 100 - depthPct;
                  top = entrance.y - MOUTH / 2;
                }
                return (
                  <div
                    aria-hidden
                    className="pointer-events-none absolute z-0 rounded-sm border border-terracotta/40 bg-terracotta/[0.06]"
                    style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
                  />
                );
              })()
            : null}

          {/* draggable entrance door marker */}
          {isVenue && entrance.enabled ? (
            <div
              className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${entrance.x}%`, top: `${entrance.y}%` }}
            >
              <button
                type="button"
                onPointerDown={partPress('entrance') === 'drag' ? onMarkerPointerDown('entrance') : onTapDown('entrance', 'entrance')}
                data-pick="entrance:entrance"
                aria-label={`Entrance${planEditWords('tap to edit, drag to move')}`}
                className={`flex select-none items-center gap-1.5 rounded-md border bg-cream/85 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.15em] text-ink/70 shadow-sm backdrop-blur-sm ${
                  selMarker?.kind === 'entrance'
                    ? 'border-terracotta ring-2 ring-terracotta/25'
                    : dragId === '__entrance__'
                      ? 'border-terracotta cursor-grabbing'
                      : 'border-ink/25 cursor-grab'
                }`}
              >
                <DoorOpen className="h-3.5 w-3.5 text-terracotta-700" />{' '}
                {entrance.kind === 'tunnel' ? 'Walk-through' : 'Entrance'}
              </button>
              {/* Ambient × + the Door/Walk-through toggle + depth stepper are
                  deleted — they live in the dock now (§1.4). */}
            </div>
          ) : null}

          {/* optional service entrance (load-in / caterer door) */}
          {isVenue && serviceDoor.enabled ? (
            <div
              className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${serviceDoor.x}%`, top: `${serviceDoor.y}%` }}
            >
              <button
                type="button"
                onPointerDown={partPress('service') === 'drag' ? onMarkerPointerDown('service') : onTapDown('service', 'service')}
                data-pick="service:service"
                aria-label={`Service entrance${planEditWords('tap to edit, drag to move')}`}
                className={`flex select-none items-center gap-1.5 rounded-md border bg-cream/85 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.15em] text-ink/70 shadow-sm backdrop-blur-sm ${
                  selMarker?.kind === 'service'
                    ? 'border-terracotta ring-2 ring-terracotta/25'
                    : dragId === '__service__'
                      ? 'border-terracotta cursor-grabbing'
                      : 'border-ink/25 cursor-grab'
                }`}
              >
                <Truck className="h-3.5 w-3.5 text-ink/70" /> Service
              </button>
              {/* Ambient × deleted — Remove lives in the dock now (§1.4). */}
            </div>
          ) : null}

          {/* 🔊 speakers (seat plan § 4.7 · E) — the Service door's own marker; Elders tables are kept away from it */}
          {speakers.enabled ? (
            <div
              className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${speakers.x}%`, top: `${speakers.y}%` }}
              data-seat-speakers="" data-room-part=""
            >
              <button
                type="button"
                onPointerDown={partPress('speakers') === 'drag' ? onMarkerPointerDown('speakers') : onTapDown('speakers', 'speakers')}
                data-pick="speakers:speakers"
                aria-label={`Speakers${planEditWords('tap to edit, drag to move')}`}
                title="Speakers"
                className={`flex h-11 w-11 select-none items-center justify-center rounded-md border bg-cream/85 text-ink/70 shadow-sm backdrop-blur-sm ${
                  selMarker?.kind === 'speakers'
                    ? 'border-terracotta ring-2 ring-terracotta/25'
                    : dragId === '__speakers__'
                      ? 'border-terracotta cursor-grabbing'
                      : 'border-ink/25 cursor-grab'
                }`}
              >
                {/* A small box, as drawn (the word is its name and title); the dock names it when picked. */}
                <Speaker aria-hidden className="h-4 w-4 text-ink/70" />
              </button>
            </div>
          ) : null}

          {/* 📐 THE SIZE OF EACH SIZED PART, drawn on the floor under its marker (Room step, "W/L ± ½ m"): a dashed
              footprint in metres — every booth (its stored size or the default), and a sign, the speakers or a door once
              given a size. Look only: the marker above it takes the presses. A door's strip is its width on the wall. */}
          {pxPerMeter
            ? [
                ...booths.map((b) => ({ key: `b-${b.booth_id}`, boxed: true, x: b.x_pos, y: b.y_pos, sz: partSizeOf('booth', { w: b.width_m, l: b.length_m }) })),
                ...signs.filter((sg) => sg.width_m != null).map((sg) => ({ key: `s-${sg.sign_id}`, boxed: true, x: sg.x_pos, y: sg.y_pos, sz: partSizeOf('sign', { w: sg.width_m, l: sg.length_m }) })),
                ...(speakers.enabled && floorSizes.speakers.w !== null ? [{ key: 'speakers', boxed: true, x: speakers.x, y: speakers.y, sz: partSizeOf('speakers', floorSizes.speakers) }] : []),
                ...(entrance.enabled && floorSizes.entrance.w !== null ? [{ key: 'entrance', boxed: false, x: entrance.x, y: entrance.y, sz: { w: floorSizes.entrance.w, l: 0.4 } }] : []),
                ...(serviceDoor.enabled && floorSizes.service.w !== null ? [{ key: 'service', boxed: false, x: serviceDoor.x, y: serviceDoor.y, sz: { w: floorSizes.service.w, l: 0.4 } }] : []),
              ].map((f) => (
                <div
                  key={f.key}
                  aria-hidden
                  data-seat-part-footprint={f.key} data-room-part=""
                  className="pointer-events-none absolute z-[5] -translate-x-1/2 -translate-y-1/2 rounded-sm border border-dashed border-ink/35 bg-ink/[0.04]"
                  style={{ left: `${f.x}%`, top: `${f.y}%`, width: f.sz.w * pxPerMeter, height: Math.max(2, f.sz.l * pxPerMeter) }}
                >
                  {/* 📐 A boxed part says its size just under its box, where its name chip (centred on it) never covers it. A
                      door's strip is part of the wall: its width is on its row. */}
                  {f.boxed ? (
                    <span data-part-size={f.key} className="absolute left-1/2 top-full mt-0.5 -translate-x-1/2 whitespace-nowrap rounded bg-cream/85 px-1 text-sn-3xs font-medium tabular-nums text-ink/60">
                      {boxSizeWords(f.sz.w, f.sz.l)}
                    </span>
                  ) : null}
                </div>
              ))
            : null}

          {/* vendor booths — perimeter-anchored markers; the drag handler runs
              the wall-snap rules live so they can't leave the legal band */}
          {booths.map((b, bi) => {
            /* 🏪 Guests › Seats › 2D: the booth is a numbered chip on its wall, its name on a tap (`seat-floor-spots.tsx`,
               drawing § 5). Same presses as the marker below; a computer's drag press only once the plan is editable. */
            if (roomOnly) {
              const spot = floorSpots[bi]!;
              return (
                <div key={b.booth_id} data-room-part="" className="absolute z-10 -translate-x-1/2 -translate-y-1/2" style={{ left: `${b.x_pos}%`, top: `${b.y_pos}%` }}>
                  <SpotChip
                    spot={spot}
                    named={spotNamed === b.booth_id}
                    picked={(selMarker?.kind === 'booth' && selMarker.id === b.booth_id) || dragId === `__booth_${b.booth_id}__`}
                    onPointerDown={partPress('booth', b.booth_id) === 'drag' && canEdit ? onBoothPointerDown(b.booth_id) : onTapDown('booth', b.booth_id)}
                    data-pick={`booth:${b.booth_id}`}
                  />
                </div>
              );
            }
            const unassigned = b.booth_type === 'unassigned';
            // Presence label (owner directive 2026-07-16): a booth mirrors the 3D
            // slot — a FINALIZED vendor's name when linked, "SETNAYAN" otherwise.
            // The blank pre-pick pin keeps its "Pick type" editor prompt.
            const markerLabel = unassigned ? 'Pick type' : boothPresenceLabel(b);
            const boothSelected = selMarker?.kind === 'booth' && selMarker.id === b.booth_id;
            return (
              <div
                key={b.booth_id}
                data-room-part=""
                className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${b.x_pos}%`, top: `${b.y_pos}%` }}
              >
                {venueScaled && pxPerMeter ? (
                  // Feature C — true metre footprint + inward facing arrow + upright
                  // label. The body draws BOOTH_FOOTPRINT_M (reused from the 3D lib)
                  // at px-per-metre and rotates to face the room centre (same
                  // derivation as the 3D boothFacingY). The arrow is a child of the
                  // rotated body → points INWARD for free; the label counter-rotates
                  // so text stays upright. Footprint is small, so the label chip may
                  // overflow it — kept legible, centred on the booth.
                  (() => {
                    const deg = boothFacingDeg2D(
                      { xPct: b.x_pos, yPct: b.y_pos },
                      { w: venue.width, d: venue.length },
                    );
                    const fpW = BOOTH_FOOTPRINT_M.w * pxPerMeter; // lateral (along the wall)
                    const fpH = BOOTH_FOOTPRINT_M.d * pxPerMeter; // depth (into the room)
                    return (
                      <button
                        type="button"
                        onPointerDown={partPress('booth', b.booth_id) === 'drag' ? onBoothPointerDown(b.booth_id) : onTapDown('booth', b.booth_id)}
                        data-pick={`booth:${b.booth_id}`}
                        aria-label={`${unassigned ? 'New booth — tap to pick a type' : markerLabel}${planEditWords('tap to edit, drag to move')}`}
                        style={{ width: `${fpW}px`, height: `${b.shape === 'round' ? fpW : fpH}px`, transform: `rotate(${deg}deg)` }}
                        data-booth-shape={b.shape ?? 'rect'}
                        className={`relative block select-none ${b.shape === 'round' ? 'rounded-full' : 'rounded-sm'} border shadow-sm backdrop-blur-sm ${
                          unassigned
                            ? 'border-dashed border-terracotta/60 bg-terracotta/[0.10]'
                            : 'border-ink/30 bg-terracotta/[0.06]'
                        } ${
                          boothSelected
                            ? 'border-terracotta ring-2 ring-terracotta/30'
                            : dragId === `__booth_${b.booth_id}__`
                              ? 'border-terracotta cursor-grabbing'
                              : 'cursor-grab'
                        }`}
                      >
                        <ChevronUp
                          aria-hidden
                          className="pointer-events-none absolute left-1/2 top-0 h-3 w-3 -translate-x-1/2 -translate-y-full text-terracotta-700"
                        />
                        <span
                          style={{ transform: `translate(-50%, -50%) rotate(${-deg}deg)` }}
                          className="pointer-events-none absolute left-1/2 top-1/2 flex items-center gap-1 whitespace-nowrap rounded bg-cream/90 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/70 shadow-sm"
                        >
                          <BoothIcon type={b.booth_type} className="h-3 w-3 text-terracotta-700" />
                          {markerLabel}
                        </span>
                      </button>
                    );
                  })()
                ) : (
                  <button
                    type="button"
                    onPointerDown={partPress('booth', b.booth_id) === 'drag' ? onBoothPointerDown(b.booth_id) : onTapDown('booth', b.booth_id)}
                    data-pick={`booth:${b.booth_id}`}
                    aria-label={`${unassigned ? 'New booth — tap to pick a type' : markerLabel}${planEditWords('tap to edit, drag to move')}`}
                    data-booth-shape={b.shape ?? 'rect'}
                    className={`flex select-none items-center gap-1.5 ${b.shape === 'round' ? 'rounded-full' : 'rounded-md'} border px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.15em] shadow-sm backdrop-blur-sm ${
                      unassigned
                        ? 'border-dashed border-terracotta/60 bg-terracotta/[0.06] text-terracotta-700'
                        : 'bg-cream/85 text-ink/70'
                    } ${
                      boothSelected
                        ? 'border-terracotta ring-2 ring-terracotta/30'
                        : dragId === `__booth_${b.booth_id}__`
                          ? 'border-terracotta cursor-grabbing'
                          : `${unassigned ? '' : 'border-ink/25'} cursor-grab`
                    }`}
                  >
                    <BoothIcon type={b.booth_type} className="h-3.5 w-3.5 text-terracotta-700" />
                    {markerLabel}
                  </button>
                )}
                {/* Ambient × + the on-canvas type picker are deleted — Remove +
                    the vendor/station/offerings picker live in the dock now (§1.4). */}
              </div>
            );
          })}

          {/* Wayfinding signs — rotatable arrow + label (Restrooms, Parking…) */}
          {signs.map((s) => (
            <div
              key={s.sign_id}
              data-room-part=""
              className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${s.x_pos}%`, top: `${s.y_pos}%` }}
            >
              <button
                type="button"
                onPointerDown={partPress('sign', s.sign_id) === 'drag' ? onSignPointerDown(s.sign_id) : onTapDown('sign', s.sign_id)}
                data-pick={`sign:${s.sign_id}`}
                aria-label={`${s.label} sign${planEditWords('tap to edit, drag to move')}`}
                className={`flex select-none items-center gap-1 rounded-full border bg-cream px-2 py-1 text-[10px] font-semibold text-mulberry shadow-sm ${
                  selMarker?.kind === 'sign' && selMarker.id === s.sign_id
                    ? 'border-mulberry ring-2 ring-mulberry/30'
                    : dragId === `__sign_${s.sign_id}__`
                      ? 'border-mulberry cursor-grabbing'
                      : 'border-mulberry/40 cursor-grab'
                }`}
              >
                <Navigation
                  className="h-3 w-3"
                  style={{ transform: `rotate(${s.rotation_deg}deg)` }}
                />
                {s.label}
              </button>
              {/* Ambient rotate + × and the double-click window.prompt rename are
                  deleted — inline rename, 45° rotate cluster + Remove live in the
                  dock now (§1.4 / §2). */}
            </div>
          ))}

          {tables.length === 0 ? (
            /* 🪑 THE EMPTY FLOOR (owner 2026-11-20, pick 2 · "nothing depends on pressing the floor"). In Guests the first
               step is a card in the LOWER THIRD, over the thumb row (`startCard` / the tray's foot) — the plan itself
               carries no button, so the STAGE label and the room are never under a card. Any other host has no thumb
               row to carry it: there the same two buttons sit at the FOOT of the floor, and keep their presses from
               the floor's pan (it captures every press it hears — the 20 Nov fault, #8055). */
            inGuests ? null : (
              <div className="pointer-events-none absolute inset-0 flex items-end justify-center p-6">
                <div
                  data-floor-steps=""
                  onPointerDown={(e) => e.stopPropagation()}
                  className="pointer-events-auto w-full max-w-sm"
                >
                  <FloorStartCard {...startProps} />
                </div>
              </div>
            )
          ) : null}

          {/* ＋ WHERE THE NEW TABLE WILL LAND (owner 2026-11-20, drawing § 9 frame 2: "the floor shows where it lands") —
              a dashed ring on the grid slot the Add box's shape and seats would take, while the box is open. */}
          {addingTable
            ? (() => {
                const slot = gridSlotFor(addDraft.type, addDraft.capacity);
                if (!slot) return null;
                const box = seatingBoxPct({ table_type: addDraft.type, capacity: addDraft.capacity }, roomM);
                /* 🪑 The ghost is the CHOSEN shape (walk fault 6, 5 Dec 2026): a Long banquet drew a dashed circle. Only a
                   round table is round; every other shape is its box with the house corner. */
                const ghostRound = shapeHintFor(addDraft.type) === 'round';
                return (
                  <div
                    aria-hidden
                    data-floor-add-ghost={ghostRound ? 'round' : 'box'}
                    className={`pointer-events-none absolute z-[18] flex -translate-x-1/2 -translate-y-1/2 items-center justify-center ${ghostRound ? 'rounded-full' : 'rounded-md'} border-2 border-dashed border-terracotta bg-terracotta/[0.06]`}
                    style={{ left: `${slot.x}%`, top: `${slot.y}%`, width: `${box.w}%`, height: `${box.h}%` }}
                  />
                );
              })()
            : null}

          {tables.map((t, i) => {
            const pos = positions[t.table_id] ?? defaultGrid(i, tables.length, !venueScaled);
            const shape = shapeHintFor(t.table_type);
            // Linked serpentine → even chair spacing (chairs flow continuously
            // across a junction), matching the 3D lab. Non-serpentine shapes
            // ignore the flag.
            const geo = withUnitSeats(rowGeometry(t, t.link_group_id != null), serpSeats.get(t.table_id));
            const rectish = shape === 'long_banquet' || shape === 'family_head';
            const occ = occupantsFor(t);
            const filled = occ.filter(Boolean).length;
            const halo = dominantColor(occ, colorFor);
            const highlighted =
              highlightId === t.table_id ||
              (highlightGroupId != null && t.link_group_id === highlightGroupId);
            // The whole linked unit drags as one: treat every member of the
            // dragged unit as "dragging" so none of them eases (tails) behind.
            const dragging =
              dragId === t.table_id ||
              (dragGroupId != null && t.link_group_id === dragGroupId);
            // Snap-back drop rule (owner 2026-07-17): `snappingBack` = this table
            // (or its unit) is mid-return after an invalid drop → give it the kit-
            // ease bounce (instant under reduced motion). `showInvalidRing` = it's
            // being dragged over an oracle-rejected pose → warm-red the ring so the
            // refusal is legible BEFORE release.
            const snappingBack = snapBackIds.has(t.table_id);
            const showInvalidRing = dragging && dragInvalid;
            // Linked tables render under the UNIT's name; two tables that would read alike take a part mark ("9A", "9B"),
            // and a table named in words wears its initials, never "·" (27 Nov 2026).
            // 🪑 A serpentine of many pieces is ONE table to people: one name and one count, on its first piece only.
            const serpUnit = shape === 'serpentine' && t.link_group_id ? unitOfTable(t.table_id) : null;
            const quietPiece = !!serpUnit && serpUnit.members.length > 1 && serpUnit.lead.table_id !== t.table_id;
            const num = quietPiece ? '' : planBadges.get(t.table_id) ?? '';
            const rot = rotationOf(t); // table orientation (deg)
            const removed = removedSeatSet(t.removed_seats, t.capacity);
            const effCap = effectiveCapacity(t.capacity, t.removed_seats);
            const shownFilled = serpUnit && serpUnit.members.length > 1 ? unitOcc(serpUnit).filter(Boolean).length : filled;
            const shownCap = serpUnit && serpUnit.members.length > 1 ? serpUnit.capacity : effCap;
            // Serpentine (and any future curved shape) carries a closed polygon
            // we draw as an SVG ribbon instead of a circle/rect hub. Seat-space
            // is y-down, matching SVG; rotate the points by the table orientation.
            const ribbonPath = geo.outline
              ? geo.outline
                  .map((p0) => (rot ? rotatePoint(p0, rot) : p0))
                  .map((p, k) => `${k === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                  .join(' ') + 'Z'
              : null;
            // 🪑 A serpentine of many pieces keeps its curved band zoomed out too: one curved table with one number,
            // never a stack of cards (seat plan BUILD-PLAN § 4 row 5).
            const showRibbon = ribbonPath !== null && (chairsOn || (!!serpUnit && serpUnit.members.length > 1));
            /** 🔍 Zoomed out in Guests: the table is its number and how full it is (drawing § 5) — on the drawn table, with
             *  its chairs, while a chair can be seen; a ring that fills only once it is a puck. */
            const farLook = inGuests && !detail;
            /** 🪑 The drawing's number and count, in metres (`TABLE_NUMBER_M` · `TABLE_COUNT_M`), in this table's pixels. */
            const pxPerM = 1 / M_PER_PX;
            const numFont = Math.round(TABLE_NUMBER_M * pxPerM);
            const cntFont = Math.round(TABLE_COUNT_M * pxPerM);
            const countWords = `${formatCount(shownFilled)} of ${formatCount(shownCap)}`;
            /** 🏷 Where the number and the count sit at this scale — inside the top, or just under the chairs, never on a
             *  chair (`tableLabelPlace`). Only while the drawn table shows its chairs and no names. */
            /** 🐍 A serpentine of many pieces is one curved table: its line goes under the WHOLE curve (every piece's band
             *  and chairs, turned), centred across it — in this lead piece's pixels (pieces placed in metres). */
            const curveUnder = (() => {
              if (!(farLook && chairsOn && showRibbon && !quietPiece)) return null;
              const members = serpUnit && serpUnit.members.length > 1 ? serpUnit.members : [t];
              let lo = -Infinity;
              let xMin = Infinity;
              let xMax = -Infinity;
              for (const m of members) {
                const mp = m.table_id === t.table_id ? pos : positions[m.table_id];
                if (!mp) continue;
                const mg = m.table_id === t.table_id ? geo : withUnitSeats(rowGeometry(m, true), serpSeats.get(m.table_id));
                const mr = rotationOf(m);
                const k = 1; // 📏 every table is drawn at the one scale (`M_PER_PX`), so a member's px are this table's px
                const ox = ((mp.x - pos.x) / 100) * roomM.w * pxPerM;
                const oy = ((mp.y - pos.y) / 100) * roomM.d * pxPerM;
                for (const p0 of [...(mg.outline ?? []), ...mg.seats.map((q) => ({ x: q.x, y: q.y + CHAIR_PX / 2 }))]) {
                  const q = mr ? rotatePoint(p0, mr) : p0;
                  lo = Math.max(lo, oy + q.y * k);
                  xMin = Math.min(xMin, ox + q.x * k);
                  xMax = Math.max(xMax, ox + q.x * k);
                }
              }
              return Number.isFinite(lo) ? { y: lo, x: (xMin + xMax) / 2 } : null;
            })();
            const labelAt =
              farLook && chairsOn && !quietPiece
                ? tableLabelPlace({
                    numPx: numFont,
                    cntPx: cntFont,
                    numChars: (num || '·').length,
                    cntChars: countWords.length,
                    seats: geo.seats.flatMap((s0, i) => (removed.has(i) ? [] : [rot ? rotatePoint(s0, rot) : s0])),
                    chairPx: CHAIR_PX,
                    ribbon: showRibbon,
                    boxHalfH: curveUnder ? curveUnder.y : geo.box.h / 2,
                  })
                : null;
            const labelBelow =
              labelAt?.mode === 'below' ? (
                <div
                  aria-hidden
                  data-plan-label-below=""
                  className="pointer-events-none absolute flex -translate-x-1/2 items-baseline gap-[0.4em] whitespace-nowrap leading-none"
                  style={{ top: geo.box.h / 2 + labelAt.y, left: geo.box.w / 2 + (curveUnder?.x ?? 0) }}
                >
                  <span className="font-bold text-ink" style={{ fontSize: numFont }} data-plan-table-num="">
                    {num || '·'}
                  </span>
                  <span className="text-ink/70" style={{ fontSize: cntFont }} data-plan-table-count="">
                    {countWords}
                  </span>
                </div>
              ) : null;
            // To-scale factor: render the table at its true footprint relative
            // to the room. GUN B (Sync verdict 2026-07-16): metric on BOTH boards
            // — the free board now scales against the 20×30 box exactly like a
            // sized room, so 2D matches what 3D always showed. (1 only at the
            // canvasW === 0 first paint.)
            const tableScale = metricPpm
              ? (rowFootprintM(t) * metricPpm) /
                (chairsOn ? geo.box.w : geo.hub.w + 12)
              : 1;

            return (
              <div
                key={t.table_id}
                /* ✋ A face dragged from the tray lands here (`seat-face-tray.tsx` reads `data-plan-table`, and rings the table
                   it is over by setting `data-plan-drop-over` straight on the DOM). */
                data-plan-table={t.table_id}
                data-plan-table-saving={isPendingTable(t.table_id) ? '' : undefined}
                // Bounce when this table becomes the selected one (tap → popup).
                // `.sn-bounce` animates the standalone `scale` property, which
                // composes with the inline translate/scale transform below.
                className={`absolute rounded-full ${isPendingTable(t.table_id) ? 'pointer-events-none opacity-70 ' : ''}data-[plan-drop-over]:outline data-[plan-drop-over]:outline-[3px] data-[plan-drop-over]:outline-offset-2 data-[plan-drop-over]:outline-terracotta${highlighted ? ' sn-bounce' : ''}`}
                style={{
                  left: `${pos.x}%`,
                  top: `${pos.y}%`,
                  width: chairsOn ? geo.box.w : geo.hub.w + 12,
                  height: chairsOn ? geo.box.h : geo.hub.h + 12,
                  transform: `translate(-50%, -50%) scale(${tableScale})`,
                  transition: dragging
                    ? 'none'
                    : snappingBack
                      ? reducedMotion
                        ? 'none'
                        : 'left 280ms cubic-bezier(0.2,0.7,0.2,1), top 280ms cubic-bezier(0.2,0.7,0.2,1)'
                      : 'left 140ms ease, top 140ms ease',
                  zIndex: dragging ? 30 : 20,
                  ...(tableFaded ? { opacity: STEP_FADE } : null),
                }}
                data-plan-table-faded={tableFaded ? '' : undefined}
              >
                {/* warm-red invalid-drop ring — while this table (or its unit) is
                    dragged over an oracle-rejected pose, so the "no room here"
                    refusal is legible before release (owner 2026-07-17). */}
                {showInvalidRing ? (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
                    style={{
                      width: geo.hub.w + 20,
                      height: geo.hub.h + 20,
                      borderColor: '#d9534f',
                      boxShadow: '0 0 0 3px rgba(217,83,79,0.18)',
                    }}
                  />
                ) : null}
                {/* 🪑 THE DASHED RING (drawing PR #8958 board 1): a change waiting for Done touches this table's people or
                    chairs. It goes when Done saves it, or Discard changes drops it. */}
                {waitingTables.has(t.table_id) ? (
                  <span
                    aria-hidden
                    data-seat-waiting={t.table_id}
                    className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-terracotta"
                    style={{ width: geo.hub.w + 26, height: geo.hub.h + 26 }}
                  />
                ) : null}
                {/* group-tint halo */}
                {halo ? (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full blur-md"
                    style={{
                      width: geo.hub.w + 56,
                      height: geo.hub.h + 56,
                      backgroundColor: halo,
                      opacity: 0.18,
                    }}
                  />
                ) : null}

                {/* presence ring — someone else has this table selected */}
                {(() => {
                  const peer = peerOnTable(t.table_id);
                  if (!peer) return null;
                  return (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed"
                      style={{
                        width: geo.hub.w + 18,
                        height: geo.hub.h + 18,
                        borderColor: peer.color,
                      }}
                    >
                      <span
                        className="absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-full px-1.5 py-0.5 text-[9px] font-semibold text-cream"
                        style={{ backgroundColor: peer.color }}
                      >
                        {peer.name}
                      </span>
                    </span>
                  );
                })()}

                {/* 🪑 The chair picked in the open table's list (owner, 15 Dec 2026: "it will show which seat is that"): a
                    ring on that chair and its number on the whole table — over the chairs, taking no press. */}
                {lookSeatAt && lookSeatAt.table.table_id === t.table_id && geo.seats[lookSeatAt.seat]
                  ? (() => {
                      const s0 = geo.seats[lookSeatAt.seat]!;
                      const s = rot ? rotatePoint(s0, rot) : s0;
                      return (
                        <span
                          aria-hidden
                          data-plan-seat-picked={lookSeat ?? undefined}
                          className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 rounded-full bg-terracotta/15 ring-[2.5px] ring-terracotta"
                          style={{ left: geo.box.w / 2 + s.x, top: geo.box.h / 2 + s.y, width: CHAIR_PX * 1.7, height: CHAIR_PX * 1.7 }}
                        >
                          <span className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-terracotta-700 px-0.5 text-sn-2xs font-bold tabular-nums leading-none text-cream">
                            {lookSeat}
                          </span>
                        </span>
                      );
                    })()
                  : null}
                {/* serpentine ribbon body (curved table) — drawn behind the
                    chairs, and itself the drag handle */}
                {showRibbon ? (
                  <svg
                    className="absolute inset-0 h-full w-full overflow-visible"
                    viewBox={`${-geo.box.w / 2} ${-geo.box.h / 2} ${geo.box.w} ${geo.box.h}`}
                    onPointerDown={tablePress(t) === 'drag' ? onHubPointerDown(t) : onTapDown('table', t.table_id)}
                    data-pick={`table:${t.table_id}`}
                    /* 🐍 Named like a round table's top ("Open Table 2, 5 of 5 seated"): the whole curve's name and count. */
                    role="button"
                    aria-label={(() => {
                      const nm = nameOf(serpUnit?.lead ?? t);
                      return planLook ? `Open ${nm}, ${formatCount(shownFilled)} of ${formatCount(shownCap)} seated` : `${nm} — drag to move`;
                    })()}
                    style={{ cursor: pickedId || pickedGroupId ? 'pointer' : dragging ? 'grabbing' : 'grab' }}
                  >
                    <path
                      d={ribbonPath!}
                      className={`fill-cream ${highlighted ? 'stroke-terracotta' : 'stroke-ink/30'}`}
                      strokeWidth={1.25}
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                ) : null}

                {/* 🪑 chairs while they can be seen — ONE picture per table until the names print (no press, no name:
                    a pan or a pinch moves one transform, and 40 tables are 40 small SVGs, not 400 buttons) — then every
                    chair is its own press with its guest. Pucks only once a chair would be a speck (`CHAIRS_AT`). */}
                {chairsOn && !detail ? (
                  <svg
                    aria-hidden
                    data-plan-chairs={t.table_id}
                    className="pointer-events-none absolute inset-0 h-full w-full overflow-visible text-ink/50"
                    viewBox={`0 0 ${geo.box.w} ${geo.box.h}`}
                  >
                    {geo.seats.map((s0, i) => {
                      if (removed.has(i)) return null;
                      const s = rot ? rotatePoint(s0, rot) : s0;
                      const occupant = occ[i] ?? null;
                      return (
                        /* 🪑 `data-plan-chair-at`: the chair a tap lands on (`chairUnder`) — still one picture, no press of its own. */
                        <g key={i} data-plan-chair-at={i}>
                          <ChairGlyph
                            x={geo.box.w / 2 + s.x}
                            y={geo.box.h / 2 + s.y}
                            scale={CHAIR_PX / CHAIR_BOX_M}
                            backDeg={chairBackDeg(geo, s0) + rot}
                            taken={occupant ? colorFor(occupant) : null}
                          />
                        </g>
                      );
                    })}
                  </svg>
                ) : null}
                {detail
                  ? geo.seats.map((s0, i) => {
                  const s = rot ? rotatePoint(s0, rot) : s0;
                  const occupant = occ[i] ?? null;
                  const cx = geo.box.w / 2 + s.x;
                  const cy = geo.box.h / 2 + s.y;
                  // §3 — chair ×/+ chips render ONLY in edit-chairs mode. The hit
                  // area is padded to ≥44px on-screen (independent of the chair's
                  // rendered size at DETAIL_AT zoom), matching the 3D lab grammar.
                  const editHit = Math.min(
                    96,
                    Math.max(CHAIR_PX, Math.round(44 / Math.max(0.5, zoomRef.current * tableScale))),
                  );
                  // A removed chair: nothing outside edit-chairs; a restore "+"
                  // ghost inside it so the couple can bring the chair back.
                  if (removed.has(i)) {
                    if (!(highlighted && editChairs)) return null;
                    return (
                      <button
                        key={i}
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          toggleSeat(t.table_id, i, false);
                        }}
                        aria-label={`Restore seat ${formatCount(editChairNo(t.table_id, i) + 1)}`}
                        title="Restore this chair"
                        className="absolute z-20 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-dashed border-ink/30 bg-cream/70 text-ink/70 transition hover:border-success-500 hover:text-success-600"
                        style={{ left: cx, top: cy, width: editHit, height: editHit }}
                      >
                        <Plus style={{ width: CHAIR_PX / 2, height: CHAIR_PX / 2 }} />
                      </button>
                    );
                  }
                  return (
                    <div
                      key={i}
                      /* ✋ The chair a dragged face would land on lights up (`data-plan-drop-chair`, set by the tray). */
                      data-plan-chair={i}
                      data-plan-chair-at={i}
                      data-plan-chair-taken={occupant ? '' : undefined}
                      className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity data-[plan-drop-chair]:z-30 data-[plan-drop-chair]:bg-terracotta/20 data-[plan-drop-chair]:outline data-[plan-drop-chair]:outline-[2.5px] data-[plan-drop-chair]:outline-terracotta"
                      style={{ left: cx, top: cy, width: CHAIR_PX, height: CHAIR_PX, opacity: occupant && seatDim(occupant.guest_id) ? 0.22 : undefined }}
                      data-seat-dim={occupant && seatDim(occupant.guest_id) ? '' : undefined}
                    >
                      {occupant ? (
                        <button
                          type="button"
                          onPointerDown={(e) => {
                            /* 🪑 Guests › Plan: the press goes on to the floor (it may be a pan); lifted where it went down it is
                               this chair's tap (`chairUnder` → `tapChair`: the guest's card, or Swap's answer). */
                            if (roomOnly) return;
                            e.stopPropagation();
                            if (pickedGroupId) seatGroupAt(t.table_id);
                            /* 🗂 R4: in Guests › Seats a face opens their card (or, with someone picked, they trade). */ else if (inGuests) tapFace(occupant.guest_id);
                            else if (pickedId) place(t.table_id, i);
                            else setPickedId(occupant.guest_id);
                          }}
                          title={occupant.name}
                          // Bounce this chair when its guest becomes the picked one.
                          className={`relative block h-full w-full${
                            pickedId === occupant.guest_id ? ' sn-bounce' : ''
                          }`}
                        >
                          {/* Blueprint seat slot (directive 2026-07-15) — a seat
                              footprint tinted in the guest's colour, NOT a chair
                              illustration. Identity + selection clarity stay on
                              the SeatBadge above it.
                              ⭕ ROUND, like the chair it stands for (owner, live 2026-10-29: *"the different seats have
                              color issues making each seat square"* — the July footprint was a `rounded-sm` square, and
                              once the floor went frameless every tinted square read as a coloured tile). The approved
                              Guests prototype draws every seat as a circle in the guest's colour; a blank one, dashed.
                              🔒 lib/seats-in-guests-are-frameless.test.ts. */}
                          {/* 🪑 2 Dec 2026 drawing: the chair itself — its seat, and its back away from the table — filled
                              in the guest's colour (supersedes the 29 Oct round slot). 🔒 seats-in-guests-are-frameless. */}
                          <span aria-hidden data-seat-chair="taken" className="absolute inset-0 opacity-60">
                            <ChairMark backDeg={chairBackDeg(geo, s0) + rot} taken={colorFor(occupant)} />
                          </span>
                          {/* the guest sitting on it */}
                          <SeatBadge guest={occupant} color={colorFor(occupant)} />
                          {/* 🔎 Find lit this seat (seat plan C): two pulses, then it stays lit. */}
                          {foundSeatId === occupant.guest_id ? <FoundSeatRing still={reducedMotion || (found?.tick ?? 0) <= pulsedTick.current} onPulse={() => (pulsedTick.current = found?.tick ?? 0)} /> : null}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onPointerDown={(e) => {
                            // 🪑 Guests › Plan: read as a tap when it lifts (`tapChair`: Pick a guest, or where the picked guest goes).
                            if (roomOnly) return;
                            e.stopPropagation();
                            if (pickedGroupId) seatGroupAt(t.table_id);
                            /* 🗂 R4: in Guests › Seats a blank seats the picked guest — or asks who sits there. */ else if (inGuests) tapBlank(t.table_id, i);
                            else if (pickedId) place(t.table_id, i);
                          }}
                          aria-label={`Empty seat ${formatCount(editChairNo(t.table_id, i) + 1)}`}
                          className={`flex h-full w-full items-center justify-center transition ${
                            pickedId || pickedGroupId
                              ? 'text-terracotta hover:text-terracotta-600'
                              : 'text-ink/35 hover:text-ink/55'
                          }`}
                        >
                          {/* Blueprint empty-seat slot — a footprint outline, not
                              a chair. `border-current` inherits the pick/idle
                              colour so the affordance stays obvious. */}
                          <span data-seat-chair="blank" aria-hidden className="relative block h-full w-full">
                            <ChairMark backDeg={chairBackDeg(geo, s0) + rot} />
                          </span>
                        </button>
                      )}
                      {/* §3 — delete this chair. ONLY in edit-chairs mode now (no
                          longer a default-state scatter). Padded ≥44px hit area,
                          centered over the empty seat. */}
                      {!occupant && highlighted && editChairs && !pickedId && !pickedGroupId ? (
                        <button
                          type="button"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            toggleSeat(t.table_id, i, true);
                          }}
                          aria-label={`Delete seat ${formatCount(editChairNo(t.table_id, i) + 1)}`}
                          title="Delete this chair"
                          className="absolute left-1/2 top-1/2 z-20 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-ink/15 bg-cream/80 text-ink/70 shadow-sm transition hover:border-danger-400 hover:text-danger-600"
                          style={{ width: editHit, height: editHit }}
                        >
                          <X style={{ width: CHAIR_PX / 2.5, height: CHAIR_PX / 2.5 }} />
                        </button>
                      ) : null}
                      {occupant
                        ? (() => {
                            const lbl = seatLabel(s.x, s.y, rectish);
                            return (
                              <span
                                className={`pointer-events-none absolute z-10 line-clamp-2 break-words text-[9px] font-medium leading-[1.05] text-ink/85 ${lbl.className}`}
                                style={lbl.style}
                              >
                                {occupant.name}
                              </span>
                            );
                          })()
                        : null}
                    </div>
                  );
                    })
                  : null}

                {/* hub (drag handle + place-at-next-free target) — for the
                    serpentine ribbon the SVG above is the body + drag handle, so
                    we show only a centred number/count badge here instead. */}
                {labelBelow}
                {showRibbon ? (
                  quietPiece || labelBelow ? null : (
                  <div className="pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center" data-serpentine-count={serpUnit ? '' : undefined}>
                    <KindMark kind={kindOf(t)} />
                    {farLook ? (
                      <>
                        <span className="font-bold leading-none text-ink" style={{ fontSize: chairsOn ? numFont : Math.round(geo.hub.h * 0.4) }} data-plan-table-num="">
                          {num || '·'}
                        </span>
                        <span className="mt-[3%] whitespace-nowrap leading-none text-ink/70" style={{ fontSize: chairsOn ? cntFont : Math.max(8, Math.round(geo.hub.h * 0.15)) }} data-plan-table-count="">
                          {formatCount(shownFilled)} of {formatCount(shownCap)}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="font-mono text-sm font-semibold text-ink">{num || '·'}</span>
                        <span className="font-mono text-[8px] font-medium uppercase tracking-wide text-ink/70">
                          {formatCount(shownFilled)}/{formatCount(shownCap)}
                        </span>
                      </>
                    )}
                  </div>
                  )
                ) : (
                  <button
                    type="button"
                    onPointerDown={tablePress(t) === 'drag' ? onHubPointerDown(t) : onTapDown('table', t.table_id)}
                    data-pick={`table:${t.table_id}`}
                    aria-label={planLook ? `Open ${nameOf(t)}, ${formatCount(shownFilled)} of ${formatCount(shownCap)} seated` : `${nameOf(t)} — drag to move`}
                    // Blueprint: hairline footprint (directive) — border-2 → border.
                    className={`absolute left-1/2 top-1/2 flex select-none flex-col items-center justify-center border bg-cream text-center shadow-sm transition ${
                      rot ? '' : '-translate-x-1/2 -translate-y-1/2'
                    } ${highlighted ? 'border-terracotta' : 'border-ink/30'} ${kindOf(t) === 'spare' ? 'border-dashed' : ''} ${
                      pickedId ? 'cursor-pointer' : dragging ? 'cursor-grabbing' : 'cursor-grab'
                    }`}
                    style={{
                      width: geo.hub.w,
                      height: geo.hub.h,
                      borderRadius: geo.hub.shape === 'round' ? '9999px' : geo.hub.radius,
                      transform: rot ? `translate(-50%, -50%) rotate(${rot}deg)` : undefined,
                    }}
                  >
                    {/* ✋ A 44 px press at the least, centred on the table top, at every zoom (owner 8 Dec 2026: a table on a
                        375 phone was a 12 px target). `--seat-zoom` is the world layer's scale, `tableScale` the table's. */}
                    <span aria-hidden data-press-table="" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ width: `max(100%, ${tablePressSize(tableScale)})`, height: `max(100%, ${tablePressSize(tableScale)})` }} />
                    {/* 🧺 The cloth (2 Dec 2026 drawing): a faint line inset from the table top's edge. */}
                    {farLook && !chairsOn ? null : (
                      <span
                        aria-hidden
                        data-table-cloth=""
                        className="pointer-events-none absolute inset-1.5 border border-ink/10"
                        style={{ borderRadius: geo.hub.shape === 'round' ? '9999px' : Math.max(2, geo.hub.radius - 4) }}
                      />
                    )}
                    <div
                      className={`flex items-center ${labelAt?.mode === 'line' ? 'flex-row items-baseline gap-[0.4em]' : 'flex-col'} ${quietPiece ? 'invisible' : ''}`}
                      style={rot ? { transform: `rotate(${-rot}deg)` } : undefined}
                    >
                      <KindMark kind={kindOf(t)} />
                      {labelBelow ? null : farLook ? (
                        <>
                          {/* Zoomed out, the number is what is read — sized to the table, not to the zoom. */}
                          <span className="font-bold leading-none text-ink" style={{ fontSize: chairsOn ? numFont : Math.round(geo.hub.h * 0.4) }} data-plan-table-num="">
                            {num || '·'}
                          </span>
                          <span className={`${labelAt?.mode === 'line' ? '' : 'mt-[3%]'} whitespace-nowrap leading-none text-ink/70`} style={{ fontSize: chairsOn ? cntFont : Math.max(8, Math.round(geo.hub.h * 0.15)) }} data-plan-table-count="">
                            {countWords}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="font-mono text-sm font-semibold text-ink">{num || '·'}</span>
                          <span className="font-mono text-[8px] font-medium uppercase tracking-wide text-ink/70">
                            {formatCount(shownFilled)}/{formatCount(shownCap)}
                          </span>
                        </>
                      )}
                    </div>
                    {farLook && !chairsOn ? <TableFillRing round={geo.hub.shape === 'round'} w={geo.hub.w} h={geo.hub.h} radius={geo.hub.radius} filled={shownFilled} of={shownCap} /> : null}
                  </button>
                )}
              </div>
            );
          })}
          </div>
          {/* end world layer */}

          {/* §3 — edit-chairs mode tints the canvas so the surgical chair-edit
              state reads as a distinct mode (the ×/+ chips render only now). */}
          {editChairs && highlightId ? (
            <div aria-hidden className="pointer-events-none absolute inset-0 z-[12] bg-mulberry/[0.06]" />
          ) : null}

          {/* Feature B — adaptive scale bar. Fixed to the canvas (not the
              pan/zoom world layer) at the room's default overview px-per-metre,
              so big rooms stay legible. */}
          {/* 📏 Not on a phone in Guests: the room's corner already says its size, Room size is the Room step's, and the bar
              stood on the one line under the plan (Ship's review of #8735). */}
          {/* 📏 …nor at any width in Guests (walk small fault, 5 Dec 2026): at 820 px the "2 m" bar sat on "4 seated · 2 to
              seat", the same line under the plan — for the same reasons. The plan's own page (no Guests) keeps it. */}
          {scaleBar && !inGuests ? (
            // §5.4 — the passive scale bar is now the spatial doorway to the
            // room-size popover (same home as Arrange → Room size & scale).
            <button
              type="button"
              onClick={() => setShowRoomPanel(true)}
              disabled={!canEdit || isVenue}
              aria-label="Room size"
              title="Room size"
              className="absolute bottom-[64px] left-3 z-20 flex flex-col items-start gap-0.5 rounded px-1 hover:bg-cream/60 disabled:cursor-default lg:bottom-3"
            >
              <span className="rounded bg-cream/80 px-1 text-xs font-medium tabular-nums text-ink/70">
                {scaleBar.metres} m
              </span>
              <div
                className="h-1.5 border-x-2 border-b-2 border-ink/45"
                style={{ width: `${scaleBar.px}px` }}
              />
            </button>
          ) : null}

          {inGuests ? null : zoomStack}

          {/* On-object chrome for the selected table (verdict §1 / §2): ONLY the
              rotate handle survives on-canvas — the anchored popover + its POP_H
              flip heuristic are DELETED (their verbs live in the Context Dock,
              rendered at the canvas bottom-center below). A ghost footprint shows
              while the shape picker previews a candidate type (§4). */}
          {/* 💬 The dark names card a tapped table wore (owner 2026-11-20) is retired by the tap menu (drawing PR #8920,
              "Removed: … the dark names card on a tapped table"): the table's menu names it and counts its seats, and in
              People its People button lists who sits there over the plan. */}
          {(() => {
            const st = highlightId ? tables.find((t) => t.table_id === highlightId) : null;
            if (!st) return null;
            const rect = canvasRef.current?.getBoundingClientRect();
            const pos = positions[st.table_id];
            if (!rect || !pos) return null;
            const z = zoomRef.current;
            const cx = (pos.x / 100) * rect.width * z + panRef.current.x;
            const cy = (pos.y / 100) * rect.height * z + panRef.current.y;
            const geo = rowGeometry(st);
            const tScale = pxPerMeter ? M_PER_PX * pxPerMeter : 1;
            const halfH = (geo.box.h / 2) * tScale * z;
            const left = Math.max(10, Math.min(rect.width - 10, cx));
            // §2 — the rotate handle's canonical home is 12 o'clock on the object
            // ("opposite the popover" dies with the popover).
            // 🔄 2 Dec 2026 drawing: a line up from the table to a dot — drag the dot to turn, in 15° steps.
            const handleTop = cy - halfH - 30;
            // §4 — ghost-preview the candidate footprint on canvas while the shape
            // picker stages a change (before Apply).
            const previewNode =
              previewType && previewType !== st.table_type
                ? (() => {
                    const pShape = shapeHintFor(previewType);
                    const pGeo = tableGeometry(pShape, effectiveCapacity(st.capacity, st.removed_seats));
                    const pScale = pxPerMeter ? M_PER_PX * pxPerMeter : 1;
                    return (
                      <div
                        aria-hidden
                        className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 rounded-lg border-2 border-dashed border-terracotta/70 bg-terracotta/[0.06]"
                        style={{
                          left,
                          top: cy,
                          width: pGeo.box.w * pScale * z,
                          height: pGeo.box.h * pScale * z,
                          borderRadius: pShape === 'round' ? '9999px' : 12,
                        }}
                      />
                    );
                  })()
                : null;
            /* On a phone the dot shows in the seat plan's Tables step (the drawing's turn handle); elsewhere on a phone
               the Turn button does it. */
            if (!canEdit || (isPhone && !(stepsOn && seatStep === 'tables'))) return previewNode;
            return (
              <>
                {previewNode}
                <span
                  aria-hidden
                  data-seat-turn-line=""
                  className="pointer-events-none absolute z-40 w-0.5 -translate-x-1/2 bg-terracotta"
                  style={{ left, top: handleTop, height: Math.max(0, cy - halfH - handleTop) }}
                />
                <button
                  type="button"
                  data-seat-turn-handle=""
                  aria-label="Turn table — drag in a circle (hold Shift for 1° steps)"
                  title="Drag to turn · Shift = 1°"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    const members = groupMemberIds(st.table_id);
                    handleRotRef.current = {
                      tableId: st.table_id,
                      cx: rect.left + cx,
                      cy: rect.top + cy,
                      startAngle: angleDeg(rect.left + cx, rect.top + cy, e.clientX, e.clientY),
                      startRot: rotationOf(st),
                      latest: rotationOf(st),
                      members,
                      snap: members.length > 1 ? groupSnap(members, rect) : null,
                    };
                  }}
                  onPointerMove={(e) => {
                    const h = handleRotRef.current;
                    if (!h) return;
                    e.stopPropagation();
                    let delta = angleDeg(h.cx, h.cy, e.clientX, e.clientY) - h.startAngle;
                    delta = ((delta + 540) % 360) - 180;
                    const next = snapDeg(h.startRot + delta, e.shiftKey ? 1 : 15);
                    if (next !== h.latest) {
                      h.latest = next;
                      if (h.snap) {
                        applyGroupRotation(h.snap, next - h.startRot);
                      } else {
                        setRotById((m) => ({ ...m, [h.tableId]: next }));
                      }
                    }
                  }}
                  onPointerUp={(e) => {
                    const h = handleRotRef.current;
                    handleRotRef.current = null;
                    if (h && h.latest !== h.startRot) {
                      if (h.snap) {
                        if (groupRotationBlocked(h.snap, h.latest - h.startRot)) {
                          applyGroupRotation(h.snap, 0);
                          setNotice('No room to rotate this linked group there — move it to more open space first.');
                        } else {
                          const { nextPos, nextRot } = applyGroupRotation(h.snap, h.latest - h.startRot);
                          persistGroupTransform(nextPos, nextRot, snapBefore(h.snap));
                          const turned = h.latest - h.startRot;
                          const ids = h.members;
                          pushUndo({ label: 'The joined tables turned', undo: async () => turnRef.current.rotateGroupBy(ids, -turned, false) });
                        }
                      } else {
                        commitRotation(h.tableId, h.latest, true, h.startRot);
                      }
                    }
                    e.stopPropagation();
                  }}
                  onPointerCancel={() => {
                    handleRotRef.current = null;
                  }}
                  className="absolute z-40 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none items-center justify-center rounded-full active:cursor-grabbing"
                  style={{ left, top: handleTop }}
                >
                  <span aria-hidden className="block h-4 w-4 rounded-full border-2 border-cream bg-terracotta shadow-sm" />
                </button>
              </>
            );
          })()}

        </div>
        </>
        ) : inGuests ? (
          /* 🪑 SEATING HAPPENS IN THE GUESTS LIST (seat plan part 2a, spec #8979): People is the Guests screen's own list,
             drawn here by the screen (`lens.reportPeople` → a portal into this box); the table cards are gone (the table
             picker is part 2b). The seat check's one line stays on top. */
          <div
            ref={setPeopleCell}
            data-seat-people={peopleWide ? 'wide' : ''}
            className={
              peopleWide
                ? 'absolute inset-0 grid grid-cols-[minmax(21rem,1fr)_minmax(32.5rem,1.9fr)] gap-4 px-4'
                : 'absolute inset-0 overflow-y-auto overscroll-contain px-4'
            }
            style={peopleWide ? undefined : ({ ['--gs-top' as string]: '0px', ['--gs-stick-h' as string]: '0px' } as React.CSSProperties)}
          >
            <div
              className={peopleWide ? 'min-w-0 overflow-y-auto overscroll-contain' : 'contents'}
              style={peopleWide ? ({ ['--gs-top' as string]: '0px', ['--gs-stick-h' as string]: '0px' } as React.CSSProperties) : undefined}
            >
              {dryRun ? (
                <div className="pt-3" data-seat-people-check="">
                  <SeatCheckLine state={seatCheck} onOpen={() => setCheckOpen(true)} onRetry={runSeatCheck} />
                </div>
              ) : null}
              <div ref={setPeopleSlot} data-seat-people-list="" />
            </div>
            {peopleWide ? <div className="min-w-0 overflow-y-auto overscroll-contain pt-3">{deskTables}</div> : null}
          </div>
        ) : (
          <div className="absolute inset-0 space-y-2 overflow-y-auto p-3">
            {tables.length === 0 ? (
              /* 📐 DESIGN TEMPLATE (14 Nov 2026, rule 6): empty is one plain line where the rows would be — no box. */
              <p className="px-1 py-2 text-sm text-ink/70">
                {isVenue ? 'No tables yet — add the hall’s usual tables from the panel above.' : 'No tables yet — tap “Build my seating” on the Map, or add one from the panel above.'}
              </p>
            ) : (
              <ul>
                {displayUnits.map((u) => {
                  const occ = unitOcc(u);
                  const seated = occ
                    .filter((g): g is SeatingGuest => g !== null)
                    .sort((a, b) => a.name.localeCompare(b.name));
                  const cap = u.capacity;
                  const full = seated.length >= cap;
                  const freeSeat = firstFreeSeat(u);
                  const expanded = expandedCards.has(u.key);
                  const halo = dominantColor(occ, colorFor);
                  const open = cap - seated.length;
                  return (
                    <li key={u.key} className="border-b border-ink/10">
                      {/* 👈 The table's Delete is its head's swipe (owner 2026-11-03) — the same ask, then Undo. */}
                      <SwipeToDelete
                        label={`Delete ${u.label}`}
                        radiusClass=""
                        disabled={!canEdit}
                        onDelete={(close) => {
                          close();
                          requestRemoveUnit(u);
                        }}
                      >
                      <div className="flex min-h-14 items-center gap-2 px-1 py-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: halo ?? NEUTRAL }}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            pickedGroupId
                              ? seatGroupAt(u.lead.table_id)
                              : setExpandedCards((s) => {
                                  const n = new Set(s);
                                  n.has(u.key) ? n.delete(u.key) : n.add(u.key);
                                  return n;
                                })
                          }
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-ink">
                              {u.isLinked ? (
                                <span title="Grouped (legacy)" className="mr-1 inline-flex">
                                  <Link2 className="inline h-3 w-3 text-mulberry/70" aria-label="Grouped (legacy)" />
                                </span>
                              ) : null}
                              {u.label}
                            </span>
                            <span className="block text-xs text-ink/70">
                              {u.members.length > 1
                                ? `${u.members.length} tables joined`
                                : TABLE_SHAPE_WORD[u.lead.table_type]}
                            </span>
                          </span>
                          <Badge tone={full ? 'ok' : 'quiet'}>
                            {formatCount(seated.length)}/{formatCount(cap)}
                          </Badge>
                          <ChevronDown className={`h-4 w-4 text-ink/70 transition ${expanded ? 'rotate-180' : ''}`} />
                        </button>
                      </div>
                      </SwipeToDelete>

                      <div className="flex flex-wrap items-center gap-1.5 px-1 pb-3">
                        {seated.length === 0 ? (
                          <span className="text-xs text-ink/70">No one seated yet.</span>
                        ) : (
                          seated.map((g) => (
                            <button
                              key={g.guest_id}
                              type="button"
                              onClick={() => setPickedId(g.guest_id)}
                              title={`${g.name} — tap to move`}
                              className="sn-hit rounded-full"
                            >
                              <ChairAvatar guest={g} color={colorFor(g)} size={28} />
                            </button>
                          ))
                        )}
                        {pickedId && !full ? (
                          <ActionButton
                            tone="brand"
                            icon={Armchair}
                            label="Seat here"
                            name={`Seat here — ${u.label}`}
                            onClick={() => freeSeat && place(freeSeat.tableId, freeSeat.seat)}
                            className="ml-auto"
                          />
                        ) : null}
                        {pickedGroupId && !full ? (
                          <ActionButton
                            tone="brand"
                            icon={Armchair}
                            label="Seat group here"
                            name={`Seat group here — ${u.label}`}
                            onClick={() => seatGroupAt(u.lead.table_id)}
                            className="ml-auto"
                          />
                        ) : null}
                      </div>

                      {expanded ? (
                        <ul className="space-y-0.5 pb-2 pl-3">
                          {seated.map((g) => (
                            <li key={g.guest_id} className="flex min-h-11 items-center gap-2 px-1.5 py-1">
                              <ChairAvatar guest={g} color={colorFor(g)} size={24} />
                              <span className="min-w-0 flex-1 truncate text-sm text-ink">
                                {g.name}
                                {g.rsvp_status !== 'attending' ? (
                                  <span title="Held — this guest hasn't confirmed yet" className="ml-1.5 inline-flex align-middle">
                                    <Badge tone="wait">held</Badge>
                                  </span>
                                ) : null}
                                {g.meal_preference && g.meal_preference !== 'no_preference' ? (
                                  <span className="ml-1.5 text-xs text-ink/70">· {g.meal_preference}</span>
                                ) : null}
                              </span>
                              {g.dietary_restrictions ? (
                                <span title={`Dietary: ${g.dietary_restrictions}`} className="shrink-0">
                                  <Badge tone="wait">diet</Badge>
                                </span>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => toggleLock(g)}
                                disabled={!canEdit}
                                aria-label={g.seat_locked ? `Unlock ${g.name}'s seat` : `Lock ${g.name}'s seat`}
                                title={g.seat_locked ? 'Locked — “Fill around locked” keeps this seat' : 'Lock this seat'}
                                className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border text-xs disabled:opacity-30 ${
                                  g.seat_locked
                                    ? 'border-mulberry/40 bg-mulberry/10 text-mulberry'
                                    : 'border-ink/15 text-ink/70 hover:border-mulberry/40 hover:text-mulberry'
                                }`}
                              >
                                {g.seat_locked ? (
                                  <Lock className="h-3.5 w-3.5" />
                                ) : (
                                  <LockOpen className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <ActionButton tone="neutral" quiet iconOnly icon={UserMinus} label="Unseat" name={`Unseat ${g.name}`} className="!w-11" onClick={() => unseat(g.guest_id)} />
                            </li>
                          ))}
                          {open > 0 ? (
                            <li className="px-1.5 py-1 text-xs text-ink/70">
                              {open} open {open === 1 ? 'seat' : 'seats'}.
                            </li>
                          ) : null}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="px-1 text-xs text-ink/70">
              <InfoTip label="How to seat from the list" labelAs="span" align="start">
                Pick a guest in the panel above, then tap Seat here on a table. Tap a seated avatar to move them. To seat a
                whole group at once, tap the chair beside a group, then choose a table.
              </InfoTip>
            </div>
          </div>
        )}
        {/* 🗺 Guests: no zoom stack on the plan — its fit · − · + is the thumb row's pill (`SeatZoomPill`). */}
        {/* 🪑 Details · 3D — the lab, drawn over the plan in this same part (free,
            always on — DECISION_LOG "3D SEAT PLANNING STAYS FREE"). The 2D plan
            stays mounted beneath it, so its lock, guests and lists stay put. In Guests the room reads who holds this
            plan's lock, and the thumb row's search, from `SeatRoomLinkContext` (drawing § 6). */}
        {/* 🪑 2b: ONE room, ONE site (lib/one-open-table-one-3d.test.ts). In Guests its host is `roomAt` — the 3D step, the
            open table's small picture (a portal into it), or nowhere: leaving 3D unmounts the room and frees its WebGL
            (the controller, 11 Dec: one live canvas beats R4's keep-alive). Coming back draws the plan's poster at once
            while the room loads behind it (`SeatingLabLoader`, "never a blank screen"). */}
        {roomNode && roomAt === 'thumb' && roomThumb ? createPortal(roomNode, roomThumb) : null}
        {/* The Grid keeps the look picker (its own toolbar holds the not-seated count, so the door stays on 2D and 3D). */}
        {planCorners}
        {roomGrid}
        {roomNode && roomAt === 'step' ? (
          <div
            ref={room3dRef}
            data-seat-plan-3d=""
            hidden={!in3d && !leaving3d}
            className={`absolute inset-0 z-[45] overflow-hidden bg-cream${leaving3d ? ' pointer-events-none' : ''}`}
          >
            {roomNode}
          </div>
        ) : null}
        {/* 🧭 Studio: the thumb-zone tools and the people, pulled up over the map. */}
        {studioPeople}
      </div>
      </FrameBody>
      {/* 📱 Under the plan: the room in one line, and the 3D door (one layout). */}
      {phoneFoot}
      {/* 📱 "Move … to…" — one Table ▾, over everything. */}
      {moveSheet}
      {/* 🏪 A picked booth's supplier picker — in Guests and in the Studio alike, over everything. */}
      {boothPicker}
      {tablePeopleSheet}
      {lookTableSheet}
      {/* 🪑 2b: the table picker (People step). */}
      {tablePicker}
      {/* ↩ Who loses a seat if the venue's layout comes back — asked before anything is written. */}
      {askLayoutBack ? (
        <Sheet open onClose={() => setAskLayoutBack(null)} labelledById="seat-layout-back-title" rise>
          <div className="flex min-w-0 flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4" data-seat-layout-back-ask="">
            <h2 id="seat-layout-back-title" className="pr-10 text-[17px] font-semibold leading-snug text-ink">
              Put the venue’s layout back?
            </h2>
            <p className="text-sm text-ink/70">
              {layoutBackAskWords(askLayoutBack.length)} Undo puts every seat back.
            </p>
            <ul className="flex max-h-[40vh] flex-col gap-1 overflow-y-auto" data-seat-layout-back-who="">
              {askLayoutBack.map((g) => (
                <li key={g.guestId} className="flex min-h-11 items-center gap-2 text-sm text-ink">
                  <span className="min-w-0 flex-1 truncate">{g.name}</span>
                  <span className="shrink-0 text-xs text-ink/70">{shownNames.get(g.tableId) ?? g.table}</span>
                </li>
              ))}
            </ul>
            <div className="flex justify-end gap-2 pt-1">
              <ActionButton tone="neutral" icon={X} label="Keep my floor" onClick={() => setAskLayoutBack(null)} />
              <ActionButton
                tone="danger"
                main
                icon={RotateCcw}
                label="Put it back"
                waiting={isPending}
                onClick={() => putLayoutBack(askLayoutBack.map((g) => g.guestId))}
                data-seat-layout-back-go=""
              />
            </div>
          </div>
        </Sheet>
      ) : null}

      {/* ═══════════ Mobile bottom drawer (verdict §7) — replaces the stacked
          panel on <lg screens; 3 snap points over a full-height canvas. Yields
          to the <768px per-table sheet (drawer never stacks with it). ═══════════ */}
      {isNarrow && !details ? (
        <div
          ref={drawerRef}
          data-safe-x=""
          className="fixed inset-x-0 bottom-0 z-40 flex flex-col overflow-hidden rounded-t-2xl border-t border-ink/15 bg-cream pb-[env(safe-area-inset-bottom)] shadow-xl motion-safe:transition-[height] motion-safe:duration-[var(--sn-dur-control)]"
          style={{ height: drawerHeight }}
        >
          <button
            type="button"
            onPointerDown={onDrawerHandleDown}
            onPointerMove={onDrawerHandleMove}
            onPointerUp={onDrawerHandleUp}
            onPointerCancel={onDrawerHandleUp}
            aria-label={`Seat-plan panel — ${effectiveSnap === 'peek' ? 'tap or drag up to open' : 'drag to resize'}`}
            className="flex shrink-0 touch-none cursor-grab flex-col items-center justify-center gap-1 active:cursor-grabbing"
            style={{ height: DRAWER_PEEK_PX }}
          >
            <span aria-hidden className="h-1 w-9 rounded-full bg-ink/25" />
            <span className="text-xs text-ink/70">
              {isVenue ? `${tables.length} ${tables.length === 1 ? 'table' : 'tables'}` : `${toSeatReserved} to seat · ${tables.length} tables`}
            </span>
          </button>
          <div className="min-h-0 flex-1 overflow-hidden">{panelBody}</div>
        </div>
      ) : null}

      {/* auto-arrange confirm */}
      {/* 🪑 D · the auto-arrange preview (seat plan § 4.6): nothing is saved until Accept. */}
      {arrangePreview ? (
        <SeatArrangePreview
          state={arrangePreview.state}
          nameOf={shortOf}
          tableName={(id) => shownNames.get(id) ?? 'A table'}
          accepting={accepting}
          onLock={togglePreviewLock}
          onRepair={repairPreview}
          onAccept={acceptPreview}
          onClose={closePreview}
        />
      ) : null}
      {confirmAuto ? (
        /* 📐 DESIGN TEMPLATE (14 Nov 2026, rule 9): the house Sheet — handle, title, ✕, equal-width buttons at the foot. */
        <Sheet open onClose={() => setConfirmAuto(false)} labelledById="seat-auto-confirm-title" rise>
          <div className="flex min-w-0 flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4" data-seat-auto-confirm="">
            <div className="mb-2 flex items-center gap-2 pr-10">
              <Sparkles className="h-5 w-5 text-mulberry" aria-hidden />
              <h2 id="seat-auto-confirm-title" className="text-[17px] font-semibold text-ink">Auto Arrange</h2>
            </div>
            <p className="text-sm text-ink/70">One click, three steps:</p>
            <ol className="mt-2 space-y-1.5 text-sm text-ink/70">
              <li>
                <span className="font-semibold text-ink">1 · Tables</span> — the tables you placed
                stay where they are. If your guests need more seats than your tables hold,{' '}
                {TABLE_TYPE_CATALOG.find((c) => c.type === DRAFT_ROUND_TYPE)?.label ?? 'round'} tables are
                added in the room&rsquo;s open space — nothing overlaps, the dance
                floor stays clear. A table with no spot yet is laid out fanning from the stage.
              </li>
              <li>
                <span className="font-semibold text-ink">2 · Booths</span> —{' '}
                {booths.length > 0 ? `your ${booths.length} booth${booths.length === 1 ? '' : 's'}` : 'any booths'}{' '}
                {venueScaled
                  ? 'anchor to the back wall & sides, never blocking the stage or door paths.'
                  : 'tuck into a row behind the tables, out of the guests’ sightline (an open venue has no walls).'}
              </li>
              <li>
                <span className="font-semibold text-ink">3 · Guests</span> — every unseated guest who
                hasn&rsquo;t declined is seated by priority tier, highest priority nearest the stage.
                Each group shares a table where it fits, and plus-ones sit beside whoever brought
                them. Pending replies get a <span className="font-semibold">held</span> seat you can
                confirm later. No one you&rsquo;ve placed is moved; sweetheart tables are skipped.
              </li>
            </ol>
            {roleSeatingRows.length > 0 || vipTableCount > 0 ? (
              <div className="mt-3 border-t border-ink/10 pt-3">
                <div className="text-sm font-semibold text-ink">
                  <InfoTip label="Who sits together" labelAs="span" align="start">
                    Sit together: one table (the fewest side-by-side tables if they don’t fit). Sit with their group: each
                    sits with their own group.
                  </InfoTip>
                </div>
                <div className="mt-2">{roleRulesList}</div>
              </div>
            ) : null}
            <p className="mt-2 text-xs text-ink/70">
              New tables and seats are saved at once — Undo puts it all back. You can drag anything afterwards.
            </p>
            <EqualRow className="mt-4">
              <ActionButton tone="neutral" icon={X} label="Cancel" onClick={() => setConfirmAuto(false)} />
              <ActionButton
                tone="brand"
                main
                icon={Sparkles}
                label="Auto Arrange"
                onClick={() => {
                  setConfirmAuto(false);
                  askAutoArrange();
                }}
              />
            </EqualRow>
          </div>
        </Sheet>
      ) : null}

      {/* Fill-around-locked confirm (smart seat-plan Phase 4) — it CLEARS unlocked
          seats and re-seats around the locked ones, so it asks first. */}
      {confirmFill ? (
        <Sheet open onClose={() => setConfirmFill(false)} labelledById="seat-fill-confirm-title" rise>
          <div className="flex min-w-0 flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4" data-seat-fill-confirm="">
            <div className="mb-2 flex items-center gap-2 pr-10">
              <Lock className="h-5 w-5 text-mulberry" aria-hidden />
              <h2 id="seat-fill-confirm-title" className="text-[17px] font-semibold text-ink">Fill around locked seats</h2>
            </div>
            <p className="text-sm text-ink/70">
              Your <span className="font-semibold">{formatCount(lockedCount)}</span> locked seat
              {lockedCount === 1 ? '' : 's'} stay exactly where they are. Everyone else is{' '}
              <span className="font-semibold">un-seated and re-seated</span> around them, by priority
              {keepApart.length > 0 ? ' and your keep-apart rules' : ''}.
            </p>
            <EqualRow className="mt-4">
              <ActionButton tone="neutral" icon={X} label="Cancel" onClick={() => setConfirmFill(false)} />
              <ActionButton tone="brand" main icon={Lock} label="Fill the rest" onClick={runFillAroundLocked} />
            </EqualRow>
          </div>
        </Sheet>
      ) : null}

      {/* delete-table confirm — shown only when seated guests would be released. THE CENTRED CONFIRM BOX (the approved template, `GuestPopup kind="confirm"`: dark and blurred
          behind, nothing behind works, a tap on the dark keeps): Cancel first, the doing answer second — same handlers as the bottom sheet it replaced. */}
      {confirmSwap ? (
        <GuestPopup kind="confirm" onClose={() => setConfirmSwap(null)} labelledById="seat-swap-confirm-title">
          {(() => {
            const ta = tables.find((x) => x.table_id === confirmSwap.a);
            const tb = tables.find((x) => x.table_id === confirmSwap.b);
            return (
              <div className="space-y-3" data-seat-plan-swap-confirm="">
                <h3 id="seat-swap-confirm-title" className="text-[17px] font-semibold text-ink">
                  Swap {(ta ? nameOf(ta) : undefined) ?? 'this table'} and {(tb ? nameOf(tb) : undefined) ?? 'that table'}?
                </h3>
                <p className="text-sm leading-relaxed text-ink/70">
                  The <span className="font-semibold">{formatCount(seatedAt(confirmSwap.a))}</span> at {(ta ? nameOf(ta) : undefined)} move to {(tb ? nameOf(tb) : undefined)}, and the{' '}
                  <span className="font-semibold">{formatCount(seatedAt(confirmSwap.b))}</span> at {(tb ? nameOf(tb) : undefined)} move to {(ta ? nameOf(ta) : undefined)} — each keeps their chair number.
                </p>
                <GuestConfirmActions
                  keep={<ActionButton tone="neutral" icon={X} label="Cancel" onClick={() => setConfirmSwap(null)} />}
                  go={<ActionButton tone="brand" main icon={Check} label="Swap tables" onClick={() => doSwapTables(confirmSwap.a, confirmSwap.b)} />}
                />
              </div>
            );
          })()}
        </GuestPopup>
      ) : null}
      {/* ↩ The Undo a swiped-away table, rule or seat leaves (owner 2026-11-03) — one toast, however many hosts. */}
      <UndoToastHost />
      {/* 🪑 The Name row (seat plan § 4.3) — opened from the table's ⋯ › Name…; L10's table screen T mounts the same piece. */}
      {nameSheetFor ? (
        <TableSheetBoundary onClose={() => setNameSheetFor(null)}>
          <TableNameSheet
            open
            onClose={() => setNameSheetFor(null)}
            tableId={nameSheetFor}
            tables={tables}
            seated={nameInputs.seated}
            groups={nameInputs.groups}
            canEdit={canEdit}
            onSave={(label) => renameTable(nameSheetFor, label)}
          />
        </TableSheetBoundary>
      ) : null}
      {confirmDelete ? (
        <GuestPopup kind="confirm" onClose={() => setConfirmDelete(null)} labelledById="seat-delete-confirm-title">
          {(() => {
            const seatedTotal = confirmDelete.members.reduce((n, m) => n + seatedAt(m.table_id), 0);
            const joined = confirmDelete.members.length > 1;
            return (
              <div className="space-y-3" data-seat-plan-delete-confirm="">
                <h3 id="seat-delete-confirm-title" className="text-[17px] font-semibold text-ink">
                  Delete {confirmDelete.label}?
                </h3>
                <p className="text-sm leading-relaxed text-ink/70">
                  <span className="font-semibold">{formatCount(seatedTotal)}</span> seated {seatedTotal === 1 ? 'guest' : 'guests'} will go back to{' '}
                  <span className="font-semibold">Unseated</span>, and the {joined ? `${confirmDelete.members.length} joined tables are` : 'table is'} removed from the plan.
                </p>
                <GuestConfirmActions
                  keep={<ActionButton tone="neutral" icon={X} label="Cancel" onClick={() => setConfirmDelete(null)} />}
                  go={
                    <div data-seat-plan-delete-go="">
                      <ActionButton
                        tone="danger"
                        main
                        icon={Trash2}
                        label={joined ? 'Delete unit' : 'Delete table'}
                        onClick={() => {
                          removeTables(confirmDelete.members.map((m) => m.table_id), confirmDelete.label);
                          setConfirmDelete(null);
                        }}
                      />
                    </div>
                  }
                />
              </div>
            );
          })()}
        </GuestPopup>
      ) : null}

      {/* 🪑 Details: the place's elements into the navigator, the guests into the
          right part — drawn by this editor, so they are its state, live. */}
      {details ? (
        <>
          {/* 🚪 THE RAIL RULE (owner 10 Dec 2026): the place column goes on People (the List is the work) and stays on Room,
              Tables and 3D. */}
          <SeatPlanPortal name="place" on={!(stepsOn && seatStop === 'people')}>
            {placeList}
          </SeatPlanPortal>
          {/* 🖥 2b (drawing `desktop-light`): on People the step itself is the list and the tables — no guests rail beside it. */}
          <SeatPlanPortal name="guests" on={!peopleInSheet && !roomOnly && !(stepsOn && seatStop === 'people')}>
            {guestsNode}
          </SeatPlanPortal>
        </>
      ) : null}
    </SeatingFrame>
  );
}

/* 📐 DESIGN TEMPLATE (14 Nov 2026, rules 2 · 7): a section is grey capitals with no box; its explaining line, when it
   has one, sits behind the ⓘ on the label — never a paragraph under it. */
const SECTION_LABEL_CLASS = 'text-xs font-semibold uppercase tracking-[0.06em] text-ink/70';
function Section({ label, tip, children }: { label: string; tip?: string; children: React.ReactNode }) {
  return (
    <div>
      {tip ? (
        <p className="mb-1 px-1">
          <InfoTip label={label} labelAs="span" labelClassName={SECTION_LABEL_CLASS} align="start">
            {tip}
          </InfoTip>
        </p>
      ) : (
        <p className={`mb-1 px-1 ${SECTION_LABEL_CLASS}`}>{label}</p>
      )}
      {children}
    </div>
  );
}

// Two-guest picker for adding a keep-apart rule (smart seat-plan Phase 3). 📐 DESIGN TEMPLATE (14 Nov 2026, rule 4):
// two ▾ `PickMenu`s (the app's one picker — touch, desktop and keyboard alike), never native <select>s. Owns its own
// draft selection; commits via onAdd then resets.
function KeepApartAdder({
  guests,
  onAdd,
}: {
  guests: SeatingGuest[];
  onAdd: (a: string, b: string) => void;
}) {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const sorted = useMemo(() => [...guests].sort((x, y) => x.name.localeCompare(y.name)), [guests]);
  const options = sorted.map((g) => ({ key: g.guest_id, label: g.name }));
  return (
    <div className="space-y-1.5 pt-1" data-seat-keep-apart-adder="">
      <PickMenu
        label="First guest"
        value={a || null}
        options={options}
        onPick={setA}
        buttonText={a ? undefined : 'Guest…'}
        className="w-full justify-between"
      />
      <div className="flex items-center gap-1.5">
        <span className="shrink-0 text-xs text-ink/70">can&apos;t sit with</span>
        <PickMenu
          label="Second guest"
          value={b || null}
          options={options}
          onPick={setB}
          buttonText={b ? undefined : 'Guest…'}
          className="min-w-0 flex-1 justify-between"
        />
        <ActionButton
          tone="brand"
          icon={Plus}
          label="Add"
          name="Add the keep-apart rule"
          disabled={!a || !b || a === b}
          onClick={() => {
            onAdd(a, b);
            setA('');
            setB('');
          }}
        />
      </div>
    </div>
  );
}

// A button that fires once on tap/keyboard and repeats while held (verdict §2 —
// the dock rotate cluster's press-and-hold). A quick tap fires exactly once; a
// hold accelerates; the trailing synthetic click after a hold is suppressed.
function HoldButton({
  onFire,
  disabled,
  ariaLabel,
  className,
  children,
}: {
  onFire: () => void;
  disabled?: boolean;
  ariaLabel: string;
  className?: string;
  children: React.ReactNode;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeated = useRef(false);
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const start = () => {
    if (disabled) return;
    let delay = 400;
    const tick = () => {
      repeated.current = true;
      onFire();
      delay = Math.max(70, delay * 0.82);
      timer.current = setTimeout(tick, delay);
    };
    timer.current = setTimeout(tick, delay);
  };
  useEffect(() => stop, []);
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      disabled={disabled}
      onPointerDown={() => start()}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onClick={() => {
        if (repeated.current) {
          repeated.current = false;
          return; // a hold already fired the repeats
        }
        onFire();
      }}
      className={className}
    >
      {children}
    </button>
  );
}

function BoothIcon({ type, className }: { type: BoothType; className?: string }) {
  const Icon =
    type === 'unassigned'
      ? HelpCircle
      : type === 'photo_booth'
        ? Camera
        : type === 'mobile_bar'
          ? Martini
          : type === 'dessert_station'
            ? CakeSlice
            : type === 'gift_table'
              ? Gift
              : type === 'souvenir_table'
                ? Package
                : type === 'registration_desk'
                  ? ClipboardList
                  : type === 'band'
                    ? Music
                    : type === 'live_cooking'
                      ? ChefHat
                      : type === 'live_performance'
                        ? Mic
                        : Store;
  return <Icon className={className} />;
}

// A metres number input for the stage / dance-floor dimensions in the room
// panel. Shows one decimal; commits the typed value on change.
/** 📐 A part's size in metres, typed (the Room size sheet's "Stage and floors"). Kept as typed: the floor redraws. */
function MetreSizeField({
  label,
  metres,
  onMetres,
}: {
  label: string;
  metres: number;
  onMetres: (m: number) => void;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-sn-md font-semibold text-ink/70">
      {label}
      <input
        type="number"
        inputMode="decimal"
        min={0.5}
        max={200}
        step={0.5}
        value={Math.round(metres * 10) / 10}
        onChange={(e) => {
          const m = Number(e.target.value);
          if (Number.isFinite(m) && m > 0) onMetres(m);
        }}
        className="input-field w-full"
      />
    </label>
  );
}

function MemberRow({
  guest,
  color,
  picked,
  tableLabel,
  onPick,
  onCyclePriority,
  roleSet,
  trailing,
  hint,
}: {
  guest: SeatingGuest;
  color: string;
  picked: boolean;
  tableLabel: string | null;
  onPick: () => void;
  onCyclePriority: () => void;
  roleSet: RoleSet;
  /** Details' quick verb beside the name — "Seat at… ▾" for an unseated guest, "Unseat" at a table. */
  trailing?: React.ReactNode;
  /** 📱 A word beside the name on a phone ("tap · move", "Ana's +1"). */
  hint?: string | null;
}) {
  const tier = guestTier(guest.role, guest.group_category, guest.seating_priority, roleSet);
  const overridden = guest.seating_priority !== null;
  return (
    // Virtualization (verdict §3): `content-visibility:auto` skips layout/paint
    // for off-screen rows — the dependency-free fix for the 250-pax list. The
    // intrinsic size keeps the scrollbar honest before a row is rendered.
    <li className="flex items-center gap-1 [contain-intrinsic-size:auto_44px] [content-visibility:auto]">
      <button
        type="button"
        onClick={onPick}
        className={`flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1 text-left transition ${
          picked ? 'bg-terracotta/10 ring-1 ring-terracotta/40' : 'hover:bg-ink/[0.03]'
        }`}
      >
        <ChairAvatar guest={guest} color={color} size={24} />
        <span className="min-w-0 flex-1 truncate text-sm text-ink">{guest.name}</span>
        {hint ? (
          <span className="shrink-0 text-xs text-ink/70">{hint}</span>
        ) : tableLabel ? (
          <Badge tone="quiet">{tableLabel}</Badge>
        ) : trailing ? null : (
          <span className="shrink-0 text-xs text-ink/70">unseated</span>
        )}
      </button>
      {trailing}
      {/* Priority tier chip — P1 seats nearest the stage. Tap cycles an explicit
          override 1→2→3→4→back to the role-derived tier (hollow = derived). */}
      <button
        type="button"
        onClick={onCyclePriority}
        title={`Seating priority: ${roleSet.tierLabels[tier]}${overridden ? ' (set by you — tap to cycle, back to auto after P4)' : ' (from their role — tap to override)'}`}
        aria-label={`Seating priority P${tier}${overridden ? ', overridden' : ', from role'} — change`}
        className={`sn-hit shrink-0 rounded-full px-2 py-1 text-xs font-semibold tabular-nums transition ${
          overridden
            ? 'bg-mulberry text-cream hover:bg-mulberry-600'
            : 'bg-ink/5 text-ink/70 hover:bg-ink/10 hover:text-ink'
        }`}
      >
        P{tier}
      </button>
    </li>
  );
}

function ChairAvatar({ guest, color, size }: { guest: SeatingGuest; color: string; size: number }) {
  const style = { width: size, height: size, boxShadow: `0 0 0 2px ${color}` } as const;
  if (guest.photo_url) {
    return (
      <span className="relative inline-block overflow-hidden rounded-full bg-ink/10" style={style}>
        {/* eslint-disable-next-line @next/next/no-img-element -- avatar hosts vary (R2 / Google); plain img avoids next/image host allowlisting */}
        <img src={guest.photo_url} alt="" className="h-full w-full object-cover" />
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center justify-center rounded-full font-semibold text-cream"
      style={{ ...style, backgroundColor: color, fontSize: Math.max(8, size * 0.36) }}
    >
      {guest.initials}
    </span>
  );
}

// In-context "Seat people" picker — the per-table popup's centerpiece. Three
// grains (Guest · Group · Role), a type-ahead search, and a live capacity
// readout. Top-level component (not nested) so the search input keeps focus
// across parent re-renders.
function SeatPeoplePanel({
  table,
  occ,
  guests,
  groups,
  tab,
  onTab,
  q,
  onQ,
  colorFor,
  tableLabelById,
  onSeatGuest,
  onSeatGroup,
  onSeatTier,
  onUnseat,
  roleSet,
}: {
  table: EventTableRow;
  occ: (SeatingGuest | null)[];
  guests: SeatingGuest[];
  groups: SeatingGroup[];
  tab: 'guest' | 'group' | 'role';
  onTab: (t: 'guest' | 'group' | 'role') => void;
  q: string;
  onQ: (v: string) => void;
  colorFor: (g: SeatingGuest) => string;
  tableLabelById: Map<string, string>;
  onSeatGuest: (guestId: string) => void;
  onSeatGroup: (groupId: string) => void;
  onSeatTier: (tier: 1 | 2 | 3 | 4) => void;
  // Verdict §1.2 — seated rows gain a per-row Unseat for parity with List rows.
  onUnseat?: (guestId: string) => void;
  roleSet: RoleSet;
}) {
  const cap = effectiveCapacity(table.capacity, table.removed_seats);
  const seated = occ.filter(Boolean).length;
  const free = Math.max(0, cap - seated);
  const ql = q.trim().toLowerCase();

  const guestRows = guests
    .filter((g) => !ql || g.name.toLowerCase().includes(ql))
    .sort((a, b) => {
      const ua = a.seated_table_id ? 1 : 0;
      const ub = b.seated_table_id ? 1 : 0;
      return ua - ub || a.name.localeCompare(b.name);
    })
    .slice(0, 60);
  const groupRows = groups.filter((g) => !ql || g.label.toLowerCase().includes(ql));
  // Count of seatable (not-declined) unseated guests in a tier — matches the
  // seatRoleAtTable action so the "Seat role tier here" button isn't disabled
  // when a tier's only unseated members are pending/maybe (held).
  const tierCount = (tier: 1 | 2 | 3 | 4) =>
    guests.filter(
      (g) =>
        g.rsvp_status !== 'declined' &&
        !g.seated_table_id &&
        g.role !== 'bride' &&
        g.role !== 'groom' &&
        roleTier(g.role, g.group_category, roleSet) === tier,
    ).length;

  return (
    <div className="w-full border-t border-ink/10 pt-2">
      <div className="mb-2 flex items-center gap-2">
        {/* The app's ONE pill selector (owner 2026-10-08) — three views of who can sit here. */}
        <PillTrack grow data-seat-pick-tabs="">
          {(['guest', 'group', 'role'] as const).map((t) => (
            <PillButton key={t} on={tab === t} onClick={() => onTab(t)} aria-pressed={tab === t} className="capitalize">
              {t}
            </PillButton>
          ))}
        </PillTrack>
        <span className={`shrink-0 text-xs ${free === 0 ? 'text-danger-600' : 'text-ink/70'}`}>
          {formatCount(seated)}/{formatCount(cap)} · {free} free
        </span>
      </div>

      {tab !== 'role' ? (
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink/70" />
          <input
            value={q}
            onChange={(e) => onQ(e.target.value)}
            placeholder={tab === 'guest' ? 'Search people…' : 'Search groups…'}
            className="min-h-11 w-full rounded-xl border border-ink/15 bg-cream py-2 pl-8 pr-2 text-base outline-none focus:border-terracotta sm:text-sm"
          />
        </div>
      ) : null}

      <ul className="max-h-52 space-y-0.5 overflow-y-auto">
        {tab === 'guest' ? (
          guestRows.length === 0 ? (
            <li className="px-1 py-2 text-xs text-ink/70">No matching guests.</li>
          ) : (
            guestRows.map((g) => {
              const here = g.seated_table_id === table.table_id;
              const movable = !here && (free > 0 || g.seated_table_id !== null);
              const canSeat = !here && free > 0;
              return (
                <li key={g.guest_id} className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={here || !canSeat}
                    onClick={() => movable && canSeat && onSeatGuest(g.guest_id)}
                    className={`flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1.5 text-left ${
                      here ? 'opacity-60' : canSeat ? 'hover:bg-ink/[0.04]' : 'opacity-40'
                    }`}
                  >
                    <ChairAvatar guest={g} color={colorFor(g)} size={24} />
                    <span className="min-w-0 flex-1 truncate text-sm text-ink">{g.name}</span>
                    {g.dietary_restrictions ? (
                      <span title={`Dietary: ${g.dietary_restrictions}`} className="shrink-0">
                        <Badge tone="wait">diet</Badge>
                      </span>
                    ) : null}
                    {here ? (
                      <Badge tone="ok">here</Badge>
                    ) : g.seated_table_id ? (
                      <Badge tone="quiet">{tableLabelById.get(g.seated_table_id) ?? 'seated'}</Badge>
                    ) : (
                      <span className="shrink-0 text-xs text-ink/70">unseated</span>
                    )}
                  </button>
                  {here && onUnseat ? (
                    <button
                      type="button"
                      onClick={() => onUnseat(g.guest_id)}
                      aria-label={`Unseat ${g.name}`}
                      title="Unseat"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ink/15 text-ink/70 hover:border-danger-400 hover:text-danger-600"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </li>
              );
            })
          )
        ) : tab === 'group' ? (
          groupRows.length === 0 ? (
            <li className="px-1 py-2 text-xs text-ink/70">No groups yet — make them in the guest list.</li>
          ) : (
            groupRows.map((grp) => (
              <li key={grp.group_id}>
                <button
                  type="button"
                  disabled={free === 0}
                  onClick={() => onSeatGroup(grp.group_id)}
                  className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left ${
                    free === 0 ? 'opacity-40' : 'hover:bg-ink/[0.04]'
                  }`}
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: grp.color }} />
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{grp.label}</span>
                  <span className="shrink-0 text-xs text-ink/70">{formatCount(grp.member_count)}</span>
                </button>
              </li>
            ))
          )
        ) : (
          ([1, 2, 3, 4] as const).map((tier) => {
            const n = tierCount(tier);
            return (
              <li key={tier}>
                <button
                  type="button"
                  disabled={n === 0 || free === 0}
                  onClick={() => onSeatTier(tier)}
                  className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left ${
                    n === 0 || free === 0 ? 'opacity-40' : 'hover:bg-ink/[0.04]'
                  }`}
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-mulberry/10 text-xs font-semibold text-mulberry">
                    {tier}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{roleSet.tierLabels[tier]}</span>
                  <span className="shrink-0 text-xs text-ink/70">
                    {n} unseated
                  </span>
                </button>
              </li>
            );
          })
        )}
      </ul>
      <p className="mt-1.5 px-1 text-xs leading-snug text-ink/70">
        {tab === 'guest'
          ? 'Tap a person to seat them at the next open chair.'
          : tab === 'group'
            ? 'Seats the whole group here — whoever fits; the rest stay put.'
            : 'Seats every unseated guest of that role tier here (pending replies get a held seat).'}
      </p>
    </div>
  );
}

// Places a guest's full name OUTSIDE their chair so the table stays readable:
// banquet rows get the name stacked above (top row) / below (bottom row); round
// tables fan the name out radially (left/right/above/below) from the centre.
function seatLabel(sx: number, sy: number, rect: boolean): {
  className: string;
  style: React.CSSProperties;
} {
  const base: React.CSSProperties = {
    // banquet chairs sit close together → keep each name in its own chair-wide
    // column so adjacent names wrap instead of colliding. Round tables fan out
    // radially with room for a wider label.
    width: rect ? 44 : 88,
    // cream halo so names stay legible over chairs + the grid, in both themes
    textShadow: '0 0 4px rgb(var(--color-cream)), 0 1px 2px rgb(var(--color-cream))',
  };
  const lift = CHAIR_PX / 2 - 2;
  if (rect) {
    return sy < 0
      ? { className: 'text-center', style: { ...base, left: '50%', top: '50%', transform: `translate(-50%, calc(-100% - ${lift}px))` } }
      : { className: 'text-center', style: { ...base, left: '50%', top: '50%', transform: `translate(-50%, ${lift}px)` } };
  }
  const len = Math.hypot(sx, sy) || 1;
  const ux = sx / len;
  const uy = sy / len;
  const off = CHAIR_PX / 2 + 4;
  const lx = ux * off;
  const ly = uy * off;
  if (ux > 0.34) {
    return { className: 'text-left', style: { ...base, left: '50%', top: '50%', transform: `translate(${lx}px, calc(-50% + ${ly}px))` } };
  }
  if (ux < -0.34) {
    return { className: 'text-right', style: { ...base, left: '50%', top: '50%', transform: `translate(calc(-100% + ${lx}px), calc(-50% + ${ly}px))` } };
  }
  if (uy < 0) {
    return { className: 'text-center', style: { ...base, left: '50%', top: '50%', transform: `translate(-50%, calc(-100% + ${ly}px))` } };
  }
  return { className: 'text-center', style: { ...base, left: '50%', top: '50%', transform: `translate(-50%, ${ly}px)` } };
}

// The guest "sitting on" a chair — a small badge centred on the seat of the
// Armchair glyph (translated slightly up so it reads as a person on the chair).
function SeatBadge({ guest, color }: { guest: SeatingGuest; color: string }) {
  const base =
    'absolute left-1/2 top-1/2 inline-flex items-center justify-center overflow-hidden rounded-full border border-cream';
  const style = { width: 21, height: 21, transform: 'translate(-50%, -58%)' } as const;
  if (guest.photo_url) {
    return (
      <span className={`${base} bg-ink/10`} style={style}>
        {/* eslint-disable-next-line @next/next/no-img-element -- avatar hosts vary (R2 / Google); plain img avoids next/image host allowlisting */}
        <img src={guest.photo_url} alt="" className="h-full w-full object-cover" />
      </span>
    );
  }
  return (
    <span
      className={`${base} font-semibold text-cream`}
      style={{ ...style, backgroundColor: color, fontSize: 9 }}
    >
      {guest.initials}
    </span>
  );
}

function AddTablePanel({
  eventId,
  lockId,
  chineseTradition = false,
  defaultLabel,
  computeSpawn,
  onTableFourWarning,
  onDone,
  onLockLost,
  onNotSaved,
  venue = false,
}: {
  eventId: string;
  lockId: string | null;
  /** 🏛 A venue's own hall: the shape is Round · Long · Long with end chairs · Half-moon, with any chair count. */
  venue?: boolean;
  // Chinese (Tsinoy) tradition avoids table number 4 (四 ≈ 死). ADVISORY ONLY:
  // when true and the entered label is a ones-digit-4 number, we surface a gentle
  // notice (via onTableFourWarning) but still create the table.
  chineseTradition?: boolean;
  // Auto-incrementing "Table N" default (next free number over the existing
  // labels) so rapid adds increment instead of every new table landing on the
  // same name. The couple can still overwrite it with a custom name.
  defaultLabel: string;
  // Oracle-valid spawn (world %) for the chosen type/capacity, or null on the
  // free board. Persisted so the 3D view reads the identical spot (CREATE parity).
  computeSpawn?: (type: TableType, capacity: number) => { x: number; y: number } | null;
  onTableFourWarning?: () => void;
  onDone: () => void;
  // Called when createTable reports the editor lock was lost (peer takeover) so
  // the parent drops to view-only + notices, instead of an unhandled throw.
  onLockLost: (err: unknown) => boolean;
  /** The create never answered, or was refused: the parent says so in the plan's notice strip; the form stays open. */
  onNotSaved: () => void;
}) {
  const { createTable } = useSeatingWrites();
  const [isPending, startTransition] = useTransition();
  // A table can't have more seats than its TYPE allows (a Sweetheart seats 2).
  // Capacity is capped at the selected type's seat count and resets to it when
  // the type changes. (owner 2026-06-09)
  const seatsFor = (t: TableType) =>
    TABLE_TYPE_CATALOG.find((c) => c.type === t)?.defaultCapacity ?? 10;
  // A square chooses 4–12 (`maxSeatsOfType`); every other style is capped at its own count.
  const [tableType, setTableType] = useState<TableType>('round_10');
  const [capacity, setCapacity] = useState(venue ? (PLAN_TABLE_SHAPES[0]?.chairs ?? 8) : seatsFor('round_10'));
  const [venuePick, setVenuePick] = useState(VENUE_TABLE_PICKS[0]!);
  const maxSeats = venue ? PLAN_MAX_CHAIRS : maxSeatsOfType(tableType);
  // The venue's long table is placed with the couple's long footprint; round and half-moon with the round one.
  const spawnType: TableType = venue ? (venuePick.shape === 'long' ? 'long_banquet_8' : 'round_10') : tableType;
  return (
    <form
      action={(fd) => {
        fd.set('event_id', eventId);
        fd.set('lock_id', lockId ?? '');
        // Oracle-valid spawn (sized room) so the new table persists a
        // non-overlapping, off-stage home the 3D view reads identically.
        const spawn = computeSpawn?.(spawnType, capacity) ?? null;
        if (spawn) {
          fd.set('x_pos', String(spawn.x));
          fd.set('y_pos', String(spawn.y));
        }
        // Advisory only (never blocks the create): a Chinese-wedding couple adding
        // a ones-digit-4 table gets a gentle heads-up; the table is still created.
        const label = fd.get('table_label');
        if (chineseTradition && typeof label === 'string' && tableNumberEndsInFour(label.trim())) {
          onTableFourWarning?.();
        }
        startTransition(async () => {
          try {
            await createTable(fd);
          } catch (err) {
            if (onLockLost(err)) return; // handled — dropped to view-only
            /* 📵 Never thrown into this transition (it replaced the whole plan with the app's error screen): said in
               the notice strip, and the form stays open with what was typed. */
            onNotSaved();
            return;
          }
          onDone();
        });
      }}
      className="space-y-2 border-y border-ink/10 py-3"
    >
      <input
        name="table_label"
        required
        maxLength={64}
        defaultValue={defaultLabel}
        placeholder="Table name · e.g. Sponsors 1"
        className="min-h-11 w-full rounded-xl border border-ink/15 bg-cream px-3 py-2 text-sm outline-none focus:border-terracotta"
      />
      {/* §4 — the SAME visual shape picker as the dock's Change-shape, so shape
          choice looks identical at create time and change time. */}
      <input type="hidden" name="table_type" value={spawnType} />
      {venue ? (
        <>
          <input type="hidden" name="plan_shape" value={venuePick.shape} />
          <input type="hidden" name="chairs_at_ends" value={venuePick.ends ? 'true' : 'false'} />
          <PickMenu
            label="Table shape"
            value={venuePick.key}
            options={VENUE_TABLE_PICKS.map((p) => ({ key: p.key, label: p.label }))}
            onPick={(k) => {
              const pick = VENUE_TABLE_PICKS.find((p) => p.key === k);
              if (!pick) return;
              setVenuePick(pick);
              setCapacity(PLAN_TABLE_SHAPES.find((sh) => sh.key === pick.shape)?.chairs ?? 8);
            }}
            dataAttr="data-seat-plan-add-shape"
            className="w-full border border-ink/15"
          />
        </>
      ) : (
        <ShapePicker
          value={tableType}
          mode="create"
          onApply={(t) => {
            setTableType(t);
            setCapacity(seatsFor(t)); // reset to the new type's seat count
          }}
        />
      )}
      <div className="flex items-center gap-2">
        <label className="text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">{venue ? 'Chairs' : 'Seats'}</label>
        <input
          name="capacity"
          type="number"
          min={1}
          max={maxSeats}
          value={capacity}
          onChange={(e) => {
            const v = Math.round(Number(e.target.value));
            setCapacity(Number.isFinite(v) ? Math.min(Math.max(1, v), maxSeats) : maxSeats);
          }}
          aria-label="Capacity"
          title={`Up to ${formatCount(maxSeats)} seats for this table type`}
          className="min-h-11 w-16 rounded-xl border border-ink/15 bg-cream px-3 py-2 text-sm outline-none focus:border-terracotta"
        />
      </div>
      <EqualRow>
        <ActionButton tone="neutral" icon={X} label="Cancel" onClick={onDone} />
        <ActionButton tone="brand" main type="submit" icon={Plus} label="Add table" disabled={isPending} />
      </EqualRow>
    </form>
  );
}

// The booth type-picker: booked-supplier rows + Station rows + the 280-char Offerings copy. Drawn only inside the
// booth's picker Sheet (`boothPicker`), opened by the bar's "Pick a supplier" — never under the bar (owner 8 Dec 2026).
/** 👆 One action of a picked piece's small menu: a press, or a number line (`strip`); a word or icon of its own when
 *  the menu's default does not fit (Add tunnel, Close it). Undefined: the piece cannot do it now (it is left out). */
type TapAct = { onClick?: () => void; strip?: React.ReactNode; label?: string; icon?: TapMenuButton['icon'] };
/** 👆 What the editor knows about the picked part, for its small menu (`SeatTapMenu`). */
type TapPart = {
  kind: TapKind;
  glyph: React.ReactNode;
  name: string | undefined;
  hasSupplier?: boolean;
  viewOnly?: boolean;
  act: Partial<Record<TapAction, TapAct | undefined>>;
  more: ((close: () => void) => React.ReactNode) | null;
};

/** 🏷 The longest name a booth keeps (the floor's save trims to it too). */
const BOOTH_LABEL_MAX = 40;

/** 🏪 "What it offers" — the guest-facing line a booth shows on the 3D venue walk. In the booth's More (drawing #8920),
 *  no longer under the supplier list. */
function BoothOfferingsField({ booth, onSetOfferings }: { booth: FloorBoothRow; onSetOfferings: (v: string) => void }) {
  return (
    <div className="w-full" data-seat-booth-offerings="">
      <label htmlFor={`booth-offerings-${booth.booth_id}`} className="mb-1 block text-sn-sm font-semibold text-ink/70">
        What it offers
      </label>
      <textarea
        id={`booth-offerings-${booth.booth_id}`}
        value={booth.offerings ?? ''}
        onChange={(e) => onSetOfferings(e.target.value)}
        maxLength={280}
        rows={2}
        placeholder="e.g. Espresso martinis & mocktails"
        className="input-field w-full resize-none"
      />
      <div className="mt-0.5 flex items-center justify-between">
        <span className="text-sn-sm text-ink/70">Guests see this on the 3D venue walk.</span>
        <span className="text-sn-sm tabular-nums text-ink/70">{(booth.offerings ?? '').length}/280</span>
      </div>
    </div>
  );
}

function BoothPickerPanel({
  booth,
  booths,
  bookedVendors,
  eventId,
  onSetVendor,
  onSetType,
}: {
  booth: FloorBoothRow;
  booths: FloorBoothRow[];
  bookedVendors: BoothVendorOption[];
  eventId: string;
  onSetVendor: (v: BoothVendorOption) => void;
  onSetType: (t: Exclude<BoothType, 'unassigned'>) => void;
}) {
  /* 🏪 PICK A SUPPLIER (owner, 9 Dec 2026, decision 4): the BOOKED suppliers only — `bookedVendors` is the one booked
     read (`fetchBookedVendorsForBooths`, `BOOKED_EVENT_VENDOR_STATUSES`) — each saying where it stands now; one already
     at another booth moves here on a pick. Then the two stations. Nothing else is listed. */
  const rows = supplierPickRows(bookedVendors, booths, booth.booth_id);
  const byId = new Map(bookedVendors.map((v) => [v.vendor_id, v]));
  return (
    <div className="w-full overflow-hidden border-t border-ink/10 pt-1">
      <p className="px-3 pb-1 pt-1.5 text-sn-sm font-semibold text-ink/70">Booked</p>
      {rows.length === 0 ? (
        <div className="px-3 pb-2 pt-0.5 text-sn-sm leading-snug text-ink/70">
          No booked suppliers yet —{' '}
          <a href={`/dashboard/${eventId}/vendors`} className="font-medium text-terracotta-700 underline hover:text-terracotta">
            book a supplier
          </a>{' '}
          to place them here. Until then this booth shows Setnayan.
        </div>
      ) : (
        rows.map((r) => {
          const v = byId.get(r.vendorId)!;
          const t = boothTypeForVendorCategory(v.category);
          return (
            <button
              key={r.vendorId}
              type="button"
              onClick={() => onSetVendor(v)}
              aria-pressed={r.here}
              data-seat-booth-pick-row={r.vendorId}
              className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sn-base hover:bg-ink/[0.04] ${r.here ? 'text-terracotta-700' : 'text-ink'}`}
            >
              <BoothIcon type={t} className="h-4 w-4 shrink-0 text-terracotta-700" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{r.name}</span>
                <span className="block truncate text-sn-sm text-ink/70">
                  {r.here ? 'Here now' : r.atBooth ? `At ${r.atBooth.label} · moves here` : VENDOR_CATEGORY_LABEL[v.category]}
                </span>
              </span>
              {r.here ? <Check aria-hidden className="h-4 w-4 shrink-0 text-terracotta-700" /> : null}
            </button>
          );
        })
      )}
      <div className="mt-1 border-t border-ink/10 pt-1">
        <p className="px-3 pb-1 pt-0.5 text-sn-sm font-semibold text-ink/70">Stations</p>
        {STATION_BOOTHS.map((c) => (
          <button
            key={c.type}
            type="button"
            onClick={() => onSetType(c.type)}
            data-seat-booth-station={c.type}
            className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sn-base hover:bg-ink/[0.04] ${
              booth.booth_type === c.type && !booth.event_vendor_id ? 'text-terracotta-700' : 'text-ink'
            }`}
          >
            <BoothIcon type={c.type} className="h-4 w-4 text-terracotta-700" />
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * ⭕ THE RING THAT FILLS (owner 2026-11-20, drawing § 5: *each table is a number with a ring that fills as chairs fill.
 * Green is full, gold has room*). Drawn over the hub's own edge while the plan is zoomed out; a long table wears it as
 * a bar along its top edge. Empty = the plain hairline (no arc at all).
 */
function TableFillRing({ round, w, h, radius, filled, of }: { round: boolean; w: number; h: number; radius: number; filled: number; of: number }) {
  const share = of > 0 ? Math.max(0, Math.min(1, filled / of)) : 0;
  const full = of > 0 && filled >= of;
  const sw = Math.max(4, Math.round(Math.min(w, h) * 0.09));
  const tone = full ? 'text-success-600' : 'text-gold';
  if (round) {
    const r = Math.min(w, h) / 2 - sw / 2;
    const c = 2 * Math.PI * r;
    return (
      <svg aria-hidden data-plan-fill={full ? 'full' : share > 0 ? 'room' : 'empty'} className="pointer-events-none absolute inset-0 h-full w-full -rotate-90" viewBox={`0 0 ${w} ${h}`}>
        <circle cx={w / 2} cy={h / 2} r={r} fill="none" stroke="currentColor" strokeWidth={sw} className="text-ink/15" />
        {share > 0 ? <circle cx={w / 2} cy={h / 2} r={r} fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeDasharray={`${c * share} ${c}`} className={tone} /> : null}
      </svg>
    );
  }
  return (
    <svg aria-hidden data-plan-fill={full ? 'full' : share > 0 ? 'room' : 'empty'} className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${w} ${h}`}>
      <rect x={sw / 2} y={sw / 2} width={w - sw} height={h - sw} rx={radius} fill="none" stroke="currentColor" strokeWidth={sw} className="text-ink/15" />
      {share > 0 ? <line x1={sw} x2={sw + (w - 2 * sw) * share} y1={sw / 2} y2={sw / 2} stroke="currentColor" strokeWidth={sw} strokeLinecap="round" className={tone} /> : null}
    </svg>
  );
}

function dominantColor(occ: (SeatingGuest | null)[], colorFor: (g: SeatingGuest) => string): string | null {
  const tally = new Map<string, number>();
  for (const g of occ) {
    if (!g || !g.group_id) continue;
    const c = colorFor(g);
    if (c === NEUTRAL) continue;
    tally.set(c, (tally.get(c) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestN = 0;
  for (const [c, n] of tally) {
    if (n > bestN) {
      best = c;
      bestN = n;
    }
  }
  return best;
}

/**
 * 🔎 THE SEAT FIND LIT (seat plan C, drawing `prototypes/seating_later_2026-11-27/`): a ring that stays lit around the
 * found guest's chair, and a second ring that pulses out TWICE across one Sheen (transform + opacity only, on Settle —
 * `lib/motion-table.ts`), then is gone. Reduced motion: the lit ring only. Once per Find: a chair redrawn by a zoom
 * lights again but does not pulse again (`pulsedTick`).
 */
function FoundSeatRing({ still, onPulse }: { still: boolean; onPulse: () => void }) {
  const pulse = useRef<HTMLSpanElement>(null);
  // Read once, at mount: the Find marks its pulse as played (`onPulse`), and a re-render that then says `still` must not
  // cut the pulse short — only unmounting the chair ends it.
  const stillAtMount = useRef(still);
  useEffect(() => {
    const el = pulse.current;
    if (stillAtMount.current || !el || typeof el.animate !== 'function') return;
    onPulse();
    const run = el.animate(
      [
        { transform: 'scale(1)', opacity: 0.9 },
        { transform: 'scale(1.9)', opacity: 0 },
      ],
      // Two pulses across ONE Sheen (the motion standard's one loop length, `SHEEN_MS`), on Settle.
      { duration: SHEEN_MS / 2, easing: EASE_SETTLE, iterations: 2, fill: 'forwards' },
    );
    return () => run.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- plays once per mount; `onPulse` only records the Find
  }, []);
  return (
    <>
      <span aria-hidden data-seat-found="" className="pointer-events-none absolute -inset-1 rounded-full ring-2 ring-terracotta" />
      {stillAtMount.current ? null : <span ref={pulse} aria-hidden data-seat-found-pulse="" className="pointer-events-none absolute -inset-1 rounded-full ring-2 ring-terracotta opacity-0" />}
    </>
  );
}
