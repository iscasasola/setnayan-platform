import type { ReactNode } from 'react';
import { PALETTE_LIMITS, PALETTE_ORDER, type RolePalette } from '@/lib/mood-board';
import { liveByPart, type PartFinalizationRecord } from '@/lib/moodboard-finalization-rows';
import { RENDER_PARTS } from '@/lib/moodboard-render-parts';
import { TemplateEmpty, TemplateRow, TemplateRows, TemplateSection } from '@/app/_components/template-rows';

export type MoodBoardReadFacts = {
  themeName: string | null;
  themeDescription: string | null;
  palette: RolePalette;
  finalizations: readonly PartFinalizationRecord[];
  /** Null = they couldn't be read. */
  dressLists: { dos: readonly string[]; donts: readonly string[] } | null;
  reception: ReadonlyArray<{ id: string; label: string; value: string }>;
  photos: ReadonlyArray<{ part: string; url: string }>;
};

/**
 * 👁 THE MOOD BOARD FOR SOMEBODY WHO DOESN'T HOST (a coordinator, a helper): what the hosts chose, with no field to
 * change it. The palette, the theme and the dress code are the hosts' own (`moodBoardHostRefusal`, the question every
 * save asks), so `why` says so once, on top, instead of after a press. `photoBoard` is the shipped photo board, given
 * only to a person the hosts let change the photos; everybody else sees the photos.
 */
export function MoodBoardRead({ why, facts, photoBoard }: { why: string; facts: MoodBoardReadFacts; photoBoard: ReactNode }) {
  const rows = [
    ...PALETTE_ORDER.map((key) => ({ key: key as string, label: PALETTE_LIMITS[key].label, colors: facts.palette[key] ?? [] })),
    ...(facts.palette.custom_roles ?? []),
  ].filter((r) => r.colors.length > 0);
  const live = liveByPart(facts.finalizations);
  const agreed = RENDER_PARTS.filter((p) => live.has(p.id));
  const room = facts.reception.filter((r) => r.value);
  const byPart = [...new Set(facts.photos.map((p) => p.part))].map((part) => ({ part, urls: facts.photos.filter((p) => p.part === part).map((p) => p.url) }));

  return (
    <div data-mood-board-read="">
      <p className="text-sn-md text-ink" data-mood-board-why="">
        {why}
      </p>

      <TemplateSection label="Theme" data="mood-board-theme">
        {facts.themeName || facts.themeDescription ? (
          <TemplateRows>
            <TemplateRow title={facts.themeName ?? 'In the hosts’ words'} line={facts.themeDescription} wrap />
          </TemplateRows>
        ) : (
          <TemplateEmpty>No theme picked yet.</TemplateEmpty>
        )}
      </TemplateSection>

      <TemplateSection label="Colours" data="mood-board-colours">
        {rows.length > 0 ? (
          <TemplateRows>
            {rows.map((r) => (
              <TemplateRow
                key={r.key}
                title={r.label}
                wrap
                right={
                  <span className="flex gap-1.5">
                    {r.colors.map((hex, i) => (
                      <span key={`${hex}-${i}`} role="img" aria-label={hex} className="h-7 w-7 rounded-full border border-ink/15" style={{ backgroundColor: hex }} />
                    ))}
                  </span>
                }
              />
            ))}
          </TemplateRows>
        ) : (
          <TemplateEmpty>No colours picked yet.</TemplateEmpty>
        )}
      </TemplateSection>

      <div className="mt-[18px]">
        {photoBoard ?? (
          <TemplateSection label="Photos" data="mood-board-photos" first>
            {byPart.length > 0 ? (
              <TemplateRows>
                {byPart.map((p) => (
                  <li key={p.part} className="space-y-2 py-3">
                    <b className="block text-[15px] font-semibold text-ink">{p.part}</b>
                    <span className="flex flex-wrap gap-2">
                      {p.urls.map((url) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={url} src={url} alt={p.part} loading="lazy" className="h-28 w-28 rounded-lg object-cover" />
                      ))}
                    </span>
                  </li>
                ))}
              </TemplateRows>
            ) : (
              <TemplateEmpty>No photos yet.</TemplateEmpty>
            )}
          </TemplateSection>
        )}
      </div>

      <TemplateSection label="Dress code" data="mood-board-dress">
        {facts.dressLists === null ? (
          <p role="alert" className="py-3 text-sn-md text-ink">
            The do’s and don’ts didn’t load just now. Reload in a moment.
          </p>
        ) : facts.dressLists.dos.length + facts.dressLists.donts.length > 0 ? (
          <TemplateRows>
            {facts.dressLists.dos.length > 0 ? <TemplateRow title="Do’s" line={facts.dressLists.dos.join(' · ')} wrap /> : null}
            {facts.dressLists.donts.length > 0 ? <TemplateRow title="Don’ts" line={facts.dressLists.donts.join(' · ')} wrap /> : null}
          </TemplateRows>
        ) : (
          <TemplateEmpty>No do’s and don’ts yet.</TemplateEmpty>
        )}
      </TemplateSection>

      <TemplateSection label="Reception" data="mood-board-reception">
        {room.length > 0 ? (
          <TemplateRows>
            {room.map((r) => (
              <TemplateRow key={r.id} title={r.label} line={r.value} wrap />
            ))}
          </TemplateRows>
        ) : (
          <TemplateEmpty>The reception isn’t designed yet.</TemplateEmpty>
        )}
      </TemplateSection>

      {agreed.length > 0 ? (
        <TemplateSection label="Agreed with a supplier" data="mood-board-agreed">
          <TemplateRows>
            {agreed.map((p) => (
              <TemplateRow key={p.id} title={p.label} line={live.get(p.id)!.state === 'agreed' ? 'Agreed' : 'Waiting for the supplier'} />
            ))}
          </TemplateRows>
        </TemplateSection>
      ) : null}
    </div>
  );
}
