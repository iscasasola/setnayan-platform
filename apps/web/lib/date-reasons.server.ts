import 'server-only';

import { datePageVoice } from '@/lib/date-page-voice';
import { resolveProfileByEvent } from '@/lib/event-type-profile';

/**
 * Does this event keep the reasons of its date (`events.auspicious_reasons`)? They are a wedding's own words (its rite,
 * its lucky days), so a wedding does and any other event saves none. Asked by every writer that locks a date.
 */
export async function keepsDateReasons(eventId: string): Promise<boolean> {
  return datePageVoice(await resolveProfileByEvent(eventId)) === 'wedding';
}
