## 2026-12-27 · fix(guests): somebody who asks to join is let in first

- Before a host's action gives somebody a role, a group, a reply, a chair, a part, a camera, a tag, access or an invitation, it asks whether they are on the guest list yet. If they are still asking to join, it says "Let them in first" and changes nothing for them. When many are picked, the others are done and whoever was left out is named. A check that could not be made changes nothing either, and says so.
- The lists to pick from (people with access, a supplier's proposal, photo tags, Papic cameras) and the reminder email leave out whoever still asks. Accept, Link, Decline and Undo work as before.
- The guests' run of show asks once a minute whether a pass still belongs to somebody on the list.

SPEC IMPACT: None.
