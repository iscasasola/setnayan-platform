## 2026-12-27 · fix(papic): guest cameras follow the whole guest list, also past 1,000 guests

- One request gives at most 1,000 rows. The guest list and the list of guest cameras are now read to their end before any camera is added, changed or switched off.
- A list that could not be read to its end changes nothing.
- Before a camera is switched off, its guest is looked up once more by name.
- Changes to many cameras go in groups of a hundred. No migration; no price or limit changed.
