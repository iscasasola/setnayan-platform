### Event Hub · the host's bottom bar is never shorter than their guest's

- A host signed in on their own Event Hub now gets every tab an invited guest gets at the same stage, with Manage in
  place of Me. Before, a guest saw Memories (and, before the day, a sixth tab) as soon as Papic opened, while the host
  saw Memories only after the first photo, and never before the day.
- Where the host's page draws no Memories section of its own (before the day, or a day with no live wall), their
  Memories tab opens their own Memories page (`/dashboard/<event>/memories`) instead of a mark that goes nowhere.
- Lab: `/dev/home-lab?view=stagebar&stage=<stage>&as=host`.

SPEC IMPACT: Owner ruling 15 Dec 2026 ("fix it", on the host's Event Hub showing fewer tabs than the guest's): the
couple's bar is never shorter than an invited guest's. Supersedes the 10 Nov ruling-6 line "the couple is not changed".
