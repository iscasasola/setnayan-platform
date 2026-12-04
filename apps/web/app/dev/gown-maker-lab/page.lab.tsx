/**
 * /dev/gown-maker-lab — the Gown Maker's stage on fixture numbers (prototypes/gown_maker_2026-11-27/gown_maker_v186.html):
 * no sign-in, no database. DEV-ONLY: production builds never compile it (`the-lab-never-ships.test.ts`).
 *
 *   ?view=body                the mannequin and her numbers: change any number and watch her change (default)
 *   ?view=designer            the bride's flow (A9): measurements, fine-tune with Skip, the design steps, undo, units
 *                             (Carmina: &body=design opens on the design; &guides=1 a SAMPLE shop logo; &scene=evening the floor logo off)
 *   ?view=send                the send (A10): the picture, the design in words, the privacy line, Send (a sample shop)
 *   ?view=faceless            front and side together: the faceless check
 *   ?view=scenes              the six lighting scenes side by side
 *   ?view=fallback            a phone that cannot draw 3D
 *   ?view=dress               the gown on her: silhouette, neckline, fabric, colour, length, train
 *   ?view=fabrics             v207: the fabric feel, eight sample gowns side by side
 *   ?view=roles               role looks: one role's seat-plan outfits as Gown Maker designs (&fx=bride · ninang · bridesmaid · flowergirl · guestw)
 *   ?view=surface             part 3: the fabric surfaces (&fx=effects · saver · still · others · photo · time, &body=thin · default · severe; time: &body=effects · others)
 *   ?view=wayin               the way in and the share QR (drawing gown_maker_way_in_2026-12-03): &fx=cards · maker ·
 *                             maker-loading · maker-failed · tray-couple · tray-vendor · send · send-anon · share ·
 *                             share-loading · share-making · share-done · share-empty · share-failed · landing-out · landing-in ·
 *                             landing-ghost · landing-unread · lock-used · look-unread · look-gone
 *   ?view=silhouettes         A-line, ball gown, mermaid and sheath side by side (&body=thin · default · severe)
 *   &scene=<id>               studio · morning · afternoon · sunset · evening · indoor
 *   &guides=1                 the measuring-tape guides (bust, underbust, waist, hips)
 *
 * Every number here is a SAMPLE body, never a person's.
 */
import { notFound } from 'next/navigation';
import { siteOrigin } from '@/lib/site-origin';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function GownMakerLabPage(props: Props) {
  if (process.env.NODE_ENV === 'production') notFound();
  else {
    const { default: Lab } = await import('./lab');
    const sp = await props.searchParams;
    const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : null);
    // B6 draws the shipped QrCard: the sample code is drawn here, on the server, like `op:'share_qr'` draws it.
    // The one app address (lib/site-origin.ts), read here on the server and handed down, so both sides draw the same.
    const origin = siteOrigin();
    const qrSvg =
      one('view') === 'wayin' && one('fx') === 'share-done'
        ? await (await import('@/lib/qr')).renderUrlQrSvg(`${origin}/sample/invite?cat=attire&et=wedding&look=00000000-0000-4000-8000-000000000001`)
        : null;
    return <Lab view={one('view') ?? 'body'} scene={one('scene') ?? 'studio'} guides={one('guides') === '1'} body={one('body') ?? 'default'} fx={one('fx')} qrSvg={qrSvg} origin={origin} />;
  }
}
