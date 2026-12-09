/**
 * 🗂 A PAGE OPENED ON TOP, AS MODULES — the shipped page, and the skeleton and layout it already has, imported (never
 * copied) through a static map an area keeps beside its table (the event's: `event-panel-pages.ts`). Shared by every
 * area that opens pages on top of a tab (`panel-page.tsx`, `use-panel-doors.ts`, `panel-frame.tsx`).
 */
type Module = Promise<{ default: unknown }>;
export type PanelModules = { page: () => Module; loading?: () => Module; layout?: () => Module };

/** What a shipped page is handed: its route params and its own search, as Next hands them. */
export type PanelPageProps = {
  params: Promise<Record<string, string>>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
