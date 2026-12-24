# Setnayan help kit: couples, families, suppliers and coordinators

Step-by-step videos and PDFs for couples planning their wedding, for a shop that has just registered on Setnayan, and for coordinators. Every guide starts from the dashboard (Today) and shows exactly where each button is.

## What's inside

```
index.html     Help page that plays every video and links every PDF
videos/
  Setnayan_Debut_Guide.mp4          Debuts: sign-up › dashboard tour › settings and helpers › budget › debut program › guests › suppliers › Event Hub › check-in › Memories (9:25)
  Setnayan_Birthday_Guide.mp4       Birthdays: sign-up › dashboard tour › One QR or a guest list › budget › party program › suppliers › Event Hub › check-in › Memories (8:40)
  Setnayan_Gender_Reveal_Guide.mp4  Gender reveals: sign-up › tour › settings and co-host › budget › reveal plan and program › guests › suppliers › Event Hub › check-in › Memories (8:40)
  Setnayan_Christening_Guide.mp4    Christenings (binyag): sign-up › tour › parish and program › budget › guests, ninong and ninang › suppliers › Event Hub › check-in › Memories (8:35)
  Setnayan_Wake_Guide.mp4           Wakes (lamay): sign-up › tour › funeral home, papers, schedule › one link and QR › suppliers › Event Hub, gift of sympathy, Live › Memories (7:30, calm music)
  Setnayan_Corporate_Guide.mp4      Company events: sign-up › tour › settings and team › program and budget › attendee import › registration › suppliers › Event Hub › QR check-in › Memories › receipts (8:12)
  Setnayan_Couple_Guide.mp4         Couples: sign-up › dashboard tour › date, budget, co-host › guests and RSVP › suppliers and chats › Event Hub › check-in › Memories (8:15)
  Setnayan_Shop_01_Getting_Started.mp4  For all suppliers: account › open shop › dashboard tour › details › documents › first client (5:50)
  Setnayan_Shop_02_Service_Cards.mp4    Creating service cards (2:50)
  Setnayan_Shop_03_QR_Codes.mp4         Using your QR codes (3:15)
  Setnayan_Shop_04_Printing.mp4         Printing your materials (2:40)
  Setnayan_Shop_05_Website.mp4          Setting up your website (2:55)
  Setnayan_Shop_06_Chat.mp4             Chatting with customers and chat features (3:10)
  Setnayan_Shop_07_Branches_and_Team.mp4 Adding branches and team members (3:20)
  Setnayan_Supplier_Guide.mp4       New shop: sign-up › dashboard tour › scanner setup › event day › messaging › offline (6:00)
  Setnayan_Coordinator_Guide.mp4    Coordinators: find your events › couple's event › check-in › seat finder › announce › chats (4:50)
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
- **Social or YouTube:** upload the MP4s, use the matching `.jpg` as the thumbnail, and add the `.srt` as Filipino subtitles.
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
