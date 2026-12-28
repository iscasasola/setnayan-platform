## The visitor count test no longer depends on the minute it runs

- The database test for "one row per event per quarter-hour" now writes its fifty opens at one moment, so a run that crosses a full quarter gives the same result. It asks for exactly one row. Test only.

SPEC IMPACT: None
