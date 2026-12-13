### Admin: invite a supplier by hand (email optional, an event, status, resend)

Owner GO 13 Dec 2026 (via the controller): the owner gathers suppliers for free by inviting them from Admin. This extends the shipped invite form on Admin › Accounts › Suppliers; it reuses the claim flow (`/vendor/claim/[token]` → `claim_ready_the_invited_shop`) and forks nothing.

- **Email optional.** Only the business name is required. A name alone, or a name and a mobile, still makes the link and the QR card. The mobile is checked as a Philippine number and travels to the shop on claim. Setnayan still sends nothing by itself (no SMS).
- **For an event (optional).** The admin names the event by its Setnayan ID. It is a record on the invite and its audit line: it books and opens nothing of the event (only a host books).
- **Your invites.** Under the form, every admin invite with its status: sent · opened (`first_opened_at`) · joined · ran out · revoked, from the couple's one status rule (`supplierInviteStatus`). A link still waiting has Copy link and Card & QR; one waiting or run out can be resent (the same link, open 90 more days). A refused read says "couldn't read", never "no invites".
- **Audit.** One `vendor_invite_created` line per invite and one `vendor_invite_resent` line per resend in `admin_audit_log`.
- **An existing shop links it.** Setnayan's invite page now offers "I already have a shop" whenever the invite's email did not find the shop (a name-only or phone-only invite, or another address). Signing in folds the staged shop into the shop they run; the SQL already did this, the page offered no way to it.
- **Migration `admin_invite_takes_a_phone_and_an_event`:** `vendor_invites.contact_phone` and `vendor_invites.event_id` (admin invites only, by CHECK), and email optional on an admin invite. A couple's invite still needs its email. RLS unchanged: only admins see or write admin invites (proven for a signed-in non-admin and a signed-out visitor in `tests/db/an-admin-invites-a-supplier-by-hand.db.test.ts`).

SPEC IMPACT: Admin › Suppliers › Invite a supplier (owner GO 13 Dec 2026): email optional, optional event, a status list with resend, audit lines. The admin invite's old "email required" rule (2026-05-19 email-only lock, for admin invites) is relaxed for Setnayan's own invite only.
