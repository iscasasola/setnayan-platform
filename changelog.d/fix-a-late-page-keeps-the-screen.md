## 2026-12-28 · fix(shell): a page that arrives late no longer draws the whole screen twice

- On a slow first load the page could reach the browser after the frame around it. React then began the frame again, met
  its own first child and threw the whole screen away (error #418), and drew it once more. The shell now holds the page
  one step in, as the page entrance and the supplier layout already do.

SPEC IMPACT: None.
