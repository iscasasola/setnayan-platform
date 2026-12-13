'use client';

/**
 * 👗 "Cloth from <shop>" — the second menu on the bride's Fabric step (approved drawing:
 * build-sessions/gown-fabric-picker/drawing.html, owner 2 Dec 2026). The shop's own cloths of the chosen type, "Any
 * <type>" first; the list opens in the house `Sheet` (half height on a phone). The rules are `lib/gown/cloths.ts`.
 * No price is drawn: the bride's read carries none.
 */
import { useId, useState } from 'react';
import { ChevronDown, RotateCw } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { Sk } from '@/components/skeletons';
import { GOWN_CLOTHS_UNREAD, GOWN_CLOTH_ANY, gownClothPatterned, gownClothTileNote, type GownClothStep, type GownShopCloth } from '@/lib/gown/cloths';
import type { GownShopTileState } from '@/lib/gown/fabric/shop-tile';

function Thumb({ cloth }: { cloth: GownShopCloth | null }) {
  const hex = cloth?.colours[0]?.hex;
  return cloth?.thumbUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- a 64 px swatch the shop uploaded; next/image adds JS for nothing here
    <img src={cloth.thumbUrl} alt="" width={32} height={32} loading="lazy" className="h-8 w-8 flex-none rounded-sn-sm object-cover" />
  ) : (
    // The cloth's own colour is product data (the shop's swatch), never a page colour.
    <span aria-hidden className="h-8 w-8 flex-none rounded-sn-sm bg-ink/10" style={hex ? { backgroundColor: hex } : undefined} />
  );
}

export type GownClothPickProps = {
  step: GownClothStep;
  shopName: string;
  /** The chosen fabric type's name ("Satin"), for "Any satin" and the sheet's title. */
  typeName: string;
  /** The stage's word on the picked cloth's pattern. */
  tile: GownShopTileState;
  onPick: (clothId: string | null) => void;
  /** Reads the shop's cloths again. */
  onRetryRead?: () => void;
  /** Asks the stage for the pattern again. */
  onRetryTile: () => void;
};

export function GownClothPick({ step, shopName, typeName, tile, onPick, onRetryRead, onRetryTile }: GownClothPickProps) {
  const [open, setOpen] = useState(false);
  const titleId = useId(), labelId = useId();
  if (step.view === 'none') return null;
  if (step.view === 'unread') {
    return (
      <div className="sn-tile flex items-center justify-between gap-2 p-3" role="status" data-gown-cloths="unread">
        <p className="text-sn-md"><span className="font-semibold text-ink">{GOWN_CLOTHS_UNREAD}</span> You can still pick a fabric type.</p>
        {onRetryRead ? <ActionButton tone="neutral" icon={RotateCw} label="Try again" onClick={onRetryRead} data-gown-cloths-retry="" /> : null}
      </div>
    );
  }
  const any = `Any ${typeName.toLowerCase()}`, picked = step.picked, note = picked ? gownClothTileNote(tile) : null;
  const rows: { id: string; cloth: GownShopCloth | null }[] = [{ id: GOWN_CLOTH_ANY, cloth: null }, ...step.cloths.map((cloth) => ({ id: cloth.id, cloth }))];
  return (
    <div className="grid gap-2" data-gown-cloths="pick">
      <span id={labelId} className="text-sn-sm font-semibold text-ink/70">{`Cloth from ${shopName}`}</span>
      <button type="button" aria-labelledby={labelId} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}
        className="input-field sn-press flex min-h-11 w-full items-center gap-3 py-1.5 text-left" data-gown-cloth-open="">
        <Thumb cloth={picked} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sn-base font-semibold">{picked ? picked.name : any}</span>
          <span className="block truncate text-sn-sm text-ink/70">{picked ? (picked.code ?? 'From the shop’s stock') : 'The shop chooses the bolt'}</span>
        </span>
        <ChevronDown aria-hidden className="h-4 w-4 flex-none text-ink/60" />
      </button>
      {note?.kind === 'loading' ? (
        <div className="grid gap-2" role="status" data-gown-cloth-tile="loading">
          <Sk className="h-3 w-3/5" />
          <p className="text-sn-md text-ink/60">{note.words}</p>
        </div>
      ) : null}
      {note?.kind === 'failed' ? (
        <div className="sn-tile flex items-center justify-between gap-2 p-3" role="status" data-gown-cloth-tile="failed">
          <p className="text-sn-md"><span className="font-semibold text-ink">{note.words}</span> Showing the plain weave.</p>
          <ActionButton tone="neutral" icon={RotateCw} label="Try again" onClick={onRetryTile} data-gown-cloth-tile-retry="" />
        </div>
      ) : null}
      <Sheet open={open} onClose={() => setOpen(false)} labelledById={titleId} title={`${typeName} from ${shopName}`}>
        <div className="grid gap-2 p-4" role="radiogroup" aria-labelledby={titleId} data-gown-cloth-list="">
          {rows.map(({ id, cloth }) => {
            const on = cloth ? picked?.id === cloth.id : picked === null;
            return (
              <button key={id} type="button" role="radio" aria-checked={on} data-gown-cloth={id}
                onClick={() => { onPick(cloth ? cloth.id : null); setOpen(false); }}
                className={`sn-tile sn-press flex min-h-14 w-full items-center gap-3 p-3 text-left ${on ? 'ring-2 ring-ink' : ''}`}>
                <Thumb cloth={cloth} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sn-base font-semibold">{cloth ? cloth.name : any}</span>
                  <span className="block truncate text-sn-sm text-ink/70">{cloth ? (cloth.code ?? 'From the shop’s stock') : 'The shop chooses the bolt'}</span>
                  {cloth && cloth.colours.length ? (
                    <span className="mt-1 flex gap-1" aria-label={`${cloth.colours.length === 1 ? 'One colour' : 'Colours'}: ${cloth.colours.map((c) => c.name ?? 'unnamed').join(', ')}`}>
                      {cloth.colours.map((c, i) => <span key={`${c.hex}-${i}`} aria-hidden className="h-2.5 w-2.5 rounded-full border border-ink/15" style={{ backgroundColor: c.hex }} />)}
                    </span>
                  ) : null}
                </span>
                {cloth && gownClothPatterned(cloth) ? <span className="flex-none rounded-full bg-ink/10 px-2 py-0.5 text-sn-xs font-semibold text-ink/80">Pattern</span> : null}
              </button>
            );
          })}
        </div>
      </Sheet>
    </div>
  );
}
