## 2026-12-25 · fix(hosts): an invitation works the second time

- A person who was on an event before can accept a new invitation to it. One person has one seat per event, so that seat is opened again with what the new invitation gives, and nothing from before.
- Accepting is one write in the database: the link is unused, in date and sent to that account. The hosts' latest word wins over an earlier invitation.
- The same holds for a person given access from the guest list: their earlier seat is opened again with what the hosts give now.
- A limited helper the hosts then pick as co-host becomes one once they are coming. A pick that waits behind a coordinator's or a supplier's access says so in People with access, with what to do.
- The Hub's draft follows the Hub setting of each person.
- An invitation with no email address on it says that a new one is needed.
- Declining says "Invitation declined", and a used or withdrawn link says so, in place of "This page doesn't exist".

SPEC IMPACT: None.
