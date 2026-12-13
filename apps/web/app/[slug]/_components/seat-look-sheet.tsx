'use client';

/**
 * 👗 SeatLookSheet — "Your look": the guest picks how they appear at their seat in the 3D room (seat plan step E;
 * approved drawing v8, 3 Dec, the look sheet). Live seated preview on top, then Outfit → Colour → Skin → Hair → Bangs,
 * then Cancel · Save look.
 *
 *   · OUTFIT: only what the hosts' dress code allows for their role (`allowedOutfits`), each a still picture of them
 *     in it; the first is the default they wear until they pick;
 *   · COLOUR: the hosts' colours for their role, else the outfit's own;
 *   · SKIN: the plain mannequin, or the gown maker's 40 tones (4 undertones × 10 depths);
 *   · HAIR per figure, and BANGS as their own pick (owner 3 Dec, "we want bang").
 *
 * A guest never logs in: the sheet is opened from their Event Hub link (Invitation › Me, `choose-your-look.tsx`) and
 * hands the look to `onSave`, which there is `saveMySeatLook` (`guests.seat_look`, owner GO 2026-12-03). The dev lab
 * (`/dev/seat-plan-3d-lab`) draws it on sample data.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { ActionButton, EqualRow } from '@/components/action-button';
import {
  SEAT_COLOUR_NAME,
  SEAT_HAIRS,
  SEAT_ROLES,
  SEAT_SKIN_DEPTHS,
  SEAT_SKIN_HEX,
  SEAT_SKIN_UNDERTONES,
  allowedOutfits,
  bangsOf,
  SEAT_HAIR_OWN_FRINGE,
  coloursFor,
  hairSetOf,
  type SeatDressCode,
  type SeatLook,
} from '@/lib/seat-plan-look';
import { loadCarminaFigs } from '@/lib/seat-plan-carmina/figs';
import { createCarminaLookStage, type CarminaLookStage } from '@/app/_components/plan3d/kit/carmina-look-stage';

const START_DEPTH = 3;

export function SeatLookSheet({
  open,
  look,
  code,
  codeLabel,
  dark = false,
  saving = false,
  error = null,
  onCancel,
  onSave,
}: {
  open: boolean;
  /** Their look now (their role's default until they pick). */
  look: SeatLook;
  /** The hosts' dress code for their role. */
  code: SeatDressCode | null;
  /** The dress code in words ("Long gown or Filipiniana"); null when the hosts said nothing. */
  codeLabel: string | null;
  dark?: boolean;
  saving?: boolean;
  /** Why the last save failed, in words; shown over the buttons so Save look is the Try again. */
  error?: string | null;
  onCancel: () => void;
  onSave: (look: SeatLook) => void;
}) {
  const [draft, setDraft] = useState<SeatLook>(look);
  useEffect(() => { if (open) setDraft(look); }, [open, look]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<CarminaLookStage | null>(null);
  const [tiles, setTiles] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  const outfits = useMemo(() => allowedOutfits(draft.role, code), [draft.role, code]);
  const outfit = outfits.find((o) => o.key === draft.outfit) ?? outfits[0]!;
  const colours = coloursFor(outfit, code);
  const hairs: readonly string[] = SEAT_HAIRS[hairSetOf(draft.role)];
  const bangs = bangsOf(draft.role);

  /* The preview: made when the sheet opens, the outfit tiles snapped once, then drawn live; gone when it closes. */
  useEffect(() => {
    if (!open) return;
    let live = true;
    loadCarminaFigs().then(
      (figs) => {
        const el = canvas.current;
        if (!live || !el) return;
        const st = createCarminaLookStage(el, figs, { dark });
        stage.current = st;
        const shots: Record<string, string> = {};
        for (const o of outfits) shots[o.key] = st.snap({ ...look, outfit: o.key, colour: coloursFor(o, code).includes(look.colour) ? look.colour : coloursFor(o, code)[0]! }, 192, 192);
        setTiles(shots);
        st.set(look);
        st.live();
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
      stage.current?.dispose();
      stage.current = null;
    };
    // the stage is made once per opening; later picks go through `set`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => stage.current?.set(draft), [draft]);
  useEffect(() => stage.current?.theme(dark), [dark]);

  const pick = (p: Partial<SeatLook>) => setDraft((d) => ({ ...d, ...p }));
  const pickOutfit = (key: string) => {
    const o = outfits.find((x) => x.key === key)!;
    const cs = coloursFor(o, code);
    pick({ outfit: key, colour: cs.includes(draft.colour) ? draft.colour : cs[0]! });
  };
  const skinU = draft.skin?.u ?? 'Warm';

  return (
    <Sheet
      open={open}
      onClose={onCancel}
      labelledById="seat-look-title"
      foot={
        <>
        {error ? (
          <p role="alert" className="px-4 pt-2 text-sn-md font-semibold text-danger-700" data-seat-look-error="">
            {error}
          </p>
        ) : null}
        <EqualRow className="px-4 pt-2">
          <ActionButton tone="neutral" quiet icon={X} label="Cancel" onClick={onCancel} />
          <ActionButton tone="brand" main icon={Check} label="Save look" waiting={saving} onClick={() => onSave({ ...draft, picked: true })} />
        </EqualRow>
        </>
      }
    >
      <div className="px-4 pb-5 pt-1">
        <div className="flex items-baseline gap-2 pb-2">
          <h2 id="seat-look-title" className="text-sn-xl font-bold text-ink">Your look</h2>
          <span className="text-sn-base text-ink/60">{SEAT_ROLES[draft.role].name}</span>
        </div>
        {failed ? (
          <p role="status" className="sn-frame p-4 text-sn-base text-ink/70">Couldn’t load your figure. Your look is still saved as you pick it.</p>
        ) : (
          <canvas ref={canvas} aria-label="Your look, seated at your table" className="block aspect-[16/10] w-full rounded-lg bg-ink/5" data-seat-look-preview />
        )}

        <section className="pt-3" aria-labelledby="seat-look-outfit">
          <h3 id="seat-look-outfit" className="flex items-baseline gap-2 pb-2 text-sn-lg font-bold text-ink">
            Outfit <span className="text-sn-base font-medium text-ink/70">{codeLabel ? `${codeLabel} · the dress code` : 'Any style'}</span>
          </h3>
          <div role="listbox" aria-labelledby="seat-look-outfit" className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
            {outfits.map((o) => (
              <button
                key={o.key}
                type="button"
                role="option"
                aria-selected={o.key === draft.outfit}
                onClick={() => pickOutfit(o.key)}
                className="w-24 shrink-0 snap-start rounded-lg p-[3px] text-left ring-2 ring-transparent aria-selected:ring-ink"
              >
                {tiles[o.key] ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a picture drawn on this device, not a file
                  <img alt="" src={tiles[o.key]} className="block aspect-square w-full rounded-md bg-ink/5" />
                ) : (
                  <span aria-hidden className="block aspect-square w-full rounded-md bg-ink/5" />
                )}
                <span className="mt-1 block px-0.5 text-sn-sm font-semibold leading-tight text-ink/70">{o.name}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="pt-3" aria-labelledby="seat-look-colour">
          <h3 id="seat-look-colour" className="flex items-baseline gap-2 pb-2 text-sn-lg font-bold text-ink">
            Colour <span className="text-sn-base font-medium text-ink/70">{SEAT_COLOUR_NAME[draft.colour] ?? ''}</span>
          </h3>
          <div role="listbox" aria-labelledby="seat-look-colour" className="flex flex-wrap gap-1">
            {colours.map((hex) => (
              <Swatch key={hex} hex={hex} label={SEAT_COLOUR_NAME[hex] ?? hex} on={hex === draft.colour} onPick={() => pick({ colour: hex })} />
            ))}
          </div>
        </section>

        <section className="pt-3" aria-labelledby="seat-look-skin">
          <h3 id="seat-look-skin" className="flex items-baseline gap-2 pb-2 text-sn-lg font-bold text-ink">
            Skin <span className="text-sn-base font-medium text-ink/70">{draft.skin ? `${SEAT_SKIN_DEPTHS[draft.skin.d]} · ${draft.skin.u}` : 'Mannequin'}</span>
          </h3>
          <div className="flex flex-wrap gap-2 pb-2">
            <Chip on={!draft.skin} onClick={() => pick({ skin: null })}>Mannequin</Chip>
            {SEAT_SKIN_UNDERTONES.map((u) => (
              <Chip key={u} on={draft.skin?.u === u} onClick={() => pick({ skin: { u, d: draft.skin ? draft.skin.d : START_DEPTH } })}>
                {u}
              </Chip>
            ))}
          </div>
          <div role="listbox" aria-labelledby="seat-look-skin" className="flex flex-wrap gap-1">
            {SEAT_SKIN_HEX[skinU].map((hex, d) => (
              <Swatch key={hex} hex={hex} label={`${SEAT_SKIN_DEPTHS[d]} · ${skinU}`} on={!!draft.skin && draft.skin.d === d} onPick={() => pick({ skin: { u: skinU, d } })} />
            ))}
          </div>
        </section>

        <section className="pt-3" aria-labelledby="seat-look-hair">
          <h3 id="seat-look-hair" className="pb-2 text-sn-lg font-bold text-ink">Hair</h3>
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby="seat-look-hair">
            {hairs.map((h) => (
              <Chip key={h} on={h === draft.hair} onClick={() => pick(SEAT_HAIR_OWN_FRINGE.includes(h) ? { hair: h, bangs: 'None' } : { hair: h })}>{h}</Chip>
            ))}
          </div>
        </section>

        {/* a cut that carries its own fringe (the men's modern cuts) has no Bangs pick: a second fringe would not show */}
        {SEAT_HAIR_OWN_FRINGE.includes(draft.hair) ? null : (
          <section className="pt-3" aria-labelledby="seat-look-bangs">
            <h3 id="seat-look-bangs" className="pb-2 text-sn-lg font-bold text-ink">Bangs</h3>
            <div className="flex flex-wrap gap-2" role="group" aria-labelledby="seat-look-bangs">
              {bangs.map(([n]) => (
                <Chip key={n} on={n === draft.bangs} onClick={() => pick({ bangs: n })}>{n}</Chip>
              ))}
            </div>
          </section>
        )}
      </div>
    </Sheet>
  );
}

/** One choice (skin, hair, bangs), drawn as the guest's Event Hub draws a pressed choice — ink when chosen, a hairline
 *  when not. The hub wears the hosts' own colours, so it never takes the app's pill selector or accent. 44 px to press. */
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-11 rounded-full border px-4 text-sn-base font-semibold transition-colors ${on ? 'border-ink bg-ink text-cream' : 'border-ink/25 text-ink/75'}`}
    >
      {children}
    </button>
  );
}

/** One colour to pick: a 32 px dot in a 44 px press, ringed when picked. The colour is product data (the fabric, the tone). */
function Swatch({ hex, label, on, onPick }: { hex: string; label: string; on: boolean; onPick: () => void }) {
  return (
    <button type="button" role="option" aria-selected={on} aria-label={label} onClick={onPick} className="grid size-11 place-items-center rounded-full">
      <i aria-hidden className={`block size-8 rounded-full ring-1 ring-ink/15 ${on ? 'outline outline-2 outline-offset-2 outline-ink' : ''}`} style={{ background: hex }} />
    </button>
  );
}
