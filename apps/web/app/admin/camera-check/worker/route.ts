import { requireAdmin } from '@/lib/admin/require-admin';
import { cameraCheckOpen, cameraCheckWorker } from '@/lib/admin/camera-check';

/** 📷 The camera check's own small worker: admins only, for one check (`lib/admin/camera-check.ts`). */
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  await requireAdmin();
  if (!cameraCheckOpen()) return new Response('Not found', { status: 404 });
  return new Response(cameraCheckWorker(), { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'private, no-store' } });
}
