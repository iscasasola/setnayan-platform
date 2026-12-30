## 2026-12-30 · fix(mood-board): the room part says "Venue" off weddings, not "Reception"

Follow-up to the Event Details Reception rows (#9451). The Mood Board still named its room part "Reception" on every event type: the Maker's part list, the page's jump link, the "Your reception design" heading, the palette's main-colours card and the venue note. It now follows the same rule (`RECEPTION_IN_PROGRAM`): "Reception" on a wedding or a christening, "Venue" on every other type ("Your venue design"). New `moodBoardRoomWord` in `lib/ceremony-time-label.ts`; the board's event read now carries `event_type`. The Inspiration board's two venue slots follow it too: "Ceremony venue" / "Reception venue" on a wedding or a christening, "Main venue" / "Other venue" on every other type. Labels only; the part's key, the slot keys and every saved design and photo are unchanged.

SPEC IMPACT: None.
