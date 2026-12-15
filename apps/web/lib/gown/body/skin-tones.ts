/**
 * 👗 gown/body/skin-tones — the body's surface: "Mannequin (neutral)" and the 40 skin tones (10 depths × 4 undertones), and the
 * shader patch the maker's body material wears for a tone. Split out of `./carmina` (re-exported there) so a reader of
 * the tones alone — the guests' seat-plan look on the Event Hub — does not import three.js. No imports, on purpose.
 * 🔒 lib/gown/body/carmina.test.ts · lib/the-guest-page-ships-no-three.test.ts
 */
export const GOWN_SKIN_DEPTHS = ['Light 1', 'Light 2', 'Medium 1', 'Medium 2', 'Medium 3', 'Tan 1', 'Tan 2', 'Deep 1', 'Deep 2', 'Deep 3'] as const;
export const GOWN_SKIN_UNDERTONES = ['Warm', 'Neutral', 'Olive', 'Cool'] as const;
export type GownSkinUndertone = (typeof GOWN_SKIN_UNDERTONES)[number];
/** Her tone, or null for the mannequin's own neutral finish. */
export type GownSkin = { u: GownSkinUndertone; d: number } | null;

/** The prototype's `SKIN.T`: one Lab formula, 10 depths × 4 undertones. Product data (the tones themselves), not a skin. */
export const GOWN_SKIN_HEX: Record<GownSkinUndertone, readonly string[]> = {
  Warm: ['#eed2bb', '#debea2', '#ceaa8b', '#bc9775', '#aa8462', '#967351', '#836143', '#6f5137', '#5e432e', '#4d3725'],
  Neutral: ['#f0d1c0', '#e0bda8', '#d0a991', '#bf957c', '#ad8369', '#997158', '#866049', '#71503d', '#604233', '#4e3629'],
  Olive: ['#e5d5c1', '#d4c1aa', '#c3ad93', '#b19a7e', '#9f886b', '#8c765a', '#7a654b', '#67543e', '#574633', '#47392a'],
  Cool: ['#f2d0c4', '#e3bbad', '#d3a797', '#c29382', '#b08170', '#9c6f5e', '#885e50', '#744e42', '#624137', '#50352d'],
};
/** The middle of the row, where a first tap on an undertone lands (the prototype's `d: 3`). */
export const GOWN_SKIN_START_DEPTH = 3;
export const GOWN_SKIN_NEUTRAL_NAME = 'Mannequin (neutral)';
export const GOWN_SKIN_HELP = 'Not sure of your undertone? Hold the phone next to your inner wrist in daylight.';

export function gownSkinClean(sk: unknown): GownSkin {
  if (!sk || typeof sk !== 'object') return null;
  const { u, d } = sk as { u?: unknown; d?: unknown };
  return typeof u === 'string' && (GOWN_SKIN_UNDERTONES as readonly string[]).includes(u) && Number.isInteger(d) && (d as number) >= 0 && (d as number) < GOWN_SKIN_DEPTHS.length
    ? { u: u as GownSkinUndertone, d: d as number }
    : null;
}

export const gownSkinName = (sk: GownSkin): string => (sk ? `${GOWN_SKIN_DEPTHS[sk.d]} · ${sk.u}` : GOWN_SKIN_NEUTRAL_NAME);

/** What the body material wears for a tone (the prototype's `skinSync`); null = the scene table's mannequin. */
export function gownSkinLook(sk: GownSkin): { hex: string; roughness: number; k: number; spec: number } | null {
  if (!sk) return null;
  // Deeper tones get less sheen (Deep 3 drifted 7.3 ΔE, greyed by it); a soft highlight is kept.
  return { hex: GOWN_SKIN_HEX[sk.u][sk.d]!, roughness: 0.66, k: 1, spec: 1 - 0.75 * Math.min(1, Math.max(0, (sk.d - 2) / 7)) };
}

/** The prototype's shader patch: warm shadows instead of grey, a faint edge glow; zero where the surface faces the light. */
export function gownSkinShader(sh: { uniforms: Record<string, { value: unknown }>; fragmentShader: string }, u: { skinK: { value: number }; skinSpec: { value: number } }): void {
  sh.uniforms.skinK = u.skinK;
  sh.uniforms.skinSpec = u.skinSpec;
  sh.fragmentShader = 'uniform float skinK, skinSpec;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `if (skinK > 0.0) {
    outgoingLight -= (1. - skinSpec) * (reflectedLight.directSpecular + reflectedLight.indirectSpecular);
    float lit = clamp(dot(outgoingLight, vec3(.299, .587, .114)) / max(dot(diffuseColor.rgb, vec3(.299, .587, .114)), .02), 0., 1.);
    vec3 warm = diffuseColor.rgb * vec3(1.10, .80, .70);
    outgoingLight += skinK * warm * (1. - lit) * .22;
    float edge = pow(1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.), 3.);
    outgoingLight += skinK * warm * edge * .10 * (1. - lit); }
  #include <opaque_fragment>`);
}
