## 2026-12-27 · fix(papic): a guest whose limit is used up is told so

- When the host's limit for a guest is already used, the waiting camera says "That's all N photos!" instead of "The host hasn't opened your camera yet". It keeps asking, so a higher limit still starts it.
- No migration.
