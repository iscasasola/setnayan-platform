'use client';

import OpenShopError from '@/app/open-shop/error';

/** The real `open-shop/error.tsx`, handed the error a refused shop read throws (with a digest, as the server sends). */
export function FailLab() {
  const error = Object.assign(new Error('open-shop: could not read your shop (lab)'), { digest: '1341067551' });
  return <OpenShopError error={error} reset={() => window.location.reload()} />;
}
