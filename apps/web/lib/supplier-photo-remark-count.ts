/**
 * How many supplier photos one "Refresh photo marks" press redraws (owner 2026-12-04). Its own file so the admin
 * button (a client component) can say the number without importing the server-only job
 * (`lib/supplier-photo-remark-run.server.ts`). Small enough that one press stays well inside a server function's time.
 */
export const REMARKS_PER_PRESS = 10;
