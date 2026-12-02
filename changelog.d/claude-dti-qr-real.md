### Fixed — a real DTI certificate's QR passes the official-QR check

- The owner's own certificate, 2 Dec 2026, prints its QR as `http://bnrs.dti.gov.ph/search/search_this?keyword=&keyword2=ODI5NzUwOA`.
- Two things in it failed Submit check 4 for every genuine DTI paper:
  - it is plain **http**, and the check accepted https only;
  - the number is **base64** ("ODI5NzUwOA" = 8297508), and the check looked for it written plainly.
- What the check now does:
  - It accepts http or https. The proof is the whole-label host match plus the number, not the scheme.
  - It reads each query value as base64 too, with the same whole-token rule.
  - The live registry read is upgraded to https.
- Look-alike hosts, credentials in the link and other schemes still fail.

SPEC IMPACT: none (a matching fix on real paper; no rule changed).
