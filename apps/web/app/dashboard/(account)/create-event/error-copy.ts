import { EVENT_DATE_FLOOR_MESSAGE } from '@/lib/event-date-floor';

/** The answer never came: the event may be there, and a second press would make a second one. */
export const NOT_HEARD_BACK = 'We didn’t hear back. Look at your events before you press again.';

/** Why an event was not created, in words: said under the form's button, and above the picker for a code in the address. */
export const ERROR_COPY: Record<string, string> = {
  // The two outcomes of a failed write, kept apart on purpose. `create_failed`
  // means nothing survived — retrying is safe and is the right advice.
  // `create_incomplete` means a half-made event could NOT be rolled back, so
  // telling them to try again would mint a second one nobody owns.
  create_failed:
    'We couldn’t create that event. Nothing was charged — please try again.',
  create_incomplete:
    'We couldn’t finish creating that event, and part of it may have been saved. Please contact us before trying again so we don’t make a duplicate.',
  plan_next_year_failed:
    'We couldn’t set up next year’s event. Nothing was charged — please try again.',
  missing_name: 'Please give the event a name.',
  event_date_before_first_event: EVENT_DATE_FLOOR_MESSAGE,
  invalid_type:
    "That event type isn't available yet — pick one to continue.",
  missing_ceremony_type:
    'Pick a wedding type so we can match suppliers compatible with your ceremony.',
  missing_sub_type: 'Pick a tradition for the ceremony type you chose.',
  missing_secondary: 'Pick a secondary ceremony for your interfaith wedding.',
  wedding_exists:
    'You already have a wedding in planning — you can only plan one wedding at a time. Finish it first, or open it and choose “Put this away”.',
  samahan_invalid_type:
    'That event type belongs to a person, not a group — pick a community event type.',
  samahan_not_organizer:
    'Only an organizer of that group can plan its events.',
  // Copy corrected 2026-07-31: this told the user to type into “Para kanino?”,
  // a field the live create path no longer renders — the generic onboarding
  // wizard asks “Who are we celebrating?” instead, and it now surfaces this
  // same block ON that screen. Naming a field by its old label sent people
  // looking for something that is not there.
  life_event_exists:
    'That event is already in planning. Open the existing event — or start again and name a different celebrant when we ask who it’s for.',
};
