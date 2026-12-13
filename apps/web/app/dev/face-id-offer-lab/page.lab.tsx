/**
 * /dev/face-id-offer-lab — "Sign in faster next time with Face ID?" (owner, 13 Dec 2026; plan #8879 § 5.3, P6o) on
 * the SHIPPED sheet, with a stand-in passkey API: no sign-in, no database. Walk it at 375 px, light and dark.
 */
import { notFound } from 'next/navigation';
import { FaceIdOfferLabStage } from './stage';

export default function FaceIdOfferLabPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <FaceIdOfferLabStage />;
}
