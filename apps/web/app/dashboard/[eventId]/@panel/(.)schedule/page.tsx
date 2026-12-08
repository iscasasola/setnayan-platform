/**
 * The SAME page as /dashboard/[eventId]/schedule — its own module, never a second page (`lib/event-panels.ts`), run inside
 * the panel so a `notFound()` it throws stays in the panel (`staysInPanel`, app/_components/panels/panel-page.tsx).
 */
import { staysInPanel } from '@/app/_components/panels/panel-page';
import Page from '../../schedule/page';

export default staysInPanel(Page);
