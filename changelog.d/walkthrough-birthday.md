## 2027-01-02 · fix(event-hub): a birthday's title is no longer spoken to as a person

Walked a child's birthday ("Mika Santos turns 7") as a guest, from the invitation to the day after, with a photo and a snippet. Setnayan writes names like that itself, and the guest's pages treated the whole title as a name.

- New `lib/person-in-event-name.ts` reads the person out of a title ("Lola Rosa turns 80", "Ate Joy at 30", "Mia's 7th Birthday") and never guesses: any other name is left as it is.
- **Camera:** "Tell Mika Santos the story?", and the same on its terms, its share switch, the phone-photos page and the decorator.
- **Cover, loading screen and poster:** a title reads "join us to celebrate" instead of "invites you to celebrate".
- **Invite message and favorites:** "Mika Santos' birthday", not "Mika Santos turns 7's birthday".
- **E-Gifts and the hosts' note:** named and signed by the person.
- **The camera's story box:** the 0/280 counter no longer sits on the hint, the invite's close button can be seen, the hint fits the event (no first dance at a child's party, no laughter at a wake), and at 320 px the tag button no longer covers PHOTO.

SPEC IMPACT: None. Couples' names and the words on weddings are unchanged.
