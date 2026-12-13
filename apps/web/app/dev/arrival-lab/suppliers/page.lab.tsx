import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { LabPlainPage } from '../shell';

export default async function ArrivalLabSuppliers() {
  if (process.env.NODE_ENV === 'production') notFound();
  await connection();
  await new Promise((r) => setTimeout(r, 1200));
  return <LabPlainPage title="Suppliers" />;
}
