/**
 * 📰 RULES (owner 8 Dec 2026): the post limit is set here; the comment and hold rules are the owner's, held by the
 * database, so they are only read here.
 */
import { REPLY_EDIT_MINUTES } from '@/lib/article-thread';
import { DESK_LATE_HOURS, deskHref, type DeskParams } from '@/lib/articles-desk';
import type { DeskAct } from '@/lib/articles-desk-acts';
import type { ArticlesPostLimit } from '@/lib/platform-settings';
import { Badge } from '@/app/_components/badge';
import { DeskFacts, DeskFailed } from './desk-bits';
import { PostLimitButton } from './post-limit';

function Rules({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="sn-frame p-5">
      <h2 className="pb-3 text-sn-lg font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

export function RulesView({ limit, params, act }: { limit: ArticlesPostLimit; params: DeskParams; act: DeskAct }) {
  const open = limit.read && limit.postsPerWindow !== null && limit.windowMinutes !== null;
  return (
    <div className="max-w-3xl space-y-4 pt-2" data-desk-rules="">
      {!limit.read ? (
        <DeskFailed broke="Couldn’t read the post limit, so it can’t be changed right now." still="Nothing changed." retryHref={deskHref(params)} />
      ) : (
        <Rules title="Posting">
          <DeskFacts
            rows={[
              { name: 'Posting', value: <Badge tone={open ? 'ok' : 'wait'}>{open ? 'Open' : 'Paused'}</Badge> },
              { name: 'Post limit, for one account', value: <PostLimitButton act={act} posts={limit.postsPerWindow} minutes={limit.windowMinutes} look="row" /> },
            ]}
          />
          {open ? null : <p className="pt-3 text-sn-base text-ink/70">Nobody can publish a post until the limit is set. Comments and replies still work.</p>}
        </Rules>
      )}
      <Rules title="Comments and replies">
        <DeskFacts
          rows={[
            { name: 'Next comment on the same post', value: 'After someone answers' },
            { name: 'Replies under a comment', value: 'No limit' },
            { name: 'Time to edit your words', value: `${REPLY_EDIT_MINUTES} minutes` },
          ]}
        />
        <p className="pt-3 text-sn-md text-ink/70">The owner’s rule, 6 Dec 2026. It can’t be changed here.</p>
      </Rules>
      <Rules title="Held for a quick look">
        <DeskFacts
          rows={[
            { name: 'What is held', value: 'Anonymous, and it names a shop' },
            { name: 'A shop is named by', value: 'Its name of 4 letters or more, or its page link' },
            { name: 'Look within', value: `${DESK_LATE_HOURS} hours` },
          ]}
        />
      </Rules>
    </div>
  );
}

/** Stands on every desk view while the limit is not set, because until then nobody can post. */
export function PausedNote({ limit, act }: { limit: ArticlesPostLimit; act: DeskAct }) {
  if (!limit.read || (limit.postsPerWindow !== null && limit.windowMinutes !== null)) return null;
  return (
    <div role="status" className="sn-frame mb-3 mt-2 flex flex-wrap items-center gap-3 p-4" data-desk-paused="">
      <p className="min-w-0 flex-1 basis-56 text-sn-base text-ink">
        <b className="font-semibold">Posting is paused.</b> The post limit is not set.
      </p>
      <PostLimitButton act={act} posts={limit.postsPerWindow} minutes={limit.windowMinutes} look="set" />
    </div>
  );
}
