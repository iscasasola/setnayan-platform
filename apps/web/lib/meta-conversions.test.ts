/**
 * meta-conversions.test.ts — the rules of what Meta is told (lib/meta-conversions.ts · DECISION_LOG 2026-12-05).
 * The "nothing in the browser, one sender, three doors" half lives in app/_components/essential-cookies-only.test.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  META_EVENT_NAME,
  buildMetaEvent,
  cameFromMetaAd,
  normaliseEmail,
  shouldReportToMeta,
} from '@/lib/meta-conversions';
import { decodeFirstTouch } from '@/lib/signup-source';
import type { FirstTouch } from '@/lib/signup-source';

const touch = (t: Partial<FirstTouch>): FirstTouch => ({
  utmSource: null,
  utmMedium: null,
  utmCampaign: null,
  fbclidPresent: false,
  ...t,
});
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

test('only a Meta-ad arrival counts: an fbclid, or a utm_source that names Meta', () => {
  assert.equal(cameFromMetaAd(touch({ fbclidPresent: true })), true);
  for (const s of ['facebook', 'fb', 'instagram', 'ig', 'meta']) assert.equal(cameFromMetaAd(touch({ utmSource: s })), true, s);
  assert.equal(cameFromMetaAd(touch({ utmSource: 'google' })), false);
  assert.equal(cameFromMetaAd(touch({ utmSource: 'tiktok', utmCampaign: 'facebook' })), false, 'only the source word decides');
  assert.equal(cameFromMetaAd(null), false, 'no first-touch cookie (an organic visit) is never reported');
  // Through the real cookie codec, as the sender reads it.
  assert.equal(cameFromMetaAd(decodeFirstTouch('facebook|paid|dec10|0')), true);
  assert.equal(cameFromMetaAd(decodeFirstTouch('||launch|0')), false);
});

test('all three gates must pass: configured, a web browser, a Meta-ad arrival', () => {
  const ad = touch({ fbclidPresent: true });
  assert.equal(shouldReportToMeta({ configured: true, shell: 'web', touch: ad }), true);
  assert.equal(shouldReportToMeta({ configured: false, shell: 'web', touch: ad }), false, 'off until the owner sets the key');
  assert.equal(shouldReportToMeta({ configured: true, shell: 'mobile', touch: ad }), false, 'never from the phone app (ATT)');
  assert.equal(shouldReportToMeta({ configured: true, shell: 'desktop', touch: ad }), false, 'never from the desktop app');
  assert.equal(shouldReportToMeta({ configured: true, shell: 'web', touch: null }), false, 'never an organic visit');
});

test('the note carries only hashed ids, the IP and the browser string — never the email itself', () => {
  const ev = buildMetaEvent({
    moment: 'account_made',
    key: 'u-1',
    userId: 'u-1',
    email: '  Ana.Reyes@Example.com ',
    ip: '203.0.113.7',
    userAgent: 'Mozilla/5.0',
    sourceUrl: 'https://www.setnayan.com',
    nowSeconds: 1_765_000_000.9,
  });
  assert.equal(ev.event_name, 'CompleteRegistration');
  assert.equal(ev.event_time, 1_765_000_000);
  assert.equal(ev.action_source, 'website');
  assert.deepEqual(ev.user_data.em, [sha('ana.reyes@example.com')], 'Meta normalisation: trimmed, lower-case, then SHA-256');
  assert.deepEqual(ev.user_data.external_id, [sha('u-1')]);
  assert.deepEqual(Object.keys(ev).sort(), ['action_source', 'event_id', 'event_name', 'event_source_url', 'event_time', 'user_data']);
  assert.deepEqual(Object.keys(ev.user_data).sort(), ['client_ip_address', 'client_user_agent', 'em', 'external_id']);
  const wire = JSON.stringify(ev);
  assert.doesNotMatch(wire, /ana|reyes|example\.com|u-1"/i, 'no readable email or raw user id leaves');
});

test('one stable event id per moment and key, so a retry counts once', () => {
  const base = { userId: 'u-2', email: null, ip: null, userAgent: 'UA', sourceUrl: 'https://www.setnayan.com', nowSeconds: 1 };
  const a = buildMetaEvent({ ...base, moment: 'event_started', key: 'ev-9' });
  const b = buildMetaEvent({ ...base, moment: 'event_started', key: 'ev-9', nowSeconds: 99 });
  assert.equal(a.event_id, b.event_id);
  assert.equal(a.event_id, `event_started:${sha('ev-9').slice(0, 32)}`, 'the raw event id never leaves');
  assert.equal(a.event_name, 'Lead');
  assert.equal(buildMetaEvent({ ...base, moment: 'shop_opened', key: 'shop-3' }).event_name, 'SubmitApplication');
  assert.equal(a.user_data.em, undefined, 'an anonymous draft has no email: none is invented');
  assert.equal(a.user_data.client_ip_address, undefined, 'a missing IP is left out, not sent empty');
});

test('the three moments map to Meta standard events, and nothing else is reportable', () => {
  assert.deepEqual(META_EVENT_NAME, { account_made: 'CompleteRegistration', event_started: 'Lead', shop_opened: 'SubmitApplication' });
  assert.equal(normaliseEmail('not-an-email'), null);
  assert.equal(normaliseEmail(undefined), null);
});
