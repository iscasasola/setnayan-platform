import { DeniedState } from '@/app/_components/states/denied-state';
import { PageMasthead } from '@/app/_components/page-masthead';
import { PART_CLOSED_TITLE, type ClosablePart } from '@/lib/part-closed.server';
import { DELEGATE_AREA_LABEL } from '@/lib/delegate-areas';

/** What a person reads on a page of a part the hosts keep Off for them (`partIsClosed`). */
export function PartClosed({ part }: { part: ClosablePart }) {
  return (
    <section className="sn-col max-w-none space-y-6" data-part-closed={part}>
      <PageMasthead id={`${part}-closed`} title={part === 'papers' ? 'Paperwork' : DELEGATE_AREA_LABEL[part]} />
      <DeniedState title={PART_CLOSED_TITLE[part]} scopedTo="the hosts and anyone they share it with" askPerson="the hosts" />
    </section>
  );
}
