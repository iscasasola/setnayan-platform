# Setnayan help kit: couples, families, suppliers and coordinators

Step-by-step videos and PDFs for couples planning their wedding, for a shop that has just registered on Setnayan, and for coordinators. Every guide starts from the dashboard (Today) and shows exactly where each button is.

## What's inside

```
index.html     Help page that plays every video and links every PDF
videos/
  chapters/   Every guide as short parts, 1–2 minutes each (1080×1920, cover on frame 1, .jpg cover, .srt captions):
    Setnayan_Couple_NN_*.mp4  Setnayan Wedding Guide: Simula: account at event › Tour ng dashboard › Unang setup › Guests at invitations › Suppliers › Event Hub › Sa araw ng kasal at Memories (7 parts)
    Setnayan_Debut_NN_*.mp4  Setnayan Debut Guide: Simula: account at event › Tour ng dashboard › Unang setup › Ang debut program › Guests at invitations › Suppliers › Event Hub › Sa araw ng debut at Memories (8 parts)
    Setnayan_Birthday_NN_*.mp4  Setnayan Birthday Guide: Simula: account at event › Tour ng dashboard › Unang setup at ang link › Guest list, budget at program › Guest list at RSVP › Suppliers › Event Hub › Sa araw ng party at Memories (8 parts)
    Setnayan_Gender_Reveal_NN_*.mp4  Setnayan Gender Reveal Guide: Simula: account at event › Tour ng dashboard › Unang setup › Plano at program › Guests at invitations › Suppliers › Event Hub › Sa araw ng reveal at Memories (8 parts)
    Setnayan_Christening_NN_*.mp4  Setnayan Christening Guide: Simula: account at event › Tour ng dashboard › Unang setup › Plano at program › Guests, ninong at ninang › Suppliers › Event Hub › Sa araw ng binyag at Memories (8 parts)
    Setnayan_Wake_NN_*.mp4  Setnayan Wake (Lamay) Guide: Simula: paggawa ng event › Tour ng dashboard › Ang unang aayusin › Para sa mga darating › Suppliers › Event Hub at Memories (6 parts)
    Setnayan_Corporate_NN_*.mp4  Setnayan Corporate Event Guide: Simula: account at event › Tour ng dashboard › Unang setup › Mga dadalo › Suppliers › Event Hub › Sa araw ng event at receipts (7 parts)
    Setnayan_Shop_01_Getting_Started_NN_*.mp4  Setnayan Shop Guide 1: Getting Started: Buksan ang shop › Tour ng dashboard › Details, bayad at documents › Service card, page at QR › Unang inquiry at booking (5 parts)
    Setnayan_Shop_02_Service_Cards_NN_*.mp4  Setnayan Shop Guide 2: Service Cards: Gumawa ng service card › Tapusin at i-publish (2 parts)
    Setnayan_Shop_03_QR_Codes_NN_*.mp4  Setnayan Shop Guide 3: QR Codes: Ang QR ng shop › Shortlist, check a date at print › QR para sa booking at crew (3 parts)
    Setnayan_Shop_04_Printing_NN_*.mp4  Setnayan Shop Guide 4: Printing: Design at QR › I-save at i-print (2 parts)
    Setnayan_Shop_05_Website_NN_*.mp4  Setnayan Shop Guide 5: Your Website: Ang page ninyo › Web address at pag-share (2 parts)
    Setnayan_Shop_06_Chat_NN_*.mp4  Setnayan Shop Guide 6: Chat: Saan ang chats at unang sagot › Mga feature ng chat › Quote at booking (3 parts)
    Setnayan_Shop_07_Branches_and_Team_NN_*.mp4  Setnayan Shop Guide 7: Branches and Team: Mag-invite ng team members › Magdagdag ng branch (2 parts)
    Setnayan_Supplier_NN_*.mp4  Setnayan Supplier Scanner Guide: Simula at tour ng dashboard › Shop details at service card › Scanner setup sa Hub › Sa araw ng event: pag-scan › Messaging at walang signal (5 parts)
    Setnayan_Coordinator_NN_*.mp4  Setnayan Coordinator Guide: Simula at tour ng dashboard › Buksan ang event ng client › Sa araw ng event › Messaging at walang signal (4 parts)
  Setnayan_Scanner_01_Once.mp4 … 05_Roaming.mp4   One video per scanner type, each starting from the dashboard (1:20–2:00)
  *.jpg   Cover for each video (also the video's first 2 seconds)
  *.srt   Subtitles (for YouTube, Facebook and similar; captions are also on screen)
pdf/
  Setnayan_Debut_Guide.pdf          32 steps in order, for debuts (17 pages)
  Setnayan_Birthday_Guide.pdf       29 steps in order, for birthdays (16 pages)
  Setnayan_Gender_Reveal_Guide.pdf  30 steps in order, for gender reveals (16 pages)
  Setnayan_Christening_Guide.pdf    30 steps in order, for christenings (16 pages)
  Setnayan_Wake_Guide.pdf           26 steps in order, for the family arranging a wake (14 pages)
  Setnayan_Corporate_Guide.pdf      27 steps in order, for company events (15 pages)
  Setnayan_Couple_Guide.pdf         29 steps in order, for couples (16 pages)
  Setnayan_Shop_01 … 07 *.pdf        One step-by-step PDF per shop guide (7–14 pages each)
  Setnayan_Supplier_Guide.pdf       29 steps in order, with the screen and the tap path for each (16 pages)
  Setnayan_Coordinator_Guide.pdf    22 steps in order (12 pages)
  Setnayan_Scanner_Types_Poster.pdf A4 poster: the five scanner types
  Setnayan_Scanner_Poster.pdf       A4 poster: what the scanner does
```

The PDF and the video for each audience follow the same steps in the same order. Each PDF opens with a "Where is everything" map of the dashboard menus.

The videos are 1080×1920 vertical (9:16), H.264/AAC, with a Taglish voice-over, on-screen captions and background music.

## Where things are (as the guides teach it)

| What | Where |
|---|---|
| Start | Every login lands on **Today** |
| Couple's bottom tabs | Today · Guests · Suppliers · Memories · Hub |
| Shop bottom tabs | Today · Clients · Service cards · Shop · Portfolio |
| Scanner setting | **Shop › Toolkit › Scanner** (one setting per service) |
| An event's Hub | **Clients › (booked client) › ⋯ › Hub**, or Today's "(event) is today" row on the day |
| Scanning on the day | Hub › Open the Hub › top dropdown › **Scanner** |
| Coordinator's events | **Clients › Show and sort › Show › Coordinating** |
| Couple's event | Dashboard / Open their event; a dark "Coordinating" strip has Check-in and Back to your shop |

## How to deploy

- **Help page:** upload the whole folder as is to any static host, or to `apps/web/public/help/` in the Setnayan app, where it will be served at `/help/`. All links are relative.
- **Social or YouTube:** upload the MP4s in `videos/chapters/` (one playlist per guide, parts in order), use the matching `.jpg` as the thumbnail, and add the `.srt` as Filipino subtitles. Vertical videos under 3 minutes show as YouTube Shorts.
- **Print or Messenger:** share the PDFs.

## Notes

- **Shop guides, things to confirm before sharing:**
  - **Prints are download-only:** Setnayan makes print-ready files (exact size, 3 mm bleed). The shop takes them to a print shop.
  - **Chat tools** (quote, plan, forms) are locked until the shop is verified.
  - **Paid-plan items:** own web domain (Solo and up), extra team seats, branches (Pro/Ultra), waiting list.
  - **Team invites:** the person needs their own Setnayan account.
  - **Branches:** Your details › Where you work. Each branch needs its own BIR 2303 and Mayor's permit, one request at a time.
  - **Not drawn in the labs, so narrated only:** the Promote menu (My QRs · Prints · Gifts), the envelope and bell icons, and some buttons below the fold (Send the invite, Send for review, Send quote).

- The screens come from Setnayan's dev labs (repo commit `5f87d27`, 16 Dec 2026) with sample data. Names and dates differ between screens. One sample account panel had a personal-looking name and email, which is blurred.
- Some steps are shown with a nearby screen because the lab can't draw the exact one:
  - **Clients › client › ⋯ › Hub:** the video highlights ⋯ and says the rest.
  - **Toolkit › Scanner:** shown as the Toolkit list.
- **Announce:** whether a coordinator sees it depends on a feature flag (`isCoordinatorP3Enabled`). Confirm it is on in production.
- **Voice:** Microsoft's Filipino neural voice (Blessica).
- **Music:** an original track generated for this kit. No samples or third-party music are used.
- **Testing:** automated tests for these features pass. They have not been tried on real phones at a live event. Do a 15-minute dry run on a staff phone before the first event.
- **App updates:** if the app's wording or layout changes, re-shoot the affected steps.
