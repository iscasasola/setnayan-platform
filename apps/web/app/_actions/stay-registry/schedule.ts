import 'server-only';
import type { ScheduleStayDoor } from '@/lib/stay-doors/schedule';
import { eventScreen, type StayWords } from '@/lib/save-in-place';
import { applyActivityPicks, toggleActivityPick } from '@/app/dashboard/[eventId]/schedule/activity-picks-actions';
import { saveHostAnswers } from '@/app/dashboard/[eventId]/schedule/question-answers-actions';
import { sendStageNoteFromEvent } from '@/app/dashboard/[eventId]/schedule/stage-note-actions';
import { parseNoteFlash } from '@/app/dashboard/[eventId]/schedule/_components/note-flash';
import { STAGE_NOTE_SAID } from '@/lib/stage-notes';
import { kind, type Door } from './_door';

/** Schedule's refusals in the page's own words (`host-questions.tsx` · `tell-the-host.tsx`'s banners). */
const SCHEDULE_WORDS: StayWords = {
  within: [eventScreen('schedule')],
  refuse: (q) =>
    q.get('host_answers') === 'error'
      ? 'We couldn’t save every answer. Nothing you typed before was lost — please try again.'
      : q.get('note') === 'error'
        ? STAGE_NOTE_SAID.error
        : q.get('picks') === 'check'
          ? 'Something went wrong while adding those. Check your timeline before you press again, so nothing is on it twice.'
        : q.get('picks') === 'some'
          ? 'We couldn’t add every segment. The ones that did are on your timeline — press again for the rest.'
          : q.get('picks') === 'error'
            ? 'That didn’t save just now. Please try again.'
            : null,
  // A sent note says so under its box: the sheet stays open, and nothing else on it answers the press.
  note: (q) => {
    const sent = parseNoteFlash(q.get('note'));
    return sent ? STAGE_NOTE_SAID[sent] : null;
  },
};
const schedule = kind(SCHEDULE_WORDS, 'schedule');

export const SCHEDULE: Readonly<Record<ScheduleStayDoor, Door>> = {
  'schedule.toggleActivityPick': schedule(toggleActivityPick),
  'schedule.applyActivityPicks': schedule(applyActivityPicks),
  'schedule.saveHostAnswers': schedule(saveHostAnswers),
  'schedule.sendStageNoteFromEvent': schedule(sendStageNoteFromEvent),
};
