## 2026-11-29 · fix(one truth): every number two screens disagreed about now comes from one reader (walkthrough 29 Nov, W3-B)

- **Booked (item 4).** Book said "3 booked · 9 waiting" while Home and Build counted 12. Book now counts every booked supplier (`isBookedStatus`, the one set); a yes still owed its first payment keeps its "Pay" pill and is said beside the count. Build's lines and Build N/M now read one ring (`listedOnly`), so the "Nobody yet" fold no longer grows categories Home never counts.
- **Reviews (item 2).** A shop with reviews never reads "No reviews yet" or "Your first review lands here." Your page and Shop › Analytics read `readShopReviewTotals` (couples' + guests'), worded in `lib/shop-review-totals.ts`. The Page "reviews" figure counts every review; the ★ rating stays the trusted one.
- **Portfolio (item 8).** Service-card photos are counted by the one photo rule (`cardPhotoKeys`: distinct, non-empty) and named "card photos", so "photos" alone means the page gallery Today counts.
- **Request name (N7).** Today's cards name what the client asked for (`readAskedServiceNames` → `requestedServices`, the namer Clients uses), not the shop's first category.
- **Quote status (N9).** A live quote past its date reads "Expired" on the Quotes panel, the quotes list, the couple's card and the quote page (`quoteStatusNow`), as the chat says.
- **Event names (item 21).** The chat title and the Clients row share one rule (`eventNameIsTitle`): a name that already says its kind stays whole on both.
- **Shop tray (N8).** The supplier notifications tray leaves out couple-only kinds (`COUPLE_ONLY_NOTICE_TYPES`, from `COUPLE_SUPPLIER_NOTICES`), so "N of your inquiries haven't been answered" stays in the host's tray.

SPEC IMPACT: Small. Book's count now includes booked suppliers still owed their first payment (owner's 29 Nov "booked is one set" ruling over the 17 Nov Q10 count; the Q10 pill words are unchanged). Surfaced to the owner in the PR.
