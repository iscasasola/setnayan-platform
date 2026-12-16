## 2026-12-13 · design: the shared building blocks follow the Polish checklist

Owner: existing pages adapt through the shared pieces. **Held until after 18 Dec.**

- 15 · the one shell (`front-door.css`), the supplier frame pane, the inspector and the tooltip use `svh` instead of `vh`; the supplier ground is `min-h-svh`. The phone drawer keeps `dvh` (it tracks the bar). Desktop does not move.
- 11 · the house keyboard ring now also reaches `role` option, radio, checkbox, menuitemradio and menuitemcheckbox.
- 7 · `.sn-code` (DM Mono, the one shipped face with a slashed zero, plus `tabular-nums slashed-zero`); `code`, `kbd` and `samp` wear it by default; the Panood stream key uses it.
- 13 · a `text-sn-*` size up to 19 px never draws below weight 400.
- 16 · `.sn-shadow-tint`: cards on a coloured surface take its hue (`--shadow-tint`, default the deepest decision shade); light only, dark keeps its black depth.
- 17 · `.sn-quote` hangs the opening mark (`hanging-punctuation: first`, -0.4em indent fallback); the shop's pinned review uses it.
- Lab `/dev/polish-lab` (before/after).

SPEC IMPACT: None.
