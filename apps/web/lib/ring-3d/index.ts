/** The ring studio engine, typed. Import this only from a lazily loaded client chunk (`ring-figure-3d.tsx`). */
import { mountRingStudio as mount } from './engine';
import type { MountRingStudio } from './types';

export const mountRingStudio: MountRingStudio = mount;
export type { RingFit, RingHandFits, RingLook, RingStill, RingStudio, RingStudioOptions } from './types';
