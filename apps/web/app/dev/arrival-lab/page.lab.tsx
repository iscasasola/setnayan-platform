import { notFound } from 'next/navigation';
import { LabPlainPage } from './shell';

/** Today — the tab the lab's walk starts from. */
export default function ArrivalLabToday() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <LabPlainPage title="Today" />;
}
