## 2026-12-30 · fix(telemetry): a button that answers with a note is no longer logged as dead

The fault watcher logged "nothing happened" when a button answered only with the app's toast ("Done is off — …"). It now watches the toast row too. A button that really does nothing is still logged.

SPEC IMPACT: None
