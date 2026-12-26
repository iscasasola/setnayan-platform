### fix(server): steps that are handed checked values are server-only modules

- The chat notice, the claim link's two steps, the referral step at sign-up and a booking lookup are run by server code that has already read who is signed in. They now live in server-only modules instead of action modules.
- A shop view no longer takes its event from the call: the server that drew the page says which event was looking.
- A song's saved sound and cover are kept only when they are the look-up's own media addresses.
- What people see, the notices' words and the fee rules are unchanged. Test: `lib/a-server-step-is-not-an-action.test.ts`.

SPEC IMPACT: None.
