### Fixed — the supplier sign-up follows dark mode

- `/open-shop` joins the dark ready-list and follows the phone for signed-out visitors, like the sign-in cards. A phone set to dark gets the supplier navy.
- Three light-only colours found walking it in dark are fixed. Each fix sits in the supplier navy (`supplier-look.css`) or is dark-only in the service picker:
  - the white Google / Apple buttons' words, which went white on white;
  - the words on "Open my shop" and on the taken-email sign-in, which went dark on the blue;
  - the near-white dividers in the service lists.
- `/open-shop/logo` stays light until it is walked.
- Guard: `app/open-shop/the-door-goes-dark.test.ts`.

SPEC IMPACT: owner 2 Dec 2026, "fix dark mode on the shop sign-up". The supplier sign-up follows the phone signed out, extending the 24 Nov sign-in-card exception.
