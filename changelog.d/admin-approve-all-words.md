## 2026-12-03 · feat(admin): Approve all, above Words waiting

The owner asked: *"add the approve all button"*.

- Admin › Categories › Show ▾ › Words waiting now has an **Approve all N** button above the list.
- **What it approves:** exactly the waiting words the list shows, so a search above narrows it first.
- **What it never touches:** a word somebody else decided meanwhile is never re-stamped.
- **Undoing it:** any word can still be removed one by one on its service's panel, so there is no confirm step.
- **When it hides:** it is never drawn over a search-words read that failed.
- **How it saves:** through the page's existing in-place door (`mapWriteForm('word-approve-all')`), with no new server action. The approving admin is on record per word.
- Lab: `/dev/categories-lab?words=fixture`.

SPEC IMPACT: None. This is an admin convenience on an existing review gate; one press per word stays available.
