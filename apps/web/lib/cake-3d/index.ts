/** The cake studio engine, typed. Import this only from a lazily loaded client chunk (`cake-figure-3d.tsx`). */
import { mountCakeStudio as mount } from './engine';
import type { MountCakeStudio } from './types';

export const mountCakeStudio: MountCakeStudio = mount;
export type { CakeStudio, CakeStudioOptions, CakeFlowingKind } from './types';
