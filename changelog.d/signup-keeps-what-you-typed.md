## 2027-01-01 · fix(accounts): a refused sign-up keeps what you typed

- When a sign-up is refused for any reason, the email, the Terms tick the person gave and their "Stay signed in" choice are put back. The password is never kept, and nothing goes in the URL.
- A retry keeps the invitation and referral codes, so the couple who sent the link still gets their referral.
- On the sign-in page, a failed sign-in puts the typed email back in its box.

SPEC IMPACT: None
