import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchArticlesPostLimit } from '@/lib/platform-settings';
import { logQueryError } from '@/lib/supabase/error-detect';
import { postingWait, type PostingWait } from '@/lib/article-posting-limit';

/**
 * The signed-in writer's own wait (lib/article-posting-limit.ts), read through their own session. A read that fails
 * answers null: the sheet opens as usual and the database still decides.
 */
export async function myPostingWait(supabase: SupabaseClient, userId: string): Promise<PostingWait | null> {
  const limit = await fetchArticlesPostLimit(supabase);
  if (!limit.read || !limit.postsPerWindow || !limit.windowMinutes) return null;
  const { data, error } = await supabase
    .from('creator_chapters')
    .select('published_at')
    .eq('user_id', userId)
    .eq('status', 'published')
    .gt('published_at', new Date(Date.now() - limit.windowMinutes * 60_000).toISOString())
    .order('published_at', { ascending: false })
    .limit(limit.postsPerWindow);
  if (error) {
    logQueryError('articles.myPostingWait', error);
    return null;
  }
  return postingWait(((data ?? []) as { published_at: string | null }[]).map((r) => r.published_at), limit.postsPerWindow, limit.windowMinutes);
}
