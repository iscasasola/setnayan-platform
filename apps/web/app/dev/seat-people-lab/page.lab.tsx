/**
 * /dev/seat-people-lab — the REAL Guests › Seats › List (`seat-list.tsx`) with its People-step table sheet (seat plan
 * PR D): search anyone with Move here, Group / Role, Seat all here. Fixture tables and guests, edit held; moves happen in
 * memory only, nothing is written. Dev only — 404s in production (first statement).
 */
import { notFound } from 'next/navigation';
import { LabSeatPeople } from './lab-seat-people';

export default function SeatPeopleLab() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <LabSeatPeople />;
}
