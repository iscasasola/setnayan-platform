import { Sk } from '@/components/skeletons';

/** The countdown page's own wait: the photo grid and the still — only what the page draws (no title row, owner 11 Dec 2026). */
export default function Loading() {
  return (
    <div className="sn-col space-y-6 py-8" aria-busy="true">
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {Array.from({ length: 10 }, (_, i) => (
          <Sk key={i} className="aspect-square w-full" />
        ))}
      </div>
      <Sk className="aspect-video w-full" />
    </div>
  );
}
