## 2027-01-03 · fix(tests): the running part's test keeps Manila's day

- The test placed its lines on the server's own day, so from midnight to 8 AM in Manila they counted as yesterday's and the test failed. It now uses Manila's day at every hour. No change to the app.

SPEC IMPACT: None.
