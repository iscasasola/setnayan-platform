/**
 * 👗 ROLE LOOKS: every woman's outfit in the seat plan, made from the Gown Maker's own dress plus a few preset choices.
 *
 * The seat plan names each role's outfits (`SEAT_ROLES` in `lib/seat-plan-look.ts`: the bride's ball gown, the ninang's
 * terno, the bridesmaid's halter chiffon, the flower girl's tulle dress, a guest's fit and flare…). Here each of those
 * outfit keys is ONE Gown Maker look (the same `GownLook` a shop saves), and each role adds what research says that role
 * wears on the day. Nothing here is a new garment: every value is an id the Gown Maker already draws, applied through
 * its own pairing rules (`gownApplyLook`), so a preset is exactly what a bride could build by hand.
 *
 * Research (Dec 2026, Philippine wedding press and supplier guides; sources in the PR):
 *   · bride: ivory and white; church-modest cover (lace sleeves, a bateau or high line); the modern terno in piña with
 *     butterfly sleeves; cathedral or chapel trains and veils; a mantilla with the Filipiniana.
 *   · ninang (principal sponsors): Filipiniana with butterfly sleeves, or a long gown with sleeves; a DEEPER tone of the
 *     motif, never the bride's white; floor length; a little bead work at the neck; a lower heel.
 *   · bridesmaid / maid of honor: chiffon and soft satin; mix-and-match shapes in one palette; long for the church.
 *   · flower girl: soft tulle, tea length, the shoulders covered for church, a sash or bow, light flowers, flat shoes.
 *   · guest: long for formal, midi or cocktail for semi-formal, the modern terno for a Filipiniana code; never white,
 *     cream or black-as-mourning; no veil, no train.
 *
 * Colours are NOT chosen here: a preset wears the colour its seat-plan outfit offers (`SeatOutfit.colours`, product
 * data), so the 3D room and the Gown Maker agree. Men's outfits (suits, barong) are outside the Gown Maker and are not
 * listed. A child's outfit is drawn on the Gown Maker's figure; the seat plan scales that figure down.
 */
import { startingGownConfig, type GownConfig, type GownHem, type GownLook } from '@/lib/gown-config';
import { gownApplyLook } from '@/lib/gown/compat';
import { SEAT_ROLES, type SeatLookRole } from '@/lib/seat-plan-look';

/** One preset: the look's own choices, its length and its heel (cm). */
export type GownRolePreset = { look: Partial<GownLook>; hem: GownHem; heel: number };

/** The roles the Gown Maker dresses (the seat plan's women and girls). */
export const GOWN_ROLE_LOOK_ROLES = ['bride', 'ninang', 'bridesmaid', 'flowergirl', 'guestw'] as const satisfies readonly SeatLookRole[];
export type GownLookRole = (typeof GOWN_ROLE_LOOK_ROLES)[number];

/** The shape of each outfit key: the same dress whoever wears it (the role adds to it below). */
export const GOWN_OUTFIT_LOOKS: Readonly<Record<string, GownRolePreset>> = {
  // Gowns
  ball_gown: { look: { sil: 'ball', neck: 'sweetheart', fabric: 'mikado', petti: 'full', closure: 'buttons' }, hem: 'floor', heel: 7 },
  mermaid: { look: { sil: 'mermaid', neck: 'v', back: 'v', sleeve: 'long', sleeveFab: 'lace', fabric: 'crepe', lace: 'chantilly', laceAt: 'all' }, hem: 'floor', heel: 7 },
  a_line: { look: { sil: 'aline', neck: 'v', sleeve: 'flutter', fabric: 'chiffon', lace: 'leaf', laceAt: 'scatter' }, hem: 'floor', heel: 5 },
  sheath_gown: { look: { sil: 'sheath', neck: 'bateau', back: 'v', fabric: 'crepe' }, hem: 'floor', heel: 7 },
  cowl: { look: { sil: 'sheath', neck: 'v', straps: 'spaghetti', drape: 'cowl', fabric: 'bias_satin' }, hem: 'floor', heel: 7 },
  off_shoulder: { look: { sil: 'aline', neck: 'off', sleeve: 'ruffle', fabric: 'chiffon' }, hem: 'floor', heel: 7 },
  halter: { look: { sil: 'aline', neck: 'v', straps: 'halter', back: 'v', fabric: 'chiffon' }, hem: 'floor', heel: 7 },
  aline_flutter: { look: { sil: 'aline', neck: 'v', sleeve: 'flutter', fabric: 'chiffon' }, hem: 'floor', heel: 5 },
  // Filipiniana
  terno: { look: { sil: 'terno', neck: 'bateau', sleeve: 'butterfly', fabric: 'pina' }, hem: 'floor', heel: 5 },
  terno_top_skirt: { look: { pieces: 'two', sil: 'sheath', neck: 'bateau', sleeve: 'butterfly', fabric: 'jusi' }, hem: 'floor', heel: 5 },
  butterfly_midi: { look: { sil: 'aline', neck: 'bateau', sleeve: 'butterfly', fabric: 'organza' }, hem: 'midi', heel: 5 },
  // Cocktail
  sheath_knee: { look: { sil: 'sheath', neck: 'sweetheart', straps: 'wide', fabric: 'satin' }, hem: 'knee', heel: 7 },
  flutter_midi: { look: { sil: 'aline', neck: 'v', sleeve: 'flutter', fabric: 'georgette' }, hem: 'midi', heel: 5 },
  fit_flare: { look: { sil: 'fitflare', neck: 'sweetheart', straps: 'wide', fabric: 'satin' }, hem: 'knee', heel: 7 },
  // The flower girl's (soft tulle, tea length, shoulders covered, a bow at the back, flat shoes)
  girl_tulle: { look: { sil: 'aline', neck: 'bateau', sleeve: 'cap', fabric: 'tulle', bow: 'back', flowers: 'waist', flowerType: 'blossom', flowerSize: 'small' }, hem: 'midi', heel: 0 },
  girl_filipiniana: { look: { sil: 'aline', neck: 'bateau', sleeve: 'butterfly', fabric: 'pina', bow: 'back' }, hem: 'midi', heel: 0 },
  girl_ball: { look: { sil: 'ball', neck: 'bateau', sleeve: 'puff', fabric: 'tulle', petti: 'full', bow: 'back' }, hem: 'midi', heel: 0 },
  girl_aline: { look: { sil: 'aline', neck: 'bateau', sleeve: 'cap', fabric: 'satin', bow: 'back' }, hem: 'knee', heel: 0 },
  girl_flutter: { look: { sil: 'aline', neck: 'bateau', sleeve: 'flutter', fabric: 'chiffon', flowers: 'scatter', flowerType: 'blossom', flowerSize: 'small' }, hem: 'midi', heel: 0 },
};

/** What each role adds to an outfit's shape (laid over it), and its heel when the role sets one. */
const ROLE_ADDS: Readonly<Record<GownLookRole, { all?: Partial<GownLook>; by?: Readonly<Record<string, Partial<GownLook>>>; heel?: number }>> = {
  bride: {
    by: {
      ball_gown: { lace: 'alencon', laceAt: 'bodice', laceBeads: 'light', train: 'cathedral', veil: 'cathedral' },
      mermaid: { train: 'sweep', veil: 'chapel' },
      a_line: { train: 'sweep', veil: 'fingertip' },
      terno: { lace: 'floral', laceAt: 'hem', bead: 'pearl', beadAt: 'neck', beadCol: 'ivory', veil: 'fingertip', veilStyle: 'mantilla' },
      sheath_gown: { train: 'sweep', veil: 'elbow' },
    },
  },
  ninang: {
    // A deeper tone of the motif, a little work at the neck, sleeves for the church, a lower heel.
    by: {
      terno: { fabric: 'mikado', bead: 'seed', beadAt: 'neck', beadCol: 'gold', beadDen: 'light' },
      sheath_gown: { neck: 'v', sleeve: 'long', sleeveFab: 'lace', lace: 'chantilly', laceAt: 'bodice' },
      terno_top_skirt: { bead: 'pearl', beadAt: 'neck', beadCol: 'ivory', beadDen: 'light' },
      butterfly_midi: { fabric: 'mikado', hemEdge: 'plain' },
      aline_flutter: { lace: 'chantilly', laceAt: 'bodice', laceCol: 'match' },
    },
    heel: 5,
  },
  bridesmaid: {
    // One palette, mixed shapes; long for the church; the cocktail dress for the reception change.
    by: {
      terno: { fabric: 'organza' },
    },
  },
  flowergirl: { heel: 0 },
  guestw: {},
};

/** The preset for one role's outfit (null when the Gown Maker does not make that outfit for that role). */
export function gownRolePreset(role: GownLookRole, outfitKey: string): GownRolePreset | null {
  if (!SEAT_ROLES[role].outfits.some((o) => o.key === outfitKey)) return null;
  const base = GOWN_OUTFIT_LOOKS[outfitKey];
  if (!base) return null;
  const add = ROLE_ADDS[role];
  return { look: { ...base.look, ...add.all, ...add.by?.[outfitKey] }, hem: base.hem, heel: add.heel ?? base.heel };
}

/**
 * The whole design for one role's outfit, in a colour that outfit offers (its first by default): the Gown Maker's fresh
 * design, the look applied through the pairing rules, then its length, heel and colour. Null when there is no preset.
 */
export function gownRoleDesign(role: GownLookRole, outfitKey: string, colourHex?: string): GownConfig | null {
  const preset = gownRolePreset(role, outfitKey);
  const outfit = SEAT_ROLES[role].outfits.find((o) => o.key === outfitKey);
  if (!preset || !outfit) return null;
  const hex = colourHex && outfit.colours.includes(colourHex) ? colourHex : outfit.colours[0]!;
  const g = gownApplyLook(startingGownConfig(), preset.look);
  return { ...g, lookName: `${SEAT_ROLES[role].name} · ${outfit.name}`, hem: preset.hem, hemCm: 0, heel: preset.heel, colour: 'custom', colourHex: hex };
}
