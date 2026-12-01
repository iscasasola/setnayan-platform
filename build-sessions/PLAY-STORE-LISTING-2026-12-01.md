# Google Play: the Setnayan Android app, listing + owner click list (1 Dec 2026)

Source: the App Store listing (`APPLE-STORE-LISTING-2026-11-22.md`, kept outside the repo) and the shipped code.
Package `com.setnayan.app` · versionName `1.0` · versionCode `3` · min Android 7.0 (API 24) · target API 36.

## ⚠ What the Android app does NOT have (read before pasting the description)

The Android app is a **store shell with no Play Billing**. It never announces a store token, so the web treats it
like iPhone build 5: every paid digital feature is hidden and its routes go to `/web-only`
(`apps/web/lib/store-shell.ts`, `apps/web/lib/iap/iap-gate.ts`). Hidden in the Android app: Papic, Live Watch /
Live Studio, Setnayan AI, Website Pro, Pakanta, Patiktok, Animated Monogram, the Thank-You film, the supplies
marketplace, Event Plus / Pro / Ultra, gifts, supplier plans. **The description below therefore names none of
them.** Google rejects a listing that advertises features the app does not contain.

Selling those inside the Android app needs **Google Play Billing**: a native billing plugin, server-side purchase
verification (Play Developer API), a `SetnayanPlay/1` token, and every product created in Play Console with a
price read from `platform_retail_catalog_v2`. That is a money build and an owner decision. Not started.

Also not in the Android app yet: **push notifications** (iOS has APNs; Android needs a Firebase project and its
`google-services.json`, which only the owner can create).

## Store listing (Grow › Store presence › Main store listing)

**App name** (8 of 30): `Setnayan`

**Short description** (76 of 80):
```
Plan, live and keep every Filipino celebration: guests, seats and suppliers.
```

**Full description**:
```
Setnayan is the home of every Filipino celebration. Plan it, live it, and keep it, all in one place.

PLAN IT
• Start with your kind of event: wedding, debut, christening, birthday, anniversary, reunion and more. Setnayan sets up the right checklist for it.
• Guest list with RSVP, invitations with a QR pass, and a seat plan.
• Budget planner that follows what you have booked.
• Mood board, save-the-date and your schedule of the day.
• Find suppliers, compare them, and chat, quote and book in one thread.

LIVE IT
• Your event's own page for guests, with the schedule of the day.
• Check-in at the door with the guest's QR pass.
• Tap an NFC sticker to open a guest's invitation.

KEEP IT
• Your celebrations sit together: a debut, a wedding, a child's christening.

FOR SUPPLIERS
Open your shop for free, show your services, answer inquiries and manage your bookings and schedule.

Planning is free. Guests don't need an account.
```
Check before pasting: every line above must be reachable in the Android app. If the owner wants a feature named that
the shell hides, it waits for Play Billing.

**App icon**: `build-sessions/play-store-assets/icon-512.png` (512×512 PNG, no transparency, same art as the
iPhone icon and the launcher icon).

**Feature graphic** (REQUIRED, 1024×500 PNG/JPG, no transparency): not made yet. Needs a drawing (house design,
owner OK) before upload. Do not ship a placeholder.

**Phone screenshots** (2 to 8 required; 4+ at 1080 px or more to be featured). Use **1080×1920** (9:16).
Play refuses any image whose long side is more than twice its short side, so a raw 1080×2400 phone capture does not
fit: crop or render at 1080×1920. Shoot from the real Android app (emulator or the signed APK on a phone), signed
in as the demo account, only screens that are live (`/api/health`) and reachable in the app. Suggested frames
(the iOS set minus the hidden paid features): guest list · seat plan · find/compare suppliers · chat with a quote ·
QR invitation + check-in · budget · supplier shop.

**Tablet screenshots** (7" and 10"): optional. Skip for the first release.

**Category**: Events. **Tags**: weddings, event planning.

**Contact details**: email (owner's choice, e.g. `dpo@setnayan.com` or a support address), website
`https://setnayan.com`. Phone optional.

**Privacy policy URL**: `https://setnayan.com/privacy` (checked 200, 1 Dec).

## App content (Policy › App content)

**Privacy policy**: `https://setnayan.com/privacy`

**Ads**: No, the app contains no ads.

**App access**: "All or some functionality is restricted". Give the demo account (the owner types the email and
password into Play Console himself; never in chat or in this repo). Instructions: "Sign in with email. The account
has a sample event with guests, a seat plan and a supplier chat."

**Target audience and content**: 18 and over only. (Accounts are made by hosts and suppliers. Choosing any
under-13 band puts the app under the Families policy.)

**News app**: No. **COVID-19 app**: No. **Government app**: No. **Financial features**: none (no loans,
banking, crypto or trading).

**Health apps**: No (dietary needs are an event detail, not a health feature).

**Account deletion** (required, because the app creates accounts):
- In the app: Profile and settings › Delete my account.
- Web link for deletion requests: `https://setnayan.com/privacy#your-rights` (the page names the app, the steps,
  what is deleted and what the law makes us keep; email route `dpo@setnayan.com`).
- Partial data deletion: yes (users can delete events, guests, photos and messages without deleting the account).

### Content rating questionnaire (IARC)

Category: **All other app types** (it is not a game). Answers:

| Question | Answer |
|---|---|
| Violence, blood, gore | No |
| Sexuality, nudity | No |
| Language (profanity, crude humour) | No |
| Controlled substances (drugs, alcohol, tobacco) | No |
| Gambling, simulated gambling | No |
| Users can interact or exchange content with each other | **Yes** (chat between hosts and suppliers; event pages shared with invited guests) |
| Shares the user's current physical location with other users | No |
| Allows purchases of digital goods | **No** (the Android app sells no digital goods; supplier bookings are real-world services) |
| Unrestricted internet access / web browser | No (the app opens only Setnayan) |
| Promotes or sells age-restricted products | No |

Expected result: Everyone / PEGI 3 with the "Users Interact" notice (IARC decides; take what it gives).

### Data safety (from the real data flows, not guessed)

Sources: the iOS privacy manifest `apps/mobile/ios/App/App/PrivacyInfo.xcprivacy` (15 types, each with the table or
form that collects it), the Android manifest, `lib/location-ask.ts`, chat voice notes
(`app/_components/chat/voice-mic.tsx`), Sentry config.

**Overview answers**
- Does the app collect or share any of the required user data types? **Yes**
- Is all user data encrypted in transit? **Yes** (HTTPS only; `cleartext` is off in production)
- Do you provide a way for users to request that their data be deleted? **Yes**
- Data shared with third parties: **None**. Supabase, Cloudflare R2, Resend, Sentry and Vercel process data on our
  behalf (service providers, which Play does not count as sharing). Data a user sends to a supplier or guest at their
  own direction is not sharing either.
- Tracking / advertising: none. No ad SDK, no advertising ID.

**Collected** (all: not shared · processed for **App functionality**; account data also for **Account management**):

| Play category › type | Where it comes from | Required or optional |
|---|---|---|
| Personal info › Name | sign-up, guest list | Required |
| Personal info › Email address | sign-up, sign-in | Required |
| Personal info › User IDs | the Setnayan account id | Required |
| Personal info › Phone number | sign-up "You" step, Profile | Optional |
| Personal info › Political or religious beliefs | religion, asked with its own consent; the event's faith ceremony | Optional |
| Personal info › Other info | birth dates (users, partner, people a user adds) | Optional |
| Health and fitness › Health info | "Dietary needs / allergies" on Profile and a guest's join request | Optional |
| Financial info › Purchase history | orders, incl. a supplier booking paid by GCash / bank | Optional |
| Financial info › Other financial info | a supplier's bank-account proof for verification | Optional |
| Messages › Other in-app messages | chat threads; the help contact form | Optional |
| Photos and videos › Photos | photos a user adds to their event or shop | Optional |
| Audio › Voice or sound recordings | chat voice notes | Optional |
| Files and docs › Files and docs | a supplier's business documents for verification | Optional |
| App activity › Other user-generated content | guest lists, schedules, budgets, seat plans, mood boards, shop listings | Optional |
| App info and performance › Crash logs | Sentry, no user attached, PII scrubbed | Required (purpose: App functionality + Analytics) |
| App info and performance › Diagnostics | Sentry traces (10 % sample), page-load reporter | Required (purpose: App functionality + Analytics) |

**Not collected**: Location (the app asks for none; this build removed the old location permission), Contacts (the
device address book is never read; guests are typed in), Calendar, Web browsing history, Device or other IDs,
Installed apps.

⚠ **Two answers to confirm before submitting** (not guessed here):
1. **Face data.** Papic has guest face enrolment (`apps/web/app/papic/face-enroll-actions.ts`). Papic is hidden in
   the Android app, so it should not be reachable. If any face step can be reached inside the app, declare it under
   Personal info › Other info (purpose App functionality), and the owner decides whether to say more.
2. **iOS mismatch.** The iOS privacy manifest does not list audio, but chat voice notes upload audio. The Android
   form above declares it; the iOS App Privacy answer and `PrivacyInfo.xcprivacy` should get it too (iOS follow-up).

## Owner's click list, in order (Play Console, play.google.com/console)

Only the owner does these. Nobody else signs in, uploads or presses anything in Play Console.

**Account type, confirmed 1 Dec: PERSONAL** (created around 5 Nov). So the order is fixed: verify → create app →
internal test → closed test (12+ testers, 14 days) → apply for production.

0. **Finish the four verifications first.** No app can be created until they clear. Play Console shows them on
   the home page and under Settings (gear) › Developer account:
   - **Identity**: upload the ID documents Google asks for.
   - **Contact phone**: verify the number by SMS code.
   - **Android device access**: install the Play Console app on an Android phone and sign in with this account.
   - **Trader status** (EU Digital Services Act; due **1 Feb 2027**): say whether you act as a trader. A business
     selling to the public is normally a trader; Google then shows your contact details on the listing.
   Wait for Google's emails that each one cleared.
1. **Create app**: All apps › Create app. App name `Setnayan` · Default language English (United States) ·
   App · Free · tick both declarations › Create app.
2. **Dashboard › Set up your app**: fill each task with the answers above (App access, Ads, Content rating,
   Target audience, News, Data safety, Government, Financial features, Health, Privacy policy, Account deletion,
   then Main store listing).
3. **App signing**: Test and release › Setup › App signing. Keep **"Let Google manage and protect your app
   signing key"** (the default). The keystore in GitHub becomes the *upload* key.
4. **Internal testing**: Test and release › Testing › Internal testing › Create new release.
   - Upload the `.aab` (GitHub › Actions › build-android › the run named in the hand-over › Artifacts ›
     `setnayan-release-aab`; unzip it and upload the `.aab` inside).
   - ⚠ GitHub keeps that artifact **30 days** (run 46652051952 → about 31 Dec 2026). If verification takes longer,
     ask the controller to run `build-android` again on `main` first; the new `.aab` is identical in content.
   - Release name: `1.0 (3)`. Release notes: `First Android release.` › Next › Save and publish.
5. **Testers**: Internal testing › Testers › Create email list › add your own Gmail and any team Gmails ›
   Save › copy the **"Join on the web"** link and open it on your Android phone › Accept › install from Play.
6. **Closed testing** (required, personal account): Testing › Closed testing › Create track › same `.aab` ›
   add **12 or more** testers by email list (Gmail addresses; each must open the opt-in link and install) › start.
   The 14 days count only while 12+ testers stay opted in. Start lining up the 12 now, while verification runs.
7. **Apply for production**: after 14 days, Dashboard › Apply for production › answer Google's questions about
   the test › wait for approval (Google says up to 7 days).
8. **App Links fingerprint**: Test and release › Setup › App signing › copy the **App signing key certificate
   SHA-256**. Send it to the controller (it is public, not a secret). It goes into
   `apps/web/public/.well-known/assetlinks.json` beside the upload key's fingerprint (already there since this
   build: `A0:84:D0:16:…:D5:BA:30:A0`), so tapped setnayan.com links and
   NFC tags open the app.
9. After Production is approved: send the controller the Play Store link. It goes into Vercel as
   `NEXT_PUBLIC_ANDROID_PLAY_STORE_URL` (the Papic join banner already reads it).

## Still open after this build

- Feature graphic (1024×500): needs a drawing.
- Screenshots: shoot from the real Android app.
- First real-device run: nobody has ever opened the Android app on a phone. Do it on the internal-testing install
  (step 5): sign in with Google, open a guest, record a voice note (the new mic permission), turn on airplane mode
  and relaunch (the offline page should show, Retry should come back).
- Play Billing and FCM push: owner decisions, see the top of this file.
