import { Sk } from '@/components/skeletons';

/** The countdown page's own wait: its title, the photo grid, and the still — only what the page draws. */
export default function Loading() {
  return (
    <div className="sn-col space-y-6 py-8" aria-busy="true">
      <Sk className="h-8 w-56" />
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {Array.from({ length: 10 }, (_, i) => (
          <Sk key={i} className="aspect-square w-full" />
        ))}
      </div>
      <Sk className="aspect-video w-full" />
    </div>
  );
}
