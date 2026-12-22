/** The bouquet studio engine, typed. Import this only from a lazily loaded client chunk (`bouquet-figure-3d.tsx`). */
import { mountBouquetStudio as mount } from './engine';
import type { MountBouquetStudio } from './types';

export const mountBouquetStudio: MountBouquetStudio = mount;
export type { BouquetStudio, BouquetStudioOptions, BouquetStudioView } from './types';
