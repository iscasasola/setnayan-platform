## 2026-12-02 · feat(my-home): the bar is Home · People · Memories · Discover; People and Memories lose the old head and ▾

My Home, simpler — part B (owner "yes to all 10", DECISION_LOG 2026-12-02 "MY HOME SIMPLER: YES TO ALL 10" and "MY HOME SIMPLER DRAWING APPROVED"; drawing `prototypes/my_home_simpler_2026-12-02/` frames 7 and 9).

- **The phone bar** on My Home and its pages is Home · People · Memories · Discover (`lib/account-bar.ts`, `account-bottom-nav.tsx`). The three tabs share `/dashboard`, so `?seg=` decides which one is lit. People carries the "asking you" count only while above 0; an unread count draws no mark. Retires the 11 Nov two-tab Home · Discover and the 23 Nov "no bottom bar because this is a unipage".
- **The ☰ and the desktop rail** list People · Memories · Discover under Home. Events and Shop left (Home is the list; the shop is a row in it).
- **People and Memories** are their own pages: no v3 profile head, no "People ▾" / "Memories ▾" section picker. Each opens with your name · title · count · sliders · ⚙ (`AccountListTop`). Invite moved into People's ⚙ with New group and Loved ones.
- The account-bar tour walks the four tabs; the bar's tour anchor reads `?seg=` (`tab-people`, `tab-memories`).

SPEC IMPACT: None. The drawing and both DECISION_LOG rows (2026-12-02) already record it.
