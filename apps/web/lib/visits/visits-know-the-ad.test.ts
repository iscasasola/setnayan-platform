/**
 * A visit is counted under the ad that brought it (owner 2026-12-02: "collect the data for analysis").
 * adOfVisit reads the landing URL's utm_campaign first, else the 7-day first-touch cookie.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adOfVisit } from './visit-capture';
import { encodeFirstTouch } from '@/lib/signup-source';

const cookie = encodeFirstTouch({ utmSource: 'facebook', utmMedium: 'paid', utmCampaign: 'ad-su3ajax5', fbclidPresent: true });

test('the landing URL names the ad', () => {
  assert.equal(adOfVisit(new URLSearchParams('utm_source=facebook&utm_campaign=ad-bdhtrffg'), undefined), 'ad-bdhtrffg');
});

test('a later page with no utm still counts under the ad, from the first-touch cookie', () => {
  assert.equal(adOfVisit(new URLSearchParams(''), cookie), 'ad-su3ajax5');
});

test('the landing URL wins over an older cookie', () => {
  assert.equal(adOfVisit(new URLSearchParams('utm_campaign=ad-new'), cookie), 'ad-new');
});

test('no tagged link and no cookie → no ad', () => {
  assert.equal(adOfVisit(new URLSearchParams('q=hello'), undefined), '');
  assert.equal(adOfVisit(new URLSearchParams(''), 'garbage'), '');
});

test('🔒 a hand-edited cookie is cleaned to our word shape', () => {
  assert.equal(adOfVisit(new URLSearchParams(''), 'facebook|paid|AD Su3<script>|0'), 'adsu3script');
});
