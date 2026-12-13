## 2026-12-12 · feat(admin): find and help anyone — one search on People, and the planned controls on the three records

**Why.** Owner, 11 Dec 2026: an admin page that reaches users, suppliers and events, with every control, and a search
for anyone. The drawing (PR #8983) was approved in full ("yes to all your recommendations", 26 rulings), with view-as
lasting 30 minutes and a photo-space step of 50 GB. The build was pulled forward on 12 Dec. PR #8982 (the Door) is
folded in, because ruling 19 changes it.

**What.**
- **One search on `/admin/accounts`** across people, shops, events and guests, through the shipped `searchAdminRecords`
  read (no second search). New match fields: username, mobile, a shop's contact email, a host's email, a guest's email.
  A row says what matched and never prints an email or number. A whole S89 ID opens its record; Back returns with the
  ID in the box. A guest row opens the event's Door. A failed kind is named with Try again.
- **View as** a person, a supplier or the host of one event: read-only, a reason, logged, the person (or both hosts)
  emailed, ending after `platform_settings.admin_view_as_minutes` (30). A host view is a view-only support seat the
  database already refuses writes from; a person or supplier view is a read-only admin page. Nobody is signed in as
  anyone.
- **Person:** change email (the new address confirms, the old one is told; `public.users.email` now follows a
  confirmed change), send a sign-in link, reset two-step sign-in, merge a duplicate (two admins; moves host and co-host
  seats, money stays with the payer), suspend at Help & messages · escalated, a large comp waits for a second admin,
  Delete asks for ERASE.
- **Supplier:** edit a claimed shop's name, city, contact and categories (owner emailed per change), suspend and put
  back with a reason (owner told), a badge set by hand with a reason and an end date, run the checks or read the papers
  again (never approves), own web address read-only.
- **Event:** check in and undo at once (Undo on the status line), the guest sheet (contact there only, each opening
  logged), mark an invite sent, fix a name, group or reply, restore removed guests, change the address (old one
  forwards), who can see the Event Hub, archive, Delete event moved onto the record with a reason and the typed name,
  Drive copies Try again. Recap video and photo space are read-only.
- All new writes post to ONE server action (`adminFindAndHelp`), so the route budget stays under its ceiling.

**Not built.** Raise photo space (ruling 25): no photo-space cap exists anywhere to raise, so the step setting is not
added and the row shows today's usage. Recap video Run again: the recap is made in the hosts' browser. "Send the invite
again" copies the guest's link and marks it sent (Setnayan sends guests nothing).

**Privacy.** The two new tables (`admin_view_as_sessions`, `shop_seal_overrides`) give no browser role any grant;
only server code on the service role reads or writes them. The view-as record is classified for erasure (kept, like
the admin access log) and pinned as a known export gap pending the DPO.

**Migrations.** `20271384865798_account_merge_and_email_follow` · `20271385482513_a_badge_set_by_hand_has_an_end_date` ·
`20271386004415_admin_view_as`.

SPEC IMPACT: None new. Builds the 2026-12-11 DECISION_LOG rows as ruled. One gap goes back to the owner: ruling 25
assumed a per-event photo-space cap, and none exists.

- The guest sheet's "Send the invite again" follows #9017's lock: it shows the link only to an admin with the Door's area, right after their own Replace QR. Otherwise it says to replace the QR first, and a failed read says so.
