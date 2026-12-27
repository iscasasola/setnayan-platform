'use client';

/** The scanner camera's sheets, on the one house Sheet (moved out of `supplier-scan-camera.tsx` unchanged, 27 Dec 2026). */
import { useId, type ReactNode } from 'react';
import { Sheet } from '@/app/_components/sheet';
import type { PickSheet } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu-place';

/** One of the camera's sheets: the house Sheet, a title over one short line. No history entry of its own (see above). */
export function ScanSheet({ open, onClose, title, line, data, children }: { open: boolean; onClose: () => void; title: string; line?: string; data: string; children: ReactNode }) {
  const id = useId();
  return (
    <Sheet open={open} onClose={onClose} labelledById={id} backCloses={false}>
      <div className="px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-2" data-supplier-scan-sheet={data}>
        <h3 id={id} className="pr-12 text-sn-2xl font-bold text-ink">
          {title}
        </h3>
        {line ? <p className="mb-2 mt-0.5 text-sn-md text-ink-soft">{line}</p> : <div className="mb-2" />}
        {children}
      </div>
    </Sheet>
  );
}

/** The service list opens as the house sheet, over the camera (PickMenu's own sheet hand-off, under 1024 px). */
export const serviceSheet: PickSheet = ({ label, onClose, children }) => <ServiceSheet label={label} onClose={onClose}>{children}</ServiceSheet>;

function ServiceSheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const id = useId();
  return (
    <Sheet open onClose={onClose} labelledById={id} backCloses={false}>
      <div className="flex flex-col gap-2 px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-2" data-supplier-scan-sheet="service">
        <h3 id={id} className="pr-12 text-sn-2xl font-bold text-ink">
          {label}
        </h3>
        {children}
      </div>
    </Sheet>
  );
}
