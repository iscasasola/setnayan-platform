## 2026-12-02 · fix(meta-ads): Advantage+ age controls stay inside Meta's limits

After #8645 made Meta's real reason visible, all five queued ads were refused with: *"With ad sets that use Advantage+ audience, the maximum age audience control can't be set to lower than 65 — You can add a lower maximum age as a suggestion instead"* (code 100, subcode 1870189). The presets carried 21–55.

`targetingSpec` now sends the age CONTROLS Meta accepts with Advantage+ audience (max 65; min capped at 25) and passes the preset's own range as `age_range`, Meta's suggestion. The owner's range is kept as intent, not dropped.

Tests: `auto-picks-follow-the-rules.test.ts` asserts age_max 65, the `age_range` suggestion, and the min cap (32/32 in the meta-ads suites).

SPEC IMPACT: None.
