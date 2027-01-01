## 2027-01-01 · fix(supplier): a request to change a shop's detail keeps who asked

- The shop's owner and its Shop Managers can ask Setnayan to change a locked detail. The request keeps the name of the person who asked, and the admin's list shows it.
- The answer is read in the app by the owner and by whoever asked. No email.
- Migration `20271417500474`: one column and one line in an existing rule.

SPEC IMPACT: None.
