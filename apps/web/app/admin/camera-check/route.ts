import { requireAdmin } from '@/lib/admin/require-admin';
import { cameraCheckOpen, cameraCheckStart } from '@/lib/admin/camera-check';

/** 📷 The iPhone camera check's start page: admins only, for one check (`lib/admin/camera-check.ts`). */
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  await requireAdmin();
  if (!cameraCheckOpen()) return new Response('Not found', { status: 404 });
  return new Response(cameraCheckStart(), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
}
