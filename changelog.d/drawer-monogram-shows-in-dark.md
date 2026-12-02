## 2026-12-01 · fix(monogram): the couple's logo stays visible in dark mode

The phone ☰ drew an empty band above the event's name. It was the couple's own logo (the custom-mark branch of
`EventMonogram`): its near-black ink sat on `bg-cream`, which `html.dark` turns into the page colour. The chip now
takes `dark:bg-paper-deep`, the plate paper that never darkens, so the logo reads in the ☰, the rail and every other
app place that shows it. The guest Event Hub is never dark and is unchanged. Guarded by
`lib/the-monogram-plate-stays-light.test.ts`, which also fails if `html.dark` ever re-points `--color-paper-deep`.

SPEC IMPACT: None
