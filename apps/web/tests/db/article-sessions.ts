/**
 * Sessions and writes for the Articles DB tests (Stages 1–5 of Articles like Reddit). The browser reaches these
 * tables through the visitor's own session, so every test writes AS that visitor: `authenticated` with their
 * `auth.uid()`, or `anon`; `asOwner()` is the privileged role (the service role, a migration, an import).
 */
import type { PGlite } from '@electric-sql/pglite';
import { setAuthUid } from './replay-migrations';

export type Post = { chapter_id: string; public_id: string; held: boolean };
export type Reply = { reply_id: string; held: boolean };

export function articleSessions(db: PGlite) {
  async function asOwner(): Promise<void> {
    await db.exec(`RESET ROLE`).catch(() => {});
    await setAuthUid(db, null);
    await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`);
  }
  async function asUser(uid: string): Promise<void> {
    await asOwner();
    await setAuthUid(db, uid);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
    await db.exec(`SET ROLE authenticated`);
  }
  async function asAnon(): Promise<void> {
    await asOwner();
    await db.query(`SELECT set_config('request.jwt.claim.role', 'anon', false)`);
    await db.exec(`SET ROLE anon`);
  }
  async function signUp(email: string, accountType: 'vendor' | 'customer'): Promise<string> {
    await asOwner();
    const r = await db.query<{ id: string }>(
      `INSERT INTO auth.users (email, raw_user_meta_data)
       VALUES ($1, jsonb_build_object('account_type', $2::text)) RETURNING id`,
      [email, accountType],
    );
    return r.rows[0]!.id;
  }
  /** The database's own refusal text, or null when the statement went through. */
  async function refusal(run: () => Promise<unknown>): Promise<string | null> {
    try {
      await run();
      return null;
    } catch (e) {
      return (e as Error).message;
    } finally {
      await asOwner();
    }
  }
  async function post(uid: string, title: string, body: string, anonymous: boolean, status = 'published'): Promise<Post> {
    await asUser(uid);
    const r = await db.query<Post>(
      `INSERT INTO public.creator_chapters (user_id, title, kind, body, status, published_at, posted_anonymously)
       VALUES ($1, $2, 'wedding', $3, $4, now() - interval '1 minute', $5)
       RETURNING chapter_id, public_id, held_at IS NOT NULL AS held`,
      [uid, title, body, status, anonymous],
    );
    await asOwner();
    return r.rows[0]!;
  }
  async function reply(uid: string, chapterId: string, body: string, anonymous: boolean, parentReplyId: string | null = null): Promise<Reply> {
    await asUser(uid);
    const r = await db.query<Reply>(
      `INSERT INTO public.creator_chapter_replies (chapter_id, user_id, body, posted_anonymously, parent_reply_id)
       VALUES ($1, $2, $3, $4, $5) RETURNING reply_id, held_at IS NOT NULL AS held`,
      [chapterId, uid, body, anonymous, parentReplyId],
    );
    await asOwner();
    return r.rows[0]!;
  }
  async function visible(table: string, idCol: string, id: string): Promise<boolean> {
    const r = await db.query(`SELECT 1 FROM public.${table} WHERE ${idCol} = $1`, [id]);
    return r.rows.length === 1;
  }
  return { asOwner, asUser, asAnon, signUp, refusal, post, reply, visible };
}
