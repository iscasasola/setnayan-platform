-- ============================================================================
-- 📰 JOURNAL POSTS ANSWER THE QUESTION FIRST
-- ============================================================================
-- Controller task, 5 Dec 2026 (Google AI Mode / query fan-out); the owner approved the voice on a five-page sample the
-- same day. Ordinary good writing, not AI tricks: each section of a Journal post opens with the direct answer, a
-- heading is the question a host types where that reads naturally, the obvious follow-up is answered on the same page
-- with only what ships, and a closing link points at the live page instead of /signup. Structure, not facts; no typed
-- peso figure.
--
-- The posts live in `creator_chapters` (the imported ones by 20271355899662, the December feature articles by
-- 20271378359155 — both already applied), so an applied migration is never edited. The source carries each edit
-- (`lib/blog-batches/*`, `lib/articles-december-2026.ts`), the edit lists name it
-- (`lib/blog-batches/edits-after-import-2026-12-05.ts`, `lib/articles-december-2026-edits.ts`), and THIS migration
-- makes the same edit in production. `lib/journal-move.test.ts` and `lib/articles-december-2026.test.ts` prove the
-- three agree.
--
-- 268 text edits over 76 posts. Each one replaces one exact passage of one named post (is_journal, by
-- slug), and only while that passage is still there. A post an admin already rewrote, or a second run, matches
-- nothing and changes nothing. A December post not yet public stays hidden: only title and body change.
--
-- Scope: the slugs named below, nothing else. No schema change. Idempotent.
-- ============================================================================

BEGIN;

-- A busy table: wait at most 5 s for its lock, then fail (deploy-prod fails closed; the next run applies it).
SET LOCAL lock_timeout = '5s';


-- ── choosing-your-ceremony-by-faith-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$What every ceremony shares$old$, $new$What does every Philippine wedding need, whatever the faith?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'choosing-your-ceremony-by-faith-philippines'
   AND position($old$What every ceremony shares$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The Catholic and Christian path

For many Filipino families this is the emotional heart of the day — and it asks for the most lead time. A Catholic wedding typically requires recently issued baptismal and confirmation certificates annotated "for marriage", a Pre-Cana seminar, a canonical interview, and marriage banns posted in your parishes. Other Christian denominations have their own counselling and membership requirements. Start six to twelve months out: popular churches book their calendars far ahead and the seminars run on their own schedule.

INC, Aglipayan, and Born-Again ceremonies

Iglesia ni Cristo weddings are held within the church and generally ask that both partners are members in good standing, so the timeline is shaped by membership and counselling rather than outside certificates. Aglipayan (Philippine Independent Church) ceremonies feel familiar to anyone raised Catholic but follow their own parish requirements. Born-Again and other evangelical weddings centre on the pastor’s premarital counselling and the local congregation’s guidance. In each case, the single best first step is the same: talk to your minister early and ask for their checklist in writing.

Muslim, civil, and mixed-faith weddings$old$, $new$What does a Catholic or Christian wedding require?

The most documents and the longest lead time. For many Filipino families this is the emotional heart of the day. A Catholic wedding typically requires recently issued baptismal and confirmation certificates annotated "for marriage", a Pre-Cana seminar, a canonical interview, and marriage banns posted in your parishes. Other Christian denominations have their own counselling and membership requirements. Start six to twelve months out: popular churches book their calendars far ahead and the seminars run on their own schedule.

What about INC, Aglipayan, and Born-Again ceremonies?

Start by asking your minister for their checklist in writing. Iglesia ni Cristo weddings are held within the church and generally ask that both partners are members in good standing, so the timeline is shaped by membership and counselling rather than outside certificates. Aglipayan (Philippine Independent Church) ceremonies feel familiar to anyone raised Catholic but follow their own parish requirements. Born-Again and other evangelical weddings centre on the pastor’s premarital counselling and the local congregation’s guidance. In each case, talk to your minister early.

What about Muslim, civil, and mixed-faith weddings?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'choosing-your-ceremony-by-faith-philippines'
   AND position($old$The Catholic and Christian path

For many Filipino families this is the emotional heart of the day — and it asks for the most lead time. A Catholic wedding typically requires recently issued baptismal and confirmation certificates annotated "for marriage", a Pre-Cana seminar, a canonical interview, and marriage banns posted in your parishes. Other Christian denominations have their own counselling and membership requirements. Start six to twelve months out: popular churches book their calendars far ahead and the seminars run on their own schedule.

INC, Aglipayan, and Born-Again ceremonies

Iglesia ni Cristo weddings are held within the church and generally ask that both partners are members in good standing, so the timeline is shaped by membership and counselling rather than outside certificates. Aglipayan (Philippine Independent Church) ceremonies feel familiar to anyone raised Catholic but follow their own parish requirements. Born-Again and other evangelical weddings centre on the pastor’s premarital counselling and the local congregation’s guidance. In each case, the single best first step is the same: talk to your minister early and ask for their checklist in writing.

Muslim, civil, and mixed-faith weddings$old$ IN body) > 0;

-- ── questions-to-ask-every-wedding-supplier ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Before you book — what you are actually paying for$old$, $new$What should you ask before you book?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'questions-to-ask-every-wedding-supplier'
   AND position($old$Before you book — what you are actually paying for$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The money questions couples forget to ask$old$, $new$Which money questions do couples forget to ask?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'questions-to-ask-every-wedding-supplier'
   AND position($old$The money questions couples forget to ask$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The questions that protect your wedding day$old$, $new$Which questions protect your wedding day?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'questions-to-ask-every-wedding-supplier'
   AND position($old$The questions that protect your wedding day$old$ IN body) > 0;

-- ── how-to-budget-a-philippine-wedding-step-by-step ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Step 1 — Decide the total before you fall in love with anything

Most couples plan the wedding they dream of and then go looking for the money. Do the opposite. Before you browse a single venue, agree on one figure you can comfortably reach — from your own savings, what family has genuinely committed, and the months you have left to set money aside. Count only what you actually have or will reliably save. Loans and "maybe" contributions do not belong in this number. Pick a total that still lets you sleep at night, and let that figure quietly lead every choice that follows.$old$, $new$Step 1 — How much should you spend in total?

Only what you actually have or will reliably save — and decide it before you fall in love with anything. Most couples plan the wedding they dream of and then go looking for the money. Do the opposite. Before you browse a single venue, agree on one figure you can comfortably reach — from your own savings, what family has genuinely committed, and the months you have left to set money aside. Loans and "maybe" contributions do not belong in this number. Pick a total that still lets you sleep at night, and let that figure quietly lead every choice that follows.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-budget-a-philippine-wedding-step-by-step'
   AND position($old$Step 1 — Decide the total before you fall in love with anything

Most couples plan the wedding they dream of and then go looking for the money. Do the opposite. Before you browse a single venue, agree on one figure you can comfortably reach — from your own savings, what family has genuinely committed, and the months you have left to set money aside. Count only what you actually have or will reliably save. Loans and "maybe" contributions do not belong in this number. Pick a total that still lets you sleep at night, and let that figure quietly lead every choice that follows.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Step 2 — Split the total the way real weddings split

Once you have your number, divide it by what genuinely costs the most. In the Philippines, catering and venue almost always take the largest share — frequently more than half the entire budget — because they scale directly with your guest count. That makes your guest list the single biggest lever you control: trim the list and you free up money everywhere else. Photo and video is usually the next serious line, and the one spend that outlives the day itself. Attire, florals, styling, hair and makeup, and music fill the middle; stationery, the cake, the host, transport, fees, and gifts for sponsors round out the rest.$old$, $new$Step 2 — Where should the money go?

Mostly to catering and venue. In the Philippines they almost always take the largest share — frequently more than half the entire budget — because they scale directly with your guest count. So once you have your number, divide it by what genuinely costs the most. That makes your guest list the single biggest lever you control: trim the list and you free up money everywhere else. Photo and video is usually the next serious line, and the one spend that outlives the day itself. Attire, florals, styling, hair and makeup, and music fill the middle; stationery, the cake, the host, transport, fees, and gifts for sponsors round out the rest.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-budget-a-philippine-wedding-step-by-step'
   AND position($old$Step 2 — Split the total the way real weddings split

Once you have your number, divide it by what genuinely costs the most. In the Philippines, catering and venue almost always take the largest share — frequently more than half the entire budget — because they scale directly with your guest count. That makes your guest list the single biggest lever you control: trim the list and you free up money everywhere else. Photo and video is usually the next serious line, and the one spend that outlives the day itself. Attire, florals, styling, hair and makeup, and music fill the middle; stationery, the cake, the host, transport, fees, and gifts for sponsors round out the rest.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Step 3 — Protect a buffer you promise not to touch

The budgets that break are the ones planned to the last peso. Overtime, corkage, a few extra guests, an extra hour of coverage, and small fees you never thought to ask about are not "if" — they are "when". Set aside a contingency of about 10 to 15 percent of your total and treat it as untouchable until the final weeks. If you never need it, it simply becomes the start of your honeymoon fund. The couples who stay calm in the last month are almost never the ones with the most money. They are the ones who always know exactly how much is left.

Step 4 — Track every peso against the plan

A budget is only real if you can see it. From the day you pay your first deposit, record every payment against your total so the number on the screen always matches the money in the bank. This is also where one plain rule protects you. Hosts pay 0% commission. The price you agree with a supplier is the price you pay them. When something has to give later, you trim from the areas you already agreed matter least — calmly, not in a panic three months out.

Build your budget line by line and log every payment against it — the budget tracker is free with your Setnayan workspace.
setnayan.com/signup$old$, $new$Step 3 — How big a buffer do you need?

About 10 to 15 percent of your total, treated as untouchable until the final weeks. The budgets that break are the ones planned to the last peso. Overtime, corkage, a few extra guests, an extra hour of coverage, and small fees you never thought to ask about are not "if" — they are "when". If you never need it, it simply becomes the start of your honeymoon fund. The couples who stay calm in the last month are almost never the ones with the most money. They are the ones who always know exactly how much is left.

Step 4 — How do you keep the budget on track?

Record every payment against your total from the day you pay your first deposit, so the number on the screen always matches the money in the bank. A budget is only real if you can see it. This is also where one plain rule protects you. Hosts pay 0% commission. The price you agree with a supplier is the price you pay them. When something has to give later, you trim from the areas you already agreed matter least — calmly, not in a panic three months out.

See how the Setnayan budget lets you build your plan line by line and log every payment against it.
setnayan.com/features/budget$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-budget-a-philippine-wedding-step-by-step'
   AND position($old$Step 3 — Protect a buffer you promise not to touch

The budgets that break are the ones planned to the last peso. Overtime, corkage, a few extra guests, an extra hour of coverage, and small fees you never thought to ask about are not "if" — they are "when". Set aside a contingency of about 10 to 15 percent of your total and treat it as untouchable until the final weeks. If you never need it, it simply becomes the start of your honeymoon fund. The couples who stay calm in the last month are almost never the ones with the most money. They are the ones who always know exactly how much is left.

Step 4 — Track every peso against the plan

A budget is only real if you can see it. From the day you pay your first deposit, record every payment against your total so the number on the screen always matches the money in the bank. This is also where one plain rule protects you. Hosts pay 0% commission. The price you agree with a supplier is the price you pay them. When something has to give later, you trim from the areas you already agreed matter least — calmly, not in a panic three months out.

Build your budget line by line and log every payment against it — the budget tracker is free with your Setnayan workspace.
setnayan.com/signup$old$ IN body) > 0;

-- ── garden-vs-ballroom-vs-beach-wedding ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$The garden wedding

A garden wedding is romantic and natural, with greenery and open sky doing much of the styling for you — which can also keep décor costs down. It photographs beautifully in soft afternoon light and tends to feel relaxed and intimate. The catch is the weather: an outdoor garden needs a credible wet-weather backup, whether a tent or an indoor hall on standby, and the heat of midday can be punishing, so timing and shade matter a great deal. A late-afternoon ceremony that flows into a cooler evening reception is a tried-and-true way to get the best of the setting without melting your guests. In short, it is best for couples who want a natural, romantic, relaxed feel — just watch out for rain, heat and bugs at dusk, and always have a covered Plan B.

The ballroom wedding

A hotel or events-place ballroom is the most controlled, predictable choice. The air-conditioning is reliable, the rain is irrelevant, and the in-house team often handles catering, tables and coordination as a package, which takes a real load off the couple. It suits larger guest counts and formal weddings. The trade-off is that you are working within a fixed space and house rules, sometimes with a required in-house caterer, and a fully styled ballroom can carry a higher all-in cost than its sticker price suggests.$old$, $new$Is a garden wedding right for you?

Yes, if you want a natural, romantic, relaxed feel and have a covered Plan B. A garden wedding is romantic and natural, with greenery and open sky doing much of the styling for you — which can also keep décor costs down. It photographs beautifully in soft afternoon light and tends to feel relaxed and intimate. The catch is the weather: an outdoor garden needs a credible wet-weather backup, whether a tent or an indoor hall on standby, and the heat of midday can be punishing, so timing and shade matter a great deal. A late-afternoon ceremony that flows into a cooler evening reception is a tried-and-true way to get the best of the setting without melting your guests. Just watch out for rain, heat and bugs at dusk.

Is a ballroom wedding right for you?

Yes, if you value certainty: a hotel or events-place ballroom is the most controlled, predictable choice. The air-conditioning is reliable, the rain is irrelevant, and the in-house team often handles catering, tables and coordination as a package, which takes a real load off the couple. It suits larger guest counts and formal weddings. The trade-off is that you are working within a fixed space and house rules, sometimes with a required in-house caterer, and a fully styled ballroom can carry a higher all-in cost than its sticker price suggests.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'garden-vs-ballroom-vs-beach-wedding'
   AND position($old$The garden wedding

A garden wedding is romantic and natural, with greenery and open sky doing much of the styling for you — which can also keep décor costs down. It photographs beautifully in soft afternoon light and tends to feel relaxed and intimate. The catch is the weather: an outdoor garden needs a credible wet-weather backup, whether a tent or an indoor hall on standby, and the heat of midday can be punishing, so timing and shade matter a great deal. A late-afternoon ceremony that flows into a cooler evening reception is a tried-and-true way to get the best of the setting without melting your guests. In short, it is best for couples who want a natural, romantic, relaxed feel — just watch out for rain, heat and bugs at dusk, and always have a covered Plan B.

The ballroom wedding

A hotel or events-place ballroom is the most controlled, predictable choice. The air-conditioning is reliable, the rain is irrelevant, and the in-house team often handles catering, tables and coordination as a package, which takes a real load off the couple. It suits larger guest counts and formal weddings. The trade-off is that you are working within a fixed space and house rules, sometimes with a required in-house caterer, and a fully styled ballroom can carry a higher all-in cost than its sticker price suggests.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The beach wedding

A beach wedding is the dream backdrop — sand, sea and a sunset ceremony. It is unbeatable for atmosphere and photos. But it is also the least controlled: wind, tide, heat and the rainy season all have opinions, many beach venues sit in destination locations far from the city, and barefoot-on-sand logistics (sound, seating, power, guest comfort) need careful handling. Plan it like the destination wedding it usually is, with travel and accommodation built into the budget from the start.$old$, $new$Is a beach wedding right for you?

Yes, if you are ready to manage the logistics. A beach wedding is the dream backdrop — sand, sea and a sunset ceremony. It is unbeatable for atmosphere and photos. But it is also the least controlled: wind, tide, heat and the rainy season all have opinions, many beach venues sit in destination locations far from the city, and barefoot-on-sand logistics (sound, seating, power, guest comfort) need careful handling. Plan it like the destination wedding it usually is, with travel and accommodation built into the budget from the start.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'garden-vs-ballroom-vs-beach-wedding'
   AND position($old$The beach wedding

A beach wedding is the dream backdrop — sand, sea and a sunset ceremony. It is unbeatable for atmosphere and photos. But it is also the least controlled: wind, tide, heat and the rainy season all have opinions, many beach venues sit in destination locations far from the city, and barefoot-on-sand logistics (sound, seating, power, guest comfort) need careful handling. Plan it like the destination wedding it usually is, with travel and accommodation built into the budget from the start.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$How to decide$old$, $new$How do you choose between garden, ballroom and beach?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'garden-vs-ballroom-vs-beach-wedding'
   AND position($old$How to decide$old$ IN body) > 0;

-- ── who-pays-for-what-filipino-wedding ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$The traditional picture

Older Filipino custom borrowed from Spanish-Catholic tradition, where the groom’s side carried much of the financial weight — a nod to the arrhae, the 13 coins the groom presents as a pledge to provide. The bride’s family often took on the attire and certain personal preparations, and principal sponsors, the ninong and ninang, were sometimes looked to for help with specific elements of the wedding. It was less a strict invoice and more a web of expectations passed down through generations — warm in spirit, but easy to misread today, when families are smaller, couples marry later, and almost no one assumes the old roles automatically anymore.$old$, $new$Who traditionally pays for a Filipino wedding?

The groom’s side, for much of it. Older Filipino custom borrowed from Spanish-Catholic tradition, where the groom’s side carried much of the financial weight — a nod to the arrhae, the 13 coins the groom presents as a pledge to provide. The bride’s family often took on the attire and certain personal preparations, and principal sponsors, the ninong and ninang, were sometimes looked to for help with specific elements of the wedding. It was less a strict invoice and more a web of expectations passed down through generations — warm in spirit, but easy to misread today, when families are smaller, couples marry later, and almost no one assumes the old roles automatically anymore.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'who-pays-for-what-filipino-wedding'
   AND position($old$The traditional picture

Older Filipino custom borrowed from Spanish-Catholic tradition, where the groom’s side carried much of the financial weight — a nod to the arrhae, the 13 coins the groom presents as a pledge to provide. The bride’s family often took on the attire and certain personal preparations, and principal sponsors, the ninong and ninang, were sometimes looked to for help with specific elements of the wedding. It was less a strict invoice and more a web of expectations passed down through generations — warm in spirit, but easy to misread today, when families are smaller, couples marry later, and almost no one assumes the old roles automatically anymore.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$How it usually works now

Modern Filipino couples have moved well beyond the old script. Many pay for their own wedding entirely, especially when they marry a little later and have their own savings to draw on. Others share the cost with both families, and plenty of families still contribute generously by tradition or simply out of love. The most common arrangement today is some honest blend of all three, shaped less by custom than by what each household can genuinely manage.$old$, $new$Who pays for the wedding today?

Usually an honest blend of the couple and both families. Modern Filipino couples have moved well beyond the old script. Many pay for their own wedding entirely, especially when they marry a little later and have their own savings to draw on. Others share the cost with both families, and plenty of families still contribute generously by tradition or simply out of love. The blend is shaped less by custom than by what each household can genuinely manage.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'who-pays-for-what-filipino-wedding'
   AND position($old$How it usually works now

Modern Filipino couples have moved well beyond the old script. Many pay for their own wedding entirely, especially when they marry a little later and have their own savings to draw on. Others share the cost with both families, and plenty of families still contribute generously by tradition or simply out of love. The most common arrangement today is some honest blend of all three, shaped less by custom than by what each household can genuinely manage.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$How to have the conversation

The kindest thing you can do is talk about money early, clearly, and without assumptions. Do not wait for relatives to volunteer or guess what they expect. Agree on your total as a couple first, so you know what you can manage alone, then ask each side directly and warmly what they would genuinely like to help with — and accept "we cannot" graciously. Pin down amounts or specific items, not vague promises, and write them into your budget. Treat any help as a gift, never an obligation, and make sure both partners speak with one voice so no one feels caught in the middle.

Keep it all visible and fair$old$, $new$How do you talk about money with both families?

Early, clearly, and without assumptions — that is the kindest way. Do not wait for relatives to volunteer or guess what they expect. Agree on your total as a couple first, so you know what you can manage alone, then ask each side directly and warmly what they would genuinely like to help with — and accept "we cannot" graciously. Pin down amounts or specific items, not vague promises, and write them into your budget. Treat any help as a gift, never an obligation, and make sure both partners speak with one voice so no one feels caught in the middle.

How do you keep the arrangement fair?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'who-pays-for-what-filipino-wedding'
   AND position($old$How to have the conversation

The kindest thing you can do is talk about money early, clearly, and without assumptions. Do not wait for relatives to volunteer or guess what they expect. Agree on your total as a couple first, so you know what you can manage alone, then ask each side directly and warmly what they would genuinely like to help with — and accept "we cannot" graciously. Pin down amounts or specific items, not vague promises, and write them into your budget. Treat any help as a gift, never an obligation, and make sure both partners speak with one voice so no one feels caught in the middle.

Keep it all visible and fair$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Track who is covering what, alongside every payment, in one free budget.
setnayan.com/signup$old$, $new$See how the Setnayan budget keeps every supplier, payment and balance in one summary.
setnayan.com/features/budget$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'who-pays-for-what-filipino-wedding'
   AND position($old$Track who is covering what, alongside every payment, in one free budget.
setnayan.com/signup$old$ IN body) > 0;

-- ── how-to-choose-a-wedding-host-emcee ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$What a host actually does

A wedding host or emcee is more than a voice on the microphone. They are the conductor of the reception, steering it from the grand entrance through the toasts, the games, the cake, and the first dance — keeping it moving without rushing, filling the small gaps gracefully, and reading the room the whole time so the energy never sags.$old$, $new$What does a wedding host do?

A wedding host or emcee is the conductor of the reception — more than a voice on the microphone. They steer it from the grand entrance through the toasts, the games, the cake, and the first dance, keeping it moving without rushing, filling the small gaps gracefully, and reading the room the whole time so the energy never sags.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-choose-a-wedding-host-emcee'
   AND position($old$What a host actually does

A wedding host or emcee is more than a voice on the microphone. They are the conductor of the reception, steering it from the grand entrance through the toasts, the games, the cake, and the first dance — keeping it moving without rushing, filling the small gaps gracefully, and reading the room the whole time so the energy never sags.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Professional host or a trusted friend?

There is real charm in asking a beloved, naturally funny friend or relative to host — and for small, casual weddings it can be perfect. But it is a genuine skill. A friend who is hilarious at a dinner table can freeze with a microphone in front of two hundred people, run long, or miss a cue that throws off the suppliers. If you go this route, choose someone who is comfortable on a mic, and brief them thoroughly. For larger or more formal receptions, a professional usually earns their fee in smoothness alone.$old$, $new$Should you hire a professional host or ask a friend?

For a small, casual wedding, a naturally funny friend can be perfect; for larger or more formal receptions, a professional usually earns their fee in smoothness alone. There is real charm in asking a beloved friend or relative to host, but it is a genuine skill. A friend who is hilarious at a dinner table can freeze with a microphone in front of two hundred people, run long, or miss a cue that throws off the suppliers. If you go this route, choose someone who is comfortable on a mic, and brief them thoroughly.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-choose-a-wedding-host-emcee'
   AND position($old$Professional host or a trusted friend?

There is real charm in asking a beloved, naturally funny friend or relative to host — and for small, casual weddings it can be perfect. But it is a genuine skill. A friend who is hilarious at a dinner table can freeze with a microphone in front of two hundred people, run long, or miss a cue that throws off the suppliers. If you go this route, choose someone who is comfortable on a mic, and brief them thoroughly. For larger or more formal receptions, a professional usually earns their fee in smoothness alone.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$How to choose, and what to ask

Hosting is a personality fit as much as a skill, so watch them work before you decide. Ask for clips or recordings of real weddings, not a polished reel, so you can see how they handle a live room. Then have a conversation — you want someone whose humour and warmth feel like yours.$old$, $new$How do you choose a wedding host?

Watch them work before you decide, because hosting is a personality fit as much as a skill. Ask for clips or recordings of real weddings, not a polished reel, so you can see how they handle a live room. Then have a conversation — you want someone whose humour and warmth feel like yours.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-choose-a-wedding-host-emcee'
   AND position($old$How to choose, and what to ask

Hosting is a personality fit as much as a skill, so watch them work before you decide. Ask for clips or recordings of real weddings, not a polished reel, so you can see how they handle a live room. Then have a conversation — you want someone whose humour and warmth feel like yours.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$A newer host costs less than a sought-after personality or a celebrity host, so ask 3 suppliers for a quote on the same program length. Whatever you spend, the brief matters as much as the budget: give your host your love story, the correct pronunciations, the order of the program, and the moments that matter most to you. The better they know your wedding, the more it will feel like it was hosted by someone who truly knew you.$old$, $new$How much does a wedding host cost?

It depends on experience: a newer host costs less than a sought-after personality or a celebrity host, so ask 3 suppliers for a quote on the same program length. Whatever you spend, the brief matters as much as the budget: give your host your love story, the correct pronunciations, the order of the program, and the moments that matter most to you. The better they know your wedding, the more it will feel like it was hosted by someone who truly knew you.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-choose-a-wedding-host-emcee'
   AND position($old$A newer host costs less than a sought-after personality or a celebrity host, so ask 3 suppliers for a quote on the same program length. Whatever you spend, the brief matters as much as the budget: give your host your love story, the correct pronunciations, the order of the program, and the moments that matter most to you. The better they know your wedding, the more it will feel like it was hosted by someone who truly knew you.$old$ IN body) > 0;

-- ── wedding-photo-video-contract-red-flags ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$No clear delivery timeline

The single most common complaint among Filipino couples is waiting endless months for their photos and video with no recourse. A trustworthy contract states a delivery window in plain terms — for example, edited photos within a set number of weeks and the final film by a named date. If the agreement is silent on when you receive your work, that silence is the red flag, and it tends to mean exactly what you fear.$old$, $new$What should a photo-and-video contract say about delivery?

A delivery window in plain terms — for example, edited photos within a set number of weeks and the final film by a named date. Waiting endless months for photos and video with no recourse is the single most common complaint among Filipino couples. If the agreement is silent on when you receive your work, that silence is the red flag, and it tends to mean exactly what you fear.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-photo-video-contract-red-flags'
   AND position($old$No clear delivery timeline

The single most common complaint among Filipino couples is waiting endless months for their photos and video with no recourse. A trustworthy contract states a delivery window in plain terms — for example, edited photos within a set number of weeks and the final film by a named date. If the agreement is silent on when you receive your work, that silence is the red flag, and it tends to mean exactly what you fear.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$No backup or substitution clause

Photographers get sick. Gear fails. A serious supplier has a plan for both, and that plan is written down. The contract should name what happens if your booked shooter cannot make it — a qualified replacement of similar standard — and should mention backup equipment. If a supplier brushes off the "what if you cannot come?" question, you are carrying a risk they should be carrying.$old$, $new$What if the photographer cannot come on the day?

The contract should already answer that: a qualified replacement of similar standard, plus backup equipment. Photographers get sick. Gear fails. A serious supplier has a plan for both, and that plan is written down. If a supplier brushes off the "what if you cannot come?" question, you are carrying a risk they should be carrying.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-photo-video-contract-red-flags'
   AND position($old$No backup or substitution clause

Photographers get sick. Gear fails. A serious supplier has a plan for both, and that plan is written down. The contract should name what happens if your booked shooter cannot make it — a qualified replacement of similar standard — and should mention backup equipment. If a supplier brushes off the "what if you cannot come?" question, you are carrying a risk they should be carrying.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Money terms that do not add up

Read the payment section twice. A non-refundable deposit is normal; an enormous one that you forfeit for any reason is not. Watch for fees that were never mentioned in conversation — overtime, travel, parking, extra-shooter charges — appearing only in the fine print. And be very cautious about paying the full amount far in advance, especially to a supplier you cannot verify, or in a way that leaves you no record at all.$old$, $new$Which payment terms are red flags?

An enormous deposit you forfeit for any reason, fees that appear only in the fine print, and paying in full far in advance. Read the payment section twice. A non-refundable deposit is normal; an outsized one is not. Watch for fees that were never mentioned in conversation — overtime, travel, parking, extra-shooter charges. And be very cautious about paying the full amount early, especially to a supplier you cannot verify, or in a way that leaves you no record at all.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-photo-video-contract-red-flags'
   AND position($old$Money terms that do not add up

Read the payment section twice. A non-refundable deposit is normal; an enormous one that you forfeit for any reason is not. Watch for fees that were never mentioned in conversation — overtime, travel, parking, extra-shooter charges — appearing only in the fine print. And be very cautious about paying the full amount far in advance, especially to a supplier you cannot verify, or in a way that leaves you no record at all.$old$ IN body) > 0;

-- ── destination-wedding-philippines-guide ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Choosing your destination

Different islands offer different experiences. Match the place to the wedding you imagine and to how easily your guests can reach it — a stunning location that half your guests cannot afford to travel to may not be the right one. Here is a quick orientation to the most popular settings.$old$, $new$Where should you have a destination wedding in the Philippines?

Somewhere that matches the wedding you imagine and that your guests can easily reach. Different islands offer different experiences, and a stunning location that half your guests cannot afford to travel to may not be the right one. Here is a quick orientation to the most popular settings.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'destination-wedding-philippines-guide'
   AND position($old$Choosing your destination

Different islands offer different experiences. Match the place to the wedding you imagine and to how easily your guests can reach it — a stunning location that half your guests cannot afford to travel to may not be the right one. Here is a quick orientation to the most popular settings.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The logistics that make or break the day

The hardest part of a destination wedding is everything around the ceremony. Plan for travel and accommodation — for you, your suppliers and your guests. Decide early whether you will fly in trusted suppliers from the city or hire local ones who know the venue, the light and the weather. Build in a day or two of buffer for travel and setup, and always have a wet-weather plan, especially for an outdoor or beach ceremony during the rainy season. The couples who enjoy their own destination wedding are the ones who over-prepared the logistics so the day itself could feel effortless.$old$, $new$What logistics matter most?

Travel, accommodation, supplier choice, buffer days and a wet-weather plan. The hardest part of a destination wedding is everything around the ceremony. Plan for travel and accommodation — for you, your suppliers and your guests. Decide early whether you will fly in trusted suppliers from the city or hire local ones who know the venue, the light and the weather. Build in a day or two of buffer for travel and setup, and always have a wet-weather plan, especially for an outdoor or beach ceremony during the rainy season. The couples who enjoy their own destination wedding are the ones who over-prepared the logistics so the day itself could feel effortless.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'destination-wedding-philippines-guide'
   AND position($old$The logistics that make or break the day

The hardest part of a destination wedding is everything around the ceremony. Plan for travel and accommodation — for you, your suppliers and your guests. Decide early whether you will fly in trusted suppliers from the city or hire local ones who know the venue, the light and the weather. Build in a day or two of buffer for travel and setup, and always have a wet-weather plan, especially for an outdoor or beach ceremony during the rainy season. The couples who enjoy their own destination wedding are the ones who over-prepared the logistics so the day itself could feel effortless.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Budget realities

A destination wedding shifts costs in ways a local one does not. You may save on certain things and spend more on others — supplier travel and lodging, guest logistics, and venue packages at resorts. Many island venues sell all-in packages; read what is and is not included very carefully, because the gaps (corkage, overtime, supplier rooms) are where budgets quietly blow out. Give guests plenty of notice so they can budget their own flights and rooms, and consider a smaller, more intimate guest list to keep everyone’s costs sane. For general supplier price ranges to anchor your planning, our cost guide is a useful starting point.$old$, $new$How does a destination wedding change your budget?

It moves money toward travel, lodging and resort packages. A destination wedding shifts costs in ways a local one does not. You may save on certain things and spend more on others — supplier travel and lodging, guest logistics, and venue packages at resorts. Many island venues sell all-in packages; read what is and is not included very carefully, because the gaps (corkage, overtime, supplier rooms) are where budgets quietly blow out. Give guests plenty of notice so they can budget their own flights and rooms, and consider a smaller, more intimate guest list to keep everyone’s costs sane. For what drives each supplier’s quote, our cost guide is a useful starting point.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'destination-wedding-philippines-guide'
   AND position($old$Budget realities

A destination wedding shifts costs in ways a local one does not. You may save on certain things and spend more on others — supplier travel and lodging, guest logistics, and venue packages at resorts. Many island venues sell all-in packages; read what is and is not included very carefully, because the gaps (corkage, overtime, supplier rooms) are where budgets quietly blow out. Give guests plenty of notice so they can budget their own flights and rooms, and consider a smaller, more intimate guest list to keep everyone’s costs sane. For general supplier price ranges to anchor your planning, our cost guide is a useful starting point.$old$ IN body) > 0;

-- ── wedding-contingency-fund-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$What a contingency fund actually is$old$, $new$What is a wedding contingency fund?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-contingency-fund-philippines'
   AND position($old$What a contingency fund actually is$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$How much to set aside$old$, $new$How much should your contingency fund be?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-contingency-fund-philippines'
   AND position($old$How much to set aside$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$What it quietly saves you from

The unexpected at a wedding is remarkably predictable in shape, even if you cannot name it in advance. The buffer is what absorbs all of it — overtime when the reception runs long, a late surge of guests or sponsors who could not be turned away, a wet-weather backup or generator, a supplier issue that means rebooking at short notice, and the small fees like corkage and service charge that always appear — without forcing a stressful conversation or a credit-card swipe. And if a buffer feels like a luxury on a tight budget, flip the logic: it is precisely the tighter budgets that need it most, because a wedding with little slack is the one most easily derailed by a single unexpected fee.

The best-case ending

The happiest outcome is that you barely touch it. If the day goes smoothly and the buffer survives, it does not vanish — it becomes the first deposit on your honeymoon, an early payment on your future home, or simply savings you start married life with. A contingency fund never wastes money. It either rescues your wedding or rewards your discipline. And if carving it out means trimming one guest or choosing a simpler styling, that is not the cautious option but the wise one — a couple with no cushion is the one most tempted to reach for a loan in the final stressful weeks, while a couple with a buffer simply handles whatever comes and moves on. Build the cushion in from the start, protect it, and walk toward your wedding day knowing that whatever surprises arrive, you have already made room for them. That calm, more than any single detail, is what a contingency fund is really buying you.

Set your buffer aside and track it separately from day one — free with your Setnayan budget tracker.
setnayan.com/signup$old$, $new$What does a contingency fund cover?

The costs you cannot name in advance, though the unexpected at a wedding is remarkably predictable in shape. The buffer is what absorbs all of it — overtime when the reception runs long, a late surge of guests or sponsors who could not be turned away, a wet-weather backup or generator, a supplier issue that means rebooking at short notice, and the small fees like corkage and service charge that always appear — without forcing a stressful conversation or a credit-card swipe. And if a buffer feels like a luxury on a tight budget, flip the logic: it is precisely the tighter budgets that need it most, because a wedding with little slack is the one most easily derailed by a single unexpected fee.

What if you never use it?

Then it does not vanish — that is the happiest outcome. If the day goes smoothly and the buffer survives, it becomes the first deposit on your honeymoon, an early payment on your future home, or simply savings you start married life with. A contingency fund never wastes money. It either rescues your wedding or rewards your discipline. And if carving it out means trimming one guest or choosing a simpler styling, that is not the cautious option but the wise one — a couple with no cushion is the one most tempted to reach for a loan in the final stressful weeks, while a couple with a buffer simply handles whatever comes and moves on. Build the cushion in from the start, protect it, and walk toward your wedding day knowing that whatever surprises arrive, you have already made room for them. That calm, more than any single detail, is what a contingency fund is really buying you.

See how the Setnayan budget shows your target, what you agreed, what you paid and what is left.
setnayan.com/features/budget$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-contingency-fund-philippines'
   AND position($old$What it quietly saves you from

The unexpected at a wedding is remarkably predictable in shape, even if you cannot name it in advance. The buffer is what absorbs all of it — overtime when the reception runs long, a late surge of guests or sponsors who could not be turned away, a wet-weather backup or generator, a supplier issue that means rebooking at short notice, and the small fees like corkage and service charge that always appear — without forcing a stressful conversation or a credit-card swipe. And if a buffer feels like a luxury on a tight budget, flip the logic: it is precisely the tighter budgets that need it most, because a wedding with little slack is the one most easily derailed by a single unexpected fee.

The best-case ending

The happiest outcome is that you barely touch it. If the day goes smoothly and the buffer survives, it does not vanish — it becomes the first deposit on your honeymoon, an early payment on your future home, or simply savings you start married life with. A contingency fund never wastes money. It either rescues your wedding or rewards your discipline. And if carving it out means trimming one guest or choosing a simpler styling, that is not the cautious option but the wise one — a couple with no cushion is the one most tempted to reach for a loan in the final stressful weeks, while a couple with a buffer simply handles whatever comes and moves on. Build the cushion in from the start, protect it, and walk toward your wedding day knowing that whatever surprises arrive, you have already made room for them. That calm, more than any single detail, is what a contingency fund is really buying you.

Set your buffer aside and track it separately from day one — free with your Setnayan budget tracker.
setnayan.com/signup$old$ IN body) > 0;

-- ── wedding-coordinator-on-the-day-vs-full ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$On-the-day coordination: a calm hand for the wedding itself

On-the-day coordination — sometimes called month-of coordination, because the work really begins a few weeks out — is for couples who happily plan their own wedding but do not want to be running it while they are getting married. The coordinator steps in near the end to take the reins: confirming suppliers, building the day-of timeline, and running the actual event so you and your families can simply be present. It is the option most couples picture when they say "I think we need a coordinator," and for good reason — it gives you back your own wedding day without asking you to surrender the planning you have enjoyed doing.$old$, $new$What does an on-the-day coordinator do?

They step in near the end to confirm suppliers, build the day-of timeline, and run the actual event so you and your families can simply be present. On-the-day coordination — sometimes called month-of coordination, because the work really begins a few weeks out — is for couples who happily plan their own wedding but do not want to be running it while they are getting married. It is the option most couples picture when they say "I think we need a coordinator," and for good reason — it gives you back your own wedding day without asking you to surrender the planning you have enjoyed doing.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-coordinator-on-the-day-vs-full'
   AND position($old$On-the-day coordination: a calm hand for the wedding itself

On-the-day coordination — sometimes called month-of coordination, because the work really begins a few weeks out — is for couples who happily plan their own wedding but do not want to be running it while they are getting married. The coordinator steps in near the end to take the reins: confirming suppliers, building the day-of timeline, and running the actual event so you and your families can simply be present. It is the option most couples picture when they say "I think we need a coordinator," and for good reason — it gives you back your own wedding day without asking you to surrender the planning you have enjoyed doing.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Full coordination: a partner for the whole journey

Full coordination — closer to wedding planning — is for couples who want help from early on: building the budget, recommending and vetting suppliers, managing payments and timelines across months, and overseeing the design. It is the most hands-on and the most expensive, and it suits couples who are time-poor, planning a large or destination wedding, or simply want an experienced professional carrying the load from the start.$old$, $new$What is full coordination?

Help from early on, closer to wedding planning: building the budget, recommending and vetting suppliers, managing payments and timelines across months, and overseeing the design. It is the most hands-on and the most expensive, and it suits couples who are time-poor, planning a large or destination wedding, or simply want an experienced professional carrying the load from the start.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-coordinator-on-the-day-vs-full'
   AND position($old$Full coordination: a partner for the whole journey

Full coordination — closer to wedding planning — is for couples who want help from early on: building the budget, recommending and vetting suppliers, managing payments and timelines across months, and overseeing the design. It is the most hands-on and the most expensive, and it suits couples who are time-poor, planning a large or destination wedding, or simply want an experienced professional carrying the load from the start.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$How to choose, honestly$old$, $new$Which kind of coordinator do you need?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-coordinator-on-the-day-vs-full'
   AND position($old$How to choose, honestly$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$On-the-day coordination in the Philippines typically costs a good deal less than full planning, which scales with the size and complexity of the wedding. If the budget is tight, on-the-day coordination is often the single highest-value supplier you can add — it protects every other peso you have already spent. With a free planning workspace doing the organising, many couples comfortably handle the rest themselves.

Plan it yourself with a free workspace, then add a coordinator for the day.
setnayan.com/signup$old$, $new$How much does a wedding coordinator cost?

On-the-day coordination typically costs a good deal less than full planning, which scales with the size and complexity of the wedding — ask suppliers for a quote on your date and scope. If the budget is tight, on-the-day coordination is often the single highest-value supplier you can add — it protects every other peso you have already spent. With a planning workspace doing the organising, many couples comfortably handle the rest themselves.

See how one shared schedule keeps every supplier on the same timeline for the day.
setnayan.com/features/schedule$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-coordinator-on-the-day-vs-full'
   AND position($old$On-the-day coordination in the Philippines typically costs a good deal less than full planning, which scales with the size and complexity of the wedding. If the budget is tight, on-the-day coordination is often the single highest-value supplier you can add — it protects every other peso you have already spent. With a free planning workspace doing the organising, many couples comfortably handle the rest themselves.

Plan it yourself with a free workspace, then add a coordinator for the day.
setnayan.com/signup$old$ IN body) > 0;

-- ── avp-save-the-date-video-guide ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$The save-the-date video

This is your announcement, dressed up. Often built from prenup footage or a short, fun shoot done just for the purpose, it is a brief and highly shareable clip — typically under a minute — that lands in your guests' inboxes, group chats, and feeds carrying only the essentials: who is getting married, and when. Its whole job is to lock the date into people's heads early and set the tone, so guests immediately sense whether to expect something formal and grand, relaxed and beachy, or light and playful. Because it travels online, it should look good on a phone screen and make sense even when watched on mute, which is how most people will first see it.$old$, $new$What is a save-the-date video?

It is your announcement, dressed up: a brief, shareable clip — typically under a minute — that carries only the essentials: who is getting married, and when. Often built from prenup footage or a short, fun shoot done just for the purpose, it lands in your guests’ inboxes, group chats, and feeds months ahead. Its whole job is to lock the date into people’s heads early and set the tone, so guests immediately sense whether to expect something formal and grand, relaxed and beachy, or light and playful. Because it travels online, it should look good on a phone screen and make sense even when watched on mute, which is how most people will first see it.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'avp-save-the-date-video-guide'
   AND position($old$The save-the-date video

This is your announcement, dressed up. Often built from prenup footage or a short, fun shoot done just for the purpose, it is a brief and highly shareable clip — typically under a minute — that lands in your guests' inboxes, group chats, and feeds carrying only the essentials: who is getting married, and when. Its whole job is to lock the date into people's heads early and set the tone, so guests immediately sense whether to expect something formal and grand, relaxed and beachy, or light and playful. Because it travels online, it should look good on a phone screen and make sense even when watched on mute, which is how most people will first see it.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The reception AVP

The AVP is a different animal entirely. It plays on the big screen during your reception, usually right before or during the programme, and it tells your love story to the room — how you met, the long-distance years, the proposal, a montage of your life together, and often a tender tribute to your parents. It is longer and far more emotional than a save-the-date, and it does important work: it gives your guests, many of whom only ever knew one half of the couple, a real window into the two people they have gathered to celebrate. A good AVP is the moment the whole room goes quiet and a few titas reach for tissues.$old$, $new$What is an AVP at a wedding reception?

It is the film that tells your love story to the room, played on the big screen during your reception, usually right before or during the programme — how you met, the long-distance years, the proposal, a montage of your life together, and often a tender tribute to your parents. It is longer and far more emotional than a save-the-date, and it does important work: it gives your guests, many of whom only ever knew one half of the couple, a real window into the two people they have gathered to celebrate. A good AVP is the moment the whole room goes quiet and a few titas reach for tissues.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'avp-save-the-date-video-guide'
   AND position($old$The reception AVP

The AVP is a different animal entirely. It plays on the big screen during your reception, usually right before or during the programme, and it tells your love story to the room — how you met, the long-distance years, the proposal, a montage of your life together, and often a tender tribute to your parents. It is longer and far more emotional than a save-the-date, and it does important work: it gives your guests, many of whom only ever knew one half of the couple, a real window into the two people they have gathered to celebrate. A good AVP is the moment the whole room goes quiet and a few titas reach for tissues.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Making them land

The most common AVP mistake, by a wide margin, is length. A heartfelt three to five minutes holds a room beautifully; ten minutes of every photo you have ever owned loses it completely, no matter how lovely each individual moment may be to the two of you. Be genuinely ruthless in the edit and remember that the people watching did not live your relationship — they need the highlights, not the archive. Choose music that carries the feeling rather than just the song you happen to like, and account for the screen quality at your actual venue. Text and captions that read crisply on your laptop can wash out into nothing on a dim or sun-flooded projector in a bright ballroom, so keep on-screen words large, simple, and few.$old$, $new$How long should a wedding AVP be?

A heartfelt three to five minutes holds a room beautifully; ten minutes of every photo you have ever owned loses it completely, no matter how lovely each individual moment may be to the two of you. Length is the most common AVP mistake, by a wide margin. Be genuinely ruthless in the edit and remember that the people watching did not live your relationship — they need the highlights, not the archive. Choose music that carries the feeling rather than just the song you happen to like, and account for the screen quality at your actual venue. Text and captions that read crisply on your laptop can wash out into nothing on a dim or sun-flooded projector in a bright ballroom, so keep on-screen words large, simple, and few.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'avp-save-the-date-video-guide'
   AND position($old$Making them land

The most common AVP mistake, by a wide margin, is length. A heartfelt three to five minutes holds a room beautifully; ten minutes of every photo you have ever owned loses it completely, no matter how lovely each individual moment may be to the two of you. Be genuinely ruthless in the edit and remember that the people watching did not live your relationship — they need the highlights, not the archive. Choose music that carries the feeling rather than just the song you happen to like, and account for the screen quality at your actual venue. Text and captions that read crisply on your laptop can wash out into nothing on a dim or sun-flooded projector in a bright ballroom, so keep on-screen words large, simple, and few.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Start your free plan and keep every video, supplier, and deadline in one place.
setnayan.com/signup$old$, $new$See how every supplier at your event, your video team included, sits on one screen with what you agreed.
setnayan.com/features/suppliers$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'avp-save-the-date-video-guide'
   AND position($old$Start your free plan and keep every video, supplier, and deadline in one place.
setnayan.com/signup$old$ IN body) > 0;

-- ── free-event-hub-how-it-helps ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$One link replaces a hundred messages

Without an Event Hub, the details of your wedding live in your head and get retyped a hundred times — the venue, the time, how to get there, what to wear, where to park. A single shareable link puts all of it in one place that every guest can check whenever they need to, day or night. You update it once and everyone has the latest version, so the lola who forgot the church name and the cousin asking about the dress code both find their answer without messaging you. That alone is worth setting one up. It also saves you from the most stressful version of this problem: a detail changing late — a new reception venue, a shifted call time — and you having to chase down everyone you have already told. With a link, you change it in one place and the correction reaches every guest the moment they next look.$old$, $new$What does an Event Hub do for you?

It puts every detail at one link, so you stop answering the same questions. Without an Event Hub, the details of your wedding live in your head and get retyped a hundred times — the venue, the time, how to get there, what to wear, where to park. A single shareable link puts all of it in one place that every guest can check whenever they need to, day or night. You update it once and everyone has the latest version, so the lola who forgot the church name and the cousin asking about the dress code both find their answer without messaging you. That alone is worth setting one up. It also saves you from the most stressful version of this problem: a detail changing late — a new reception venue, a shifted call time — and you having to chase down everyone you have already told. With a link, you change it in one place and the correction reaches every guest the moment they next look.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'free-event-hub-how-it-helps'
   AND position($old$One link replaces a hundred messages

Without an Event Hub, the details of your wedding live in your head and get retyped a hundred times — the venue, the time, how to get there, what to wear, where to park. A single shareable link puts all of it in one place that every guest can check whenever they need to, day or night. You update it once and everyone has the latest version, so the lola who forgot the church name and the cousin asking about the dress code both find their answer without messaging you. That alone is worth setting one up. It also saves you from the most stressful version of this problem: a detail changing late — a new reception venue, a shifted call time — and you having to chase down everyone you have already told. With a link, you change it in one place and the correction reaches every guest the moment they next look.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$RSVPs that count themselves

Chasing RSVPs by text is the part of planning couples dread most, and it is exactly what an online RSVP fixes. Guests confirm directly on your Event Hub, and the count updates on its own. No tally sheet, no "did Tito reply yet," no guessing your final headcount the week before. You can see at a glance who has replied and who still needs a gentle follow-up, instead of scrolling back through scattered chat threads to reconstruct the list. A clear, current count is not just convenient — it is the number your caterer and venue need to set the final billing, so getting it right protects your budget as much as your sanity.$old$, $new$How does online RSVP work?

Guests confirm directly on your Event Hub, and the count updates on its own. Chasing RSVPs by text is the part of planning couples dread most, and it is exactly what an online RSVP fixes. No tally sheet, no "did Tito reply yet," no guessing your final headcount the week before. You can see at a glance who has replied and who still needs a gentle follow-up, instead of scrolling back through scattered chat threads to reconstruct the list. A clear, current count is not just convenient — it is the number your caterer and venue need to set the final billing, so getting it right protects your budget as much as your sanity.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'free-event-hub-how-it-helps'
   AND position($old$RSVPs that count themselves

Chasing RSVPs by text is the part of planning couples dread most, and it is exactly what an online RSVP fixes. Guests confirm directly on your Event Hub, and the count updates on its own. No tally sheet, no "did Tito reply yet," no guessing your final headcount the week before. You can see at a glance who has replied and who still needs a gentle follow-up, instead of scrolling back through scattered chat threads to reconstruct the list. A clear, current count is not just convenient — it is the number your caterer and venue need to set the final billing, so getting it right protects your budget as much as your sanity.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$It works for guests of every kind

A good Event Hub meets your guests where they are. The tech-comfortable cousin RSVPs on their phone; the relative who is less online still gets a simple page they can read without an account or an app. Because the Event Hub and its RSVP are free and built in, there is no reason to skip it. You get a real, working Event Hub and a real RSVP system as the default. Paid plans add optional extras on top; RSVPs are free. And because it lives next to the rest of your planning, the headcount it gathers is the same number your guest list, your budget, and your seating chart all draw from — no copying figures between apps, no version that is quietly out of date.$old$, $new$Do guests need an account or an app?

No. The relative who is less online gets a simple page they can read without an account or an app, and the tech-comfortable cousin RSVPs on their phone. A good Event Hub meets your guests where they are. Because the Event Hub and its RSVP are free and built in, there is no reason to skip it. You get a real, working Event Hub and a real RSVP system as the default. Paid plans add optional extras on top; RSVPs are free. And because it lives next to the rest of your planning, the headcount it gathers is the same number your guest list, your budget, and your seating chart all draw from — no copying figures between apps, no version that is quietly out of date.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'free-event-hub-how-it-helps'
   AND position($old$It works for guests of every kind

A good Event Hub meets your guests where they are. The tech-comfortable cousin RSVPs on their phone; the relative who is less online still gets a simple page they can read without an account or an app. Because the Event Hub and its RSVP are free and built in, there is no reason to skip it. You get a real, working Event Hub and a real RSVP system as the default. Paid plans add optional extras on top; RSVPs are free. And because it lives next to the rest of your planning, the headcount it gathers is the same number your guest list, your budget, and your seating chart all draw from — no copying figures between apps, no version that is quietly out of date.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Create your free Event Hub and turn on RSVPs.
setnayan.com/signup$old$, $new$See how the free Event Hub and its online RSVP work.
setnayan.com/features/event-hub$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'free-event-hub-how-it-helps'
   AND position($old$Create your free Event Hub and turn on RSVPs.
setnayan.com/signup$old$ IN body) > 0;

-- ── mixed-faith-wedding-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Start with the conversations, not the venue

The most important planning for a mixed-faith wedding happens in living rooms, not supplier showrooms. Talk early — with each other first, then with both sets of parents, then with the officiants of each faith. Understand what each tradition asks, what is non-negotiable for each family, and where there is room to blend. Many tensions dissolve simply because the conversation happened months ahead instead of the week before, when emotions and deadlines are both running high.$old$, $new$Where do you start planning a mixed-faith wedding?

With the conversations, not the venue: the most important planning happens in living rooms, not supplier showrooms. Talk early — with each other first, then with both sets of parents, then with the officiants of each faith. Understand what each tradition asks, what is non-negotiable for each family, and where there is room to blend. Many tensions dissolve simply because the conversation happened months ahead instead of the week before, when emotions and deadlines are both running high.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'mixed-faith-wedding-philippines'
   AND position($old$Start with the conversations, not the venue

The most important planning for a mixed-faith wedding happens in living rooms, not supplier showrooms. Talk early — with each other first, then with both sets of parents, then with the officiants of each faith. Understand what each tradition asks, what is non-negotiable for each family, and where there is room to blend. Many tensions dissolve simply because the conversation happened months ahead instead of the week before, when emotions and deadlines are both running high.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Common ways couples blend two traditions

There is no single right format. Some couples hold one religious ceremony and weave symbols of the other tradition into the reception. Some hold two ceremonies — for instance, a religious rite and a separate cultural one such as a tea ceremony. Some marry civilly to satisfy the law, then celebrate each faith in its own moment, on its own day. Each faith sets its own rules about interfaith marriage, so confirm what is possible with your officiants rather than assuming; what one tradition permits, another may approach differently.$old$, $new$How do couples blend two traditions?

In one of a few common ways, and there is no single right format. Some couples hold one religious ceremony and weave symbols of the other tradition into the reception. Some hold two ceremonies — for instance, a religious rite and a separate cultural one such as a tea ceremony. Some marry civilly to satisfy the law, then celebrate each faith in its own moment, on its own day. Each faith sets its own rules about interfaith marriage, so confirm what is possible with your officiants rather than assuming; what one tradition permits, another may approach differently.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'mixed-faith-wedding-philippines'
   AND position($old$Common ways couples blend two traditions

There is no single right format. Some couples hold one religious ceremony and weave symbols of the other tradition into the reception. Some hold two ceremonies — for instance, a religious rite and a separate cultural one such as a tea ceremony. Some marry civilly to satisfy the law, then celebrate each faith in its own moment, on its own day. Each faith sets its own rules about interfaith marriage, so confirm what is possible with your officiants rather than assuming; what one tradition permits, another may approach differently.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Keep the legal layer simple$old$, $new$What are the legal requirements for a mixed-faith wedding?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'mixed-faith-wedding-philippines'
   AND position($old$Keep the legal layer simple$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Bring both families’ traditions into one clear, shared plan.
setnayan.com/signup$old$, $new$See how one Event Hub link keeps both families on the same schedule, wherever they are.
setnayan.com/features/event-hub$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'mixed-faith-wedding-philippines'
   AND position($old$Bring both families’ traditions into one clear, shared plan.
setnayan.com/signup$old$ IN body) > 0;

-- ── intimate-wedding-vs-big-wedding-cost ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$What the guest count actually controls

Some costs scale with every single guest. These are where an intimate wedding saves real money, because you are simply buying fewer of everything — and the savings are immediate and obvious the moment you trim the list.$old$, $new$What do you save with a smaller guest list?

Everything charged per head, with catering the biggest. Some costs scale with every single guest. These are where an intimate wedding saves real money, because you are simply buying fewer of everything — and the savings are immediate and obvious the moment you trim the list.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'intimate-wedding-vs-big-wedding-cost'
   AND position($old$What the guest count actually controls

Some costs scale with every single guest. These are where an intimate wedding saves real money, because you are simply buying fewer of everything — and the savings are immediate and obvious the moment you trim the list.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$What barely changes either way

Here is the part couples underestimate: a good chunk of a wedding costs almost the same whether you host 30 guests or 300. Photo and video are billed for the team’s time and skill, not per guest. The bride and groom’s attire costs the same to a small crowd or a large one, as do hair and makeup for the couple, the officiant and ceremony fees, and the marriage licence. Even coordination holds steady — a small wedding still needs someone steering the day from call time to last dance. That is why an intimate wedding is cheaper in total but not always cheaper per guest, and why going small saves less than many couples first imagine.

The trade beyond money

An intimate wedding does more than cut the bill. It lets you spend more per guest — a nicer venue, better food, a longer reception — while spending less overall, and it buys you real time with everyone there instead of a blur of handshakes. A big wedding, on the other hand, honours the Filipino reality that family and community are wide and beloved, and leaving people out carries its own quiet cost in relationships. Neither is wrong; the right choice is the one you can fund comfortably and will be glad of for years.

Run your own numbers before you decide

The cleanest way to settle the debate is to price both. Build a quick budget at your dream guest count and another at an intimate one, and let the two totals talk. Often the gap is smaller — or larger — than couples imagine, and seeing it in pesos turns a heart decision into a clear one. It also reframes the hardest conversation of all: the guest list is the easiest place for a budget to quietly grow, because every "we really should invite them too" adds a full catering cover plus a seat, a setting, and an invitation. That is not a reason to be cold about it — Filipino weddings are warm by nature — but when you can see what each extra ten guests truly costs, deciding who to invite becomes far calmer and far kinder to everyone, yourselves included. Whichever way you lean, choose it on purpose, knowing exactly what the guest list adds and what it does not.

Model both guest counts in one free budget and compare the totals side by side.
setnayan.com/signup$old$, $new$What costs the same for 30 guests or 300?

Photo and video, the couple’s attire, the ceremony fees and coordination barely move. Here is the part couples underestimate: a good chunk of a wedding costs almost the same whether you host 30 guests or 300. Photo and video are billed for the team’s time and skill, not per guest. The bride and groom’s attire costs the same to a small crowd or a large one, as do hair and makeup for the couple, the officiant and ceremony fees, and the marriage licence. Even coordination holds steady — a small wedding still needs someone steering the day from call time to last dance. That is why an intimate wedding is cheaper in total but not always cheaper per guest, and why going small saves less than many couples first imagine.

Is a small wedding or a big one right for you?

Whichever you can fund comfortably and will be glad of for years. An intimate wedding does more than cut the bill. It lets you spend more per guest — a nicer venue, better food, a longer reception — while spending less overall, and it buys you real time with everyone there instead of a blur of handshakes. A big wedding, on the other hand, honours the Filipino reality that family and community are wide and beloved, and leaving people out carries its own quiet cost in relationships. Neither is wrong.

How do you compare the two?

Price both. The cleanest way to settle the debate is to build a quick budget at your dream guest count and another at an intimate one, and let the two totals talk. Often the gap is smaller — or larger — than couples imagine, and seeing it in pesos turns a heart decision into a clear one. It also reframes the hardest conversation of all: the guest list is the easiest place for a budget to quietly grow, because every "we really should invite them too" adds a full catering cover plus a seat, a setting, and an invitation. That is not a reason to be cold about it — Filipino weddings are warm by nature — but when you can see what each extra ten guests truly costs, deciding who to invite becomes far calmer and far kinder to everyone, yourselves included. Whichever way you lean, choose it on purpose, knowing exactly what the guest list adds and what it does not.

See how the Setnayan budget shows your target against what you have agreed and paid.
setnayan.com/features/budget$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'intimate-wedding-vs-big-wedding-cost'
   AND position($old$What barely changes either way

Here is the part couples underestimate: a good chunk of a wedding costs almost the same whether you host 30 guests or 300. Photo and video are billed for the team’s time and skill, not per guest. The bride and groom’s attire costs the same to a small crowd or a large one, as do hair and makeup for the couple, the officiant and ceremony fees, and the marriage licence. Even coordination holds steady — a small wedding still needs someone steering the day from call time to last dance. That is why an intimate wedding is cheaper in total but not always cheaper per guest, and why going small saves less than many couples first imagine.

The trade beyond money

An intimate wedding does more than cut the bill. It lets you spend more per guest — a nicer venue, better food, a longer reception — while spending less overall, and it buys you real time with everyone there instead of a blur of handshakes. A big wedding, on the other hand, honours the Filipino reality that family and community are wide and beloved, and leaving people out carries its own quiet cost in relationships. Neither is wrong; the right choice is the one you can fund comfortably and will be glad of for years.

Run your own numbers before you decide

The cleanest way to settle the debate is to price both. Build a quick budget at your dream guest count and another at an intimate one, and let the two totals talk. Often the gap is smaller — or larger — than couples imagine, and seeing it in pesos turns a heart decision into a clear one. It also reframes the hardest conversation of all: the guest list is the easiest place for a budget to quietly grow, because every "we really should invite them too" adds a full catering cover plus a seat, a setting, and an invitation. That is not a reason to be cold about it — Filipino weddings are warm by nature — but when you can see what each extra ten guests truly costs, deciding who to invite becomes far calmer and far kinder to everyone, yourselves included. Whichever way you lean, choose it on purpose, knowing exactly what the guest list adds and what it does not.

Model both guest counts in one free budget and compare the totals side by side.
setnayan.com/signup$old$ IN body) > 0;

-- ── wedding-lights-and-sounds-guide ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$What lights and sounds actually covers

In the Philippines, "lights and sounds" is usually one combined supplier handling both the audio and the lighting design — and often the technician who runs it live throughout the reception. Understanding the pieces helps you ask the right questions, and tells you quickly whether a quote is complete or quietly missing something you will need on the night.$old$, $new$What does a lights-and-sounds supplier cover?

Both the audio and the lighting design — and often the technician who runs it live throughout the reception. In the Philippines, "lights and sounds" is usually one combined supplier. Understanding the pieces helps you ask the right questions, and tells you quickly whether a quote is complete or quietly missing something you will need on the night.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-lights-and-sounds-guide'
   AND position($old$What lights and sounds actually covers

In the Philippines, "lights and sounds" is usually one combined supplier handling both the audio and the lighting design — and often the technician who runs it live throughout the reception. Understanding the pieces helps you ask the right questions, and tells you quickly whether a quote is complete or quietly missing something you will need on the night.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Match the setup to your venue and program

There is no universal package, because every room is different. A garden or open-air venue needs more power, weather contingencies, and speakers that carry without echoing into the night. A ballroom needs sound tuned so it fills the space without booming. The single most important step is a venue ocular — the supplier visiting your actual location to plan placement, power, and coverage. Booking lights and sound without one is how couples end up with thin audio in half the room.$old$, $new$Why does the venue change the setup?

Because every room is different, there is no universal package — and the single most important step is a venue ocular, the supplier visiting your actual location to plan placement, power, and coverage. A garden or open-air venue needs more power, weather contingencies, and speakers that carry without echoing into the night. A ballroom needs sound tuned so it fills the space without booming. Booking lights and sound without an ocular is how couples end up with thin audio in half the room.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-lights-and-sounds-guide'
   AND position($old$Match the setup to your venue and program

There is no universal package, because every room is different. A garden or open-air venue needs more power, weather contingencies, and speakers that carry without echoing into the night. A ballroom needs sound tuned so it fills the space without booming. The single most important step is a venue ocular — the supplier visiting your actual location to plan placement, power, and coverage. Booking lights and sound without one is how couples end up with thin audio in half the room.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The questions that prevent disasters$old$, $new$What should you ask before you sign?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-lights-and-sounds-guide'
   AND position($old$The questions that prevent disasters$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Coordinate the lights and sounds team with your host and music early, ideally at the same planning meeting, so the entrance music, the dimming for the first dance, and the spotlight cues all land together rather than fighting each other on the night. Lights-and-sounds packages in the Philippines range widely with room size, gear quality, the length of the event, and whether LED screens are included. The order of spending matters more than the total: put your money first into clear, reliable sound and a live operator who stays for the whole program. The lighting flourishes — the uplights, your initials in light, the warm wash on the walls — are genuinely worth it, but only once the room can hear you say "I do."$old$, $new$Where should the AV budget go first?

Into clear, reliable sound and a live operator who stays for the whole program. Lights-and-sounds packages in the Philippines range widely with room size, gear quality, the length of the event, and whether LED screens are included, but the order of spending matters more than the total. The lighting flourishes — the uplights, your initials in light, the warm wash on the walls — are genuinely worth it, but only once the room can hear you say "I do." Then coordinate the lights and sounds team with your host and music early, ideally at the same planning meeting, so the entrance music, the dimming for the first dance, and the spotlight cues all land together rather than fighting each other on the night.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-lights-and-sounds-guide'
   AND position($old$Coordinate the lights and sounds team with your host and music early, ideally at the same planning meeting, so the entrance music, the dimming for the first dance, and the spotlight cues all land together rather than fighting each other on the night. Lights-and-sounds packages in the Philippines range widely with room size, gear quality, the length of the event, and whether LED screens are included. The order of spending matters more than the total: put your money first into clear, reliable sound and a live operator who stays for the whole program. The lighting flourishes — the uplights, your initials in light, the warm wash on the walls — are genuinely worth it, but only once the room can hear you say "I do."$old$ IN body) > 0;

-- ── drone-coverage-wedding-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$When a drone genuinely adds something

Drone footage shines when your setting is itself the story. Outdoor and destination weddings — beaches, gardens, hillsides, lakeside resorts, grand estates — are transformed by an aerial perspective that reveals scale and surroundings you simply cannot capture from the ground. The reveal of a venue from above, or a slow pull-back from the two of you to the whole landscape, is the kind of shot that opens a wedding film beautifully. At a compact indoor reception, by contrast, a drone has almost nothing to do and quickly becomes a noisy gimmick. So ask yourself honestly whether your venue earns the sky shot before you pay for it, rather than booking it because every film you have watched lately seems to have one.$old$, $new$Is drone coverage worth it for a wedding?

Yes, when your setting is itself the story. Outdoor and destination weddings — beaches, gardens, hillsides, lakeside resorts, grand estates — are transformed by an aerial perspective that reveals scale and surroundings you simply cannot capture from the ground. The reveal of a venue from above, or a slow pull-back from the two of you to the whole landscape, is the kind of shot that opens a wedding film beautifully. At a compact indoor reception, by contrast, a drone has almost nothing to do and quickly becomes a noisy gimmick. So ask yourself honestly whether your venue earns the sky shot before you pay for it, rather than booking it because every film you have watched lately seems to have one.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'drone-coverage-wedding-philippines'
   AND position($old$When a drone genuinely adds something

Drone footage shines when your setting is itself the story. Outdoor and destination weddings — beaches, gardens, hillsides, lakeside resorts, grand estates — are transformed by an aerial perspective that reveals scale and surroundings you simply cannot capture from the ground. The reveal of a venue from above, or a slow pull-back from the two of you to the whole landscape, is the kind of shot that opens a wedding film beautifully. At a compact indoor reception, by contrast, a drone has almost nothing to do and quickly becomes a noisy gimmick. So ask yourself honestly whether your venue earns the sky shot before you pay for it, rather than booking it because every film you have watched lately seems to have one.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The rules and the venue

Drone flying in the Philippines is regulated, and rules can vary by area and aircraft — near airports, in controlled airspace, and in some municipalities there are real restrictions, and certain operations require authorisation. The simplest path is to let the supplier own this: a professional aerial operator should know what is and is not allowed and should secure any clearance needed. Ask each supplier in writing how they handle permissions for your specific location.$old$, $new$Can you fly a drone at a wedding in the Philippines?

It depends on where you are: drone flying in the Philippines is regulated, and rules can vary by area and aircraft — near airports, in controlled airspace, and in some municipalities there are real restrictions, and certain operations require authorisation. The simplest path is to let the supplier own this: a professional aerial operator should know what is and is not allowed and should secure any clearance needed. Ask each supplier in writing how they handle permissions for your specific location.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'drone-coverage-wedding-philippines'
   AND position($old$The rules and the venue

Drone flying in the Philippines is regulated, and rules can vary by area and aircraft — near airports, in controlled airspace, and in some municipalities there are real restrictions, and certain operations require authorisation. The simplest path is to let the supplier own this: a professional aerial operator should know what is and is not allowed and should secure any clearance needed. Ask each supplier in writing how they handle permissions for your specific location.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Questions to settle before you book

Beyond the law, there are practical limits that no skill can overcome. Drones cannot fly safely in strong wind or heavy rain, which makes the rainy-season wedding a real gamble for aerial shots. Most venues — especially churches and heritage properties — have their own rules about aircraft on the grounds, and indoor flying is generally a firm no for safety reasons. None of this should be a surprise on the day. A weather contingency and a written venue green light should both be settled long before the wedding, so that if the drone genuinely cannot go up, you have already made peace with it rather than losing a shot you were counting on.$old$, $new$What if it rains or the venue says no?

Then the drone stays down — so settle a weather plan and a written venue green light long before the wedding. Beyond the law, there are practical limits that no skill can overcome. Drones cannot fly safely in strong wind or heavy rain, which makes the rainy-season wedding a real gamble for aerial shots. Most venues — especially churches and heritage properties — have their own rules about aircraft on the grounds, and indoor flying is generally a firm no for safety reasons. None of this should be a surprise on the day. If the drone genuinely cannot go up, you will have already made peace with it rather than losing a shot you were counting on.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'drone-coverage-wedding-philippines'
   AND position($old$Questions to settle before you book

Beyond the law, there are practical limits that no skill can overcome. Drones cannot fly safely in strong wind or heavy rain, which makes the rainy-season wedding a real gamble for aerial shots. Most venues — especially churches and heritage properties — have their own rules about aircraft on the grounds, and indoor flying is generally a firm no for safety reasons. None of this should be a surprise on the day. A weather contingency and a written venue green light should both be settled long before the wedding, so that if the drone genuinely cannot go up, you have already made peace with it rather than losing a shot you were counting on.$old$ IN body) > 0;

-- ── what-zero-commission-means-for-couples ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$What you pay a supplier

The price you discuss with a supplier is the price between the two of you. Ask each supplier for an itemised quote, so you can compare what is included line by line, and agree the payment schedule in writing before you pay a reservation fee.$old$, $new$What do you pay a supplier?

The price the two of you agree, and it stays between you and the supplier. Ask each supplier for an itemised quote, so you can compare what is included line by line, and agree the payment schedule in writing before you pay a reservation fee.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'what-zero-commission-means-for-couples'
   AND position($old$What you pay a supplier

The price you discuss with a supplier is the price between the two of you. Ask each supplier for an itemised quote, so you can compare what is included line by line, and agree the payment schedule in writing before you pay a reservation fee.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$What you pay Setnayan

Planning on Setnayan is free: the checklist, guest list, budget and seating, plus a free Event Hub with online RSVP. Paid plans (Event Plus, Event Pro and Event Ultra) add optional extras for the day. You choose one only if you want what it adds.

Why we built it this way$old$, $new$What do you pay Setnayan?

Nothing for planning: the checklist, guest list, budget and seating on Setnayan are free, plus a free Event Hub with online RSVP. Paid plans (Event Plus, Event Pro and Event Ultra) add optional extras for the day. You choose one only if you want what it adds, and their prices are on setnayan.com/pricing.

Why does Setnayan work this way?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'what-zero-commission-means-for-couples'
   AND position($old$What you pay Setnayan

Planning on Setnayan is free: the checklist, guest list, budget and seating, plus a free Event Hub with online RSVP. Paid plans (Event Plus, Event Pro and Event Ultra) add optional extras for the day. You choose one only if you want what it adds.

Why we built it this way$old$ IN body) > 0;

-- ── aglipayan-wedding-overview ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$A familiar liturgical form

Because the Iglesia Filipina Independiente shares much of its liturgical heritage with the Catholic and Anglican traditions, an Aglipayan wedding will be recognisable to most Filipino guests. It is a solemn church ceremony, officiated by a priest, with the rhythm and dignity of a liturgical rite. Couples often see the same beloved Filipino sacramental symbols woven in, which means guests of many backgrounds tend to feel immediately at home in the pews.$old$, $new$What is an Aglipayan wedding like?

A solemn church ceremony that most Filipino guests will recognise, because the Iglesia Filipina Independiente shares much of its liturgical heritage with the Catholic and Anglican traditions. It is officiated by a priest, with the rhythm and dignity of a liturgical rite. Couples often see the same beloved Filipino sacramental symbols woven in, which means guests of many backgrounds tend to feel immediately at home in the pews.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'aglipayan-wedding-overview'
   AND position($old$A familiar liturgical form

Because the Iglesia Filipina Independiente shares much of its liturgical heritage with the Catholic and Anglican traditions, an Aglipayan wedding will be recognisable to most Filipino guests. It is a solemn church ceremony, officiated by a priest, with the rhythm and dignity of a liturgical rite. Couples often see the same beloved Filipino sacramental symbols woven in, which means guests of many backgrounds tend to feel immediately at home in the pews.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Confirming the requirements

As with any church wedding, the parish sets its own requirements — documents, schedules, and any preparation it asks of the couple. These can differ from parish to parish, so the right move is to visit your local Aglipayan church early and ask directly. We keep specifics general here precisely because your parish, not an article, is the authority. An early visit also lets you build a warm relationship with the priest who will marry you, which makes the whole experience more personal. Bring your questions, take notes, and let the parish set the pace for the religious preparation.

The shared Filipino layer

Around the ceremony, the planning mirrors any Filipino wedding: the entourage and sponsors, the reception, the caterer and the photographer. The civil requirement — the marriage licence — applies to every marriage in the country and should be handled early, because the legal timeline does not bend regardless of which church marries you. If the sacramental symbols are new to you, our explainer on Filipino wedding traditions unpacks the veil, the cord and the thirteen coins so guests and couple alike understand what each one means.$old$, $new$What does the parish require?

Your parish decides: as with any church wedding, the parish sets its own requirements — documents, schedules, and any preparation it asks of the couple. These can differ from parish to parish, so the right move is to visit your local Aglipayan church early and ask directly. We keep specifics general here precisely because your parish, not an article, is the authority. An early visit also lets you build a warm relationship with the priest who will marry you, which makes the whole experience more personal. Bring your questions, take notes, and let the parish set the pace for the religious preparation.

What else do you plan around the ceremony?

The same things as any Filipino wedding. Around the ceremony, the planning covers the entourage and sponsors, the reception, the caterer and the photographer. The civil requirement — the marriage licence — applies to every marriage in the country and should be handled early, because the legal timeline does not bend regardless of which church marries you. If the sacramental symbols are new to you, our explainer on Filipino wedding traditions unpacks the veil, the cord and the thirteen coins so guests and couple alike understand what each one means.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'aglipayan-wedding-overview'
   AND position($old$Confirming the requirements

As with any church wedding, the parish sets its own requirements — documents, schedules, and any preparation it asks of the couple. These can differ from parish to parish, so the right move is to visit your local Aglipayan church early and ask directly. We keep specifics general here precisely because your parish, not an article, is the authority. An early visit also lets you build a warm relationship with the priest who will marry you, which makes the whole experience more personal. Bring your questions, take notes, and let the parish set the pace for the religious preparation.

The shared Filipino layer

Around the ceremony, the planning mirrors any Filipino wedding: the entourage and sponsors, the reception, the caterer and the photographer. The civil requirement — the marriage licence — applies to every marriage in the country and should be handled early, because the legal timeline does not bend regardless of which church marries you. If the sacramental symbols are new to you, our explainer on Filipino wedding traditions unpacks the veil, the cord and the thirteen coins so guests and couple alike understand what each one means.$old$ IN body) > 0;

-- ── hidden-wedding-costs-couples-forget ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$The supplier extras hiding in the fine print

Most package prices are a starting point, not a ceiling. The gap between the quoted price and the final bill is usually filled by charges that were always going to apply — you just have to know to ask.$old$, $new$What extra charges do suppliers add?

Overtime, corkage, service charge, travel and extra staff are the usual ones: most package prices are a starting point, not a ceiling. The gap between the quoted price and the final bill is usually filled by charges that were always going to apply — you just have to know to ask.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'hidden-wedding-costs-couples-forget'
   AND position($old$The supplier extras hiding in the fine print

Most package prices are a starting point, not a ceiling. The gap between the quoted price and the final bill is usually filled by charges that were always going to apply — you just have to know to ask.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The fees, gifts, and creep that slip the mind

Beyond the suppliers, a whole layer of smaller obligations rarely makes the first budget — until they all land at once in the final weeks. And then there are the costs that feel too small to matter individually but pile up quietly. None of these is large on its own; together, they are often the entire difference between coming in on budget and going over, which is exactly why naming them in advance is half the battle won.$old$, $new$What other wedding costs do couples forget?

The fees, the gifts, and the small upgrades that creep in. Beyond the suppliers, a whole layer of smaller obligations rarely makes the first budget — until they all land at once in the final weeks. And then there are the costs that feel too small to matter individually but pile up quietly. None of these is large on its own; together, they are often the entire difference between coming in on budget and going over, which is exactly why naming them in advance is half the battle won.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'hidden-wedding-costs-couples-forget'
   AND position($old$The fees, gifts, and creep that slip the mind

Beyond the suppliers, a whole layer of smaller obligations rarely makes the first budget — until they all land at once in the final weeks. And then there are the costs that feel too small to matter individually but pile up quietly. None of these is large on its own; together, they are often the entire difference between coming in on budget and going over, which is exactly why naming them in advance is half the battle won.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The fix is one number: your buffer

You cannot predict every hidden cost — but you can absorb them. Set aside a contingency of about 10 to 15 percent of your total from the very start and treat it as untouchable until the final weeks. When the corkage and the overtime and the surprise guests arrive, you simply reach into the buffer instead of into panic. Two habits catch nearly everything else: whenever you take a quote, ask the one magic question — "Is there anything not included in this price?" — and write the answer down; and keep one running budget where every quote, deposit, and extra fee lives in the same place. Hidden costs hide precisely because they are scattered — a corkage note in one chat, a travel fee in an email, an overtime rate mentioned in a call. Pulled into a single view, they stop being surprises and become line items you saw coming. The goal is not to spend less on the day; it is to know your real total before the day, so the final invoice simply confirms what you already expected — and your wedding ends on joy, not a jolt.

Capture every quote, extra, and fee in one budget so nothing hides — free with your Setnayan workspace.
setnayan.com/signup$old$, $new$How do you plan for costs you cannot see yet?

Set aside a contingency of about 10 to 15 percent of your total from the very start and treat it as untouchable until the final weeks. You cannot predict every hidden cost — but you can absorb them. When the corkage and the overtime and the surprise guests arrive, you simply reach into the buffer instead of into panic. Two habits catch nearly everything else: whenever you take a quote, ask the one magic question — "Is there anything not included in this price?" — and write the answer down; and keep one running budget where every quote, deposit, and extra fee lives in the same place. Hidden costs hide precisely because they are scattered — a corkage note in one chat, a travel fee in an email, an overtime rate mentioned in a call. Pulled into a single view, they stop being surprises and become line items you saw coming. The goal is not to spend less on the day; it is to know your real total before the day, so the final invoice simply confirms what you already expected — and your wedding ends on joy, not a jolt.

See how the Setnayan budget puts every supplier and your own expenses in one list, so nothing hides.
setnayan.com/features/budget$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'hidden-wedding-costs-couples-forget'
   AND position($old$The fix is one number: your buffer

You cannot predict every hidden cost — but you can absorb them. Set aside a contingency of about 10 to 15 percent of your total from the very start and treat it as untouchable until the final weeks. When the corkage and the overtime and the surprise guests arrive, you simply reach into the buffer instead of into panic. Two habits catch nearly everything else: whenever you take a quote, ask the one magic question — "Is there anything not included in this price?" — and write the answer down; and keep one running budget where every quote, deposit, and extra fee lives in the same place. Hidden costs hide precisely because they are scattered — a corkage note in one chat, a travel fee in an email, an overtime rate mentioned in a call. Pulled into a single view, they stop being surprises and become line items you saw coming. The goal is not to spend less on the day; it is to know your real total before the day, so the final invoice simply confirms what you already expected — and your wedding ends on joy, not a jolt.

Capture every quote, extra, and fee in one budget so nothing hides — free with your Setnayan workspace.
setnayan.com/signup$old$ IN body) > 0;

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

-- ── wedding-florist-styling-guide-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Spend on impact, save on the rest

Flowers reward strategy. A few statement moments — the ceremony backdrop, the couple’s table, the bridal bouquet — carry most of the visual weight and most of the photos. Pour your budget there and keep the rest simple, and the room still feels lush; spreading the same money thinly across every table often reads as underwhelming everywhere. Two levers make a big difference here. First, lean on in-season and locally grown blooms — they cost far less than imported flowers flown in cold, and they hold up better in the heat, and a good florist will steer you toward what looks best on your date. Second, be honest about fresh versus faux: high-quality silk or dried elements can stretch a budget and survive a humid afternoon, and mixing them with a few fresh focal blooms is a common, sensible move that no guest will ever notice.$old$, $new$Where should the flower budget go?

Into a few statement moments — the ceremony backdrop, the couple’s table, the bridal bouquet — which carry most of the visual weight and most of the photos. Flowers reward strategy: pour your budget there and keep the rest simple, and the room still feels lush; spreading the same money thinly across every table often reads as underwhelming everywhere. Two levers make a big difference here. First, lean on in-season and locally grown blooms — they cost far less than imported flowers flown in cold, and they hold up better in the heat, and a good florist will steer you toward what looks best on your date. Second, be honest about fresh versus faux: high-quality silk or dried elements can stretch a budget and survive a humid afternoon, and mixing them with a few fresh focal blooms is a common, sensible move that no guest will ever notice.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-florist-styling-guide-philippines'
   AND position($old$Spend on impact, save on the rest

Flowers reward strategy. A few statement moments — the ceremony backdrop, the couple’s table, the bridal bouquet — carry most of the visual weight and most of the photos. Pour your budget there and keep the rest simple, and the room still feels lush; spreading the same money thinly across every table often reads as underwhelming everywhere. Two levers make a big difference here. First, lean on in-season and locally grown blooms — they cost far less than imported flowers flown in cold, and they hold up better in the heat, and a good florist will steer you toward what looks best on your date. Second, be honest about fresh versus faux: high-quality silk or dried elements can stretch a budget and survive a humid afternoon, and mixing them with a few fresh focal blooms is a common, sensible move that no guest will ever notice.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Bring a clear vision, and read the contract

The best meetings start with a mood board. Bring images of arrangements, colours, and rooms you love — and a few you do not — so the supplier can quote against something real. Share your palette, your venue, and your guest count, then ask for an itemised proposal so you can see where the money goes.$old$, $new$What should you bring to the first meeting?

A mood board. Bring images of arrangements, colours, and rooms you love — and a few you do not — so the supplier can quote against something real. Share your palette, your venue, and your guest count, then ask for an itemised proposal so you can see where the money goes.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-florist-styling-guide-philippines'
   AND position($old$Bring a clear vision, and read the contract

The best meetings start with a mood board. Bring images of arrangements, colours, and rooms you love — and a few you do not — so the supplier can quote against something real. Share your palette, your venue, and your guest count, then ask for an itemised proposal so you can see where the money goes.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Wedding florals and styling in the Philippines span a wide range — modest packages for an intimate wedding through to substantial figures for full ballroom transformations. The number that matters is not the total but the fit: a supplier who understands your mood board, respects your budget, and tells you honestly what is achievable on your date.$old$, $new$How much do wedding florals cost?

It depends on the scale: florals and styling span a wide range — modest packages for an intimate wedding through to substantial figures for full ballroom transformations — so ask suppliers for a quote against your mood board. The number that matters is not the total but the fit: a supplier who understands your mood board, respects your budget, and tells you honestly what is achievable on your date.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-florist-styling-guide-philippines'
   AND position($old$Wedding florals and styling in the Philippines span a wide range — modest packages for an intimate wedding through to substantial figures for full ballroom transformations. The number that matters is not the total but the fit: a supplier who understands your mood board, respects your budget, and tells you honestly what is achievable on your date.$old$ IN body) > 0;

-- ── wedding-photo-deliverables-explained ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Edited files versus raw files

Edited files are the finished, colour-corrected photos the photographer hand-picks and processes — the polished images that match the portfolio you fell for. This is the actual craft you are hiring them for. Raw files, on the other hand, are the untouched, straight-out-of-camera originals, and there are thousands of them: the blinks, the test shots, the near-identical duplicates, the frames where someone walked into the shot. Many reputable photographers do not hand over raws at all, because unedited frames are simply not how they want their work represented, and editing is part of their signature. Both positions are completely normal in the industry; what matters is that you know which one applies before you book, not after.$old$, $new$Do you get the raw files from your wedding photographer?

Often not — many reputable photographers hand over only edited files, so ask before you book, not after. Edited files are the finished, colour-corrected photos the photographer hand-picks and processes — the polished images that match the portfolio you fell for. This is the actual craft you are hiring them for. Raw files, on the other hand, are the untouched, straight-out-of-camera originals, and there are thousands of them: the blinks, the test shots, the near-identical duplicates, the frames where someone walked into the shot. Photographers who keep raws back do so because unedited frames are simply not how they want their work represented, and editing is part of their signature. Both positions are completely normal in the industry.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-photo-deliverables-explained'
   AND position($old$Edited files versus raw files

Edited files are the finished, colour-corrected photos the photographer hand-picks and processes — the polished images that match the portfolio you fell for. This is the actual craft you are hiring them for. Raw files, on the other hand, are the untouched, straight-out-of-camera originals, and there are thousands of them: the blinks, the test shots, the near-identical duplicates, the frames where someone walked into the shot. Many reputable photographers do not hand over raws at all, because unedited frames are simply not how they want their work represented, and editing is part of their signature. Both positions are completely normal in the industry; what matters is that you know which one applies before you book, not after.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$How many photos, and how you receive them

A full wedding day commonly yields a few hundred final edited images, though the number varies widely by photographer and hours of coverage. These usually arrive through an online album or a cloud download link, sometimes alongside a USB drive. Watch the fine print on how long that album or link stays live — some expire in a matter of months, and you do not want to lose access before you have downloaded and backed up everything.$old$, $new$How many wedding photos will you get?

Commonly a few hundred final edited images for a full wedding day, though the number varies widely by photographer and hours of coverage. These usually arrive through an online album or a cloud download link, sometimes alongside a USB drive. Watch the fine print on how long that album or link stays live — some expire in a matter of months, and you do not want to lose access before you have downloaded and backed up everything.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-photo-deliverables-explained'
   AND position($old$How many photos, and how you receive them

A full wedding day commonly yields a few hundred final edited images, though the number varies widely by photographer and hours of coverage. These usually arrive through an online album or a cloud download link, sometimes alongside a USB drive. Watch the fine print on how long that album or link stays live — some expire in a matter of months, and you do not want to lose access before you have downloaded and backed up everything.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The album and physical prints

A printed album is a separate craft and, very often, a separate line in the budget. Quality varies enormously — from a simple soft-cover photobook you could order online yourself, to a thick, lay-flat heirloom album with archival paper and a fabric or leather cover that will survive being handled for decades. If an album is part of your package, do not assume; confirm the page count, the physical size, how many rounds of design revisions you are allowed, and the turnaround time, which commonly runs several months after the digital files are delivered. An album is usually the very last thing you receive, so factor that wait into your expectations rather than being caught out by it.$old$, $new$Is a printed album included?

Not always — a printed album is a separate craft and, very often, a separate line in the budget. Quality varies enormously — from a simple soft-cover photobook you could order online yourself, to a thick, lay-flat heirloom album with archival paper and a fabric or leather cover that will survive being handled for decades. If an album is part of your package, do not assume; confirm the page count, the physical size, how many rounds of design revisions you are allowed, and the turnaround time, which commonly runs several months after the digital files are delivered. An album is usually the very last thing you receive, so factor that wait into your expectations rather than being caught out by it.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-photo-deliverables-explained'
   AND position($old$The album and physical prints

A printed album is a separate craft and, very often, a separate line in the budget. Quality varies enormously — from a simple soft-cover photobook you could order online yourself, to a thick, lay-flat heirloom album with archival paper and a fabric or leather cover that will survive being handled for decades. If an album is part of your package, do not assume; confirm the page count, the physical size, how many rounds of design revisions you are allowed, and the turnaround time, which commonly runs several months after the digital files are delivered. An album is usually the very last thing you receive, so factor that wait into your expectations rather than being caught out by it.$old$ IN body) > 0;

-- ── why-wedding-planning-should-be-free ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$The tools are not the wedding

There is a clear line between the wedding itself and the act of organising it. Your venue, your caterer, your photographer — those have real costs, because real people and resources go into them. But a checklist that reminds you what to do twelve months out, a guest list that tracks RSVPs, a budget that tells you how much is left, a seating chart that sorts your tables — these are organising tools. They do not add to the wedding; they keep it from falling apart. They are the wedding-planning equivalent of pen and paper, and no one should have to rent the pen. Charging a couple for the ability to stay on top of their own plans turns a basic need into a paywall, and that never sat right with us. The couples most likely to need a clear budget and a tidy guest list are often the ones watching every peso most closely — exactly the people who should not be charged for staying organised.$old$, $new$Why should wedding planning tools be free?

Because they do not add to the wedding; they keep it from falling apart. There is a clear line between the wedding itself and the act of organising it. Your venue, your caterer, your photographer — those have real costs, because real people and resources go into them. But a checklist that reminds you what to do twelve months out, a guest list that tracks RSVPs, a budget that tells you how much is left, a seating chart that sorts your tables — these are organising tools. They are the wedding-planning equivalent of pen and paper, and no one should have to rent the pen. Charging a couple for the ability to stay on top of their own plans turns a basic need into a paywall, and that never sat right with us. The couples most likely to need a clear budget and a tidy guest list are often the ones watching every peso most closely — exactly the people who should not be charged for staying organised.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'why-wedding-planning-should-be-free'
   AND position($old$The tools are not the wedding

There is a clear line between the wedding itself and the act of organising it. Your venue, your caterer, your photographer — those have real costs, because real people and resources go into them. But a checklist that reminds you what to do twelve months out, a guest list that tracks RSVPs, a budget that tells you how much is left, a seating chart that sorts your tables — these are organising tools. They do not add to the wedding; they keep it from falling apart. They are the wedding-planning equivalent of pen and paper, and no one should have to rent the pen. Charging a couple for the ability to stay on top of their own plans turns a basic need into a paywall, and that never sat right with us. The couples most likely to need a clear budget and a tidy guest list are often the ones watching every peso most closely — exactly the people who should not be charged for staying organised.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$What "free" actually covers$old$, $new$What does free planning on Setnayan cover?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'why-wedding-planning-should-be-free'
   AND position($old$What "free" actually covers$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Why we can do it this way

Free is only sustainable if it is honest, so here is the plain version. Planning on Setnayan is free: the checklist, guest list, budget and seating. It costs us very little to run for each couple, and we would rather earn your trust early than charge you for the basics. Paid plans (Event Plus, Event Pro and Event Ultra) add optional extras for the day — the kind of premium touches that go beyond plain planning. There is no trial timer counting down and no card you must enter just to begin.$old$, $new$Is there a catch?

No. Free is only sustainable if it is honest, so here is the plain version. Planning on Setnayan is free: the checklist, guest list, budget and seating. It costs us very little to run for each couple, and we would rather earn your trust early than charge you for the basics. Paid plans (Event Plus, Event Pro and Event Ultra) add optional extras for the day — the kind of premium touches that go beyond plain planning. Their prices are on setnayan.com/pricing. There is no trial timer counting down and no card you must enter just to begin.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'why-wedding-planning-should-be-free'
   AND position($old$Why we can do it this way

Free is only sustainable if it is honest, so here is the plain version. Planning on Setnayan is free: the checklist, guest list, budget and seating. It costs us very little to run for each couple, and we would rather earn your trust early than charge you for the basics. Paid plans (Event Plus, Event Pro and Event Ultra) add optional extras for the day — the kind of premium touches that go beyond plain planning. There is no trial timer counting down and no card you must enter just to begin.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Set up your free planning workspace and start your checklist today.
setnayan.com/signup$old$, $new$See what free planning includes, and what Event Plus, Event Pro and Event Ultra add.
setnayan.com/pricing$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'why-wedding-planning-should-be-free'
   AND position($old$Set up your free planning workspace and start your checklist today.
setnayan.com/signup$old$ IN body) > 0;

-- ── born-again-christian-wedding-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$A ceremony built on Scripture and worship

Where a Catholic wedding follows a fixed liturgy, a born-again ceremony is usually led by the pastor with more flexibility in its shape. Expect worship songs, a message or short sermon from the Word, heartfelt prayers over the couple, and vows that many couples choose to personalise. The tone is celebratory and devotional at once — a congregation rejoicing with the couple before God. For many couples, the chance to make the ceremony a genuine expression of their own walk of faith is the whole point.$old$, $new$What happens at a born-again Christian wedding?

Expect worship songs, a message or short sermon from the Word, heartfelt prayers over the couple, and vows that many couples choose to personalise. Where a Catholic wedding follows a fixed liturgy, a born-again ceremony is usually led by the pastor with more flexibility in its shape. The tone is celebratory and devotional at once — a congregation rejoicing with the couple before God. For many couples, the chance to make the ceremony a genuine expression of their own walk of faith is the whole point.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'born-again-christian-wedding-philippines'
   AND position($old$A ceremony built on Scripture and worship

Where a Catholic wedding follows a fixed liturgy, a born-again ceremony is usually led by the pastor with more flexibility in its shape. Expect worship songs, a message or short sermon from the Word, heartfelt prayers over the couple, and vows that many couples choose to personalise. The tone is celebratory and devotional at once — a congregation rejoicing with the couple before God. For many couples, the chance to make the ceremony a genuine expression of their own walk of faith is the whole point.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Ask your church first

Requirements vary widely across independent and denominational churches — some ask for membership, a season of counselling, or specific documents before they will hold a wedding. Because there is no single national standard for born-again ceremonies, your own congregation is the authority on what it asks of you. Begin that conversation with your pastor early, well before you lock in a date, so the church’s requirements and your preferred timeline have room to meet in the middle rather than collide.

The reception and the legal side

Outside the ceremony, planning looks much like any Filipino wedding: a venue, a caterer, photo and video, and a guest list. And as with every marriage in the country, the civil requirement — the marriage licence — still applies, so handle it early. If you are weighing a church ceremony against a purely civil one, our civil-versus-church explainer lays out the differences plainly, which can be a helpful conversation to have with your partner before you commit. Many born-again couples also build a simple programme that includes worship, so guests of every background can follow along and feel part of the day.$old$, $new$What does your church require?

Ask your own pastor, because requirements vary widely across independent and denominational churches — some ask for membership, a season of counselling, or specific documents before they will hold a wedding. Because there is no single national standard for born-again ceremonies, your own congregation is the authority on what it asks of you. Begin that conversation with your pastor early, well before you lock in a date, so the church’s requirements and your preferred timeline have room to meet in the middle rather than collide.

Do you still need a marriage licence?

Yes — as with every marriage in the country, the civil requirement of the marriage licence still applies, so handle it early. Outside the ceremony, planning looks much like any Filipino wedding: a venue, a caterer, photo and video, and a guest list. If you are weighing a church ceremony against a purely civil one, our civil-versus-church explainer lays out the differences plainly, which can be a helpful conversation to have with your partner before you commit. Many born-again couples also build a simple programme that includes worship, so guests of every background can follow along and feel part of the day.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'born-again-christian-wedding-philippines'
   AND position($old$Ask your church first

Requirements vary widely across independent and denominational churches — some ask for membership, a season of counselling, or specific documents before they will hold a wedding. Because there is no single national standard for born-again ceremonies, your own congregation is the authority on what it asks of you. Begin that conversation with your pastor early, well before you lock in a date, so the church’s requirements and your preferred timeline have room to meet in the middle rather than collide.

The reception and the legal side

Outside the ceremony, planning looks much like any Filipino wedding: a venue, a caterer, photo and video, and a guest list. And as with every marriage in the country, the civil requirement — the marriage licence — still applies, so handle it early. If you are weighing a church ceremony against a purely civil one, our civil-versus-church explainer lays out the differences plainly, which can be a helpful conversation to have with your partner before you commit. Many born-again couples also build a simple programme that includes worship, so guests of every background can follow along and feel part of the day.$old$ IN body) > 0;

-- ── name-change-after-marriage-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$First, know that it is your choice

In the Philippines, a wife may adopt her husband’s surname — but she is not required to. Keeping your maiden name is perfectly legal, and many women do, for professional, personal, or practical reasons. You can use your husband’s surname, combine the two, or keep your own. There is no wrong answer, and no one can force the choice on you. Decide what feels right for your life and career before you touch a single form, and know that changing your surname does not change who you legally are or what you owe — your contracts, debts, and professional history all carry over.$old$, $new$Do you have to change your surname after marriage?

No. In the Philippines, a wife may adopt her husband’s surname — but she is not required to. Keeping your maiden name is perfectly legal, and many women do, for professional, personal, or practical reasons. You can use your husband’s surname, combine the two, or keep your own. There is no wrong answer, and no one can force the choice on you. Decide what feels right for your life and career before you touch a single form, and know that changing your surname does not change who you legally are or what you owe — your contracts, debts, and professional history all carry over.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'name-change-after-marriage-philippines'
   AND position($old$First, know that it is your choice

In the Philippines, a wife may adopt her husband’s surname — but she is not required to. Keeping your maiden name is perfectly legal, and many women do, for professional, personal, or practical reasons. You can use your husband’s surname, combine the two, or keep your own. There is no wrong answer, and no one can force the choice on you. Decide what feels right for your life and career before you touch a single form, and know that changing your surname does not change who you legally are or what you owe — your contracts, debts, and professional history all carry over.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$If you choose to change it, start at the source

If you decide to use your married surname, the change ripples outward from one master document: your PSA marriage certificate. That certificate is the proof every agency will ask for, so secure a few original copies first — several offices will each want to keep one, and running out mid-process means another wait. Everything else is simply updating records to match it, one office at a time. There is no single switch that changes your name everywhere; you update each record yourself, which is exactly why a sensible order matters and why doing it with the certificate already in hand keeps the whole thing from feeling overwhelming.

The order to update everything$old$, $new$What do you need before you change your name?

Your PSA marriage certificate — several original copies of it. If you decide to use your married surname, the change ripples outward from that one master document. It is the proof every agency will ask for, so secure the copies first — several offices will each want to keep one, and running out mid-process means another wait. Everything else is simply updating records to match it, one office at a time. There is no single switch that changes your name everywhere; you update each record yourself, which is exactly why a sensible order matters and why doing it with the certificate already in hand keeps the whole thing from feeling overwhelming.

In what order should you update your records?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'name-change-after-marriage-philippines'
   AND position($old$If you choose to change it, start at the source

If you decide to use your married surname, the change ripples outward from one master document: your PSA marriage certificate. That certificate is the proof every agency will ask for, so secure a few original copies first — several offices will each want to keep one, and running out mid-process means another wait. Everything else is simply updating records to match it, one office at a time. There is no single switch that changes your name everywhere; you update each record yourself, which is exactly why a sensible order matters and why doing it with the certificate already in hand keeps the whole thing from feeling overwhelming.

The order to update everything$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Take your time — there is no rush

One reassurance worth holding on to: changing your surname does not change who you legally are or what you owe. Your contracts, your debts, and your professional history all carry over — only the name on your records is updated to match your marriage certificate. So there is no penalty for taking it at a comfortable pace, and no single deadline by which everything must be done. Plenty of women update the documents they use most first, then handle the rest over the following months as renewals come up naturally, turning what sounds like a giant ordeal into a series of small, manageable errands. Whether you keep your name, change it, or blend the two, the decision is yours and the process is gentle once you start at the source and work outward, one office at a time.

Keep your post-wedding to-do list right beside your plan — free with every Setnayan account.
setnayan.com/signup$old$, $new$Is there a deadline to change your name?

There is no single deadline by which everything must be done, and no penalty for taking it at a comfortable pace. One reassurance worth holding on to: changing your surname does not change who you legally are or what you owe. Your contracts, your debts, and your professional history all carry over — only the name on your records is updated to match your marriage certificate. Plenty of women update the documents they use most first, then handle the rest over the following months as renewals come up naturally, turning what sounds like a giant ordeal into a series of small, manageable errands. Whether you keep your name, change it, or blend the two, the decision is yours and the process is gentle once you start at the source and work outward, one office at a time.

Need your PSA marriage certificate first? Here is when and how to get it.
setnayan.com/articles/psa-marriage-certificate-how-to-get$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'name-change-after-marriage-philippines'
   AND position($old$Take your time — there is no rush

One reassurance worth holding on to: changing your surname does not change who you legally are or what you owe. Your contracts, your debts, and your professional history all carry over — only the name on your records is updated to match your marriage certificate. So there is no penalty for taking it at a comfortable pace, and no single deadline by which everything must be done. Plenty of women update the documents they use most first, then handle the rest over the following months as renewals come up naturally, turning what sounds like a giant ordeal into a series of small, manageable errands. Whether you keep your name, change it, or blend the two, the decision is yours and the process is gentle once you start at the source and work outward, one office at a time.

Keep your post-wedding to-do list right beside your plan — free with every Setnayan account.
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

-- ── wedding-cake-guide-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Real tiers, fake tiers, and what you are paying for

A towering multi-tier cake looks magnificent, but you rarely need all of it to be real. Many couples choose a display cake — one or two genuine tiers for the cutting ceremony, with the upper tiers styled from foam or dummy forms that look identical in photos. The kitchen then serves guests from a separate sheet or back-up cake. This is standard practice, not a trick, and it can cut cost dramatically.$old$, $new$Does every tier of the cake have to be real?

No — a towering multi-tier cake looks magnificent, but you rarely need all of it to be real. Many couples choose a display cake — one or two genuine tiers for the cutting ceremony, with the upper tiers styled from foam or dummy forms that look identical in photos. The kitchen then serves guests from a separate sheet or back-up cake. This is standard practice, not a trick, and it can cut cost dramatically.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-cake-guide-philippines'
   AND position($old$Real tiers, fake tiers, and what you are paying for

A towering multi-tier cake looks magnificent, but you rarely need all of it to be real. Many couples choose a display cake — one or two genuine tiers for the cutting ceremony, with the upper tiers styled from foam or dummy forms that look identical in photos. The kitchen then serves guests from a separate sheet or back-up cake. This is standard practice, not a trick, and it can cut cost dramatically.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Flavour, fondant, and the Philippine heat

Taste matters as much as looks, so include the cake in a tasting if you can. The bigger, often-overlooked factor is the weather. Buttercream is delicious but softens fast in a warm, un-airconditioned venue, while fondant holds its shape and a crisp finish in the heat — at the cost of a firmer bite. Talk through your venue and the time of year with your baker, because a cake that looks perfect at noon can slump by the reception.$old$, $new$Buttercream or fondant in the Philippine heat?

Fondant holds its shape and a crisp finish in the heat — at the cost of a firmer bite — while buttercream is delicious but softens fast in a warm, un-airconditioned venue. The weather is the often-overlooked factor, so talk through your venue and the time of year with your baker, because a cake that looks perfect at noon can slump by the reception. Taste matters as much as looks, too, so include the cake in a tasting if you can.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-cake-guide-philippines'
   AND position($old$Flavour, fondant, and the Philippine heat

Taste matters as much as looks, so include the cake in a tasting if you can. The bigger, often-overlooked factor is the weather. Buttercream is delicious but softens fast in a warm, un-airconditioned venue, while fondant holds its shape and a crisp finish in the heat — at the cost of a firmer bite. Talk through your venue and the time of year with your baker, because a cake that looks perfect at noon can slump by the reception.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The cake pull, and the questions to settle early

Many Filipino weddings include the cake-pull or ribbon-pull tradition: charms or ribbons tucked into the lower tier, drawn by single guests, each one a small fortune for the year ahead. If you want it, tell your baker so the cake is built to hold the charms safely. It is a charming, inclusive moment that brings the entourage into the spotlight.$old$, $new$What is the cake pull?

A Filipino tradition: charms or ribbons tucked into the lower tier, drawn by single guests, each one a small fortune for the year ahead. Many Filipino weddings include the cake pull or ribbon pull; if you want it, tell your baker so the cake is built to hold the charms safely. It is a charming, inclusive moment that brings the entourage into the spotlight, and a good prompt to settle the practical questions early.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-cake-guide-philippines'
   AND position($old$The cake pull, and the questions to settle early

Many Filipino weddings include the cake-pull or ribbon-pull tradition: charms or ribbons tucked into the lower tier, drawn by single guests, each one a small fortune for the year ahead. If you want it, tell your baker so the cake is built to hold the charms safely. It is a charming, inclusive moment that brings the entourage into the spotlight.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$A simple styled display costs far less than an elaborate custom design with multiple real tiers, sugar flowers and hand-painted detail, so ask 3 suppliers for a quote on the same design. Spend where it shows — the cutting tier, the silhouette, and the design that lands in your photos — and save quietly where it does not, on the upper tiers no one will taste. The best wedding cake is not the tallest or the most expensive; it is the one that looks like you, tastes good to the people who actually eat it, and is still standing, beautiful and upright, by the time you cut it.$old$, $new$How much does a wedding cake cost?

It depends on the design: a simple styled display costs far less than an elaborate custom design with multiple real tiers, sugar flowers and hand-painted detail, so ask 3 suppliers for a quote on the same design. Spend where it shows — the cutting tier, the silhouette, and the design that lands in your photos — and save quietly where it does not, on the upper tiers no one will taste. The best wedding cake is not the tallest or the most expensive; it is the one that looks like you, tastes good to the people who actually eat it, and is still standing, beautiful and upright, by the time you cut it.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-cake-guide-philippines'
   AND position($old$A simple styled display costs far less than an elaborate custom design with multiple real tiers, sugar flowers and hand-painted detail, so ask 3 suppliers for a quote on the same design. Spend where it shows — the cutting tier, the silhouette, and the design that lands in your photos — and save quietly where it does not, on the upper tiers no one will taste. The best wedding cake is not the tallest or the most expensive; it is the one that looks like you, tastes good to the people who actually eat it, and is still standing, beautiful and upright, by the time you cut it.$old$ IN body) > 0;

-- ── what-is-a-same-day-edit-sde-wedding ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$How it gets made in a single day

An SDE is a small feat of logistics, and once you understand how it is made the price makes a lot more sense. A dedicated editor sits in a back room, a hotel suite, or even a parked van for most of your wedding, receiving footage from the shooters in batches throughout the day. As you move from the morning preparations to the ceremony to the cocktail hour, that editor is already cutting, choosing music, syncing audio, and colour-grading — racing against the clock to finish a two-to-five-minute film before the reception programme reaches the moment it is meant to play. It is live editing under genuine deadline pressure, with no second chances, which is why it needs an experienced hand and not just any team member with a spare laptop.$old$, $new$How is a same-day edit made?

A dedicated editor cuts it during your wedding, from footage the shooters send in batches, racing to finish before the reception moment it is meant to play. It is a small feat of logistics, and once you understand how it is made the price makes a lot more sense. The editor sits in a back room, a hotel suite, or even a parked van for most of your wedding. As you move from the morning preparations to the ceremony to the cocktail hour, that editor is already cutting, choosing music, syncing audio, and colour-grading — racing the clock to finish a two-to-five-minute film in time. It is live editing under genuine deadline pressure, with no second chances, which is why it needs an experienced hand and not just any team member with a spare laptop.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'what-is-a-same-day-edit-sde-wedding'
   AND position($old$How it gets made in a single day

An SDE is a small feat of logistics, and once you understand how it is made the price makes a lot more sense. A dedicated editor sits in a back room, a hotel suite, or even a parked van for most of your wedding, receiving footage from the shooters in batches throughout the day. As you move from the morning preparations to the ceremony to the cocktail hour, that editor is already cutting, choosing music, syncing audio, and colour-grading — racing against the clock to finish a two-to-five-minute film before the reception programme reaches the moment it is meant to play. It is live editing under genuine deadline pressure, with no second chances, which is why it needs an experienced hand and not just any team member with a spare laptop.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Why couples love it$old$, $new$Why do couples love a same-day edit?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'what-is-a-same-day-edit-sde-wedding'
   AND position($old$Why couples love it$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Is it worth the cost?

An SDE is an add-on, and it is not cheap, because it buys an editor a full extra day of intense work. What it adds on top of a video package depends on the studio and the polish, so ask 3 suppliers for a quote with and without it. Whether it is worth it depends on one question: do you want a moment for your guests during the reception, or are you content to relive the day privately afterward?$old$, $new$Is a same-day edit worth it?

It is if you want a moment for your guests during the reception; it is not if you are content to relive the day privately afterward. An SDE is an add-on, and it is not cheap, because it buys an editor a full extra day of intense work. What it adds on top of a video package depends on the studio and the polish, so ask 3 suppliers for a quote with and without it.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'what-is-a-same-day-edit-sde-wedding'
   AND position($old$Is it worth the cost?

An SDE is an add-on, and it is not cheap, because it buys an editor a full extra day of intense work. What it adds on top of a video package depends on the studio and the polish, so ask 3 suppliers for a quote with and without it. Whether it is worth it depends on one question: do you want a moment for your guests during the reception, or are you content to relive the day privately afterward?$old$ IN body) > 0;

-- ── simbang-gabi-and-december-weddings ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$What Simbang Gabi means for your parish

During the Simbang Gabi novena, parishes are at their busiest of the entire year. The dawn masses fill the early hours, the church is decorated for the season, and the priests and parish staff are carrying a heavier-than-usual schedule. A church wedding during this window is absolutely possible — many couples treasure marrying inside the most prayerful days of the year — but it means coordinating closely with your parish so your ceremony fits gracefully around its packed calendar. Speak with the church well ahead, and be open to the time slots they can offer between their own services. The same advice applies to the people who help your ceremony run: your officiating priest, the choir, the altar servers, and your coordinator are all in higher demand this week, so confirm each of them as early as you confirm the date itself.$old$, $new$Can you get married during Simbang Gabi?

Yes — a church wedding during this window is absolutely possible, and many couples treasure marrying inside the most prayerful days of the year. It means coordinating closely with your parish, because during the Simbang Gabi novena parishes are at their busiest of the entire year. The dawn masses fill the early hours, the church is decorated for the season, and the priests and parish staff are carrying a heavier-than-usual schedule, so your ceremony has to fit gracefully around a packed calendar. Speak with the church well ahead, and be open to the time slots they can offer between their own services. The same advice applies to the people who help your ceremony run: your officiating priest, the choir, the altar servers, and your coordinator are all in higher demand this week, so confirm each of them as early as you confirm the date itself.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'simbang-gabi-and-december-weddings'
   AND position($old$What Simbang Gabi means for your parish

During the Simbang Gabi novena, parishes are at their busiest of the entire year. The dawn masses fill the early hours, the church is decorated for the season, and the priests and parish staff are carrying a heavier-than-usual schedule. A church wedding during this window is absolutely possible — many couples treasure marrying inside the most prayerful days of the year — but it means coordinating closely with your parish so your ceremony fits gracefully around its packed calendar. Speak with the church well ahead, and be open to the time slots they can offer between their own services. The same advice applies to the people who help your ceremony run: your officiating priest, the choir, the altar servers, and your coordinator are all in higher demand this week, so confirm each of them as early as you confirm the date itself.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Make the tradition part of your story

Rather than working around Simbang Gabi, some couples weave it in. Completing the full nine-day novena together in the days before the wedding becomes a quietly meaningful way to prepare for marriage, turning the busy week into a shared devotion rather than a logistical hurdle. There is an old, fond belief that finishing all nine masses earns a heartfelt wish, and many couples find that walking into those dark, candlelit mornings side by side settles them before the big day. A church already dressed for Christmas means stunning ceremony photos with no extra styling cost — the parol, the poinsettias, the warm light are all there waiting for you. And guests who are home for the holidays are often more present and more emotional than at any other time of year; the season does half the work of setting the tone.

Plan for your guests and the season

A late-December church wedding sits inside the busiest social week of the Filipino year, so be generous with notice and gentle with logistics. Guests are juggling reunions, travel, and their own Simbang Gabi plans; early invitations help them choose. The weather is usually cool and pleasant, which is a gift, but traffic and parking around churches can be heavy this season, so guide your guests on timing and transport. Done thoughtfully, a wedding in these days does not compete with the season — it joins it.$old$, $new$How can Simbang Gabi become part of your wedding?

Complete the novena together in the days before the wedding. Rather than working around Simbang Gabi, some couples weave it in this way, and the full nine days become a quietly meaningful way to prepare for marriage, turning the busy week into a shared devotion rather than a logistical hurdle. There is an old, fond belief that finishing all nine masses earns a heartfelt wish, and many couples find that walking into those dark, candlelit mornings side by side settles them before the big day. A church already dressed for Christmas means stunning ceremony photos with no extra styling cost — the parol, the poinsettias, the warm light are all there waiting for you. And guests who are home for the holidays are often more present and more emotional than at any other time of year; the season does half the work of setting the tone.

How do you plan for guests that week?

Give generous notice and guide them on timing and transport. A late-December church wedding sits inside the busiest social week of the Filipino year, so be generous with notice and gentle with logistics. Guests are juggling reunions, travel, and their own Simbang Gabi plans; early invitations help them choose. The weather is usually cool and pleasant, which is a gift, but traffic and parking around churches can be heavy this season, so guide your guests on timing and transport. Done thoughtfully, a wedding in these days does not compete with the season — it joins it.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'simbang-gabi-and-december-weddings'
   AND position($old$Make the tradition part of your story

Rather than working around Simbang Gabi, some couples weave it in. Completing the full nine-day novena together in the days before the wedding becomes a quietly meaningful way to prepare for marriage, turning the busy week into a shared devotion rather than a logistical hurdle. There is an old, fond belief that finishing all nine masses earns a heartfelt wish, and many couples find that walking into those dark, candlelit mornings side by side settles them before the big day. A church already dressed for Christmas means stunning ceremony photos with no extra styling cost — the parol, the poinsettias, the warm light are all there waiting for you. And guests who are home for the holidays are often more present and more emotional than at any other time of year; the season does half the work of setting the tone.

Plan for your guests and the season

A late-December church wedding sits inside the busiest social week of the Filipino year, so be generous with notice and gentle with logistics. Guests are juggling reunions, travel, and their own Simbang Gabi plans; early invitations help them choose. The weather is usually cool and pleasant, which is a gift, but traffic and parking around churches can be heavy this season, so guide your guests on timing and transport. Done thoughtfully, a wedding in these days does not compete with the season — it joins it.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Keep your parish dates and documents in one free checklist before you set the date.
setnayan.com/signup$old$, $new$See how Setnayan keeps your parish dates and documents on one checklist, dated from your wedding day.
setnayan.com/features$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'simbang-gabi-and-december-weddings'
   AND position($old$Keep your parish dates and documents in one free checklist before you set the date.
setnayan.com/signup$old$ IN body) > 0;

-- ── iglesia-ni-cristo-wedding-overview ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Held within the congregation

Unlike a venue you book on the open market, the ceremony takes place in the Iglesia ni Cristo chapel and is led by a minister of the church. The form, the words and the conduct of the wedding follow the church’s established practice. Couples who are members are guided through the process directly by their local congregation, and that guidance — not any outside source, and certainly not an article online — is the authority on what is required and how the day unfolds. The respectful thing to do is to let the church lead and to plan everything else around it.$old$, $new$Where is an Iglesia ni Cristo wedding held?

In the Iglesia ni Cristo chapel, led by a minister of the church — not a venue you book on the open market. The form, the words and the conduct of the wedding follow the church’s established practice. Couples who are members are guided through the process directly by their local congregation, and that guidance — not any outside source, and certainly not an article online — is the authority on what is required and how the day unfolds. The respectful thing to do is to let the church lead and to plan everything else around it.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'iglesia-ni-cristo-wedding-overview'
   AND position($old$Held within the congregation

Unlike a venue you book on the open market, the ceremony takes place in the Iglesia ni Cristo chapel and is led by a minister of the church. The form, the words and the conduct of the wedding follow the church’s established practice. Couples who are members are guided through the process directly by their local congregation, and that guidance — not any outside source, and certainly not an article online — is the authority on what is required and how the day unfolds. The respectful thing to do is to let the church lead and to plan everything else around it.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$What this means for your planning

Because the ceremony itself is arranged within the church, a couple’s outside planning energy goes mostly into the reception and the surrounding logistics, plus the civil legal requirements that apply to every Philippine marriage. The reception — the venue, the caterer, the photographer, the guest list — is yours to plan in the usual way, and it is where most of your supplier decisions will be made. Treat it as you would any event: set a budget, build a guest list, and choose suppliers you trust.$old$, $new$What do you still plan yourselves?

The reception and the logistics around it. Because the ceremony itself is arranged within the church, a couple’s outside planning energy goes mostly into the reception and the surrounding logistics, plus the civil legal requirements that apply to every Philippine marriage. The reception — the venue, the caterer, the photographer, the guest list — is yours to plan in the usual way, and it is where most of your supplier decisions will be made. Treat it as you would any event: set a budget, build a guest list, and choose suppliers you trust.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'iglesia-ni-cristo-wedding-overview'
   AND position($old$What this means for your planning

Because the ceremony itself is arranged within the church, a couple’s outside planning energy goes mostly into the reception and the surrounding logistics, plus the civil legal requirements that apply to every Philippine marriage. The reception — the venue, the caterer, the photographer, the guest list — is yours to plan in the usual way, and it is where most of your supplier decisions will be made. Treat it as you would any event: set a budget, build a guest list, and choose suppliers you trust.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The legal layer applies to everyone

Whatever the religious form of a wedding, every marriage in the Philippines needs to meet the civil requirements — chiefly the marriage licence. That part is the same across faiths, and it is worth handling early because the timeline does not bend for anyone. Our explainer on marriage-licence requirements walks through the documents, the waiting period and where to file, so the paperwork never becomes a last-minute scramble.$old$, $new$Do you still need a marriage licence?

Yes. Whatever the religious form of a wedding, every marriage in the Philippines needs to meet the civil requirements — chiefly the marriage licence. That part is the same across faiths, and it is worth handling early because the timeline does not bend for anyone. Our explainer on marriage-licence requirements walks through the documents, the waiting period and where to file, so the paperwork never becomes a last-minute scramble.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'iglesia-ni-cristo-wedding-overview'
   AND position($old$The legal layer applies to everyone

Whatever the religious form of a wedding, every marriage in the Philippines needs to meet the civil requirements — chiefly the marriage licence. That part is the same across faiths, and it is worth handling early because the timeline does not bend for anyone. Our explainer on marriage-licence requirements walks through the documents, the waiting period and where to file, so the paperwork never becomes a last-minute scramble.$old$ IN body) > 0;

-- ── psa-marriage-certificate-how-to-get ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$How the record reaches the PSA

On your wedding day, you, your spouse, your witnesses, and your solemnizing officer sign the marriage certificate. Your officiant or church then submits it to the Local Civil Registrar where you married. The local registrar records it and forwards the entry to the Philippine Statistics Authority, which is what makes a PSA-issued copy available. This handoff takes time — it is not instant — so the first thing to know is simply not to expect a PSA copy the week after your wedding. The single most useful thing you can do early is confirm with your officiant or church that they have actually filed the signed certificate, because the whole chain depends on that first step, and it is the one couples most often assume was handled when it was not.$old$, $new$How does your marriage record reach the PSA?

Your officiant or church submits the signed certificate to the Local Civil Registrar where you married, and the local registrar records it and forwards the entry to the Philippine Statistics Authority, which is what makes a PSA-issued copy available. The signing itself happens on your wedding day: you, your spouse, your witnesses, and your solemnizing officer all sign the marriage certificate. This handoff takes time — it is not instant — so the first thing to know is simply not to expect a PSA copy the week after your wedding. The single most useful thing you can do early is confirm with your officiant or church that they have actually filed the signed certificate, because the whole chain depends on that first step, and it is the one couples most often assume was handled when it was not.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'psa-marriage-certificate-how-to-get'
   AND position($old$How the record reaches the PSA

On your wedding day, you, your spouse, your witnesses, and your solemnizing officer sign the marriage certificate. Your officiant or church then submits it to the Local Civil Registrar where you married. The local registrar records it and forwards the entry to the Philippine Statistics Authority, which is what makes a PSA-issued copy available. This handoff takes time — it is not instant — so the first thing to know is simply not to expect a PSA copy the week after your wedding. The single most useful thing you can do early is confirm with your officiant or church that they have actually filed the signed certificate, because the whole chain depends on that first step, and it is the one couples most often assume was handled when it was not.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$When to request your copy$old$, $new$When can you request your PSA marriage certificate?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'psa-marriage-certificate-how-to-get'
   AND position($old$When to request your copy$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$How to get the PSA copy$old$, $new$How do you get a PSA copy?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'psa-marriage-certificate-how-to-get'
   AND position($old$How to get the PSA copy$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Why order more than one copy

A single copy is rarely enough. Changing your surname, updating your passport, your PhilSys record, your bank, and your benefits memberships can each ask for an original PSA marriage certificate, and several agencies will each want to keep one. Ordering a handful at once saves you repeat trips and repeat waits, so the paperwork side of married life moves quickly instead of stalling on a missing document. Keep one pristine original tucked away and use photocopies wherever an agency will accept them — treat the certificate the way you would a passport, with a safe place for the masters and copies for everyday errands. If you ever find your record is not yet on file when you request it, that is usually a timing issue rather than a problem: wait a little longer, try again, and check with the local registrar that the filing was completed. With the certificate filed and a few copies in hand, the official side of your marriage is settled, and you are free to enjoy being newlyweds while the paperwork quietly falls into place.

Keep your post-wedding paperwork beside your whole plan — free with every Setnayan account.
setnayan.com/signup$old$, $new$How many copies should you order?

A handful — a single copy is rarely enough. Changing your surname, updating your passport, your PhilSys record, your bank, and your benefits memberships can each ask for an original PSA marriage certificate, and several agencies will each want to keep one. Ordering a handful at once saves you repeat trips and repeat waits, so the paperwork side of married life moves quickly instead of stalling on a missing document. Keep one pristine original tucked away and use photocopies wherever an agency will accept them — treat the certificate the way you would a passport, with a safe place for the masters and copies for everyday errands. If you ever find your record is not yet on file when you request it, that is usually a timing issue rather than a problem: wait a little longer, try again, and check with the local registrar that the filing was completed. With the certificate filed and a few copies in hand, the official side of your marriage is settled, and you are free to enjoy being newlyweds while the paperwork quietly falls into place.

Changing your surname next? Here is the calm order to update every record.
setnayan.com/articles/name-change-after-marriage-philippines$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'psa-marriage-certificate-how-to-get'
   AND position($old$Why order more than one copy

A single copy is rarely enough. Changing your surname, updating your passport, your PhilSys record, your bank, and your benefits memberships can each ask for an original PSA marriage certificate, and several agencies will each want to keep one. Ordering a handful at once saves you repeat trips and repeat waits, so the paperwork side of married life moves quickly instead of stalling on a missing document. Keep one pristine original tucked away and use photocopies wherever an agency will accept them — treat the certificate the way you would a passport, with a safe place for the masters and copies for everyday errands. If you ever find your record is not yet on file when you request it, that is usually a timing issue rather than a problem: wait a little longer, try again, and check with the local registrar that the filing was completed. With the certificate filed and a few copies in hand, the official side of your marriage is settled, and you are free to enjoy being newlyweds while the paperwork quietly falls into place.

Keep your post-wedding paperwork beside your whole plan — free with every Setnayan account.
setnayan.com/signup$old$ IN body) > 0;

-- ── food-carts-late-night-snacks-wedding ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Why a second wave of food works so well

A reception has a natural lull after the main meal. A food cart fills it with energy and a reason to get up. It also signals abundance and care — the sense that the party is not over yet. Practically, carts are interactive: guests choose, watch, and chat while their order is made, which keeps the floor lively when the formal program ends.

They are also forgiving on the budget. Carts are usually priced as a flat package for a set number of hours or servings, so you can add a single crowd-pleaser without committing to a full second meal. That makes them one of the easiest ways to add a memorable, personal flourish for a fixed, predictable cost — you know exactly what you are spending, and you can choose the snack that means something to you as a couple rather than whatever is on offer.

The classic carts, and when to use them$old$, $new$Why add a food cart after dinner?

Because it fills the natural lull after the main meal with energy and a reason to get up. A cart also signals abundance and care — the sense that the party is not over yet. Practically, carts are interactive: guests choose, watch, and chat while their order is made, which keeps the floor lively when the formal program ends.

How are food carts priced?

Usually as a flat package for a set number of hours or servings, so you can add a single crowd-pleaser without committing to a full second meal. That makes them forgiving on the budget, and one of the easiest ways to add a memorable, personal flourish for a fixed, predictable cost — you know exactly what you are spending, and you can choose the snack that means something to you as a couple rather than whatever is on offer.

Which food carts work best at a wedding?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'food-carts-late-night-snacks-wedding'
   AND position($old$Why a second wave of food works so well

A reception has a natural lull after the main meal. A food cart fills it with energy and a reason to get up. It also signals abundance and care — the sense that the party is not over yet. Practically, carts are interactive: guests choose, watch, and chat while their order is made, which keeps the floor lively when the formal program ends.

They are also forgiving on the budget. Carts are usually priced as a flat package for a set number of hours or servings, so you can add a single crowd-pleaser without committing to a full second meal. That makes them one of the easiest ways to add a memorable, personal flourish for a fixed, predictable cost — you know exactly what you are spending, and you can choose the snack that means something to you as a couple rather than whatever is on offer.

The classic carts, and when to use them$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Plan the timing, the count, and the placement

A cart only works if it arrives at the right moment. Brief the supplier and your coordinator on exactly when it should open — usually after dinner and the main program, as the party shifts to dancing. Open it too early and it competes with the buffet; too late and half the guests have gone home.$old$, $new$When should the food cart open?

Usually after dinner and the main program, as the party shifts to dancing. A cart only works if it arrives at the right moment, so brief the supplier and your coordinator on exactly when it should open. Open it too early and it competes with the buffet; too late and half the guests have gone home.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'food-carts-late-night-snacks-wedding'
   AND position($old$Plan the timing, the count, and the placement

A cart only works if it arrives at the right moment. Brief the supplier and your coordinator on exactly when it should open — usually after dinner and the main program, as the party shifts to dancing. Open it too early and it competes with the buffet; too late and half the guests have gone home.$old$ IN body) > 0;

-- ── wedding-videography-styles-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$The cinematic film$old$, $new$What is a cinematic wedding film?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-videography-styles-philippines'
   AND position($old$The cinematic film$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The documentary film

Documentary videography does the opposite. It records the day as it actually happened — the full speeches, the complete ceremony, the toasts in real time, the long table prayer — with minimal styling and a fly-on-the-wall feel. The camera follows rather than directs, so the moments arrive in the order they truly occurred. It is less Instagram-ready and longer to sit through, but far more complete. Years on, this is the footage that lets you hear a grandparent who has since passed, in their own unedited voice, saying the blessing exactly as they said it — and that is something no highlight reel can give back to you.$old$, $new$What is a documentary wedding film?

A documentary film records the day as it actually happened — the opposite of cinematic. Expect the full speeches, the complete ceremony, the toasts in real time, the long table prayer — with minimal styling and a fly-on-the-wall feel. The camera follows rather than directs, so the moments arrive in the order they truly occurred. It is less Instagram-ready and longer to sit through, but far more complete. Years on, this is the footage that lets you hear a grandparent who has since passed, in their own unedited voice, saying the blessing exactly as they said it — and that is something no highlight reel can give back to you.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-videography-styles-philippines'
   AND position($old$The documentary film

Documentary videography does the opposite. It records the day as it actually happened — the full speeches, the complete ceremony, the toasts in real time, the long table prayer — with minimal styling and a fly-on-the-wall feel. The camera follows rather than directs, so the moments arrive in the order they truly occurred. It is less Instagram-ready and longer to sit through, but far more complete. Years on, this is the footage that lets you hear a grandparent who has since passed, in their own unedited voice, saying the blessing exactly as they said it — and that is something no highlight reel can give back to you.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Which one fits you$old$, $new$Which wedding video style should you choose?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-videography-styles-philippines'
   AND position($old$Which one fits you$old$ IN body) > 0;

-- ── new-years-eve-wedding-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$The magic is in the timing

The whole appeal of a New Year's Eve wedding is the midnight moment, so build your program backward from it. You want the ceremony done and the reception in full swing by late evening, the meal and program timed so that nothing important competes with the countdown, and a clear, well-rehearsed cue for that final minute. Decide early what you want at midnight — vows renewed, a first dance, a toast, fireworks if your venue allows — and protect that moment fiercely in your timeline. Everything else in the night exists to lead up to it.$old$, $new$How do you plan a New Year's Eve wedding program?

Build it backward from midnight — that moment is the whole appeal of a New Year's Eve wedding. You want the ceremony done and the reception in full swing by late evening, the meal and program timed so that nothing important competes with the countdown, and a clear, well-rehearsed cue for that final minute. Decide early what you want at midnight — vows renewed, a first dance, a toast, fireworks if your venue allows — and protect that moment fiercely in your timeline. Everything else in the night exists to lead up to it.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'new-years-eve-wedding-philippines'
   AND position($old$The magic is in the timing

The whole appeal of a New Year's Eve wedding is the midnight moment, so build your program backward from it. You want the ceremony done and the reception in full swing by late evening, the meal and program timed so that nothing important competes with the countdown, and a clear, well-rehearsed cue for that final minute. Decide early what you want at midnight — vows renewed, a first dance, a toast, fireworks if your venue allows — and protect that moment fiercely in your timeline. Everything else in the night exists to lead up to it.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Plan around your guests’ other plans

December 31 is the one night many families guard for their own traditions — the Media Noche, the hometown reunion, the round of round fruit and noisemakers. Some guests will happily trade all of it to spend the night at your wedding; others genuinely cannot. The kindest thing you can do is give very early notice so people can choose with eyes open, and to consider whether children, elders, and out-of-town guests can comfortably stay out past midnight. Be ready for a slightly smaller guest list than a normal date would draw, and treat everyone who comes as having chosen you over their own New Year.$old$, $new$Will guests come to a New Year's Eve wedding?

Some will happily trade their own New Year to spend the night at your wedding; others genuinely cannot. December 31 is the one night many families guard for their own traditions — the Media Noche, the hometown reunion, the round of round fruit and noisemakers. The kindest thing you can do is give very early notice so people can choose with eyes open, and to consider whether children, elders, and out-of-town guests can comfortably stay out past midnight. Be ready for a slightly smaller guest list than a normal date would draw, and treat everyone who comes as having chosen you over their own New Year.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'new-years-eve-wedding-philippines'
   AND position($old$Plan around your guests’ other plans

December 31 is the one night many families guard for their own traditions — the Media Noche, the hometown reunion, the round of round fruit and noisemakers. Some guests will happily trade all of it to spend the night at your wedding; others genuinely cannot. The kindest thing you can do is give very early notice so people can choose with eyes open, and to consider whether children, elders, and out-of-town guests can comfortably stay out past midnight. Be ready for a slightly smaller guest list than a normal date would draw, and treat everyone who comes as having chosen you over their own New Year.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Lean all the way into the theme

A New Year's Eve wedding gives you a theme for free, so use it. Sparkle and metallics in the styling, a champagne tower or a midnight toast, sparklers or confetti for the countdown, a late-night food station to carry the party past twelve — all of it feels natural on this one night and forced on any other. Lean into the rituals your guests already love: a tray of round fruit, noisemakers handed out before the countdown, a wish written and shared as the year turns. Your guests already arrive dressed to celebrate and already in the mood to stay late; meet that energy and the night runs itself. Few weddings get a room this ready to party — you simply have to give it a reason to peak at midnight.$old$, $new$What theme suits a New Year's Eve wedding?

The night itself — a New Year's Eve wedding gives you a theme for free, so use it. Sparkle and metallics in the styling, a champagne tower or a midnight toast, sparklers or confetti for the countdown, a late-night food station to carry the party past twelve — all of it feels natural on this one night and forced on any other. Lean into the rituals your guests already love: a tray of round fruit, noisemakers handed out before the countdown, a wish written and shared as the year turns. Your guests already arrive dressed to celebrate and already in the mood to stay late; meet that energy and the night runs itself. Few weddings get a room this ready to party — you simply have to give it a reason to peak at midnight.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'new-years-eve-wedding-philippines'
   AND position($old$Lean all the way into the theme

A New Year's Eve wedding gives you a theme for free, so use it. Sparkle and metallics in the styling, a champagne tower or a midnight toast, sparklers or confetti for the countdown, a late-night food station to carry the party past twelve — all of it feels natural on this one night and forced on any other. Lean into the rituals your guests already love: a tray of round fruit, noisemakers handed out before the countdown, a wish written and shared as the year turns. Your guests already arrive dressed to celebrate and already in the mood to stay late; meet that energy and the night runs itself. Few weddings get a room this ready to party — you simply have to give it a reason to peak at midnight.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Map your countdown timeline and budget in one calm workspace.
setnayan.com/signup$old$, $new$See how the Setnayan schedule maps your countdown timeline, from the vows to midnight.
setnayan.com/features/schedule$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'new-years-eve-wedding-philippines'
   AND position($old$Map your countdown timeline and budget in one calm workspace.
setnayan.com/signup$old$ IN body) > 0;

-- ── chinese-filipino-wedding-tea-ceremony ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$The tea ceremony — respect, served in a cup$old$, $new$What happens at a Chinese-Filipino tea ceremony?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'chinese-filipino-wedding-tea-ceremony'
   AND position($old$The tea ceremony — respect, served in a cup$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Red, gold and ang pao

Red is the colour of joy and good fortune, and it appears throughout — in décor, in attire (a bride may change into a red qipao or cheongsam for part of the day), and in the ang pao, the red envelopes of money given as blessings. Gold, doubled symbols and other auspicious details often feature too. Many families also consult a trusted elder or almanac when choosing the wedding date, favouring a day considered fortunate. None of this is superstition for its own sake; it is a way of wrapping the marriage in good wishes from the very start.

Blending two traditions in one day

Most Chinese-Filipino couples comfortably hold both worlds: a Catholic, Christian or civil ceremony for the legal and religious union, and the tea ceremony plus other Chinese customs for the family honours. The key to a smooth day is sequencing — deciding what happens when, and making sure elders on both sides understand the flow. A morning tea ceremony, an afternoon church wedding and an evening banquet is one common shape, but yours can be whatever lets both heritages breathe.$old$, $new$Why red, gold and ang pao?

Red is the colour of joy and good fortune, gold and doubled symbols are auspicious, and the ang pao are red envelopes of money given as blessings. Red appears throughout — in décor, in attire (a bride may change into a red qipao or cheongsam for part of the day), and in the ang pao. Other auspicious details often feature too. Many families also consult a trusted elder or almanac when choosing the wedding date, favouring a day considered fortunate. None of this is superstition for its own sake; it is a way of wrapping the marriage in good wishes from the very start.

How do you fit a tea ceremony and a church wedding into one day?

By sequencing them — a morning tea ceremony, an afternoon church wedding and an evening banquet is one common shape. Most Chinese-Filipino couples comfortably hold both worlds: a Catholic, Christian or civil ceremony for the legal and religious union, and the tea ceremony plus other Chinese customs for the family honours. The key to a smooth day is sequencing — deciding what happens when, and making sure elders on both sides understand the flow. Yours can be whatever lets both heritages breathe.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'chinese-filipino-wedding-tea-ceremony'
   AND position($old$Red, gold and ang pao

Red is the colour of joy and good fortune, and it appears throughout — in décor, in attire (a bride may change into a red qipao or cheongsam for part of the day), and in the ang pao, the red envelopes of money given as blessings. Gold, doubled symbols and other auspicious details often feature too. Many families also consult a trusted elder or almanac when choosing the wedding date, favouring a day considered fortunate. None of this is superstition for its own sake; it is a way of wrapping the marriage in good wishes from the very start.

Blending two traditions in one day

Most Chinese-Filipino couples comfortably hold both worlds: a Catholic, Christian or civil ceremony for the legal and religious union, and the tea ceremony plus other Chinese customs for the family honours. The key to a smooth day is sequencing — deciding what happens when, and making sure elders on both sides understand the flow. A morning tea ceremony, an afternoon church wedding and an evening banquet is one common shape, but yours can be whatever lets both heritages breathe.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Sequence your tea ceremony and reception together in one simple plan.
setnayan.com/signup$old$, $new$See how the schedule lays out the tea ceremony, the church and the reception in one shared timeline.
setnayan.com/features/schedule$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'chinese-filipino-wedding-tea-ceremony'
   AND position($old$Sequence your tea ceremony and reception together in one simple plan.
setnayan.com/signup$old$ IN body) > 0;

-- ── wedding-payment-schedule-deposits-explained ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$How a typical payment schedule flows

Most wedding suppliers do not ask for everything upfront. The usual pattern is a reservation deposit that blocks your date and takes it off the market, one or more progress payments as planning milestones are met — common for catering, attire, and styling — and a final balance due in the last few days or on the event itself. The exact split varies by supplier, but the shape is consistent, and it exists to protect both sides: you are not handing over the full amount for work that has not happened, and the supplier has enough committed to hold your date and start preparing. If a supplier ever asks for the entire fee upfront with no staged milestones, treat that as a question to ask, not a rule to accept.$old$, $new$How do wedding payment schedules work?

In stages: most wedding suppliers do not ask for everything upfront. The usual pattern is a reservation deposit that blocks your date and takes it off the market, one or more progress payments as planning milestones are met — common for catering, attire, and styling — and a final balance due in the last few days or on the event itself. The exact split varies by supplier, but the shape is consistent, and it exists to protect both sides: you are not handing over the full amount for work that has not happened, and the supplier has enough committed to hold your date and start preparing. If a supplier ever asks for the entire fee upfront with no staged milestones, treat that as a question to ask, not a rule to accept.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-payment-schedule-deposits-explained'
   AND position($old$How a typical payment schedule flows

Most wedding suppliers do not ask for everything upfront. The usual pattern is a reservation deposit that blocks your date and takes it off the market, one or more progress payments as planning milestones are met — common for catering, attire, and styling — and a final balance due in the last few days or on the event itself. The exact split varies by supplier, but the shape is consistent, and it exists to protect both sides: you are not handing over the full amount for work that has not happened, and the supplier has enough committed to hold your date and start preparing. If a supplier ever asks for the entire fee upfront with no staged milestones, treat that as a question to ask, not a rule to accept.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Get the terms in writing before you pay

The single best protection is a clear, written agreement before any money changes hands. It does not need to be a thick legal contract — it needs to be specific. A good payment agreement removes the "I thought you meant…" arguments that cause most disputes.$old$, $new$What should be in writing before you pay?

The total, each payment and its due date, the refund policy and every extra charge. A clear, written agreement before any money changes hands is the single best protection. It does not need to be a thick legal contract — it needs to be specific. A good payment agreement removes the "I thought you meant…" arguments that cause most disputes.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-payment-schedule-deposits-explained'
   AND position($old$Get the terms in writing before you pay

The single best protection is a clear, written agreement before any money changes hands. It does not need to be a thick legal contract — it needs to be specific. A good payment agreement removes the "I thought you meant…" arguments that cause most disputes.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Protect yourself when you transfer money

A few simple habits keep your deposits safe. Pay through traceable channels and keep a receipt or screenshot of every payment, matched to its milestone. Confirm the receiving account belongs to the business, not an unrelated personal name. Be wary of any supplier who pressures you to pay the full amount immediately or only in untraceable cash — a reputable one expects you to be careful, because it is your money and your wedding. And never feel rushed: a real supplier will always give you time to read before you pay.

Keep the whole schedule in one place

When you have eight or ten suppliers, each with their own deposit and balance dates, the calendar is where money slips through the cracks — a balance due you forgot, a deposit you cannot remember sending. The fix is to record each payment the moment it goes out, tagged to the supplier and the milestone it covers, so a single glance tells you your true remaining balance across the whole wedding rather than a guess and a stack of receipts in your phone’s photos. This is also your early-warning system: if the payments due in a given month start to crowd together, you see it weeks ahead and can talk to a supplier about adjusting a date, instead of discovering the crunch the week it lands. Hosts pay 0% commission. The only amounts on your schedule are the ones you agreed with your suppliers. Pay in stages, get it in writing, keep your records, and watch the calendar, and the scariest part of working with suppliers becomes routine: money out, value in, all the way to the day.

Log every deposit, balance, and due date against your budget — free with your Setnayan workspace.
setnayan.com/signup$old$, $new$How do you pay a supplier without losing money?

Pay through traceable channels and keep a receipt or screenshot of every payment, matched to its milestone. Confirm the receiving account belongs to the business, not an unrelated personal name. Be wary of any supplier who pressures you to pay the full amount immediately or only in untraceable cash — a reputable one expects you to be careful, because it is your money and your wedding. And never feel rushed: a real supplier will always give you time to read before you pay.

How do you keep track of every due date?

Record each payment the moment it goes out, tagged to the supplier and the milestone it covers. When you have eight or ten suppliers, each with their own deposit and balance dates, the calendar is where money slips through the cracks — a balance due you forgot, a deposit you cannot remember sending. One record means a single glance tells you your true remaining balance across the whole wedding rather than a guess and a stack of receipts in your phone’s photos. This is also your early-warning system: if the payments due in a given month start to crowd together, you see it weeks ahead and can talk to a supplier about adjusting a date, instead of discovering the crunch the week it lands. Hosts pay 0% commission. The only amounts on your schedule are the ones you agreed with your suppliers. On Setnayan, each supplier’s payment plan carries its due dates, and every payment you log counts against what you still owe. Pay in stages, get it in writing, keep your records, and watch the calendar, and the scariest part of working with suppliers becomes routine: money out, value in, all the way to the day.

See how the Setnayan budget keeps every payment plan, due date and balance in one place.
setnayan.com/features/budget$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-payment-schedule-deposits-explained'
   AND position($old$Protect yourself when you transfer money

A few simple habits keep your deposits safe. Pay through traceable channels and keep a receipt or screenshot of every payment, matched to its milestone. Confirm the receiving account belongs to the business, not an unrelated personal name. Be wary of any supplier who pressures you to pay the full amount immediately or only in untraceable cash — a reputable one expects you to be careful, because it is your money and your wedding. And never feel rushed: a real supplier will always give you time to read before you pay.

Keep the whole schedule in one place

When you have eight or ten suppliers, each with their own deposit and balance dates, the calendar is where money slips through the cracks — a balance due you forgot, a deposit you cannot remember sending. The fix is to record each payment the moment it goes out, tagged to the supplier and the milestone it covers, so a single glance tells you your true remaining balance across the whole wedding rather than a guess and a stack of receipts in your phone’s photos. This is also your early-warning system: if the payments due in a given month start to crowd together, you see it weeks ahead and can talk to a supplier about adjusting a date, instead of discovering the crunch the week it lands. Hosts pay 0% commission. The only amounts on your schedule are the ones you agreed with your suppliers. Pay in stages, get it in writing, keep your records, and watch the calendar, and the scariest part of working with suppliers becomes routine: money out, value in, all the way to the day.

Log every deposit, balance, and due date against your budget — free with your Setnayan workspace.
setnayan.com/signup$old$ IN body) > 0;

-- ── mobile-bar-wedding-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Understand what a mobile bar package actually covers

Mobile bar packages vary enormously, so the first job is to read past the pretty photos and into the inclusions. The headline price often covers the bar setup, a bartender or two, glassware, ice, and a set menu of cocktails or mocktails for a fixed number of hours. What is in the menu — and what is not — is where the real cost lives.$old$, $new$What does a mobile bar package include?

Usually the bar setup, a bartender or two, glassware, ice, and a set menu of cocktails or mocktails for a fixed number of hours. Packages vary enormously, though, so read past the pretty photos and into the inclusions. What is in the menu — and what is not — is where the real cost lives.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'mobile-bar-wedding-philippines'
   AND position($old$Understand what a mobile bar package actually covers

Mobile bar packages vary enormously, so the first job is to read past the pretty photos and into the inclusions. The headline price often covers the bar setup, a bartender or two, glassware, ice, and a set menu of cocktails or mocktails for a fixed number of hours. What is in the menu — and what is not — is where the real cost lives.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Alcoholic, non-alcoholic, or both?

Not every wedding needs a full bar, and there is no obligation to serve alcohol at all — many beautiful Filipino receptions pour only mocktails, fresh juices, and specialty coffee. If your circle drinks, a mix is the usual middle ground: a couple of cocktails or beers alongside generous non-alcoholic options, so no one feels left out. Match the bar to your guests and your values, not to what you think a wedding is "supposed" to have.$old$, $new$Do you have to serve alcohol at your wedding?

No — there is no obligation to serve alcohol at all, and not every wedding needs a full bar. Many beautiful Filipino receptions pour only mocktails, fresh juices, and specialty coffee. If your circle drinks, a mix is the usual middle ground: a couple of cocktails or beers alongside generous non-alcoholic options, so no one feels left out. Match the bar to your guests and your values, not to what you think a wedding is "supposed" to have.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'mobile-bar-wedding-philippines'
   AND position($old$Alcoholic, non-alcoholic, or both?

Not every wedding needs a full bar, and there is no obligation to serve alcohol at all — many beautiful Filipino receptions pour only mocktails, fresh juices, and specialty coffee. If your circle drinks, a mix is the usual middle ground: a couple of cocktails or beers alongside generous non-alcoholic options, so no one feels left out. Match the bar to your guests and your values, not to what you think a wedding is "supposed" to have.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Budget, corkage, and the questions that save money

Mobile bar packages cost far less for a few hours of mocktails than for a full open bar with premium spirits and longer hours, so ask 3 suppliers for a quote on the same hours and menu. The bigger trap is corkage. If you want to supply your own alcohol — a case of beer, a bottle of something special, leftover stock from the family — check whether your venue or caterer charges corkage on it. Sometimes bringing your own plus corkage costs more than the bar package.$old$, $new$How much does a mobile bar cost?

It depends on the hours and the menu: a few hours of mocktails costs far less than a full open bar with premium spirits and longer hours, so ask 3 suppliers for a quote on the same hours and menu. The bigger trap is corkage. If you want to supply your own alcohol — a case of beer, a bottle of something special, leftover stock from the family — check whether your venue or caterer charges corkage on it. Sometimes bringing your own plus corkage costs more than the bar package.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'mobile-bar-wedding-philippines'
   AND position($old$Budget, corkage, and the questions that save money

Mobile bar packages cost far less for a few hours of mocktails than for a full open bar with premium spirits and longer hours, so ask 3 suppliers for a quote on the same hours and menu. The bigger trap is corkage. If you want to supply your own alcohol — a case of beer, a bottle of something special, leftover stock from the family — check whether your venue or caterer charges corkage on it. Sometimes bringing your own plus corkage costs more than the bar package.$old$ IN body) > 0;

-- ── prenup-engagement-shoot-guide-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Why couples bother with it

Beyond pretty pictures, the prenup serves a genuinely practical purpose. It is a rehearsal — for you as a couple and for your relationship with the photographer. You learn how to stand, where to put your hands, how to laugh on cue without looking forced; you both relax into being photographed; and the photographer learns your good angles, your dynamic as a couple, and which of you needs a little more direction. By the time the wedding arrives, you are no longer strangers to one another on set, and that ease shows up directly in the candid coverage on the day. A couple who have done a prenup almost always look more natural in their wedding photos than one meeting the lens cold.$old$, $new$Why do couples do a prenup shoot?

Because beyond pretty pictures, it is a rehearsal — for you as a couple and for your relationship with the photographer. You learn how to stand, where to put your hands, how to laugh on cue without looking forced; you both relax into being photographed; and the photographer learns your good angles, your dynamic as a couple, and which of you needs a little more direction. By the time the wedding arrives, you are no longer strangers to one another on set, and that ease shows up directly in the candid coverage on the day. A couple who have done a prenup almost always look more natural in their wedding photos than one meeting the lens cold.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'prenup-engagement-shoot-guide-philippines'
   AND position($old$Why couples bother with it

Beyond pretty pictures, the prenup serves a genuinely practical purpose. It is a rehearsal — for you as a couple and for your relationship with the photographer. You learn how to stand, where to put your hands, how to laugh on cue without looking forced; you both relax into being photographed; and the photographer learns your good angles, your dynamic as a couple, and which of you needs a little more direction. By the time the wedding arrives, you are no longer strangers to one another on set, and that ease shows up directly in the candid coverage on the day. A couple who have done a prenup almost always look more natural in their wedding photos than one meeting the lens cold.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$What it usually costs

Many wedding photo packages already fold in a prenup session, so always check before booking it separately. As a standalone, an engagement shoot costs more once you add multiple locations, hair and makeup, gown rentals, and travel to a destination like Tagaytay, Baguio, or the beach — ask 3 suppliers for a quote on the same plan. The location and styling drive the price far more than the shooting itself.$old$, $new$How much does a prenup shoot cost?

Check your photo package first: many already fold in a prenup session, so do not book it separately by mistake. As a standalone, an engagement shoot costs more once you add multiple locations, hair and makeup, gown rentals, and travel to a destination like Tagaytay, Baguio, or the beach — ask 3 suppliers for a quote on the same plan. The location and styling drive the price far more than the shooting itself.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'prenup-engagement-shoot-guide-philippines'
   AND position($old$What it usually costs

Many wedding photo packages already fold in a prenup session, so always check before booking it separately. As a standalone, an engagement shoot costs more once you add multiple locations, hair and makeup, gown rentals, and travel to a destination like Tagaytay, Baguio, or the beach — ask 3 suppliers for a quote on the same plan. The location and styling drive the price far more than the shooting itself.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Making it feel like you

The most memorable prenups are not the most elaborate — they are the most personal. A shoot in the cafe where you first met, the basketball court where he proposed, or your grandparents' home will always beat a generic field of flowers you have no connection to. Pick locations and props that mean something, and resist copying someone else's photoset wholesale. Your story is the styling.$old$, $new$How do you make a prenup shoot feel personal?

Shoot somewhere that means something to the two of you. The most memorable prenups are not the most elaborate — they are the most personal. A shoot in the cafe where you first met, the basketball court where he proposed, or your grandparents’ home will always beat a generic field of flowers you have no connection to. Pick props that mean something too, and resist copying someone else’s photoset wholesale. Your story is the styling.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'prenup-engagement-shoot-guide-philippines'
   AND position($old$Making it feel like you

The most memorable prenups are not the most elaborate — they are the most personal. A shoot in the cafe where you first met, the basketball court where he proposed, or your grandparents' home will always beat a generic field of flowers you have no connection to. Pick locations and props that mean something, and resist copying someone else's photoset wholesale. Your story is the styling.$old$ IN body) > 0;

-- ── holiday-season-supplier-booking-crunch ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Understand why Q4 sells out

The crunch comes down to simple arithmetic. A wedding photographer can only shoot one wedding a day. A caterer can only stretch their kitchen and staff so far across a single weekend. A popular venue can only host so many events at once. When a huge share of the year’s weddings clusters into a few holiday weekends, those single-event suppliers fill their calendars first — often a year or more out for the best dates. By the time most couples start asking around, the answer for December Saturdays is frequently a polite "we are fully booked."$old$, $new$Why do wedding suppliers sell out in Q4?

Because the suppliers who serve one wedding a day fill their holiday calendars first. The crunch comes down to simple arithmetic. A wedding photographer can only shoot one wedding a day. A caterer can only stretch their kitchen and staff so far across a single weekend. A popular venue can only host so many events at once. When a huge share of the year’s weddings clusters into a few holiday weekends, those single-event suppliers fill their calendars first — often a year or more out for the best dates. By the time most couples start asking around, the answer for December Saturdays is frequently a polite "we are fully booked."$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'holiday-season-supplier-booking-crunch'
   AND position($old$Understand why Q4 sells out

The crunch comes down to simple arithmetic. A wedding photographer can only shoot one wedding a day. A caterer can only stretch their kitchen and staff so far across a single weekend. A popular venue can only host so many events at once. When a huge share of the year’s weddings clusters into a few holiday weekends, those single-event suppliers fill their calendars first — often a year or more out for the best dates. By the time most couples start asking around, the answer for December Saturdays is frequently a polite "we are fully booked."$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Book in the right order

Not every supplier needs to be locked at the same time, and trying to do everything at once is how couples burn out. Move on the suppliers that sell out earliest and anchor your whole day first, then work outward to the ones with more flexibility. As a rule of thumb, the things that can only serve one wedding per day deserve your urgency; the things that can scale or be ordered closer to the date can wait their turn.$old$, $new$Which suppliers should you book first?

Your venue and caterer, then the suppliers who can only serve one wedding a day. Not every supplier needs to be locked at the same time, and trying to do everything at once is how couples burn out. Move on the suppliers that sell out earliest and anchor your whole day first, then work outward to the ones with more flexibility. As a rule of thumb, the things that can only serve one wedding per day deserve your urgency; the things that can scale or be ordered closer to the date can wait their turn.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'holiday-season-supplier-booking-crunch'
   AND position($old$Book in the right order

Not every supplier needs to be locked at the same time, and trying to do everything at once is how couples burn out. Move on the suppliers that sell out earliest and anchor your whole day first, then work outward to the ones with more flexibility. As a rule of thumb, the things that can only serve one wedding per day deserve your urgency; the things that can scale or be ordered closer to the date can wait their turn.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Inquire smart, decide faster

During the crunch, the couples who win are the ones who inquire with several suppliers at once instead of one at a time, and who are ready to decide quickly when they find the right fit. Have your date, your rough guest count, and your budget range clear before you reach out, so you are not slowing yourself down with questions you have not answered yet. Ask about availability first — there is no point falling in love with a package for a date the supplier cannot serve. Treat the first reply as the start of a short conversation, not a contract: confirm the date is open, confirm what the price covers, and confirm what overtime or holiday rates apply, all before you commit. And when you find the right team, place the deposit; a held date is the only thing that survives the holiday rush. A verbal "we are interested" holds nothing during peak season, because the next couple who pays will take the slot.$old$, $new$How do you inquire during the holiday rush?

Inquire with several suppliers at once instead of one at a time, and be ready to decide quickly when you find the right fit — during the crunch, those are the couples who win. Have your date, your rough guest count, and your budget range clear before you reach out, so you are not slowing yourself down with questions you have not answered yet. Ask about availability first — there is no point falling in love with a package for a date the supplier cannot serve. Treat the first reply as the start of a short conversation, not a contract: confirm the date is open, confirm what the price covers, and confirm what overtime or holiday rates apply, all before you commit. And when you find the right team, place the deposit; a held date is the only thing that survives the holiday rush. A verbal "we are interested" holds nothing during peak season, because the next couple who pays will take the slot.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'holiday-season-supplier-booking-crunch'
   AND position($old$Inquire smart, decide faster

During the crunch, the couples who win are the ones who inquire with several suppliers at once instead of one at a time, and who are ready to decide quickly when they find the right fit. Have your date, your rough guest count, and your budget range clear before you reach out, so you are not slowing yourself down with questions you have not answered yet. Ask about availability first — there is no point falling in love with a package for a date the supplier cannot serve. Treat the first reply as the start of a short conversation, not a contract: confirm the date is open, confirm what the price covers, and confirm what overtime or holiday rates apply, all before you commit. And when you find the right team, place the deposit; a held date is the only thing that survives the holiday rush. A verbal "we are interested" holds nothing during peak season, because the next couple who pays will take the slot.$old$ IN body) > 0;

-- ── muslim-moro-wedding-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$The nikah — the marriage contract

The central act of an Islamic marriage is the nikah, the marriage contract solemnised in the presence of witnesses and officiated by an imam or other qualified person. It is built on consent, on the agreement of the parties, and on the involvement of family. The exact form — the words, the setting, the order of the day — varies by community and officiant, so confirm everything with yours. What is constant is the seriousness of the commitment and the witnessing of it by family and community.

The mahr (dowry) and the families

A defining feature of the Islamic marriage is the mahr — a gift or dowry given by the groom to the bride as her own. It is a mark of honour and commitment, and the details are agreed between the families. Among Moro communities the family plays a central, respected role throughout: in the courtship, in the negotiations, and in the feast that follows. The wali (guardian) of the bride is part of this process. None of these elements is decorative; each carries meaning, and each is best understood through your own family and officiant rather than a general guide.$old$, $new$What is the nikah?

The nikah is the marriage contract, the central act of an Islamic marriage, solemnised in the presence of witnesses and officiated by an imam or other qualified person. It is built on consent, on the agreement of the parties, and on the involvement of family. The exact form — the words, the setting, the order of the day — varies by community and officiant, so confirm everything with yours. What is constant is the seriousness of the commitment and the witnessing of it by family and community.

What is the mahr?

The mahr is a gift or dowry given by the groom to the bride as her own, and a defining feature of the Islamic marriage. It is a mark of honour and commitment, and the details are agreed between the families. Among Moro communities the family plays a central, respected role throughout: in the courtship, in the negotiations, and in the feast that follows. The wali (guardian) of the bride is part of this process. None of these elements is decorative; each carries meaning, and each is best understood through your own family and officiant rather than a general guide.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'muslim-moro-wedding-philippines'
   AND position($old$The nikah — the marriage contract

The central act of an Islamic marriage is the nikah, the marriage contract solemnised in the presence of witnesses and officiated by an imam or other qualified person. It is built on consent, on the agreement of the parties, and on the involvement of family. The exact form — the words, the setting, the order of the day — varies by community and officiant, so confirm everything with yours. What is constant is the seriousness of the commitment and the witnessing of it by family and community.

The mahr (dowry) and the families

A defining feature of the Islamic marriage is the mahr — a gift or dowry given by the groom to the bride as her own. It is a mark of honour and commitment, and the details are agreed between the families. Among Moro communities the family plays a central, respected role throughout: in the courtship, in the negotiations, and in the feast that follows. The wali (guardian) of the bride is part of this process. None of these elements is decorative; each carries meaning, and each is best understood through your own family and officiant rather than a general guide.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The feast and the festivities

Beyond the contract, the festivities can be magnificent. The kanduli — the communal feast — gathers the wider family and community. Traditional dress, the okir art motifs of Maranao culture, kulintang gong-and-drum ensembles, and dances passed down through generations can all feature, depending on the family and locality. Halal catering is essential, and many couples plan the day around prayer times and the comfort of elders. The richness of the feast is a point of pride, and it differs from one community to the next — there is no single template for a Moro wedding.

The legal layer$old$, $new$What happens at the feast?

The kanduli, the communal feast, gathers the wider family and community, and beyond the contract the festivities can be magnificent. Traditional dress, the okir art motifs of Maranao culture, kulintang gong-and-drum ensembles, and dances passed down through generations can all feature, depending on the family and locality. Halal catering is essential, and many couples plan the day around prayer times and the comfort of elders. The richness of the feast is a point of pride, and it differs from one community to the next — there is no single template for a Moro wedding.

Which law governs a Muslim marriage in the Philippines?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'muslim-moro-wedding-philippines'
   AND position($old$The feast and the festivities

Beyond the contract, the festivities can be magnificent. The kanduli — the communal feast — gathers the wider family and community. Traditional dress, the okir art motifs of Maranao culture, kulintang gong-and-drum ensembles, and dances passed down through generations can all feature, depending on the family and locality. Halal catering is essential, and many couples plan the day around prayer times and the comfort of elders. The richness of the feast is a point of pride, and it differs from one community to the next — there is no single template for a Moro wedding.

The legal layer$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Organise the everyday logistics in one calm place, and leave the sacred parts to your family and imam.
setnayan.com/signup$old$, $new$See how the guest list keeps every reply, meal choice and table in one place, while your family and imam carry the sacred parts.
setnayan.com/features/guest-list$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'muslim-moro-wedding-philippines'
   AND position($old$Organise the everyday logistics in one calm place, and leave the sacred parts to your family and imam.
setnayan.com/signup$old$ IN body) > 0;

-- ── how-to-save-money-on-your-wedding-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$The big levers — where real money is saved

A few decisions move the budget more than all the small tricks combined. Start here, because trimming the biggest costs is far easier than nickel-and-diming the small ones.$old$, $new$What saves the most money on a wedding?

Your guest count and your date. A few decisions move the budget more than all the small tricks combined. Start here, because trimming the biggest costs is far easier than nickel-and-diming the small ones.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-save-money-on-your-wedding-philippines'
   AND position($old$The big levers — where real money is saved

A few decisions move the budget more than all the small tricks combined. Start here, because trimming the biggest costs is far easier than nickel-and-diming the small ones.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Smarter supplier and styling choices$old$, $new$How do you save on suppliers and styling?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-save-money-on-your-wedding-philippines'
   AND position($old$Smarter supplier and styling choices$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Stationery, favours, and money habits$old$, $new$How do you save on invitations, favours and the bar?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-save-money-on-your-wedding-philippines'
   AND position($old$Stationery, favours, and money habits$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Track every choice and every peso saved in one free budget. Hosts pay 0% commission.
setnayan.com/signup$old$, $new$See how the Setnayan budget tracks every choice and every peso against your total.
setnayan.com/features/budget$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-save-money-on-your-wedding-philippines'
   AND position($old$Track every choice and every peso saved in one free budget. Hosts pay 0% commission.
setnayan.com/signup$old$ IN body) > 0;

-- ── wedding-food-tasting-what-to-ask ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Before you go: set the stage$old$, $new$How do you prepare for a food tasting?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-food-tasting-what-to-ask'
   AND position($old$Before you go: set the stage$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$At the table: what to actually taste for

Do not just ask "is it nice?" — almost everything tastes nice when it is freshly cooked for two people. The real test is how the food will behave on your wedding day, served to a full room. Taste with that in mind.$old$, $new$What should you taste for?

Taste for how the food will behave on your wedding day, served to a full room — not just whether it is nice. Almost everything tastes nice when it is freshly cooked for two people, so do not stop at "is it nice?" and taste with the full room in mind.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-food-tasting-what-to-ask'
   AND position($old$At the table: what to actually taste for

Do not just ask "is it nice?" — almost everything tastes nice when it is freshly cooked for two people. The real test is how the food will behave on your wedding day, served to a full room. Taste with that in mind.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The questions that protect your wedding day

The tasting is also the right moment to nail down the things that are easy to forget when you are happily full. Ask these plainly, and ask for the answers in writing.$old$, $new$What should you ask the caterer at the tasting?

Ask about the things that are easy to forget when you are happily full, and ask for the answers in writing. The tasting is the right moment to nail them down.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-food-tasting-what-to-ask'
   AND position($old$The questions that protect your wedding day

The tasting is also the right moment to nail down the things that are easy to forget when you are happily full. Ask these plainly, and ask for the answers in writing.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Finally, sleep on it. Do not sign at the table while the dessert is still in front of you and the room smells wonderful — that is exactly when judgement softens. Compare your notes and photos against your other tastings, weigh the price against the itemised inclusions, and decide with a clear head a day or two later. A good caterer will not pressure you to commit on the spot, and the best ones welcome the questions, because they are confident the food and the service will hold up to scrutiny.

Keep every tasting note, quote, and contract in one tidy place with a free planning workspace.
setnayan.com/signup$old$, $new$Should you sign at the tasting?

No — sleep on it. Do not sign at the table while the dessert is still in front of you and the room smells wonderful — that is exactly when judgement softens. Compare your notes and photos against your other tastings, weigh the price against the itemised inclusions, and decide with a clear head a day or two later. A good caterer will not pressure you to commit on the spot, and the best ones welcome the questions, because they are confident the food and the service will hold up to scrutiny.

See how every caterer and supplier at your event sits on one screen, with what you agreed beside each.
setnayan.com/features/suppliers$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-food-tasting-what-to-ask'
   AND position($old$Finally, sleep on it. Do not sign at the table while the dessert is still in front of you and the room smells wonderful — that is exactly when judgement softens. Compare your notes and photos against your other tastings, weigh the price against the itemised inclusions, and decide with a clear head a day or two later. A good caterer will not pressure you to commit on the spot, and the best ones welcome the questions, because they are confident the food and the service will hold up to scrutiny.

Keep every tasting note, quote, and contract in one tidy place with a free planning workspace.
setnayan.com/signup$old$ IN body) > 0;

-- ── questions-to-ask-your-wedding-photographer ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$About the day itself

These questions tell you how a photographer thinks under pressure — and pressure is guaranteed at a wedding. A confident, specific answer is reassuring; a vague one is a warning sign worth taking seriously. You want someone who has clearly thought about what happens when the light is bad, the ceremony runs forty minutes late, the coordinator changes the programme on the fly, or a piece of gear fails at the worst possible moment. The best photographers answer these without hesitation because they have lived every scenario many times over, and that calm experience is exactly what you are paying for.$old$, $new$What should you ask about the wedding day itself?

Ask what happens when things go wrong: bad light, a ceremony running forty minutes late, a programme changed on the fly, gear failing at the worst moment. These questions tell you how a photographer thinks under pressure — and pressure is guaranteed at a wedding. A confident, specific answer is reassuring; a vague one is a warning sign worth taking seriously. You want someone who has clearly thought about every one of these. The best photographers answer without hesitation because they have lived every scenario many times over, and that calm experience is exactly what you are paying for.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'questions-to-ask-your-wedding-photographer'
   AND position($old$About the day itself

These questions tell you how a photographer thinks under pressure — and pressure is guaranteed at a wedding. A confident, specific answer is reassuring; a vague one is a warning sign worth taking seriously. You want someone who has clearly thought about what happens when the light is bad, the ceremony runs forty minutes late, the coordinator changes the programme on the fly, or a piece of gear fails at the worst possible moment. The best photographers answer these without hesitation because they have lived every scenario many times over, and that calm experience is exactly what you are paying for.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$About delivery and the contract

This is where most disputes actually happen — not over the shooting, but over what arrives afterward and when. Filipino couples regularly wait many months for their files with no clear deadline written anywhere in the agreement, and by then there is little they can do but follow up and hope. Pin down the deliverables and timelines in writing before you commit, and be wary of any supplier who is fuzzy about backups, evasive about the delivery date, or quick to say do not worry instead of giving you a number. The clearer the answer here, the safer your money is.$old$, $new$What should the contract say about delivery?

Exactly what you receive and when, in writing, before you commit. This is where most disputes actually happen — not over the shooting, but over what arrives afterward. Filipino couples regularly wait many months for their files with no clear deadline written anywhere in the agreement, and by then there is little they can do but follow up and hope. Be wary of any supplier who is fuzzy about backups, evasive about the delivery date, or quick to say do not worry instead of giving you a number. The clearer the answer here, the safer your money is.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'questions-to-ask-your-wedding-photographer'
   AND position($old$About delivery and the contract

This is where most disputes actually happen — not over the shooting, but over what arrives afterward and when. Filipino couples regularly wait many months for their files with no clear deadline written anywhere in the agreement, and by then there is little they can do but follow up and hope. Pin down the deliverables and timelines in writing before you commit, and be wary of any supplier who is fuzzy about backups, evasive about the delivery date, or quick to say do not worry instead of giving you a number. The clearer the answer here, the safer your money is.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$You do not need to fire all fifteen at once like an interrogation — weave them into a relaxed conversation. But before any money changes hands, you should be able to answer every one of these yourself. If the photographer dodges, delays, or gets defensive about a fair question, that is your answer, and it is worth more than the portfolio.$old$, $new$Do you have to ask all fifteen?

Not all at once — weave them into a relaxed conversation rather than an interrogation. But before any money changes hands, you should be able to answer every one of these yourself. If the photographer dodges, delays, or gets defensive about a fair question, that is your answer, and it is worth more than the portfolio.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'questions-to-ask-your-wedding-photographer'
   AND position($old$You do not need to fire all fifteen at once like an interrogation — weave them into a relaxed conversation. But before any money changes hands, you should be able to answer every one of these yourself. If the photographer dodges, delays, or gets defensive about a fair question, that is your answer, and it is worth more than the portfolio.$old$ IN body) > 0;

-- ── christmas-themed-wedding-ideas-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Let the parol lead the styling

Nothing says a Filipino Christmas quite like the parol. A cluster of capiz or bamboo star lanterns over the reception, or a single grand one behind the couple, instantly sets the tone without a single imported prop. The light through capiz is soft and golden in photos, which is exactly the warmth you want for an evening reception. Pair it with the textures of the season — warm wood, fresh greenery, a little gold — and you have a look that is festive and unmistakably ours. Build your palette around deep reds and forest greens if you want classic Christmas, or soften it to champagne, ivory, and warm gold for something more elegant that still reads holiday. Whichever way you lean, choose one direction and commit; a room that mixes every Christmas color at once reads busy, while a tight palette reads designed.$old$, $new$How do you style a Christmas wedding?

Let the parol lead. Nothing says a Filipino Christmas quite like the parol. A cluster of capiz or bamboo star lanterns over the reception, or a single grand one behind the couple, instantly sets the tone without a single imported prop. The light through capiz is soft and golden in photos, which is exactly the warmth you want for an evening reception. Pair it with the textures of the season — warm wood, fresh greenery, a little gold — and you have a look that is festive and unmistakably ours. Build your palette around deep reds and forest greens if you want classic Christmas, or soften it to champagne, ivory, and warm gold for something more elegant that still reads holiday. Whichever way you lean, choose one direction and commit; a room that mixes every Christmas color at once reads busy, while a tight palette reads designed.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'christmas-themed-wedding-ideas-philippines'
   AND position($old$Let the parol lead the styling

Nothing says a Filipino Christmas quite like the parol. A cluster of capiz or bamboo star lanterns over the reception, or a single grand one behind the couple, instantly sets the tone without a single imported prop. The light through capiz is soft and golden in photos, which is exactly the warmth you want for an evening reception. Pair it with the textures of the season — warm wood, fresh greenery, a little gold — and you have a look that is festive and unmistakably ours. Build your palette around deep reds and forest greens if you want classic Christmas, or soften it to champagne, ivory, and warm gold for something more elegant that still reads holiday. Whichever way you lean, choose one direction and commit; a room that mixes every Christmas color at once reads busy, while a tight palette reads designed.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Feed them like family

December is the season of the table, so let your menu do some of the storytelling. A dessert spread of bibingka and puto bumbong, a station of hot tsokolate or salabat as guests arrive cool from the evening air, a Noche Buena nod with hamonado or queso de bola on the cheese board — these small touches land harder than any imported centerpiece. They tell your guests, without a word, that this is a Filipino Christmas, and they are home. Best of all, most of these are dishes your caterer already knows well, so leaning seasonal rarely means spending more — it often just means choosing the December version of a dish you were going to serve anyway. Ask your caterer what they do best in the holidays; the answer is usually both cheaper and more memorable than anything trendy.

Keep the warmth in the details$old$, $new$What should you serve at a Christmas wedding?

The December dishes your guests grew up with. December is the season of the table, so let your menu do some of the storytelling. A dessert spread of bibingka and puto bumbong, a station of hot tsokolate or salabat as guests arrive cool from the evening air, a Noche Buena nod with hamonado or queso de bola on the cheese board — these small touches land harder than any imported centerpiece. They tell your guests, without a word, that this is a Filipino Christmas, and they are home. Best of all, most of these are dishes your caterer already knows well, so leaning seasonal rarely means spending more — it often just means choosing the December version of a dish you were going to serve anyway. Ask your caterer what they do best in the holidays; the answer is usually both cheaper and more memorable than anything trendy.

What small touches make it feel warm?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'christmas-themed-wedding-ideas-philippines'
   AND position($old$Feed them like family

December is the season of the table, so let your menu do some of the storytelling. A dessert spread of bibingka and puto bumbong, a station of hot tsokolate or salabat as guests arrive cool from the evening air, a Noche Buena nod with hamonado or queso de bola on the cheese board — these small touches land harder than any imported centerpiece. They tell your guests, without a word, that this is a Filipino Christmas, and they are home. Best of all, most of these are dishes your caterer already knows well, so leaning seasonal rarely means spending more — it often just means choosing the December version of a dish you were going to serve anyway. Ask your caterer what they do best in the holidays; the answer is usually both cheaper and more memorable than anything trendy.

Keep the warmth in the details$old$ IN body) > 0;

-- ── ilocano-wedding-traditions ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Family at the centre

As across much of the Philippines, the two families meet formally before the wedding to ask for the bride’s hand and agree on the plans. In Ilocano households this gathering is taken seriously: it is where responsibilities are divided, the date is set, and the sponsors are named. Respect for elders runs through everything, and their counsel often shapes the biggest decisions — from the choice of date to the size of the wedding. A couple who brings the elders along early tends to have a much smoother road to the altar. There is a quiet practicality at work too: by settling money and roles around a table, with food shared and elders present, an Ilocano family avoids the awkward late conversations that strain so many weddings. What looks like ceremony is also good planning — the kind that keeps a wedding affordable and a family at peace.

The bitor — a tradition of shared support

Perhaps the most well-known Ilocano wedding custom is the bitor: a gift-giving or money-pinning tradition where guests, family and friends contribute to help the newlyweds begin married life. At some weddings it takes the form of the familiar money dance, with bills pinned to the couple as they dance; in others it is a more formal offering received and recorded by a relative. Whatever the form, the spirit is the same — the community pools its resources so the couple does not start out alone, and the gesture is remembered for years.$old$, $new$How do Ilocano families prepare for a wedding?

They meet formally first, to ask for the bride’s hand and agree on the plans, as across much of the Philippines. In Ilocano households this gathering is taken seriously: it is where responsibilities are divided, the date is set, and the sponsors are named. Respect for elders runs through everything, and their counsel often shapes the biggest decisions — from the choice of date to the size of the wedding. A couple who brings the elders along early tends to have a much smoother road to the altar. There is a quiet practicality at work too: by settling money and roles around a table, with food shared and elders present, an Ilocano family avoids the awkward late conversations that strain so many weddings. What looks like ceremony is also good planning — the kind that keeps a wedding affordable and a family at peace.

What is the bitor?

The bitor is a gift-giving or money-pinning tradition where guests, family and friends contribute to help the newlyweds begin married life. It is perhaps the most well-known Ilocano wedding custom. At some weddings it takes the form of the familiar money dance, with bills pinned to the couple as they dance; in others it is a more formal offering received and recorded by a relative. Whatever the form, the spirit is the same — the community pools its resources so the couple does not start out alone, and the gesture is remembered for years.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'ilocano-wedding-traditions'
   AND position($old$Family at the centre

As across much of the Philippines, the two families meet formally before the wedding to ask for the bride’s hand and agree on the plans. In Ilocano households this gathering is taken seriously: it is where responsibilities are divided, the date is set, and the sponsors are named. Respect for elders runs through everything, and their counsel often shapes the biggest decisions — from the choice of date to the size of the wedding. A couple who brings the elders along early tends to have a much smoother road to the altar. There is a quiet practicality at work too: by settling money and roles around a table, with food shared and elders present, an Ilocano family avoids the awkward late conversations that strain so many weddings. What looks like ceremony is also good planning — the kind that keeps a wedding affordable and a family at peace.

The bitor — a tradition of shared support

Perhaps the most well-known Ilocano wedding custom is the bitor: a gift-giving or money-pinning tradition where guests, family and friends contribute to help the newlyweds begin married life. At some weddings it takes the form of the familiar money dance, with bills pinned to the couple as they dance; in others it is a more formal offering received and recorded by a relative. Whatever the form, the spirit is the same — the community pools its resources so the couple does not start out alone, and the gesture is remembered for years.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The ceremony and the table$old$, $new$What are the ceremony and the reception like?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'ilocano-wedding-traditions'
   AND position($old$The ceremony and the table$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Plan your Northern wedding with a free, deadline-aware checklist.
setnayan.com/signup$old$, $new$Start with the printable wedding checklist for Filipino couples.
setnayan.com/articles/free-printable-wedding-checklist-philippines$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'ilocano-wedding-traditions'
   AND position($old$Plan your Northern wedding with a free, deadline-aware checklist.
setnayan.com/signup$old$ IN body) > 0;

-- ── average-wedding-cost-philippines-2026 ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Why a single "average" misleads you

An average blends a backyard party and a five-star ballroom into one figure that describes neither. Your cost depends far more on the choices in front of you than on any national number. The same wedding can double in price by moving from a province to Metro Manila, from a weekday to a Saturday in December, or from eighty guests to two hundred.$old$, $new$Why is there no single average cost?

Because an average blends a backyard party and a five-star ballroom into one figure that describes neither. Your cost depends far more on the choices in front of you than on any national number. The same wedding can cost far more by moving from a province to Metro Manila, from a weekday to a Saturday in December, or from eighty guests to two hundred.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'average-wedding-cost-philippines-2026'
   AND position($old$Why a single "average" misleads you

An average blends a backyard party and a five-star ballroom into one figure that describes neither. Your cost depends far more on the choices in front of you than on any national number. The same wedding can double in price by moving from a province to Metro Manila, from a weekday to a Saturday in December, or from eighty guests to two hundred.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$“The same wedding can double in price by moving from a weekday to a Saturday in December. Your number is more in your control than you think.”

What changes with your guest count

Rather than one average, think in sizes — and for real numbers, ask 3 suppliers for a quote on your own date and guest count. Where you land depends on your city, season, and how lavish your choices are. An intimate gathering of thirty to fifty guests can be remarkably modest, especially with a stripped-back civil wedding. A mid-size wedding of around a hundred to a hundred and fifty guests is the most common Filipino shape, with the venue, catering, and photo-video team driving most of the cost. Cross two hundred guests and every per-head cost multiplies, so the total climbs quickly — catering alone can dominate the budget.

Where the money actually goes

Across almost every budget, the proportions hold steady. Catering and venue together take the largest share — frequently more than half — because they grow with your guest list. Photo and video depend on hours and crew, so ask 3 suppliers for a quote. Attire, florals, styling, hair and makeup, and music fill the middle, while stationery, the cake, the host, transport, and the marriage licence and church fees round out the rest. Plan for a buffer of around 10 to 15 percent on top, because overtime, corkage, and a few extra guests appear in nearly every wedding.

The real comfort in all of this is that the average does not decide your wedding — you do. Trim the guest list, choose an off-peak date, or pick a venue that includes catering, and the figure moves with your choices. A wedding is not less loving for costing less; it is simply yours, built to fit the life you are actually starting. Treat any "typical cost" article — including this one — as a starting map, not a verdict. The most expensive weddings are rarely the most loved ones, and many couples look back and wish they had spent less on the show and more on the honeymoon, the first home, or simply the calm of beginning married life without a balance hanging over them.$old$, $new$“The same wedding can cost far more on a Saturday in December than on a weekday. Your number is more in your control than you think.”

How much does a wedding cost for 50, 100 or 200 guests?

For real numbers, ask 3 suppliers for a quote on your own date and guest count — the size of the list moves the total more than anything else. Rather than one average, think in sizes. Where you land depends on your city, season, and how lavish your choices are. An intimate gathering of thirty to fifty guests can be remarkably modest, especially with a stripped-back civil wedding. A mid-size wedding of around a hundred to a hundred and fifty guests is the most common Filipino shape, with the venue, catering, and photo-video team driving most of the cost. Cross two hundred guests and every per-head cost multiplies, so the total climbs quickly — catering alone can dominate the budget.

Where does the money go?

Mostly to catering and venue, which together take the largest share because they grow with your guest list. Across almost every budget, the proportions hold steady. Photo and video depend on hours and crew, so ask 3 suppliers for a quote. Attire, florals, styling, hair and makeup, and music fill the middle, while stationery, the cake, the host, transport, and the marriage licence and church fees round out the rest. Plan for a buffer of around 10 to 15 percent on top, because overtime, corkage, and a few extra guests appear in nearly every wedding.

How do you bring your own number down?

Trim the guest list, choose an off-peak date, or pick a venue that includes catering, and the figure moves with your choices. The real comfort in all of this is that the average does not decide your wedding — you do. A wedding is not less loving for costing less; it is simply yours, built to fit the life you are actually starting. Treat any "typical cost" article — including this one — as a starting map, not a verdict. The most expensive weddings are rarely the most loved ones, and many couples look back and wish they had spent less on the show and more on the honeymoon, the first home, or simply the calm of beginning married life without a balance hanging over them.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'average-wedding-cost-philippines-2026'
   AND position($old$“The same wedding can double in price by moving from a weekday to a Saturday in December. Your number is more in your control than you think.”

What changes with your guest count

Rather than one average, think in sizes — and for real numbers, ask 3 suppliers for a quote on your own date and guest count. Where you land depends on your city, season, and how lavish your choices are. An intimate gathering of thirty to fifty guests can be remarkably modest, especially with a stripped-back civil wedding. A mid-size wedding of around a hundred to a hundred and fifty guests is the most common Filipino shape, with the venue, catering, and photo-video team driving most of the cost. Cross two hundred guests and every per-head cost multiplies, so the total climbs quickly — catering alone can dominate the budget.

Where the money actually goes

Across almost every budget, the proportions hold steady. Catering and venue together take the largest share — frequently more than half — because they grow with your guest list. Photo and video depend on hours and crew, so ask 3 suppliers for a quote. Attire, florals, styling, hair and makeup, and music fill the middle, while stationery, the cake, the host, transport, and the marriage licence and church fees round out the rest. Plan for a buffer of around 10 to 15 percent on top, because overtime, corkage, and a few extra guests appear in nearly every wedding.

The real comfort in all of this is that the average does not decide your wedding — you do. Trim the guest list, choose an off-peak date, or pick a venue that includes catering, and the figure moves with your choices. A wedding is not less loving for costing less; it is simply yours, built to fit the life you are actually starting. Treat any "typical cost" article — including this one — as a starting map, not a verdict. The most expensive weddings are rarely the most loved ones, and many couples look back and wish they had spent less on the show and more on the honeymoon, the first home, or simply the calm of beginning married life without a balance hanging over them.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Set your own number and track every peso against it — free with your Setnayan workspace.
setnayan.com/signup$old$, $new$See how the Setnayan budget sets your own target and tracks every peso against it.
setnayan.com/features/budget$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'average-wedding-cost-philippines-2026'
   AND position($old$Set your own number and track every peso against it — free with your Setnayan workspace.
setnayan.com/signup$old$ IN body) > 0;

-- ── buffet-vs-plated-vs-family-style-wedding ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Buffet: the Filipino default, for good reason

The buffet is the most common reception format in the Philippines, and it earns its place. It usually offers the widest variety of dishes per peso, lets guests choose what and how much they eat, and tends to be the most budget-friendly of the three. It also suits the warmth of a Filipino reception — people get up, move around, and bump into family between trips to the line. The trade-offs are real, though. Buffets need space for the stations and enough staff to keep them stocked, or the line crawls. With a large guest list and a single station, you can end up with a long queue and a cold first table; the fix is usually more stations or a second serving line, so ask your caterer how they handle a crowd your size.

Plated: the most formal, the most controlled

A plated dinner is served course by course to seated guests. It is the most elegant and the most predictable: everyone is fed at roughly the same time, portions are controlled, and the room stays composed for the program. It photographs beautifully and feels distinctly upscale, which is why it suits formal ballroom weddings and couples who want a calm, sit-down rhythm to the evening.

It is also usually the most expensive, because it needs the most service staff — a healthy waiter-to-guest ratio is non-negotiable, or the courses lag and the food arrives cold. Choice is limited, too; guests typically pre-select a main, so you will need to collect those preferences ahead of time and account for vegetarian, no-pork, and allergy needs. If you love the look but not the cost, ask whether a partial plated service — plated appetiser and dessert with a buffet main — gives you the polish at a gentler price.$old$, $new$Why is the buffet the Filipino default?

Because it usually offers the widest variety of dishes per peso and tends to be the most budget-friendly of the three. The buffet is the most common reception format in the Philippines, and it earns its place: it lets guests choose what and how much they eat, and it suits the warmth of a Filipino reception — people get up, move around, and bump into family between trips to the line. The trade-offs are real, though. Buffets need space for the stations and enough staff to keep them stocked, or the line crawls. With a large guest list and a single station, you can end up with a long queue and a cold first table; the fix is usually more stations or a second serving line, so ask your caterer how they handle a crowd your size.

When does a plated dinner make sense?

When you want a formal, calm, sit-down rhythm to the evening. A plated dinner is served course by course to seated guests. It is the most elegant and the most predictable: everyone is fed at roughly the same time, portions are controlled, and the room stays composed for the program. It photographs beautifully and feels distinctly upscale, which is why it suits formal ballroom weddings.

Why does plated service cost more?

Because it needs the most service staff — a healthy waiter-to-guest ratio is non-negotiable, or the courses lag and the food arrives cold — so it is usually the most expensive of the three. Choice is limited, too; guests typically pre-select a main, so you will need to collect those preferences ahead of time and account for vegetarian, no-pork, and allergy needs. If you love the look but not the cost, ask whether a partial plated service — plated appetiser and dessert with a buffet main — gives you the polish at a gentler price.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'buffet-vs-plated-vs-family-style-wedding'
   AND position($old$Buffet: the Filipino default, for good reason

The buffet is the most common reception format in the Philippines, and it earns its place. It usually offers the widest variety of dishes per peso, lets guests choose what and how much they eat, and tends to be the most budget-friendly of the three. It also suits the warmth of a Filipino reception — people get up, move around, and bump into family between trips to the line. The trade-offs are real, though. Buffets need space for the stations and enough staff to keep them stocked, or the line crawls. With a large guest list and a single station, you can end up with a long queue and a cold first table; the fix is usually more stations or a second serving line, so ask your caterer how they handle a crowd your size.

Plated: the most formal, the most controlled

A plated dinner is served course by course to seated guests. It is the most elegant and the most predictable: everyone is fed at roughly the same time, portions are controlled, and the room stays composed for the program. It photographs beautifully and feels distinctly upscale, which is why it suits formal ballroom weddings and couples who want a calm, sit-down rhythm to the evening.

It is also usually the most expensive, because it needs the most service staff — a healthy waiter-to-guest ratio is non-negotiable, or the courses lag and the food arrives cold. Choice is limited, too; guests typically pre-select a main, so you will need to collect those preferences ahead of time and account for vegetarian, no-pork, and allergy needs. If you love the look but not the cost, ask whether a partial plated service — plated appetiser and dessert with a buffet main — gives you the polish at a gentler price.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Family-style: the lauriat, brought to the table

Family-style — large shared platters set down for each table — is the heart of the Filipino-Chinese lauriat and a growing favourite at intimate weddings. Dishes arrive in courses, but everyone at a table shares from the same bowls, the way a family eats at home. It is generous, communal, and avoids the buffet queue entirely.$old$, $new$What is family-style service?

Large shared platters set down for each table — the heart of the Filipino-Chinese lauriat and a growing favourite at intimate weddings. Dishes arrive in courses, but everyone at a table shares from the same bowls, the way a family eats at home. It is generous, communal, and avoids the buffet queue entirely.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'buffet-vs-plated-vs-family-style-wedding'
   AND position($old$Family-style: the lauriat, brought to the table

Family-style — large shared platters set down for each table — is the heart of the Filipino-Chinese lauriat and a growing favourite at intimate weddings. Dishes arrive in courses, but everyone at a table shares from the same bowls, the way a family eats at home. It is generous, communal, and avoids the buffet queue entirely.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Plan your reception from the food outward — start your free wedding workspace and keep every quote in one place.
setnayan.com/signup$old$, $new$Going plated? See how each guest’s reply can carry their meal choice and dietary notes.
setnayan.com/features/guest-list$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'buffet-vs-plated-vs-family-style-wedding'
   AND position($old$Plan your reception from the food outward — start your free wedding workspace and keep every quote in one place.
setnayan.com/signup$old$ IN body) > 0;

-- ── wedding-photographer-vs-videographer-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$What each one is really for

A photo is the moment you frame on the wall and post on your anniversary. It is instant, shareable, and timeless. Video is the thing that brings back the sound of your dad clearing his throat before his speech, the way your partner laughed mid-vow, your lola singing off-key. Photos preserve how it looked; video preserves how it felt and sounded. Neither fully replaces the other.$old$, $new$What is the difference between wedding photos and video?

Photos preserve how it looked; video preserves how it felt and sounded. A photo is the moment you frame on the wall and post on your anniversary. It is instant, shareable, and timeless. Video is the thing that brings back the sound of your dad clearing his throat before his speech, the way your partner laughed mid-vow, your lola singing off-key. Neither fully replaces the other.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-photographer-vs-videographer-philippines'
   AND position($old$What each one is really for

A photo is the moment you frame on the wall and post on your anniversary. It is instant, shareable, and timeless. Video is the thing that brings back the sound of your dad clearing his throat before his speech, the way your partner laughed mid-vow, your lola singing off-key. Photos preserve how it looked; video preserves how it felt and sounded. Neither fully replaces the other.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The budget reality

Booking a combined photo-and-video team usually costs less than hiring two separate suppliers, and it removes the awkward dance of two rival crews fighting for the same angle and stepping into each other's shots all day. Bundled packages range widely, from a smaller team to an established studio with multiple shooters, a dedicated cinematographer and a same-day edit, so ask 3 suppliers for a quote on the same coverage. The gap reflects real differences — hours of coverage, crew size, deliverables, and polish — so two quotes that look far apart can describe nearly the same wedding once you line up the inclusions. Always confirm what counts as photo and what counts as video inside a single bundled price, because sometimes the video is a lighter add-on rather than full, independent coverage.$old$, $new$Is it cheaper to book photo and video together?

Usually, yes. A combined photo-and-video team tends to cost less than hiring two separate suppliers, and it removes the awkward dance of two rival crews fighting for the same angle and stepping into each other’s shots all day. Bundled packages range widely, from a smaller team to an established studio with multiple shooters, a dedicated cinematographer and a same-day edit, so ask 3 suppliers for a quote on the same coverage. The gap reflects real differences — hours of coverage, crew size, deliverables, and polish — so two quotes that look far apart can describe nearly the same wedding once you line up the inclusions. Always confirm what counts as photo and what counts as video inside a single bundled price, because sometimes the video is a lighter add-on rather than full, independent coverage.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-photographer-vs-videographer-philippines'
   AND position($old$The budget reality

Booking a combined photo-and-video team usually costs less than hiring two separate suppliers, and it removes the awkward dance of two rival crews fighting for the same angle and stepping into each other's shots all day. Bundled packages range widely, from a smaller team to an established studio with multiple shooters, a dedicated cinematographer and a same-day edit, so ask 3 suppliers for a quote on the same coverage. The gap reflects real differences — hours of coverage, crew size, deliverables, and polish — so two quotes that look far apart can describe nearly the same wedding once you line up the inclusions. Always confirm what counts as photo and what counts as video inside a single bundled price, because sometimes the video is a lighter add-on rather than full, independent coverage.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$If you can only choose one

When the budget forces a single choice, most couples lead with photography — it is the format you display, print, and revisit, and it covers the whole day rather than a curated few minutes. But if hearing the voices again matters more to you than framing a print, lead with video instead. There is no wrong answer here, only the one that matches how you grieve the day passing and want to hold onto it.

A middle path that works

You do not have to choose all-or-nothing, and this is the path many couples are happiest with in hindsight. Book full photo coverage and a trimmed video package — a highlight film plus the full ceremony recording, rather than a videographer documenting every single hour of the day. That combination gives you the prints you will display and revisit daily, and the voices and vows you will treasure, without paying for a feature-length film you may realistically watch only once or twice. Ask each team to quote a lighter video tier even if it is not printed on their public menu; most will happily build one for you, and the savings can be meaningful. Ultimately, decide based on how you personally remember things, not on what is trending this season. Some people are deeply visual and live inside their photos; others are moved most by sound and motion and need to hear the day again. Know which one you are, protect that instinct in the budget first, and let everything else follow from there.$old$, $new$If you can only afford one, which should it be?

Most couples lead with photography — it is the format you display, print, and revisit, and it covers the whole day rather than a curated few minutes. But if hearing the voices again matters more to you than framing a print, lead with video instead. There is no wrong answer here, only the one that matches how you grieve the day passing and want to hold onto it.

Is there a middle path between photo and video?

Yes: book full photo coverage and a trimmed video package — a highlight film plus the full ceremony recording, rather than a videographer documenting every single hour of the day. You do not have to choose all-or-nothing, and this is the path many couples are happiest with in hindsight. That combination gives you the prints you will display and revisit daily, and the voices and vows you will treasure, without paying for a feature-length film you may realistically watch only once or twice. Ask each team to quote a lighter video tier even if it is not printed on their public menu; most will happily build one for you, and the savings can be meaningful. Ultimately, decide based on how you personally remember things, not on what is trending this season. Some people are deeply visual and live inside their photos; others are moved most by sound and motion and need to hear the day again. Know which one you are, protect that instinct in the budget first, and let everything else follow from there.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-photographer-vs-videographer-philippines'
   AND position($old$If you can only choose one

When the budget forces a single choice, most couples lead with photography — it is the format you display, print, and revisit, and it covers the whole day rather than a curated few minutes. But if hearing the voices again matters more to you than framing a print, lead with video instead. There is no wrong answer here, only the one that matches how you grieve the day passing and want to hold onto it.

A middle path that works

You do not have to choose all-or-nothing, and this is the path many couples are happiest with in hindsight. Book full photo coverage and a trimmed video package — a highlight film plus the full ceremony recording, rather than a videographer documenting every single hour of the day. That combination gives you the prints you will display and revisit daily, and the voices and vows you will treasure, without paying for a feature-length film you may realistically watch only once or twice. Ask each team to quote a lighter video tier even if it is not printed on their public menu; most will happily build one for you, and the savings can be meaningful. Ultimately, decide based on how you personally remember things, not on what is trending this season. Some people are deeply visual and live inside their photos; others are moved most by sound and motion and need to hear the day again. Know which one you are, protect that instinct in the budget first, and let everything else follow from there.$old$ IN body) > 0;

-- ── december-wedding-philippines-guide ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Why December books out so early

December is peak season, and not by a small margin. The best venues, the most-loved photographers, and the caterers everyone recommends often have their December dates spoken for a full year ahead — sometimes more for a Saturday near Christmas. This is the month where "we will book it later" quietly becomes "they are fully booked." If your heart is set on a December date, treat the booking timeline as urgent from the very start, especially for the suppliers that can only serve one wedding a day.$old$, $new$How early should you book a December wedding?

A full year ahead for the suppliers you want most — sometimes more for a Saturday near Christmas. December is peak season, and not by a small margin. The best venues, the most-loved photographers, and the caterers everyone recommends often have their December dates spoken for that early. This is the month where "we will book it later" quietly becomes "they are fully booked." If your heart is set on a December date, treat the booking timeline as urgent from the very start, especially for the suppliers that can only serve one wedding a day.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'december-wedding-philippines-guide'
   AND position($old$Why December books out so early

December is peak season, and not by a small margin. The best venues, the most-loved photographers, and the caterers everyone recommends often have their December dates spoken for a full year ahead — sometimes more for a Saturday near Christmas. This is the month where "we will book it later" quietly becomes "they are fully booked." If your heart is set on a December date, treat the booking timeline as urgent from the very start, especially for the suppliers that can only serve one wedding a day.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Work with the weather, not against it

December usually brings the cool, dry "amihan" season to much of the country, which is exactly why it feels so pleasant. Mornings and evenings can be genuinely breezy, and the daytime heat is far gentler than a summer wedding. This is a real gift for everyone in formal wear — the guests stay comfortable, the entourage does not wilt, and your hair and makeup hold far better than they would under May heat. That said, the Philippines can still surprise you with a late-season storm, so an outdoor or garden setting needs a real wet-weather plan, not a hopeful one. Ask your venue what happens if it rains, confirm there is a covered alternative you would actually be happy with, and walk through that backup as carefully as the main plan. Let your guests know the dress will lean a touch cooler than usual — a light wrap or barong is welcome by evening — and you turn the weather from a worry into one of the best things about a December date.

Remember your guests are busy too

The holidays pull everyone in a dozen directions — office parties, family reunions, Noche Buena, travel. The earlier your guests know your date, the better your turnout will be, so send save-the-dates well ahead and your formal invitations on time. If many guests are flying in or driving from the province, a date in the calmer first half of the month, away from the Christmas-to-New-Year rush, can make travel and lodging far easier on them. Flights and bus tickets get scarce and pricey as the season peaks, and hotels near popular venues book up, so the more lead time you give, the kinder you are to everyone making the trip. A little consideration here is the difference between a full church and empty pews.$old$, $new$What is the weather like for a December wedding?

Usually cool and dry: December brings the "amihan" season to much of the country, which is exactly why it feels so pleasant. Mornings and evenings can be genuinely breezy, and the daytime heat is far gentler than a summer wedding. This is a real gift for everyone in formal wear — the guests stay comfortable, the entourage does not wilt, and your hair and makeup hold far better than they would under May heat. That said, the Philippines can still surprise you with a late-season storm, so an outdoor or garden setting needs a real wet-weather plan, not a hopeful one. Ask your venue what happens if it rains, confirm there is a covered alternative you would actually be happy with, and walk through that backup as carefully as the main plan. Let your guests know the dress will lean a touch cooler than usual — a light wrap or barong is welcome by evening — and you turn the weather from a worry into one of the best things about a December date.

How do you help guests make a December date?

Tell them early. The holidays pull everyone in a dozen directions — office parties, family reunions, Noche Buena, travel. The earlier your guests know your date, the better your turnout will be, so send save-the-dates well ahead and your formal invitations on time. If many guests are flying in or driving from the province, a date in the calmer first half of the month, away from the Christmas-to-New-Year rush, can make travel and lodging far easier on them. Flights and bus tickets get scarce and pricey as the season peaks, and hotels near popular venues book up, so the more lead time you give, the kinder you are to everyone making the trip. A little consideration here is the difference between a full church and empty pews.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'december-wedding-philippines-guide'
   AND position($old$Work with the weather, not against it

December usually brings the cool, dry "amihan" season to much of the country, which is exactly why it feels so pleasant. Mornings and evenings can be genuinely breezy, and the daytime heat is far gentler than a summer wedding. This is a real gift for everyone in formal wear — the guests stay comfortable, the entourage does not wilt, and your hair and makeup hold far better than they would under May heat. That said, the Philippines can still surprise you with a late-season storm, so an outdoor or garden setting needs a real wet-weather plan, not a hopeful one. Ask your venue what happens if it rains, confirm there is a covered alternative you would actually be happy with, and walk through that backup as carefully as the main plan. Let your guests know the dress will lean a touch cooler than usual — a light wrap or barong is welcome by evening — and you turn the weather from a worry into one of the best things about a December date.

Remember your guests are busy too

The holidays pull everyone in a dozen directions — office parties, family reunions, Noche Buena, travel. The earlier your guests know your date, the better your turnout will be, so send save-the-dates well ahead and your formal invitations on time. If many guests are flying in or driving from the province, a date in the calmer first half of the month, away from the Christmas-to-New-Year rush, can make travel and lodging far easier on them. Flights and bus tickets get scarce and pricey as the season peaks, and hotels near popular venues book up, so the more lead time you give, the kinder you are to everyone making the trip. A little consideration here is the difference between a full church and empty pews.$old$ IN body) > 0;

-- ── visayan-cebuano-wedding-traditions ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$The families meet first

Long before the gown is chosen, the two families come together. The pamalaye — the formal visit of the groom’s family to the bride’s home to ask for her hand and set the plans in motion — is one of the most cherished moments in a Visayan wedding. It is part proposal, part negotiation, part feast, and it sets the tone of mutual respect that the rest of the planning depends on. Many families still treat this gathering as the true beginning of the wedding, more so than any deposit paid or date booked.$old$, $new$What is the pamalaye?

The pamalaye is the formal visit of the groom’s family to the bride’s home to ask for her hand and set the plans in motion. Long before the gown is chosen, the two families come together this way, and it is one of the most cherished moments in a Visayan wedding. It is part proposal, part negotiation, part feast, and it sets the tone of mutual respect that the rest of the planning depends on. Many families still treat this gathering as the true beginning of the wedding, more so than any deposit paid or date booked.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'visayan-cebuano-wedding-traditions'
   AND position($old$The families meet first

Long before the gown is chosen, the two families come together. The pamalaye — the formal visit of the groom’s family to the bride’s home to ask for her hand and set the plans in motion — is one of the most cherished moments in a Visayan wedding. It is part proposal, part negotiation, part feast, and it sets the tone of mutual respect that the rest of the planning depends on. Many families still treat this gathering as the true beginning of the wedding, more so than any deposit paid or date booked.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The ceremony and the symbols

Most Visayan couples marry in a Catholic church, so the familiar Filipino sacramental symbols appear: the veil draped over the couple to signify being clothed as one, the cord (yugal) looped in a figure-eight for lifelong unity, and the thirteen arrhae (coins) entrusted to the couple as a promise of provision. These are shared across the Philippines rather than uniquely Visayan, but the region brings its own touches — candle-lighting, the releasing of doves, and music sung in Cebuano or Hiligaynon that makes the moment unmistakably home. Some couples weave in a beloved local hymn or a song from their hometown to ground the ceremony in the place they come from.$old$, $new$What happens at a Visayan wedding ceremony?

Most Visayan couples marry in a Catholic church, so expect the familiar Filipino sacramental symbols: the veil draped over the couple to signify being clothed as one, the cord (yugal) looped in a figure-eight for lifelong unity, and the thirteen arrhae (coins) entrusted to the couple as a promise of provision. These are shared across the Philippines rather than uniquely Visayan, but the region brings its own touches — candle-lighting, the releasing of doves, and music sung in Cebuano or Hiligaynon that makes the moment unmistakably home. Some couples weave in a beloved local hymn or a song from their hometown to ground the ceremony in the place they come from.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'visayan-cebuano-wedding-traditions'
   AND position($old$The ceremony and the symbols

Most Visayan couples marry in a Catholic church, so the familiar Filipino sacramental symbols appear: the veil draped over the couple to signify being clothed as one, the cord (yugal) looped in a figure-eight for lifelong unity, and the thirteen arrhae (coins) entrusted to the couple as a promise of provision. These are shared across the Philippines rather than uniquely Visayan, but the region brings its own touches — candle-lighting, the releasing of doves, and music sung in Cebuano or Hiligaynon that makes the moment unmistakably home. Some couples weave in a beloved local hymn or a song from their hometown to ground the ceremony in the place they come from.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The feast is the heart of it

No Visayan wedding is complete without a generous table, and the lechon — Cebu’s is famous nationwide — is often the centrepiece. Expect roast pig, native delicacies, and a spread that no one is meant to finish. Hospitality here is measured in abundance: a host would rather over-cater than risk a guest leaving hungry. Budget accordingly, and lean on a caterer who knows regional favourites and can balance the showpiece lechon with the lighter dishes guests reach for once the feasting slows. A few customs you may still see at the reception: the money dance, where guests pin bills to the couple to help them start their life together; long, heartfelt toasts from family and ninong; and dancing that keeps going long after the formal programme ends. None of it is obligatory — the joy of a regional wedding is choosing the pieces that mean something to you and your families, and letting the rest go.$old$, $new$What is served at a Visayan wedding feast?

Lechon is most often the centrepiece — Cebu’s is famous nationwide. No Visayan wedding is complete without a generous table. Expect roast pig, native delicacies, and a spread that no one is meant to finish. Hospitality here is measured in abundance: a host would rather over-cater than risk a guest leaving hungry. Budget accordingly, and lean on a caterer who knows regional favourites and can balance the showpiece lechon with the lighter dishes guests reach for once the feasting slows. A few customs you may still see at the reception: the money dance, where guests pin bills to the couple to help them start their life together; long, heartfelt toasts from family and ninong; and dancing that keeps going long after the formal programme ends. None of it is obligatory — the joy of a regional wedding is choosing the pieces that mean something to you and your families, and letting the rest go.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'visayan-cebuano-wedding-traditions'
   AND position($old$The feast is the heart of it

No Visayan wedding is complete without a generous table, and the lechon — Cebu’s is famous nationwide — is often the centrepiece. Expect roast pig, native delicacies, and a spread that no one is meant to finish. Hospitality here is measured in abundance: a host would rather over-cater than risk a guest leaving hungry. Budget accordingly, and lean on a caterer who knows regional favourites and can balance the showpiece lechon with the lighter dishes guests reach for once the feasting slows. A few customs you may still see at the reception: the money dance, where guests pin bills to the couple to help them start their life together; long, heartfelt toasts from family and ninong; and dancing that keeps going long after the formal programme ends. None of it is obligatory — the joy of a regional wedding is choosing the pieces that mean something to you and your families, and letting the rest go.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Ready to map out your own Visayan wedding, from the family meeting to the feast?
setnayan.com/signup$old$, $new$See how one Event Hub link shares the date and details with relatives across the islands and abroad.
setnayan.com/features/event-hub$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'visayan-cebuano-wedding-traditions'
   AND position($old$Ready to map out your own Visayan wedding, from the family meeting to the feast?
setnayan.com/signup$old$ IN body) > 0;

-- ── how-to-set-a-wedding-budget-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Start with the total, not the wish list

Most couples plan the wedding they dream of, then try to find the money. Reverse that. Agree on one number you can comfortably reach — from your own savings, what family has genuinely offered, and the months you have left to save — and let that figure lead every decision afterward. Count only money you actually have or will reliably set aside, never loans and never "maybe" contributions. If family is helping, get the amount confirmed before you build around it. Pick a total that still lets you sleep at night; the stretch goals belong on the honeymoon, not the budget.$old$, $new$Where do you start a wedding budget?

Start with one total you can comfortably reach, not the wish list. Most couples plan the wedding they dream of, then try to find the money. Reverse that. Build the number from your own savings, what family has genuinely offered, and the months you have left to save — and let that figure lead every decision afterward. Count only money you actually have or will reliably set aside, never loans and never "maybe" contributions. If family is helping, get the amount confirmed before you build around it. Pick a total that still lets you sleep at night; the stretch goals belong on the honeymoon, not the budget.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-set-a-wedding-budget-philippines'
   AND position($old$Start with the total, not the wish list

Most couples plan the wedding they dream of, then try to find the money. Reverse that. Agree on one number you can comfortably reach — from your own savings, what family has genuinely offered, and the months you have left to save — and let that figure lead every decision afterward. Count only money you actually have or will reliably set aside, never loans and never "maybe" contributions. If family is helping, get the amount confirmed before you build around it. Pick a total that still lets you sleep at night; the stretch goals belong on the honeymoon, not the budget.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Split it by what actually costs the most

Once you have your total, divide it the way real Filipino weddings divide. Catering and venue almost always take the largest share — often more than half the entire budget — because they scale directly with your guest count, which makes the guest list your single biggest lever. Photo and video depend on hours and crew — ask 3 suppliers for a quote — and it is the one spend that outlives the day itself. Attire, florals, styling, hair and makeup, music, and stationery fill the rest. Knowing this shape stops you from overspending early on the pretty details and running short on the things that carry the day.$old$, $new$How do you split a wedding budget?

Plan the venue and catering first, then divide the rest the way real Filipino weddings divide. Catering and venue almost always take the largest share, because they scale directly with your guest count, which makes the guest list your single biggest lever. Photo and video depend on hours and crew — ask 3 suppliers for a quote — and it is the one spend that outlives the day itself. Attire, florals, styling, hair and makeup, music, and stationery fill the rest. Knowing this shape stops you from overspending early on the pretty details and running short on the things that carry the day.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-set-a-wedding-budget-philippines'
   AND position($old$Split it by what actually costs the most

Once you have your total, divide it the way real Filipino weddings divide. Catering and venue almost always take the largest share — often more than half the entire budget — because they scale directly with your guest count, which makes the guest list your single biggest lever. Photo and video depend on hours and crew — ask 3 suppliers for a quote — and it is the one spend that outlives the day itself. Attire, florals, styling, hair and makeup, music, and stationery fill the rest. Knowing this shape stops you from overspending early on the pretty details and running short on the things that carry the day.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Leave room for what you cannot see yet

The budgets that break are the ones planned to the last peso. Overtime, corkage, extra hours of coverage, a few late guests, and small fees you never thought to ask about are not "if" — they are "when". Set aside a contingency of about 10 to 15 percent of your total and treat it as untouchable until the final weeks. If you do not need it, it simply becomes the start of your honeymoon fund. From the day you book your first supplier, record every deposit and payment against your total so you always know exactly how much is left. The couples who stay calm are not the ones with the most money — they are the ones who always know their number.

Decide what matters most to the two of you

A budget is also a values exercise. Before you book anything, agree on the two or three things that matter most — perhaps the food, the photos, or a venue you have always dreamed of — and protect their share of the total. Everything else can flex. When something has to give, you trim from the areas you already agreed are less important, rather than arguing about it in a stressful week three months out. This single conversation prevents most of the money tension couples feel, because every later choice is measured against a decision you already made together, calmly, at the start. Hosts pay 0% commission. The price you agree with a supplier is the price you pay.

Build your budget line by line and log every payment against it — the budget tracker is free with your Setnayan workspace.
setnayan.com/signup$old$, $new$How much should you set aside for surprises?

Set aside a contingency of about 10 to 15 percent of your total and treat it as untouchable until the final weeks. The budgets that break are the ones planned to the last peso. Overtime, corkage, extra hours of coverage, a few late guests, and small fees you never thought to ask about are not "if" — they are "when". If you do not need it, it simply becomes the start of your honeymoon fund. From the day you book your first supplier, record every deposit and payment against your total so you always know exactly how much is left. The couples who stay calm are not the ones with the most money — they are the ones who always know their number.

What should you protect when money gets tight?

The two or three things that matter most to you both — so name them before you book anything. A budget is also a values exercise. Agree on those few things — perhaps the food, the photos, or a venue you have always dreamed of — and protect their share of the total. Everything else can flex. When something has to give, you trim from the areas you already agreed are less important, rather than arguing about it in a stressful week three months out. This single conversation prevents most of the money tension couples feel, because every later choice is measured against a decision you already made together, calmly, at the start. Hosts pay 0% commission. The price you agree with a supplier is the price you pay.

See how the Setnayan budget keeps your target, what you agreed, what you paid and what you still owe in one summary.
setnayan.com/features/budget$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-set-a-wedding-budget-philippines'
   AND position($old$Leave room for what you cannot see yet

The budgets that break are the ones planned to the last peso. Overtime, corkage, extra hours of coverage, a few late guests, and small fees you never thought to ask about are not "if" — they are "when". Set aside a contingency of about 10 to 15 percent of your total and treat it as untouchable until the final weeks. If you do not need it, it simply becomes the start of your honeymoon fund. From the day you book your first supplier, record every deposit and payment against your total so you always know exactly how much is left. The couples who stay calm are not the ones with the most money — they are the ones who always know their number.

Decide what matters most to the two of you

A budget is also a values exercise. Before you book anything, agree on the two or three things that matter most — perhaps the food, the photos, or a venue you have always dreamed of — and protect their share of the total. Everything else can flex. When something has to give, you trim from the areas you already agreed are less important, rather than arguing about it in a stressful week three months out. This single conversation prevents most of the money tension couples feel, because every later choice is measured against a decision you already made together, calmly, at the start. Hosts pay 0% commission. The price you agree with a supplier is the price you pay.

Build your budget line by line and log every payment against it — the budget tracker is free with your Setnayan workspace.
setnayan.com/signup$old$ IN body) > 0;

-- ── how-to-choose-a-wedding-caterer-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Start with your headcount and your venue, not the menu

Catering is priced per person, so your guest count drives everything. Before you talk to anyone, settle on a realistic range — not your dream list, but the number you can actually feed. Many caterers also tie their rate to whether they are working in their own function space or coming to an outside venue, because an off-site setup means hauling equipment, staff, and sometimes a mobile kitchen.

Full-service wedding catering is priced per head, with Metro Manila and premium plated service at the higher end and provincial buffets at the lower. Ask 3 suppliers for a quote, and treat a figure far below the others with healthy curiosity — it usually means something has been left out of the quote, and that the missing pieces will reappear as add-ons later. Settle your guest range and venue first, then ask each caterer to quote against the same numbers, so you are comparing genuinely like for like rather than guessing where the gaps are.

Read the inclusions before you read the price

Two caterers can quote the same per-head rate and deliver completely different weddings. The price only means something once you know exactly what sits underneath it. Ask for a written, itemised inclusions list, and check it line by line.$old$, $new$What should you decide before you talk to caterers?

Your headcount and your venue — not the menu. Catering is priced per person, so your guest count drives everything. Before you talk to anyone, settle on a realistic range — not your dream list, but the number you can actually feed. Many caterers also tie their rate to whether they are working in their own function space or coming to an outside venue, because an off-site setup means hauling equipment, staff, and sometimes a mobile kitchen.

How much does wedding catering cost?

It is priced per head, with Metro Manila and premium plated service at the higher end and provincial buffets at the lower — so ask 3 suppliers for a quote against the same guest range and venue. Treat a figure far below the others with healthy curiosity: it usually means something has been left out of the quote, and that the missing pieces will reappear as add-ons later. Quoting against the same numbers means you are comparing genuinely like for like rather than guessing where the gaps are.

What should a catering quote include?

A written, itemised inclusions list — read it line by line before you read the price. Two caterers can quote the same per-head rate and deliver completely different weddings. The price only means something once you know exactly what sits underneath it.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-choose-a-wedding-caterer-philippines'
   AND position($old$Start with your headcount and your venue, not the menu

Catering is priced per person, so your guest count drives everything. Before you talk to anyone, settle on a realistic range — not your dream list, but the number you can actually feed. Many caterers also tie their rate to whether they are working in their own function space or coming to an outside venue, because an off-site setup means hauling equipment, staff, and sometimes a mobile kitchen.

Full-service wedding catering is priced per head, with Metro Manila and premium plated service at the higher end and provincial buffets at the lower. Ask 3 suppliers for a quote, and treat a figure far below the others with healthy curiosity — it usually means something has been left out of the quote, and that the missing pieces will reappear as add-ons later. Settle your guest range and venue first, then ask each caterer to quote against the same numbers, so you are comparing genuinely like for like rather than guessing where the gaps are.

Read the inclusions before you read the price

Two caterers can quote the same per-head rate and deliver completely different weddings. The price only means something once you know exactly what sits underneath it. Ask for a written, itemised inclusions list, and check it line by line.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Taste before you trust, and watch the corkage

Never book a caterer you have not tasted. A food tasting tells you about seasoning, portion size, and how dishes hold up after sitting on a buffet line — things no brochure can promise. Ask early whether tastings are free, paid, or credited back when you book; policies vary widely.

Two clauses cause more day-of arguments than any others: corkage and overtime. If you plan to bring your own lechon, cake, or alcohol, confirm the corkage fee in writing now. And ask what happens if the program runs long — most contracts bill extra hours past an agreed end time, so know the rate before you sign, not at midnight. While you are at it, ask how the final headcount works: most caterers lock numbers one to two weeks out, and you pay for guaranteed guests whether or not they show. Pad it sensibly, but do not over-guarantee, and you will keep the per-head price you were promised at the start.$old$, $new$Should you taste the food before booking?

Yes — never book a caterer you have not tasted. A food tasting tells you about seasoning, portion size, and how dishes hold up after sitting on a buffet line — things no brochure can promise. Ask early whether tastings are free, paid, or credited back when you book; policies vary widely.

Which contract clauses cause the most arguments?

Corkage and overtime cause more day-of arguments than any others. If you plan to bring your own lechon, cake, or alcohol, confirm the corkage fee in writing now. And ask what happens if the program runs long — most contracts bill extra hours past an agreed end time, so know the rate before you sign, not at midnight. While you are at it, ask how the final headcount works: most caterers lock numbers one to two weeks out, and you pay for guaranteed guests whether or not they show. Pad it sensibly, but do not over-guarantee, and you will keep the per-head price you were promised at the start.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-choose-a-wedding-caterer-philippines'
   AND position($old$Taste before you trust, and watch the corkage

Never book a caterer you have not tasted. A food tasting tells you about seasoning, portion size, and how dishes hold up after sitting on a buffet line — things no brochure can promise. Ask early whether tastings are free, paid, or credited back when you book; policies vary widely.

Two clauses cause more day-of arguments than any others: corkage and overtime. If you plan to bring your own lechon, cake, or alcohol, confirm the corkage fee in writing now. And ask what happens if the program runs long — most contracts bill extra hours past an agreed end time, so know the rate before you sign, not at midnight. While you are at it, ask how the final headcount works: most caterers lock numbers one to two weeks out, and you pay for guaranteed guests whether or not they show. Pad it sensibly, but do not over-guarantee, and you will keep the per-head price you were promised at the start.$old$ IN body) > 0;

-- ── how-to-choose-a-wedding-photographer-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Start with full weddings, not highlight reels

A feed shows you a photographer at their best — the five frames out of two thousand that made the cut. That is not what you are buying. You are buying the whole day, including the unflattering light at noon, the cramped ceremony aisle, the reception in a dim ballroom. Ask every shortlisted team for one or two complete weddings, start to finish. Consistency across an entire wedding tells you far more than a perfect grid.$old$, $new$What should you look for in a photographer's portfolio?

Look at one or two complete weddings, start to finish, not the highlight feed. A feed shows you a photographer at their best — the five frames out of two thousand that made the cut. That is not what you are buying. You are buying the whole day, including the unflattering light at noon, the cramped ceremony aisle, the reception in a dim ballroom. Ask every shortlisted team for full weddings; consistency across an entire wedding tells you far more than a perfect grid.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-choose-a-wedding-photographer-philippines'
   AND position($old$Start with full weddings, not highlight reels

A feed shows you a photographer at their best — the five frames out of two thousand that made the cut. That is not what you are buying. You are buying the whole day, including the unflattering light at noon, the cramped ceremony aisle, the reception in a dim ballroom. Ask every shortlisted team for one or two complete weddings, start to finish. Consistency across an entire wedding tells you far more than a perfect grid.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$As you look, match the style to the wedding you actually want, because there is no best style — only the one that fits you. Bright and airy editing flatters garden and beach weddings; rich, moody tones suit grand church ceremonies and evening receptions. A documentary shooter will quietly catch the in-between moments without interrupting them; a more directed photographer will pose you beautifully but may slow the day down to do it. Decide which of those matters more to you before you fall for a portfolio, because a photographer rarely changes their core style for one client — what you see in their Portfolio is, honestly, what you will get. The goal is to find someone whose natural way of seeing already matches the wedding in your head, so neither of you is fighting the other on the day.$old$, $new$Which wedding photography style is best?

There is no best style — only the one that fits the wedding you actually want. Bright and airy editing flatters garden and beach weddings; rich, moody tones suit grand church ceremonies and evening receptions. A documentary shooter will quietly catch the in-between moments without interrupting them; a more directed photographer will pose you beautifully but may slow the day down to do it. Decide which of those matters more to you before you fall for a portfolio, because a photographer rarely changes their core style for one client — what you see in their Portfolio is, honestly, what you will get. The goal is to find someone whose natural way of seeing already matches the wedding in your head, so neither of you is fighting the other on the day.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-choose-a-wedding-photographer-philippines'
   AND position($old$As you look, match the style to the wedding you actually want, because there is no best style — only the one that fits you. Bright and airy editing flatters garden and beach weddings; rich, moody tones suit grand church ceremonies and evening receptions. A documentary shooter will quietly catch the in-between moments without interrupting them; a more directed photographer will pose you beautifully but may slow the day down to do it. Decide which of those matters more to you before you fall for a portfolio, because a photographer rarely changes their core style for one client — what you see in their Portfolio is, honestly, what you will get. The goal is to find someone whose natural way of seeing already matches the wedding in your head, so neither of you is fighting the other on the day.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Understand what the price actually covers

Wedding photo coverage varies a great deal between a newer solo shooter and an established team, so ask 3 suppliers for a quote on the same date and hours — and know that the number alone tells you almost nothing. What changes the price is hours of coverage, number of shooters, whether a prenup shoot is included, how the files are delivered, and whether you get a printed album. Two quotes that look far apart can describe nearly the same wedding once you line up the inclusions side by side.$old$, $new$How much does a wedding photographer cost?

It depends on what the package covers, so ask 3 suppliers for a quote on the same date and hours. Coverage varies a great deal between a newer solo shooter and an established team, and the number alone tells you almost nothing. What changes the price is hours of coverage, number of shooters, whether a prenup shoot is included, how the files are delivered, and whether you get a printed album. Two quotes that look far apart can describe nearly the same wedding once you line up the inclusions side by side.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-choose-a-wedding-photographer-philippines'
   AND position($old$Understand what the price actually covers

Wedding photo coverage varies a great deal between a newer solo shooter and an established team, so ask 3 suppliers for a quote on the same date and hours — and know that the number alone tells you almost nothing. What changes the price is hours of coverage, number of shooters, whether a prenup shoot is included, how the files are delivered, and whether you get a printed album. Two quotes that look far apart can describe nearly the same wedding once you line up the inclusions side by side.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Meet them, then trust your gut

Numbers and portfolios only take you so far; the final test is a conversation. Your photographer will be at your shoulder for the most emotional hours of your life — during the first look, the vows, the parents dance. If their presence makes you tense, it will quietly show in every frame. A short call or coffee tells you whether they actually listen, whether they stay calm under pressure, and whether the person who charms you in messages is the same person who will turn up to shoot the day. Trust that read; it is every bit as important as the portfolio. So take your time with the shortlist, compare full weddings rather than feeds, and get every inclusion in writing before any deposit changes hands. The right photographer is not the cheapest or the most followed — it is the one whose pictures make you feel something, who fits your budget honestly, and beside whom you would happily spend twelve long hours on the most important day of your life.$old$, $new$How do you make the final choice?

Meet them, then trust your gut: numbers and portfolios only take you so far, and the final test is a conversation. Your photographer will be at your shoulder for the most emotional hours of your life — during the first look, the vows, the parents dance. If their presence makes you tense, it will quietly show in every frame. A short call or coffee tells you whether they actually listen, whether they stay calm under pressure, and whether the person who charms you in messages is the same person who will turn up to shoot the day. Trust that read; it is every bit as important as the portfolio. So take your time with the shortlist, compare full weddings rather than feeds, and get every inclusion in writing before any deposit changes hands. The right photographer is not the cheapest or the most followed — it is the one whose pictures make you feel something, who fits your budget honestly, and beside whom you would happily spend twelve long hours on the most important day of your life.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-choose-a-wedding-photographer-philippines'
   AND position($old$Meet them, then trust your gut

Numbers and portfolios only take you so far; the final test is a conversation. Your photographer will be at your shoulder for the most emotional hours of your life — during the first look, the vows, the parents dance. If their presence makes you tense, it will quietly show in every frame. A short call or coffee tells you whether they actually listen, whether they stay calm under pressure, and whether the person who charms you in messages is the same person who will turn up to shoot the day. Trust that read; it is every bit as important as the portfolio. So take your time with the shortlist, compare full weddings rather than feeds, and get every inclusion in writing before any deposit changes hands. The right photographer is not the cheapest or the most followed — it is the one whose pictures make you feel something, who fits your budget honestly, and beside whom you would happily spend twelve long hours on the most important day of your life.$old$ IN body) > 0;

-- ── free-printable-wedding-checklist-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Why a checklist is the DIY couple’s best friend

When you plan your own wedding, you are the coordinator. There is no one whose job is to remember that the marriage licence has to be filed months ahead, or that the caterer needs a final headcount two weeks out. A checklist holds all of that for you, so the only thing you have to do is work through it at your own pace.$old$, $new$Why do you need a wedding checklist?

Because when you plan your own wedding, you are the coordinator. There is no one whose job is to remember that the marriage licence has to be filed months ahead, or that the caterer needs a final headcount two weeks out. A checklist holds all of that for you, so the only thing you have to do is work through it at your own pace.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'free-printable-wedding-checklist-philippines'
   AND position($old$Why a checklist is the DIY couple’s best friend

When you plan your own wedding, you are the coordinator. There is no one whose job is to remember that the marriage licence has to be filed months ahead, or that the caterer needs a final headcount two weeks out. A checklist holds all of that for you, so the only thing you have to do is work through it at your own pace.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Why some couples still want it on paper

There is a reason the paper checklist never goes away. You can pin it to the fridge, bring it to a supplier meeting, scribble a note in the margin, and hand it to your mother to help with. It works at a venue with no signal, and it costs nothing to print. For many couples, writing a task down and crossing it off is its own small satisfaction.$old$, $new$Is a paper checklist still worth it?

Yes, and there is a reason the paper checklist never goes away. You can pin it to the fridge, bring it to a supplier meeting, scribble a note in the margin, and hand it to your mother to help with. It works at a venue with no signal, and it costs nothing to print. For many couples, writing a task down and crossing it off is its own small satisfaction.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'free-printable-wedding-checklist-philippines'
   AND position($old$Why some couples still want it on paper

There is a reason the paper checklist never goes away. You can pin it to the fridge, bring it to a supplier meeting, scribble a note in the margin, and hand it to your mother to help with. It works at a venue with no signal, and it costs nothing to print. For many couples, writing a task down and crossing it off is its own small satisfaction.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The countdown, at a glance

Here is the shape of a Filipino wedding timeline. The printable planner breaks each stage into specific tasks with realistic budgets beside them; this is the bird’s-eye view.$old$, $new$What is the Filipino wedding timeline, month by month?

Start about eighteen months out with your budget and the suppliers that book first, and finish after the day with your PSA marriage certificate. The printable planner breaks each stage into specific tasks with realistic budgets beside them; this is the bird’s-eye view.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'free-printable-wedding-checklist-philippines'
   AND position($old$The countdown, at a glance

Here is the shape of a Filipino wedding timeline. The printable planner breaks each stage into specific tasks with realistic budgets beside them; this is the bird’s-eye view.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$When you want the checklist to keep up with you

Paper is wonderful, until your date moves. Push the wedding by a month and every deadline on the page is suddenly wrong. Book your caterer, and you still have to remember to cross it off. This is where a living checklist earns its place.$old$, $new$What does the in-app checklist do that paper cannot?

It keeps up when your plans change. Paper is wonderful, until your date moves. Push the wedding by a month and every deadline on the page is suddenly wrong. Book your caterer, and you still have to remember to cross it off. This is where a living checklist earns its place.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'free-printable-wedding-checklist-philippines'
   AND position($old$When you want the checklist to keep up with you

Paper is wonderful, until your date moves. Push the wedding by a month and every deadline on the page is suddenly wrong. Book your caterer, and you still have to remember to cross it off. This is where a living checklist earns its place.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Keep your checklist, guest list, budget, and seating in one place — free with every Setnayan account.
setnayan.com/signup$old$, $new$See how Setnayan keeps your checklist, guest list, budget, and seating in one place.
setnayan.com/features$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'free-printable-wedding-checklist-philippines'
   AND position($old$Keep your checklist, guest list, budget, and seating in one place — free with every Setnayan account.
setnayan.com/signup$old$ IN body) > 0;

-- ── filipino-wedding-traditions-explained ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$The ceremony rites

During the ceremony, secondary sponsors perform three symbolic acts: candle sponsors light two candles for God's presence in the union; veil sponsors drape a veil over the couple to symbolize being clothed as one; and cord sponsors place a figure-eight cord, the yugal, to represent everlasting union. The groom also gives the arrhae — 13 blessed coins — as a pledge to provide for the family.$old$, $new$What do the candle, veil, and cord mean?

God’s presence, being clothed as one, and everlasting union. During the ceremony, secondary sponsors perform these three symbolic acts: candle sponsors light two candles for God's presence in the union; veil sponsors drape a veil over the couple to symbolize being clothed as one; and cord sponsors place a figure-eight cord, the yugal, to represent everlasting union. The groom also gives the arrhae — 13 blessed coins — as a pledge to provide for the family.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'filipino-wedding-traditions-explained'
   AND position($old$The ceremony rites

During the ceremony, secondary sponsors perform three symbolic acts: candle sponsors light two candles for God's presence in the union; veil sponsors drape a veil over the couple to symbolize being clothed as one; and cord sponsors place a figure-eight cord, the yugal, to represent everlasting union. The groom also gives the arrhae — 13 blessed coins — as a pledge to provide for the family.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Reception customs$old$, $new$What happens at a Filipino reception?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'filipino-wedding-traditions-explained'
   AND position($old$Reception customs$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Planning your own? Setnayan's guest list carries the full Filipino entourage — sponsors, bearers, ninong, and ninang.
setnayan.com/signup$old$, $new$Planning your own? See how Setnayan's guest list carries the full Filipino entourage — sponsors, bearers, ninong, and ninang.
setnayan.com/features/guest-list$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'filipino-wedding-traditions-explained'
   AND position($old$Planning your own? Setnayan's guest list carries the full Filipino entourage — sponsors, bearers, ninong, and ninang.
setnayan.com/signup$old$ IN body) > 0;

-- ── catholic-wedding-requirements-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$The core documents$old$, $new$What documents does a Catholic wedding need?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'catholic-wedding-requirements-philippines'
   AND position($old$The core documents$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Pre-Cana and the pre-marriage seminars

Most parishes require a Pre-Cana seminar — a short marriage-preparation program — plus the civil pre-marriage counseling. Slots fill up, especially in peak months, so book yours as soon as you have a date.

How early to start$old$, $new$What is Pre-Cana?

A short marriage-preparation seminar most parishes require, on top of the civil pre-marriage counseling. Slots fill up, especially in peak months, so book yours as soon as you have a date.

How early should you start?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'catholic-wedding-requirements-philippines'
   AND position($old$Pre-Cana and the pre-marriage seminars

Most parishes require a Pre-Cana seminar — a short marriage-preparation program — plus the civil pre-marriage counseling. Slots fill up, especially in peak months, so book yours as soon as you have a date.

How early to start$old$ IN body) > 0;

-- ── how-to-choose-a-wedding-venue-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Start with two numbers

Your guest count and your venue budget filter out most options immediately. A space that comfortably seats your headcount with room for the program, buffet, and dance floor matters more than raw square metres — ask for the seated-dinner capacity, not the standing capacity.

Indoor, outdoor, or both

Outdoor venues — garden, beach, tented — are gorgeous, but the Philippines has a real rainy season (roughly June to November). If your date falls in it, insist on a solid wet-weather plan: a covered alternative on-site, not just "we will figure it out".

Questions to ask every venue$old$, $new$Where do you start?

With two numbers: your guest count and your venue budget filter out most options immediately. A space that comfortably seats your headcount with room for the program, buffet, and dance floor matters more than raw square metres — ask for the seated-dinner capacity, not the standing capacity.

Indoor or outdoor?

Either, if outdoor comes with a backup. Outdoor venues — garden, beach, tented — are gorgeous, but the Philippines has a real rainy season (roughly June to November). If your date falls in it, insist on a solid wet-weather plan: a covered alternative on-site, not just "we will figure it out".

What should you ask every venue?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-to-choose-a-wedding-venue-philippines'
   AND position($old$Start with two numbers

Your guest count and your venue budget filter out most options immediately. A space that comfortably seats your headcount with room for the program, buffet, and dance floor matters more than raw square metres — ask for the seated-dinner capacity, not the standing capacity.

Indoor, outdoor, or both

Outdoor venues — garden, beach, tented — are gorgeous, but the Philippines has a real rainy season (roughly June to November). If your date falls in it, insist on a solid wet-weather plan: a covered alternative on-site, not just "we will figure it out".

Questions to ask every venue$old$ IN body) > 0;

-- ── filipino-wedding-entourage-guide-ninong-ninang-sponsors ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Principal sponsors — ninong and ninang

Principal sponsors are the couple's most honoured guests: respected married couples — godparents, mentors, or close family friends — chosen to witness the marriage and to guide the newlyweds for life. They sign as official witnesses and are usually seated in places of honour. Couples often invite several pairs, balancing the bride's and groom's sides.

Secondary sponsors — the three rites

Secondary sponsors are typically younger friends or relatives who perform the three symbolic rites during a Catholic or Christian ceremony.$old$, $new$What do the ninong and ninang do?

They witness the marriage and guide the newlyweds for life. Principal sponsors are the couple's most honoured guests: respected married couples — godparents, mentors, or close family friends. They sign as official witnesses and are usually seated in places of honour. Couples often invite several pairs, balancing the bride's and groom's sides.

What do the secondary sponsors do?

They perform the three symbolic rites — candle, veil, and cord — during a Catholic or Christian ceremony. Secondary sponsors are typically younger friends or relatives.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'filipino-wedding-entourage-guide-ninong-ninang-sponsors'
   AND position($old$Principal sponsors — ninong and ninang

Principal sponsors are the couple's most honoured guests: respected married couples — godparents, mentors, or close family friends — chosen to witness the marriage and to guide the newlyweds for life. They sign as official witnesses and are usually seated in places of honour. Couples often invite several pairs, balancing the bride's and groom's sides.

Secondary sponsors — the three rites

Secondary sponsors are typically younger friends or relatives who perform the three symbolic rites during a Catholic or Christian ceremony.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The bearers and the rest of the party

The bearers are often the crowd favourites — usually children who walk ahead of the bride.$old$, $new$Who are the bearers?

Usually children who walk ahead of the bride, and often the crowd favourites.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'filipino-wedding-entourage-guide-ninong-ninang-sponsors'
   AND position($old$The bearers and the rest of the party

The bearers are often the crowd favourites — usually children who walk ahead of the bride.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Building your list$old$, $new$How big should your entourage be?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'filipino-wedding-entourage-guide-ninong-ninang-sponsors'
   AND position($old$Building your list$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Setnayan's guest list knows the Filipino entourage — sponsors, bearers, ninong and ninang — so everyone is placed and counted.
setnayan.com/signup$old$, $new$See how Setnayan's guest list knows the Filipino entourage — sponsors, bearers, ninong and ninang — so everyone is placed and counted.
setnayan.com/features/guest-list$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'filipino-wedding-entourage-guide-ninong-ninang-sponsors'
   AND position($old$Setnayan's guest list knows the Filipino entourage — sponsors, bearers, ninong and ninang — so everyone is placed and counted.
setnayan.com/signup$old$ IN body) > 0;

-- ── marriage-license-requirements-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Where to apply$old$, $new$Where do you apply for a marriage licence?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'marriage-license-requirements-philippines'
   AND position($old$Where to apply$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$What to bring$old$, $new$What documents do you need?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'marriage-license-requirements-philippines'
   AND position($old$What to bring$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The 10-day posting and 120-day validity

After you file, the registrar posts your application for 10 consecutive days before releasing the licence. Once issued, the licence is valid for 120 days anywhere in the Philippines — if you do not marry within that window, it expires and you start over. Plan the timing so the licence is live on your wedding date with room to spare.$old$, $new$How long does it take, and how long is it valid?

Ten days to release, then 120 days to use it. After you file, the registrar posts your application for 10 consecutive days before releasing the licence. Once issued, the licence is valid for 120 days anywhere in the Philippines — if you do not marry within that window, it expires and you start over. Plan the timing so the licence is live on your wedding date with room to spare.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'marriage-license-requirements-philippines'
   AND position($old$The 10-day posting and 120-day validity

After you file, the registrar posts your application for 10 consecutive days before releasing the licence. Once issued, the licence is valid for 120 days anywhere in the Philippines — if you do not marry within that window, it expires and you start over. Plan the timing so the licence is live on your wedding date with room to spare.$old$ IN body) > 0;

-- ── wedding-budget-breakdown-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$The big three (about 60–70%)

Venue, catering, and your photo-and-video team almost always take the largest share. Decide these first; everything else fits around what is left.$old$, $new$Where does most of a wedding budget go?

To the big three — venue, catering, and your photo-and-video team, about 60–70% together. They almost always take the largest share, so decide these first; everything else fits around what is left.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-budget-breakdown-philippines'
   AND position($old$The big three (about 60–70%)

Venue, catering, and your photo-and-video team almost always take the largest share. Decide these first; everything else fits around what is left.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The middle tier (about 20–25%)$old$, $new$How much goes to attire, styling, beauty and music?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-budget-breakdown-philippines'
   AND position($old$The middle tier (about 20–25%)$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The smaller line items — and the buffer

Stationery, the cake, the host, transportation, the marriage licence and church fees, and gifts for sponsors round out the rest. Whatever your total, set aside a 10–15% contingency. Overtime, corkage, extra hours, and last-minute additions are not "if" — they are "when".

Plan every line item and log every payment against it — the budget tool is free with your Setnayan workspace.
setnayan.com/signup$old$, $new$How much buffer should you keep?

Whatever your total, set aside a 10–15% contingency. Stationery, the cake, the host, transportation, the marriage licence and church fees, and gifts for sponsors round out the rest of the budget. Overtime, corkage, extra hours, and last-minute additions are not "if" — they are "when".

See how the Setnayan budget lets you plan every line item and log every payment against it.
setnayan.com/features/budget$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'wedding-budget-breakdown-philippines'
   AND position($old$The smaller line items — and the buffer

Stationery, the cake, the host, transportation, the marriage licence and church fees, and gifts for sponsors round out the rest. Whatever your total, set aside a 10–15% contingency. Overtime, corkage, extra hours, and last-minute additions are not "if" — they are "when".

Plan every line item and log every payment against it — the budget tool is free with your Setnayan workspace.
setnayan.com/signup$old$ IN body) > 0;

-- ── civil-vs-church-wedding-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$What they share

Both a civil and a church wedding require a marriage licence from the local civil registrar where either of you resides. The licence has a 10-day posting period before release and is valid for 120 days from issue, anywhere in the Philippines. Both also need valid government IDs, the licence, and — if either of you is 18 to 25 — a parental consent or advice document.$old$, $new$What do civil and church weddings have in common?

The licence and the paperwork. Both a civil and a church wedding require a marriage licence from the local civil registrar where either of you resides. The licence has a 10-day posting period before release and is valid for 120 days from issue, anywhere in the Philippines. Both also need valid government IDs, the licence, and — if either of you is 18 to 25 — a parental consent or advice document.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'civil-vs-church-wedding-philippines'
   AND position($old$What they share

Both a civil and a church wedding require a marriage licence from the local civil registrar where either of you resides. The licence has a 10-day posting period before release and is valid for 120 days from issue, anywhere in the Philippines. Both also need valid government IDs, the licence, and — if either of you is 18 to 25 — a parental consent or advice document.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The civil wedding

A civil ceremony is officiated by a judge, mayor, or other authorized officer. It is simpler, faster, and far less expensive — often the practical choice for couples who want to be married now and celebrate later, or who prefer a small, private moment.$old$, $new$What is a civil wedding like?

Simpler, faster, and far less expensive. A civil ceremony is officiated by a judge, mayor, or other authorized officer — often the practical choice for couples who want to be married now and celebrate later, or who prefer a small, private moment.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'civil-vs-church-wedding-philippines'
   AND position($old$The civil wedding

A civil ceremony is officiated by a judge, mayor, or other authorized officer. It is simpler, faster, and far less expensive — often the practical choice for couples who want to be married now and celebrate later, or who prefer a small, private moment.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The church wedding

A church wedding adds the religious sacrament and, for many Filipino families, the emotional heart of the day. It also adds requirements and lead time. A Catholic wedding, for example, typically asks for recent baptismal and confirmation certificates with a "for marriage" annotation, a Pre-Cana or pre-marriage seminar, canonical interviews, and marriage banns posted in your parishes.$old$, $new$What does a church wedding add?

The religious sacrament, plus more requirements and lead time. For many Filipino families, it is the emotional heart of the day. A Catholic wedding, for example, typically asks for recent baptismal and confirmation certificates with a "for marriage" annotation, a Pre-Cana or pre-marriage seminar, canonical interviews, and marriage banns posted in your parishes.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'civil-vs-church-wedding-philippines'
   AND position($old$The church wedding

A church wedding adds the religious sacrament and, for many Filipino families, the emotional heart of the day. It also adds requirements and lead time. A Catholic wedding, for example, typically asks for recent baptismal and confirmation certificates with a "for marriage" annotation, a Pre-Cana or pre-marriage seminar, canonical interviews, and marriage banns posted in your parishes.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$How to choose$old$, $new$Should you choose a civil or a church wedding?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'civil-vs-church-wedding-philippines'
   AND position($old$How to choose$old$ IN body) > 0;

-- ── how-much-do-wedding-suppliers-cost-philippines ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$What drives the price$old$, $new$What drives a supplier’s price?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-much-do-wedding-suppliers-cost-philippines'
   AND position($old$What drives the price$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Price by category

Prices move with the season, the city and the supplier, so we do not print ranges here. Ask 3 suppliers for a quote on the same date, hours and guest count, then compare what each one includes. What changes the price:$old$, $new$How much does each kind of supplier cost?

It depends on what you ask each one to cover, and prices move with the season, the city and the supplier, so we do not print ranges here. Ask 3 suppliers for a quote on the same date, hours and guest count, then compare what each one includes. What changes the price:$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-much-do-wedding-suppliers-cost-philippines'
   AND position($old$Price by category

Prices move with the season, the city and the supplier, so we do not print ranges here. Ask 3 suppliers for a quote on the same date, hours and guest count, then compare what each one includes. What changes the price:$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$How to budget without surprises$old$, $new$How do you budget without surprises?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-much-do-wedding-suppliers-cost-philippines'
   AND position($old$How to budget without surprises$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Track every supplier, deposit, and payment milestone in one budget — free with your Setnayan workspace.
setnayan.com/signup$old$, $new$See how the Setnayan budget tracks every supplier, deposit, and payment in one place.
setnayan.com/features/budget$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'how-much-do-wedding-suppliers-cost-philippines'
   AND position($old$Track every supplier, deposit, and payment milestone in one budget — free with your Setnayan workspace.
setnayan.com/signup$old$ IN body) > 0;

-- ── what-to-do-12-months-before-your-philippine-wedding ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$12–10 months out: lock the non-negotiables

Three things drive every other decision: your date, your ceremony venue, and your reception venue. In the Philippines, popular churches and in-demand reception venues are often booked 9–12 months ahead — sometimes longer for December and the cool, dry months from January to May. Settle these first and the rest of your plan organizes itself around them.$old$, $new$What should you book 12 to 10 months out?

Your date, your ceremony venue, and your reception venue — these three drive every other decision. In the Philippines, popular churches and in-demand reception venues are often booked 9–12 months ahead — sometimes longer for December and the cool, dry months from January to May. Settle these first and the rest of your plan organizes itself around them.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'what-to-do-12-months-before-your-philippine-wedding'
   AND position($old$12–10 months out: lock the non-negotiables

Three things drive every other decision: your date, your ceremony venue, and your reception venue. In the Philippines, popular churches and in-demand reception venues are often booked 9–12 months ahead — sometimes longer for December and the cool, dry months from January to May. Settle these first and the rest of your plan organizes itself around them.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$9–7 months out: build the look and the team

With the big rocks in place, move to the suppliers that shape how the day looks and feels. This is also the moment to settle your motif and palette, because almost every other supplier — florist, stylist, stationery, cake, attire — will ask for it.$old$, $new$What comes next, 9 to 7 months out?

The suppliers that shape how the day looks and feels, now that the big rocks are in place. This is also the moment to settle your motif and palette, because almost every other supplier — florist, stylist, stationery, cake, attire — will ask for it.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'what-to-do-12-months-before-your-philippine-wedding'
   AND position($old$9–7 months out: build the look and the team

With the big rocks in place, move to the suppliers that shape how the day looks and feels. This is also the moment to settle your motif and palette, because almost every other supplier — florist, stylist, stationery, cake, attire — will ask for it.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$6–4 months out: paper, music, and the legal file

Now the details. Send save-the-dates, finalize invitations, and choose your ceremony and reception music. Begin the marriage-licence process with your local civil registrar — a Philippine marriage licence is valid for 120 days from issue, so time it so it is still valid on your wedding day, not expired and not issued too late.$old$, $new$What do you handle 6 to 4 months out?

The paper, the music, and the legal file. Send save-the-dates, finalize invitations, and choose your ceremony and reception music. Begin the marriage-licence process with your local civil registrar — a Philippine marriage licence is valid for 120 days from issue, so time it so it is still valid on your wedding day, not expired and not issued too late.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'what-to-do-12-months-before-your-philippine-wedding'
   AND position($old$6–4 months out: paper, music, and the legal file

Now the details. Send save-the-dates, finalize invitations, and choose your ceremony and reception music. Begin the marriage-licence process with your local civil registrar — a Philippine marriage licence is valid for 120 days from issue, so time it so it is still valid on your wedding day, not expired and not issued too late.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$3–1 months out: confirm, count, and rehearse

The final stretch is about confirmation, not new decisions. Chase RSVPs, lock the final headcount for your caterer, finalize the seating plan, and walk the day-of timeline with every supplier so call times line up. Then breathe — the planning is done, and the day itself is the easy part.

Keep your guest list, budget, schedule, and seating in one place — free with every Setnayan account.
setnayan.com/signup$old$, $new$What is left in the last three months?

Confirmation, not new decisions. Chase RSVPs, lock the final headcount for your caterer, finalize the seating plan, and walk the day-of timeline with every supplier so call times line up. Then breathe — the planning is done, and the day itself is the easy part.

See how Setnayan keeps your guest list, budget, schedule, and seating in one place.
setnayan.com/features$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'what-to-do-12-months-before-your-philippine-wedding'
   AND position($old$3–1 months out: confirm, count, and rehearse

The final stretch is about confirmation, not new decisions. Chase RSVPs, lock the final headcount for your caterer, finalize the seating plan, and walk the day-of timeline with every supplier so call times line up. Then breathe — the planning is done, and the day itself is the easy part.

Keep your guest list, budget, schedule, and seating in one place — free with every Setnayan account.
setnayan.com/signup$old$ IN body) > 0;

-- ── quotes-payment-plans-and-dates-in-one-chat ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$One chat per couple, with everything inside

When a couple inquires, you talk in one chat on Setnayan. Same as messaging, pero ang pinagkaiba: the business lives inside it.$old$, $new$What can you send in one Setnayan chat?

Quotes, offers, payment plans, dates and files, all in one chat per couple. Same as messaging, pero ang pinagkaiba: the business lives inside it.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'quotes-payment-plans-and-dates-in-one-chat'
   AND position($old$One chat per couple, with everything inside

When a couple inquires, you talk in one chat on Setnayan. Same as messaging, pero ang pinagkaiba: the business lives inside it.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The quote is the deal

Only you can edit your quote. The couple can't change your numbers.$old$, $new$Can the couple change your quote?

No. Only you can edit your quote. The couple can't change your numbers. The quote is the deal.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'quotes-payment-plans-and-dates-in-one-chat'
   AND position($old$The quote is the deal

Only you can edit your quote. The couple can't change your numbers.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Why this matters to your business$old$, $new$Why does this matter to your business?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'quotes-payment-plans-and-dates-in-one-chat'
   AND position($old$Why this matters to your business$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$What couples feel

Couples feel it too. Instead of scrolling through threads, they see your quote, your plan and their next payment, in one place.$old$, $new$What do couples see?

Your quote, your plan and their next payment, in one place. Couples feel it too: no more scrolling through threads.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'quotes-payment-plans-and-dates-in-one-chat'
   AND position($old$What couples feel

Couples feel it too. Instead of scrolling through threads, they see your quote, your plan and their next payment, in one place.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$What you need to start$old$, $new$What do you need to start?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'quotes-payment-plans-and-dates-in-one-chat'
   AND position($old$What you need to start$old$ IN body) > 0;

-- ── one-service-card-that-answers-for-you ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$One card, shown everywhere$old$, $new$Where do couples see your service card?

In Find, on your shop page, and when they compare suppliers side by side. It's one card, shown everywhere. Change it once and it changes everywhere.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'one-service-card-that-answers-for-you'
   AND position($old$One card, shown everywhere$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$That one card is what couples see in Find, on your shop page, and when they compare suppliers side by side. Change it once and it changes everywhere.

It already knows their event

Here's the part that feels like magic. When a couple is planning on Setnayan, their date, their venue and their guest count are already saved.

So your card reads their event and adapts.$old$, $new$How does the card know the couple's event?

It reads what the couple already saved and adapts. Here's the part that feels like magic: when a couple is planning on Setnayan, their date, their venue and their guest count are already there.

So your card reads their event:$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'one-service-card-that-answers-for-you'
   AND position($old$That one card is what couples see in Find, on your shop page, and when they compare suppliers side by side. Change it once and it changes everywhere.

It already knows their event

Here's the part that feels like magic. When a couple is planning on Setnayan, their date, their venue and their guest count are already saved.

So your card reads their event and adapts.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Start with one card

You don't need a full catalogue on day one. Open your shop, then make your first service card. It's free.$old$, $new$Do you need a full catalogue on day one?

No. Start with one card. Open your shop, then make your first service card. It's free.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'one-service-card-that-answers-for-you'
   AND position($old$Start with one card

You don't need a full catalogue on day one. Open your shop, then make your first service card. It's free.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Cards for every kind of service

Caterers price per guest. Photographers price per event. Stylists often price by package. Your card can be set the way you actually sell.$old$, $new$Can you price per guest or per event?

Yes. Your card can be set the way you actually sell. Caterers price per guest. Photographers price per event. Stylists often price by package.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'one-service-card-that-answers-for-you'
   AND position($old$Cards for every kind of service

Caterers price per guest. Photographers price per event. Stylists often price by package. Your card can be set the way you actually sell.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$What changes for you$old$, $new$What changes for you?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'one-service-card-that-answers-for-you'
   AND position($old$What changes for you$old$ IN body) > 0;

-- ── badges-you-earn-never-buy ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Badges, each one earned$old$, $new$Which badges can a shop earn?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'badges-you-earn-never-buy'
   AND position($old$Badges, each one earned$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Reviews only from real bookings

A review on Setnayan comes only from a completed booking. A shop can't review itself. A friend who never hired you can't leave five stars.$old$, $new$Who can leave you a review?

Only a couple whose booking with you was completed. A shop can't review itself. A friend who never hired you can't leave five stars.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'badges-you-earn-never-buy'
   AND position($old$Reviews only from real bookings

A review on Setnayan comes only from a completed booking. A shop can't review itself. A friend who never hired you can't leave five stars.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Where your badges show$old$, $new$Where do your badges show?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'badges-you-earn-never-buy'
   AND position($old$Where your badges show$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The Verified seal

Before any badge, there's Verified. You send three papers: your DTI or SEC registration, your BIR 2303, and your Mayor's or Business Permit. A person checks them.$old$, $new$How do you get the Verified seal?

You send three papers, and a person checks them: your DTI or SEC registration, your BIR 2303, and your Mayor's or Business Permit. Before any badge, there's Verified.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'badges-you-earn-never-buy'
   AND position($old$The Verified seal

Before any badge, there's Verified. You send three papers: your DTI or SEC registration, your BIR 2303, and your Mayor's or Business Permit. A person checks them.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Why earned badges help small shops

Big studios have big ad budgets. Family-run caterers and solo photographers don't.

Earned badges level that. A small shop that finishes every event well, gets real five-star reviews and keeps its repeat clients will show that on every card. Walang shortcut, pero walang pader din.

How to start earning$old$, $new$Do earned badges help small shops?

Yes. Earned badges level the field. Big studios have big ad budgets. Family-run caterers and solo photographers don't.

A small shop that finishes every event well, gets real five-star reviews and keeps its repeat clients will show that on every card. Walang shortcut, pero walang pader din.

How do you start earning badges?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'badges-you-earn-never-buy'
   AND position($old$Why earned badges help small shops

Big studios have big ad budgets. Family-run caterers and solo photographers don't.

Earned badges level that. A small shop that finishes every event well, gets real five-star reviews and keeps its repeat clients will show that on every card. Walang shortcut, pero walang pader din.

How to start earning$old$ IN body) > 0;

-- ── find-list-and-book-your-supplier-team ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Find: search everyone$old$, $new$How do you find suppliers on Setnayan?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'find-list-and-book-your-supplier-team'
   AND position($old$Find: search everyone$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Add to list: your cart

Like what you see? Tap Add to list. The card goes to My list, under its own category.$old$, $new$How do you save a supplier for later?

Tap Add to list. The card goes to My list, under its own category.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'find-list-and-book-your-supplier-team'
   AND position($old$Add to list: your cart

Like what you see? Tap Add to list. The card goes to My list, under its own category.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$My list: one row per supplier$old$, $new$What does My list show?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'find-list-and-book-your-supplier-team'
   AND position($old$My list: one row per supplier$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Compare: side by side

Torn between two caterers? When a category has two or more on your list, open Compare. You see each quote, what's included, how long the quote is good for, whether they're free on your date, their reviews and how they usually reply.$old$, $new$How do you compare two suppliers?

Open Compare when a category has two or more on your list. Torn between two caterers? You see each quote, what's included, how long the quote is good for, whether they're free on your date, their reviews and how they usually reply.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'find-list-and-book-your-supplier-team'
   AND position($old$Compare: side by side

Torn between two caterers? When a category has two or more on your list, open Compare. You see each quote, what's included, how long the quote is good for, whether they're free on your date, their reviews and how they usually reply.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Book: right in the chat

Each supplier answers in one chat on Setnayan, with the quote, the payment plan and the dates inside it.$old$, $new$How do you book a supplier?

Right in the chat. Each supplier answers in one chat on Setnayan, with the quote, the payment plan and the dates inside it.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'find-list-and-book-your-supplier-team'
   AND position($old$Book: right in the chat

Each supplier answers in one chat on Setnayan, with the quote, the payment plan and the dates inside it.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Badges that mean something$old$, $new$What do supplier badges mean?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'find-list-and-book-your-supplier-team'
   AND position($old$Badges that mean something$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Part of free planning

Find, My list and Compare are part of free planning on Setnayan. Start your event, set your date, place and guests, and the suppliers who fit are a search away.$old$, $new$Do Find, My list and Compare cost anything?

No. Find, My list and Compare are part of free planning on Setnayan. Start your event, set your date, place and guests, and the suppliers who fit are a search away.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'find-list-and-book-your-supplier-team'
   AND position($old$Part of free planning

Find, My list and Compare are part of free planning on Setnayan. Start your event, set your date, place and guests, and the suppliers who fit are a search away.$old$ IN body) > 0;

-- ── bring-your-favorite-suppliers-with-you ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$On Setnayan, that circle becomes part of your shop.

Invite a supplier$old$, $new$On Setnayan, that circle becomes part of your shop.

How do you invite a supplier?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'bring-your-favorite-suppliers-with-you'
   AND position($old$On Setnayan, that circle becomes part of your shop.

Invite a supplier$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Partners on your shop page

Couples who land on your page see your partners in one section. A couple who books your catering can find the stylist you recommend in one tap.$old$, $new$Where do your partners show?

On your shop page. Couples who land on your page see your partners in one section. A couple who books your catering can find the stylist you recommend in one tap.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'bring-your-favorite-suppliers-with-you'
   AND position($old$Partners on your shop page

Couples who land on your page see your partners in one section. A couple who books your catering can find the stylist you recommend in one tap.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$See who joined through you$old$, $new$Can you see who joined through you?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'bring-your-favorite-suppliers-with-you'
   AND position($old$See who joined through you$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$It earns you a badge

Invites is one of the badges a shop can earn. Each supplier you bring counts once they finish their own first completed event on Setnayan.$old$, $new$Does inviting earn you a badge?

Yes. Invites is one of the badges a shop can earn. Each supplier you bring counts once they finish their own first completed event on Setnayan.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'bring-your-favorite-suppliers-with-you'
   AND position($old$It earns you a badge

Invites is one of the badges a shop can earn. Each supplier you bring counts once they finish their own first completed event on Setnayan.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Why bring them$old$, $new$Why bring them?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'bring-your-favorite-suppliers-with-you'
   AND position($old$Why bring them$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$What your partners get$old$, $new$What do your partners get?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'bring-your-favorite-suppliers-with-you'
   AND position($old$What your partners get$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Think of the three suppliers you refer most. Open Shop › Partnerships, add each one, and send them your invite link today. It takes a minute each.$old$, $new$Think of the three suppliers you refer most. Open Shop › Partnerships, add each one, and send them your invite link today.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'bring-your-favorite-suppliers-with-you'
   AND position($old$Think of the three suppliers you refer most. Open Shop › Partnerships, add each one, and send them your invite link today. It takes a minute each.$old$ IN body) > 0;

-- ── a-gift-you-hand-your-couple ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$What the couple sees

When you agree to a booking, you pick the gift. It shows on the couple's quote with your shop's name on it, and it waits in their event like a wrapped box.$old$, $new$What does the couple see?

A gift on their quote with your shop's name on it, waiting in their event like a wrapped box. You pick it when you agree to the booking.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'a-gift-you-hand-your-couple'
   AND position($old$What the couple sees

When you agree to a booking, you pick the gift. It shows on the couple's quote with your shop's name on it, and it waits in their event like a wrapped box.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Something you could not offer alone$old$, $new$What gifts can you give?

Papic credits or an event plan: something you could not offer alone.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'a-gift-you-hand-your-couple'
   AND position($old$Something you could not offer alone$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$How it works with your clients$old$, $new$How does the gift work with a booking?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'a-gift-you-hand-your-couple'
   AND position($old$How it works with your clients$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Why couples love it$old$, $new$Why do couples love it?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'a-gift-you-hand-your-couple'
   AND position($old$Why couples love it$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Pick your first gift$old$, $new$How do you pick your first gift?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'a-gift-you-hand-your-couple'
   AND position($old$Pick your first gift$old$ IN body) > 0;

-- ── your-qr-on-every-table-tarp-and-calling-card ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Your shop, in one code$old$, $new$What can your QR code open?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'your-qr-on-every-table-tarp-and-calling-card'
   AND position($old$Your shop, in one code$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Print-ready pieces, made from your shop

Go to Shop › Promote. Your prints are already laid out, using your logo, tagline, services and the badges you've earned.$old$, $new$What can you print with your QR?

Print-ready pieces, made from your shop. Go to Shop › Promote. Your prints are already laid out, using your logo, tagline, services and the badges you've earned.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'your-qr-on-every-table-tarp-and-calling-card'
   AND position($old$Print-ready pieces, made from your shop

Go to Shop › Promote. Your prints are already laid out, using your logo, tagline, services and the badges you've earned.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Nothing to design, nothing to retype

You don't upload anything or move anything around. A print changes only its look. The facts come from your shop.$old$, $new$Do you need to design anything?

No. Nothing to design, nothing to retype. You don't upload anything or move anything around. A print changes only its look. The facts come from your shop.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'your-qr-on-every-table-tarp-and-calling-card'
   AND position($old$Nothing to design, nothing to retype

You don't upload anything or move anything around. A print changes only its look. The facts come from your shop.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Where suppliers put them$old$, $new$Where do suppliers put them?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'your-qr-on-every-table-tarp-and-calling-card'
   AND position($old$Where suppliers put them$old$ IN body) > 0;

-- ── a-shop-page-that-works-while-you-work ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$One address for your business

Your shop gets its own Setnayan address, with your shop's name in it. Put it in your Facebook bio, your Instagram, your calling card.

On it, couples see:$old$, $new$What do couples see on your shop page?

Your shop gets its own Setnayan address, with your shop's name in it. On it, couples see:$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'a-shop-page-that-works-while-you-work'
   AND position($old$One address for your business

Your shop gets its own Setnayan address, with your shop's name in it. Put it in your Facebook bio, your Instagram, your calling card.

On it, couples see:$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Check a date, right there

The question you hear most is "Free pa po ba kayo?" Your shop page has a real calendar. A couple taps Check a date and sees right away if you're open.$old$, $new$Put that one address in your Facebook bio, your Instagram, your calling card.

Can couples check your date from the page?

Yes. Your shop page has a real calendar. A couple taps Check a date and sees right away if you're open. That's the question you hear most: "Free pa po ba kayo?"$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'a-shop-page-that-works-while-you-work'
   AND position($old$Check a date, right there

The question you hear most is "Free pa po ba kayo?" Your shop page has a real calendar. A couple taps Check a date and sees right away if you're open.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Inquire, or add you to their event$old$, $new$How do couples reach you from the page?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'a-shop-page-that-works-while-you-work'
   AND position($old$Inquire, or add you to their event$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Why it beats a link tree$old$, $new$Why not just a link tree?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'a-shop-page-that-works-while-you-work'
   AND position($old$Why it beats a link tree$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Open yours in three answers

Opening a shop takes three answers: your shop name, your page address and your main service. It's free, and no card is needed.$old$, $new$How do you open a shop?

It takes three answers: your shop name, your page address and your main service. It's free, and no card is needed.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'a-shop-page-that-works-while-you-work'
   AND position($old$Open yours in three answers

Opening a shop takes three answers: your shop name, your page address and your main service. It's free, and no card is needed.$old$ IN body) > 0;

-- ── every-guest-phone-becomes-your-camera ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Let your photographers take the grandest moments

Papic doesn't replace your photographer. It catches everything around them.$old$, $new$Does Papic replace your photographer?

No. Papic catches everything around your photographer.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'every-guest-phone-becomes-your-camera'
   AND position($old$Let your photographers take the grandest moments

Papic doesn't replace your photographer. It catches everything around them.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Point, shoot, done

Guests don't install anything. They don't make an account.$old$, $new$Do guests need an app or an account?

No. Guests don't install anything. They don't make an account. Point, shoot, done.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'every-guest-phone-becomes-your-camera'
   AND position($old$Point, shoot, done

Guests don't install anything. They don't make an account.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$It works with no signal$old$, $new$What if the venue has no signal?

Papic still works. It saves every shot on the phone first and sends it when the signal comes back. Nothing gets lost because the bars dropped.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'every-guest-phone-becomes-your-camera'
   AND position($old$It works with no signal$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Papic saves every shot on the phone first and sends it when the signal comes back. Nothing gets lost because the bars dropped.

Photos that find their people$old$, $new$How do guests find the photos they're in?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'every-guest-phone-becomes-your-camera'
   AND position($old$Papic saves every shot on the phone first and sends it when the signal comes back. Nothing gets lost because the bars dropped.

Photos that find their people$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Kept for life$old$, $new$How long are the photos kept?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'every-guest-phone-becomes-your-camera'
   AND position($old$Kept for life$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$How credits work$old$, $new$How do Papic credits work?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'every-guest-phone-becomes-your-camera'
   AND position($old$How credits work$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Set it up in two minutes$old$, $new$How do you set up Papic?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'every-guest-phone-becomes-your-camera'
   AND position($old$Set it up in two minutes$old$ IN body) > 0;

-- ── walk-your-reception-before-the-day ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Start with one guest list

Everything starts from your guest list. Add guests by typing them in, by uploading a file, or by sharing an invite link so families add themselves.$old$, $new$Where does the seat plan start?

From your guest list. Add guests by typing them in, by uploading a file, or by sharing an invite link so families add themselves.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'walk-your-reception-before-the-day'
   AND position($old$Start with one guest list

Everything starts from your guest list. Add guests by typing them in, by uploading a file, or by sharing an invite link so families add themselves.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Lay out your tables in 2D

Draw your reception the way it really looks. Round tables, long tables, the couple's table, the stage.$old$, $new$How do you lay out your tables?

In 2D. Draw your reception the way it really looks. Round tables, long tables, the couple's table, the stage.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'walk-your-reception-before-the-day'
   AND position($old$Lay out your tables in 2D

Draw your reception the way it really looks. Round tables, long tables, the couple's table, the stage.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Then walk it in 3D

This is the part families love. Open the 3D walk-through and see the room from a guest's eye.$old$, $new$Can you see the room before the day?

Yes. Open the 3D walk-through and see the room from a guest's eye. This is the part families love.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'walk-your-reception-before-the-day'
   AND position($old$Then walk it in 3D

This is the part families love. Open the 3D walk-through and see the room from a guest's eye.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Guests find their own seat

On the day, every guest opens their own Event Hub link and taps Find my seat. They see their table on a 2D map, or walk to it in 3D.$old$, $new$How do guests find their seat?

On their own. On the day, every guest opens their own Event Hub link and taps Find my seat. They see their table on a 2D map, or walk to it in 3D.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'walk-your-reception-before-the-day'
   AND position($old$Guests find their own seat

On the day, every guest opens their own Event Hub link and taps Find my seat. They see their table on a 2D map, or walk to it in 3D.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The prints come with it$old$, $new$What can you print from the plan?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'walk-your-reception-before-the-day'
   AND position($old$The prints come with it$old$ IN body) > 0;

-- ── family-abroad-can-watch-from-your-event-hub ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$The link they already have

Every guest gets one Event Hub link. Family abroad get the same one.$old$, $new$How does family abroad watch?

From the link they already have. Every guest gets one Event Hub link. Family abroad get the same one.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'family-abroad-can-watch-from-your-event-hub'
   AND position($old$The link they already have

Every guest gets one Event Hub link. Family abroad get the same one.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$One camera comes with every event

Every Setnayan event comes with one camera: yours. Use your own phone or device to stream the ceremony to your Event Hub.$old$, $new$What do you need to stream?

Your own phone or device. Every Setnayan event comes with one camera: yours. Use it to stream the ceremony to your Event Hub.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'family-abroad-can-watch-from-your-event-hub'
   AND position($old$One camera comes with every event

Every Setnayan event comes with one camera: yours. Use your own phone or device to stream the ceremony to your Event Hub.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Live Watch, for a bigger broadcast

Want something closer to a real broadcast? Live Watch streams your event to your Event Hub through a private, unlisted YouTube broadcast.$old$, $new$What is Live Watch?

Live Watch is for a bigger broadcast. It streams your event to your Event Hub through a private, unlisted YouTube broadcast.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'family-abroad-can-watch-from-your-event-hub'
   AND position($old$Live Watch, for a bigger broadcast

Want something closer to a real broadcast? Live Watch streams your event to your Event Hub through a private, unlisted YouTube broadcast.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Live Watch is a paid add-on. Its price is on the pricing page, read from our live price table.$old$, $new$Want something closer to a real broadcast? That's Live Watch. It is a paid add-on. Its price is on the pricing page, read from our live price table.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'family-abroad-can-watch-from-your-event-hub'
   AND position($old$Live Watch is a paid add-on. Its price is on the pricing page, read from our live price table.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$What to set up before the day$old$, $new$What should you set up before the day?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'family-abroad-can-watch-from-your-event-hub'
   AND position($old$What to set up before the day$old$ IN body) > 0;

-- ── one-theme-for-your-event-hub-and-every-print ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$The themes$old$, $new$Which themes can you choose?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'one-theme-for-your-event-hub-and-every-print'
   AND position($old$The themes$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$What you can print

From the same event, with the same theme:$old$, $new$What can you print?

Almost everything paper, from the same event, with the same theme:$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'one-theme-for-your-event-hub-and-every-print'
   AND position($old$What you can print

From the same event, with the same theme:$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$The facts fill themselves in

Your names, date, venue, entourage and tables come from your event. You don't retype them on every piece.$old$, $new$Do you retype the details on every print?

No. The facts fill themselves in. Your names, date, venue, entourage and tables come from your event. You don't retype them on every piece.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'one-theme-for-your-event-hub-and-every-print'
   AND position($old$The facts fill themselves in

Your names, date, venue, entourage and tables come from your event. You don't retype them on every piece.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Your Mood Board, too

Made a Mood Board? Its palette dresses your Event Hub and your prints, so the colours you chose at the start carry through to the day.$old$, $new$Does your Mood Board carry over?

Yes. Its palette dresses your Event Hub and your prints, so the colours you chose at the start carry through to the day.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'one-theme-for-your-event-hub-and-every-print'
   AND position($old$Your Mood Board, too

Made a Mood Board? Its palette dresses your Event Hub and your prints, so the colours you chose at the start carry through to the day.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Print anywhere

Save the files and bring them to your usual printer, or print at home. Ang ganda na, consistent pa.$old$, $new$Where do you print?

Anywhere. Save the files and bring them to your usual printer, or print at home. Ang ganda na, consistent pa.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'one-theme-for-your-event-hub-and-every-print'
   AND position($old$Print anywhere

Save the files and bring them to your usual printer, or print at home. Ang ganda na, consistent pa.$old$ IN body) > 0;

-- ── a-planner-that-watches-your-plan ──
UPDATE public.creator_chapters
   SET body = replace(body, $old$Not a chatbot. A planner.

Setnayan AI doesn't wait for you to ask. It reads what you already entered for your event: the type, the date, your budget, your guests and the place.$old$, $new$What does Setnayan AI do?

It plans with you. Not a chatbot: Setnayan AI doesn't wait for you to ask. It reads what you already entered for your event: the type, the date, your budget, your guests and the place.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'a-planner-that-watches-your-plan'
   AND position($old$Not a chatbot. A planner.

Setnayan AI doesn't wait for you to ask. It reads what you already entered for your event: the type, the date, your budget, your guests and the place.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$It suggests your best-fit team

First, it suggests a team of verified suppliers who fit your event. Picked by how well they fit, never cheapest first.$old$, $new$How does it pick your suppliers?

By fit, never cheapest first. First, it suggests a team of verified suppliers who fit your event.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'a-planner-that-watches-your-plan'
   AND position($old$It suggests your best-fit team

First, it suggests a team of verified suppliers who fit your event. Picked by how well they fit, never cheapest first.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Then it watches$old$, $new$What does it watch for?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'a-planner-that-watches-your-plan'
   AND position($old$Then it watches$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Two weeks out, it sees the make-up artist's call time overlaps with the church's. You fix it in a minute, not on the morning itself.

Part of free planning

Every supplier card in Find shows a match score for your event, free for everyone. Your guest list, seat plan, budget, schedule and Event Hub are part of free planning too.$old$, $new$Two weeks out, it sees the make-up artist's call time overlaps with the church's. You fix it now, not on the morning itself.

What do you get without it?

A match score and all of free planning. Every supplier card in Find shows a match score for your event, free for everyone. Your guest list, seat plan, budget, schedule and Event Hub are part of free planning too.$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'a-planner-that-watches-your-plan'
   AND position($old$Two weeks out, it sees the make-up artist's call time overlaps with the church's. You fix it in a minute, not on the morning itself.

Part of free planning

Every supplier card in Find shows a match score for your event, free for everyone. Your guest list, seat plan, budget, schedule and Event Hub are part of free planning too.$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$How to get it$old$, $new$How do you get Setnayan AI?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'a-planner-that-watches-your-plan'
   AND position($old$How to get it$old$ IN body) > 0;
UPDATE public.creator_chapters
   SET body = replace(body, $old$Who it's for$old$, $new$Who is it for?$new$), updated_at = now()
 WHERE is_journal IS TRUE AND slug = 'a-planner-that-watches-your-plan'
   AND position($old$Who it's for$old$ IN body) > 0;

COMMIT;
