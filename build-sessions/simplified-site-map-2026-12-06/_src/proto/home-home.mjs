// My Home › Home, small for now: the place the event's Back arrow returns to. The approved drawing is
// prototypes/my_home_simpler_2026-12-02/ (2 Dec: My Home is a home of its own, with its own bar Home · People · Memories · Discover).
// The other three tabs and My Home's own pages come with the next part of this prototype.
import * as K from './kit.mjs';
const { a, btn, row, ic } = K;
const S = K.SAMPLE;
export const tab = {
  name: 'Home', title: 'Yours', sub: `<span class="q">${K.count('home-events')} events</span>`,
  body: `${K.list('home-events', [
    K.item(a(row({ t: S.event, s: `You organise this · ${S.type} · ${S.date} · ${S.daysToGo} days`, chev: true }), K.go('host:Today'))),
    K.item(a(row({ t: 'Ana &amp; Miguel', s: 'You are invited · Sat, Mar 13, 2027', chev: true }), K.toast('A guest opens the Event Hub from the invitation link. That path comes with the next part.'))),
  ])}<div class="rowf">${a(btn('Create an event', { icon: 'plus', rank: 'main' }), K.toast('Starting an event comes with the next part of this prototype.'))}</div>`,
};
