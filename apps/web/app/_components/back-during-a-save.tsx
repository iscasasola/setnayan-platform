'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { watchBackDuringASave } from '@/lib/back-during-a-save';

/** 🔙 Mounted once in `Providers`: a Back while a save is out reads the page again (lib/back-during-a-save.ts). */
export function BackDuringASave() {
  const router = useRouter();
  useEffect(() => watchBackDuringASave(window, () => router.refresh()), [router]);
  return null;
}
