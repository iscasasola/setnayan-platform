import { PLAN_GROUPS } from './wedding-plan-groups';

/** The money buckets' ids and names: pure, so a browser component reads them without `budget-truth.ts`'s server reads. */
export const OTHER_BUCKET = 'other';
export const SETNAYAN_BUCKET = 'setnayan_services';

const BUCKET_LABEL: Record<string, string> = {
  [OTHER_BUCKET]: 'Other',
  [SETNAYAN_BUCKET]: 'Setnayan services',
};
for (const group of PLAN_GROUPS) BUCKET_LABEL[group.id] = group.label;

export function bucketLabel(bucketId: string): string {
  return BUCKET_LABEL[bucketId] ?? bucketId;
}
