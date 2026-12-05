/**
 * work-sections.ts — the three sections of Admin › Work that the top bar's SLA pill lands on (5 Dec 2026). Neutral
 * module: the server layout, the server feed and the client link all read it (a constant exported from a 'use client'
 * file reaches a server component as a reference, not a value). 🔒 app/admin/the-sla-pill-lands-on-its-queues.test.ts
 */
export const WORK_PATH = '/admin/work';
export const WORK_SECTIONS = {
  overdue: 'needs-attention',
  dueSoon: 'also-waiting',
  unread: 'unread',
} as const;
export type WorkSection = (typeof WORK_SECTIONS)[keyof typeof WORK_SECTIONS];
