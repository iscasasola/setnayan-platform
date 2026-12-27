import type { ReactElement } from 'react';
import { PageMasthead } from '@/app/_components/page-masthead';
import { limitedHelperRefusal } from '@/lib/host-gate';
import { LIMITED_HELPER_CHECK_FAILED } from '@/lib/limited-helper-gate';
import { HostsKeepThis } from './hosts-keep-this';
import { ReadRefusedNotice } from './read-refused-notice';

/**
 * What a page that belongs to the hosts shows to a helper with a seat of their own: whose it is, in the words of
 * `HostsKeepThis`. Null for the hosts and for the coordinator who works for them: the page goes on. Asks the question the
 * page's own actions ask (`limitedHelperRefusal(…, null)`), so the screen and the server give one answer; a check that did
 * not answer says so, never "not yours".
 */
export async function hostsOnlyPage(eventId: string, words: { title: string; kicker: string; why: string }): Promise<ReactElement | null> {
  const refusal = await limitedHelperRefusal(eventId, null);
  if (refusal === null) return null;
  if (refusal === LIMITED_HELPER_CHECK_FAILED) return <AccessUnread title={words.title} />;
  return <HostsKeepThis {...words} />;
}

/** The seat could not be read just now. */
export function AccessUnread({ title }: { title: string }) {
  return (
    <section className="sn-col space-y-6">
      <PageMasthead title={title} />
      <ReadRefusedNotice what="what you can open on this event" />
    </section>
  );
}
