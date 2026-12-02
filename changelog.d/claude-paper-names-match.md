### Fixed — a sole proprietor's BIR 2303 is no longer refused as "a different shop name"

- The owner's own walk, 2 Dec 2026: his real DTI certificate was Recognised, and his BIR 2303 was refused with "This paper is for a different shop name". A BIR 2303 prints the taxpayer surname first ("CASASOLA, INDALECIO S. II"); the DTI prints the owner first-name first. Letter by letter, the two are strangers.
- New `samePerson` in `lib/auto-verify.ts`: word order, generation marks and middle initials don't matter. Every full word must agree, and at least two must. It is used by the upload check (`paper-intake.ts`) and by Submit check 2, where every paper must name the same owner and any business name printed must be the DTI/SEC one exactly.
- The reader prompt now files a 2303's trade name as the business name and the taxpayer as the owner.

SPEC IMPACT: none (a matching fix; no rule changed).
