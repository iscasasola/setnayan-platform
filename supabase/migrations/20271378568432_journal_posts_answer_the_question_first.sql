-- ============================================================================
-- 📰 JOURNAL POSTS ANSWER THE QUESTION FIRST
-- ============================================================================
-- Controller task, 5 Dec 2026 (Google AI Mode / query fan-out): ordinary good writing, not AI tricks. Each section of
-- a Journal post now opens with the direct answer, a heading is the question a host types where that reads naturally,
-- the obvious follow-up is answered on the same page with only what ships, and the closing link points at the live
-- feature page instead of /signup. Structure, not facts; no typed peso figure.
--
-- The Journal posts live in `creator_chapters` (imported by 20271355899662, already applied), so an applied
-- migration is never edited: the source (`lib/blog-batches/*`) carries each edit,
-- `lib/blog-batches/edits-after-import-2026-12-05.ts` lists it, and THIS migration makes the same edit in production.
-- `lib/journal-move.test.ts` proves the three agree.
--
-- 5 text edits over 2 Journal posts. Each one replaces one exact passage of one named post
-- (is_journal, by slug), and only while that passage is still there. A post an admin already rewrote, or a second
-- run, matches nothing and changes nothing.
--
-- Scope: the slugs named below, nothing else. No schema change. Idempotent.
-- ============================================================================

BEGIN;

-- A busy table: wait at most 5 s for its lock, then fail (deploy-prod fails closed; the next run applies it).
SET LOCAL lock_timeout = '5s';


-- ── wedding-seating-plan-guide-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Why assign seats at all

Free seating sounds easy and relaxed, but in practice it tends to create awkward gaps, leaves shy guests hovering at the edges, and can accidentally send the wrong message about who belongs where. It also has a habit of going wrong in exactly the ways you would not want: a half-empty table near the front, a cluster of strangers in the back, an elderly guest left standing while a group of friends saves seats. An assigned plan quietly looks after all of that for you. Everyone arrives already knowing they have a place, the honoured guests are clearly and visibly honoured, and nobody is left circling the room hoping a seat opens up before the program starts. The effort you spend arranging it now is comfort you hand to every single guest on the night — and at a Filipino wedding, where seating itself carries so much meaning, that trade is almost always worth making.

Place the honoured guests first

In a Filipino reception, certain seats carry real meaning, so you fill those before anything else and work outward from the centre. Get the places of honour right first, and the rest of the room tends to fall into place around them almost on its own. Get them wrong, and no amount of clever arranging elsewhere will quite undo the slight.$old$, $new$Should you assign seats at a Filipino wedding?

Yes, for almost every reception: assigned seats keep the front tables full, honour the right people and keep the elderly from standing. Free seating sounds easy and relaxed, but in practice it tends to create awkward gaps, leaves shy guests hovering at the edges, and can accidentally send the wrong message about who belongs where. It also has a habit of going wrong in exactly the ways you would not want: a half-empty table near the front, a cluster of strangers in the back, an elderly guest left standing while a group of friends saves seats. An assigned plan quietly looks after all of that for you. Everyone arrives already knowing they have a place, the honoured guests are clearly and visibly honoured, and nobody is left circling the room hoping a seat opens up before the program starts. The effort you spend arranging it now is comfort you hand to every single guest on the night — and at a Filipino wedding, where seating itself carries so much meaning, that trade is almost always worth making.

Who sits closest to the couple?

Both sets of parents first, then the principal sponsors and the entourage. In a Filipino reception, certain seats carry real meaning, so you fill those before anything else and work outward from the centre. Get the places of honour right first, and the rest of the room tends to fall into place around them almost on its own. Get them wrong, and no amount of clever arranging elsewhere will quite undo the slight.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-seating-plan-guide-philippines'
   AND position($old$Why assign seats at all

Free seating sounds easy and relaxed, but in practice it tends to create awkward gaps, leaves shy guests hovering at the edges, and can accidentally send the wrong message about who belongs where. It also has a habit of going wrong in exactly the ways you would not want: a half-empty table near the front, a cluster of strangers in the back, an elderly guest left standing while a group of friends saves seats. An assigned plan quietly looks after all of that for you. Everyone arrives already knowing they have a place, the honoured guests are clearly and visibly honoured, and nobody is left circling the room hoping a seat opens up before the program starts. The effort you spend arranging it now is comfort you hand to every single guest on the night — and at a Filipino wedding, where seating itself carries so much meaning, that trade is almost always worth making.

Place the honoured guests first

In a Filipino reception, certain seats carry real meaning, so you fill those before anything else and work outward from the centre. Get the places of honour right first, and the rest of the room tends to fall into place around them almost on its own. Get them wrong, and no amount of clever arranging elsewhere will quite undo the slight.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Group by comfort, and keep it flexible

The instinct is to seat everyone strictly by family line, but the better question is always who will actually enjoy sitting together. Cluster guests who already know one another or share something in common — college friends at one table, workmates at another, the titos who follow the same teleserye together. A guest surrounded by familiar faces relaxes and stays late; one stranded among strangers watches the clock. Handle the known tensions quietly too: keep estranged relatives at a comfortable distance, with no drama and no announcement. And do not finalise anything until your RSVPs are in and your headcount is firm — late confirmations and surprise plus-ones will rearrange your careful work, so build the plan somewhere you can reshuffle easily rather than redraw by hand. Once it is set, place cards or a clear seating display at the entrance let guests find their tables without a bottleneck at the door.

Arrange your tables visually and reshuffle as RSVPs change — the seating planner is free with every Setnayan account.
setnayan.com/signup$old$, $new$How do you group everyone else?

Seat people with the faces they already know. The instinct is to seat everyone strictly by family line, but the better question is always who will actually enjoy sitting together. Cluster guests who already know one another or share something in common — college friends at one table, workmates at another, the titos who follow the same teleserye together. A guest surrounded by familiar faces relaxes and stays late; one stranded among strangers watches the clock. Handle the known tensions quietly too: keep estranged relatives at a comfortable distance, with no drama and no announcement.

When should you finalise the seating plan?

Only once your RSVPs are in and your headcount is firm. Late confirmations and surprise plus-ones will rearrange your careful work, so build the plan somewhere you can reshuffle easily rather than redraw by hand. On Setnayan, a guest who declines frees their seat, Auto Arrange seats everyone who has not declined while leaving the guests you placed yourself where they are, and you can tell it to keep two guests at different tables.

How do guests find their table on the day?

Give them two ways: something printed at the entrance and something on their phone. Place cards or a clear seating display let guests find their tables without a bottleneck at the door, and on Setnayan each guest’s ticket shows their table on the day. The same plan prints table signs, place cards and a meal count per table for your caterer.

Arrange your tables visually and reshuffle as replies change.
setnayan.com/features/seat-plan$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-seating-plan-guide-philippines'
   AND position($old$Group by comfort, and keep it flexible

The instinct is to seat everyone strictly by family line, but the better question is always who will actually enjoy sitting together. Cluster guests who already know one another or share something in common — college friends at one table, workmates at another, the titos who follow the same teleserye together. A guest surrounded by familiar faces relaxes and stays late; one stranded among strangers watches the clock. Handle the known tensions quietly too: keep estranged relatives at a comfortable distance, with no drama and no announcement. And do not finalise anything until your RSVPs are in and your headcount is firm — late confirmations and surprise plus-ones will rearrange your careful work, so build the plan somewhere you can reshuffle easily rather than redraw by hand. Once it is set, place cards or a clear seating display at the entrance let guests find their tables without a bottleneck at the door.

Arrange your tables visually and reshuffle as RSVPs change — the seating planner is free with every Setnayan account.
setnayan.com/signup$old$ IN body) > 0;

-- ── how-to-handle-wedding-rsvps ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Set a deadline that gives you room

Your caterer needs a final headcount, usually one to two weeks before the wedding, and your seating plan depends on the same number. Work backwards from that date rather than guessing. Set your RSVP deadline about three to four weeks before the day — early enough that you have real time to chase the silent ones and still comfortably hit your supplier deadlines, but not so early that guests reply, forget they ever replied, and quietly assume they never did. A deadline with genuine breathing room behind it is the single best thing you can do for your own peace of mind in the final stretch. It turns what could be a last-minute, late-night panic into a manageable, predictable task you can work through calmly.$old$, $new$When should the RSVP deadline be?

Set it about three to four weeks before the wedding. Your caterer needs a final headcount, usually one to two weeks before the day, and your seating plan depends on the same number, so work backwards from that date rather than guessing. Three to four weeks out is early enough that you have real time to chase the silent ones and still comfortably hit your supplier deadlines, but not so early that guests reply, forget they ever replied, and quietly assume they never did. A deadline with genuine breathing room behind it is the single best thing you can do for your own peace of mind in the final stretch. It turns what could be a last-minute, late-night panic into a manageable, predictable task you can work through calmly.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-handle-wedding-rsvps'
   AND position($old$Set a deadline that gives you room

Your caterer needs a final headcount, usually one to two weeks before the wedding, and your seating plan depends on the same number. Work backwards from that date rather than guessing. Set your RSVP deadline about three to four weeks before the day — early enough that you have real time to chase the silent ones and still comfortably hit your supplier deadlines, but not so early that guests reply, forget they ever replied, and quietly assume they never did. A deadline with genuine breathing room behind it is the single best thing you can do for your own peace of mind in the final stretch. It turns what could be a last-minute, late-night panic into a manageable, predictable task you can work through calmly.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Remove the friction, then chase in waves

Many non-replies are not rudeness at all — they are friction. A guest who has to dig out the paper invitation, find the right number, and compose a careful message will put it off and then forget. An online RSVP that takes two taps removes that excuse entirely and keeps your tally accurate without you lifting a finger. When the deadline passes and some are still quiet, do not panic and do not nag everyone at once. Work through it gently, in stages, and most people will respond warmly to a personal nudge.$old$, $new$How do you chase guests who have not replied?

Make replying take two taps, then follow up in waves rather than nagging everyone at once. Many non-replies are not rudeness at all — they are friction. A guest who has to dig out the paper invitation, find the right number, and compose a careful message will put it off and then forget. An online RSVP that takes two taps removes that excuse entirely and keeps your tally accurate without you lifting a finger. When the deadline passes and some are still quiet, do not panic and do not nag everyone at once. Work through it gently, in stages, and most people will respond warmly to a personal nudge.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-handle-wedding-rsvps'
   AND position($old$Remove the friction, then chase in waves

Many non-replies are not rudeness at all — they are friction. A guest who has to dig out the paper invitation, find the right number, and compose a careful message will put it off and then forget. An online RSVP that takes two taps removes that excuse entirely and keeps your tally accurate without you lifting a finger. When the deadline passes and some are still quiet, do not panic and do not nag everyone at once. Work through it gently, in stages, and most people will respond warmly to a personal nudge.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Plan for the no-shows and the surprises

Even with a clean, well-chased list, Filipino weddings are famous for two opposing surprises: confirmed guests who never turn up, and uninvited ones who happily do. The way to stay calm is to plan for both in advance. Talk to your caterer about a small buffer — a handful of extra meals is far cheaper than a guest left standing without a seat — and build a little slack into your seating plan, so a surprise plus-one becomes an easy shuffle rather than a crisis at the door. The goal is not a flawless 100-percent reply rate, which almost never happens anyway. It is a number you trust enough to confidently hand your caterer, with a sensible cushion for the unpredictable. Reach that number a comfortable week early, and the whole final stretch feels dramatically calmer.

Track every reply in one place and watch your headcount update itself — free online RSVP on every Setnayan Event Hub.
setnayan.com/signup$old$, $new$What about no-shows and guests you did not invite?

Plan a small buffer for both, agreed with your caterer before the day. Even with a clean, well-chased list, Filipino weddings are famous for two opposing surprises: confirmed guests who never turn up, and uninvited ones who happily do. A handful of extra meals is far cheaper than a guest left standing without a seat, and a little slack in your seating plan means a surprise plus-one becomes an easy shuffle rather than a crisis at the door. The goal is not a flawless 100-percent reply rate, which almost never happens anyway. It is a number you trust enough to confidently hand your caterer, with a sensible cushion for the unpredictable. Reach that number a comfortable week early, and the whole final stretch feels dramatically calmer.

How do you track replies on Setnayan?

Every guest replies from their own link or QR, and the answer lands on your guest list as it comes in. If you ask, the same reply carries plus-ones, meal choices and dietary notes. You set when replies close and can reopen them any time, and for the lola who calls you instead of tapping a link, you can record her reply yourself.

See how replies land on your guest list as they come in.
setnayan.com/features/guest-list$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-handle-wedding-rsvps'
   AND position($old$Plan for the no-shows and the surprises

Even with a clean, well-chased list, Filipino weddings are famous for two opposing surprises: confirmed guests who never turn up, and uninvited ones who happily do. The way to stay calm is to plan for both in advance. Talk to your caterer about a small buffer — a handful of extra meals is far cheaper than a guest left standing without a seat — and build a little slack into your seating plan, so a surprise plus-one becomes an easy shuffle rather than a crisis at the door. The goal is not a flawless 100-percent reply rate, which almost never happens anyway. It is a number you trust enough to confidently hand your caterer, with a sensible cushion for the unpredictable. Reach that number a comfortable week early, and the whole final stretch feels dramatically calmer.

Track every reply in one place and watch your headcount update itself — free online RSVP on every Setnayan Event Hub.
setnayan.com/signup$old$ IN body) > 0;

COMMIT;
