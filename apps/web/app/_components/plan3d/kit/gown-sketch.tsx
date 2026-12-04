/**
 * 👗 THE GOWN'S SMALL FIGURE — the 2D drawing the design card's picture starts from (`GownStill`), on its own: no 3D, no
 * client code, so a list thumbnail (Share a design's Design row) and a landing (the shop's shared look) can draw it for
 * free. A stored config only names what was set; every other key keeps the maker's own start.
 */
import { gownStillColour, gownStillLayers } from '@/lib/gown/still';
import { startingGownConfig, type GownConfig } from '@/lib/gown-config';

export function gownSketchConfig(config: unknown): GownConfig {
  const raw = config && typeof config === 'object' ? (config as Partial<GownConfig>) : {};
  return { ...startingGownConfig(), ...raw };
}

export function GownSketch({ design, className }: { design: GownConfig; className?: string }) {
  const colour = gownStillColour(design);
  return (
    <svg viewBox="0 0 40 56" className={className} aria-hidden="true" data-gown-sketch="">
      {gownStillLayers(design).map((l, i) => (
        <path key={i} d={l.d} fill={colour} fillOpacity={l.sheer ? 0.45 : 1} stroke="currentColor" strokeOpacity={0.35} strokeWidth={0.6} />
      ))}
    </svg>
  );
}
