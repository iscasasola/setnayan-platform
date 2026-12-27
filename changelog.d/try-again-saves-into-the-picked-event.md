## 2026-12-27 · fix(find): "Try again" saves into the event that was picked

With several events, a save that failed was tried again on the first event, not on the one that was picked. It now goes to the picked one. The reason a save failed is on the screen: under the button, or on a toast where the button is an icon, and never in the database's own words.

SPEC IMPACT: None
