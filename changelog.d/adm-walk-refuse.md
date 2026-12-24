### Fixed: an admin who may not do something is told so, and a payment picture that will not open is mentioned

A team admin who pressed a button outside their areas could land on "This surface crashed". They now read which area is missing, that nothing was changed, and one button back. On Payments to confirm, a receipt picture that could not be opened was left out without a word; the payment now says so and what to do. Approving a payment that another admin (or a second tab) had already decided also crashed; it now lands back on the payment and says how it was decided. Guard: `app/admin/a-refused-admin-is-told-why.test.ts`.

SPEC IMPACT: None. Who may do what, and how payments are approved, are unchanged.
