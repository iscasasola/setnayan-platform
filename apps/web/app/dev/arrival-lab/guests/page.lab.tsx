import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { LabGuestsPage } from '../shell';

/** The fresh Guest list, ~1.5 s after the tap (measured on prod, 10 Dec 2026). */
export default async function ArrivalLabGuests() {
  if (process.env.NODE_ENV === 'production') notFound();
  await connection();
  await new Promise((r) => setTimeout(r, 1500));
  return <LabGuestsPage />;
}
