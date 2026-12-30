## 2026-12-30 · fix(chat): opening the quote from a chat no longer crashes the page on a computer

On a computer a chat can be drawn twice at once (floating over a page that shows it too). Both copies asked for the same live connection and the second one crashed the page ("Couldn't open your shop console", for suppliers and couples). Each copy now has its own message channel, and all copies share the one "who is here" channel, which closes when the last one leaves.

SPEC IMPACT: None
