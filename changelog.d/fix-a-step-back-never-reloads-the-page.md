## 2027-01-01 · fix(app): closing a sheet over a sheet never loads the page again

- After a jump to a part of a page, closing the upper of two sheets could load the whole page again, and what was picked or typed on it was lost. The page now stays as it is.

SPEC IMPACT: None.
