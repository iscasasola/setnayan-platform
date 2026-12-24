## 2026-12-24 · fix(event-hub): a guest's page is drawn once, one Back is one Back, and a photo is a photo

- **The guest page was thrown away and drawn again on the phone** on most repeat visits (React #418). The animated monogram wrote a `useId()` value into its `<style>`; that id moves with the page's late parts, and inside a style it is text React compares. Its rules are now named by what they draw (`animated-monogram-hero.tsx`, `bespoke-monogram-mark.tsx`).
- **After a save in an Event Hub editor, Back needed an extra press.** The router's refresh, and the editor's own `?item=` address, wiped the mark that lets a closing layer take its history entry off. Both keep it now (`lib/use-back-closes.ts`, `lib/use-back-asks.ts`).
- **A file that only calls itself a photo** was saved into a scene and drew broken for every guest. The shared upload opens a JPG, PNG, WebP or GIF before sending it and says when it cannot (`lib/picture-guard-client.ts`). HEIC and AVIF are not asked, since only some devices open them.
- **✕ or Back in the Event Hub, then Save, stayed in the Event Hub.** The question's step back undid the move to Home. The move now waits for it (`components/leave-ask.tsx`).
- **The same undone move elsewhere:** a booked package's page, a package's chat, a guest list's "Import a file", a print's Event Pro door, two admin filters. Each says it is leaving before it closes (`markLeaving`).
- **A scene picked from Pages often was not selected.** The list's step back landed after the scene's toolbar had opened and closed it too. A layer that opens while a step back is on its way now waits for it (`lib/use-back-closes.ts`).
- **Photos in a group change places.** Picking a photo that stood in another slot copied it, and the photo it replaced left the scene. Now the picker names the slot it is in ("Photo 3") and the two swap (`slotCanvasSwap`).
- **The scene's tools no longer slide sideways** by 10 px when a strip's last tile takes focus (`SP_ROWS` is clipped).

Guards: `lib/a-style-never-carries-a-tree-id.test.ts`, `lib/a-save-in-a-layer-leaves-no-entry.test.ts`. No migration, no new server action.

SPEC IMPACT: None.
