## 2026-12-02 · fix(event-hub): the invitation editor and the Tools sheet, polished from the owner's phone screenshots

The owner tested the live Event Hub editor on his phone (screenshots 72, 76 and 77) and asked for every spacing, text, notice, colour and alignment issue fixed. This is polish inside the approved design. Nothing was redesigned.

- **"Setnayan was updated" no longer hides under the header.** The Maker is a full-screen editor, and the app's top bar slides up out of view while it is open. The update notice sat in the page flow, so the bar slid up onto it. The notice was cut to a strip, and its orange Reload blurred through the bar as a peach blob. The Maker now counts as a layer over the page (`MAKER_LAYER` in `lib/build-version.ts`), so the notice is lifted whole onto the notification layer, inside the screen gutters, with Reload. This also removes the header that showed in 72 but not in 76. The Maker is full screen in both now.
- **A cover clip that draws nothing is no longer a grey box with a broken ▶.** `SceneClip` marks a clip whose file failed, or whose play was refused before any frame came (`data-clip-failed`). The clip steps aside, and on an ink-worded cover the veil goes with it, so the event's own ground shows instead. The ▶ marks are drawn icons now: iOS painted the ▶ character as a blue emoji tile.
- **The off ✓ Apply says why.** On a phone the bar has no room for its ⓘ, so a tap on the grey ✓ shows "Apply is off — No changes to apply" in the one toast. Its tick is a little darker.
- **Style › Layout starts at the left gutter.** The strip no longer pads its ends to centre the first card, so "Stacked" and "One line" both fit. The picked card is brought into view without passing either end.
- **◆ is explained.** One key line beside "Layout" reads "◆ Event Pro · try it here, asked for at ✓ Apply".
- **＋ on a picked part stands at the edge's right end**, clear of centred words and of the name tag.
- **The Tools sheet.** A tile name takes at most two lines and its line takes one, and nothing crosses a tile. Prints has its line ("Invitation set · for the day", the Home line it already had). The ✕ is in the sheet's head row beside "Tools", instead of floating over the sheet's top edge.

SPEC IMPACT: None — polish of approved screens. The owner's screenshots of 2 Dec 2026 are the source.
