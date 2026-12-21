/** The bag studio engine, typed. Import this only from a lazily loaded client chunk (`bag-figure-3d.tsx`). */
import { mountBagStudio as mount } from './engine';
import type { MountBagStudio } from './types';

export const mountBagStudio: MountBagStudio = mount;
export type { BagStudio, BagStudioOptions, BagStudioView } from './types';
