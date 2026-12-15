# Vercel secrets clean-up (after 18 Dec 2026)

Shown on Admin › Maintenance, row "Vercel secrets clean-up (after 18 Dec 2026)". A one-time job.

## What it is and why it matters

During the December 2026 work some secrets were copied to places they no longer need to be. From **18 Dec 2026**
(once that work is finished) clean them up:

- **Preview variables for the branch `preview/final-check`**: copies of production secrets used for a test preview.
- **Production secrets not marked Sensitive**: a Sensitive variable can never be read back from the Vercel dashboard,
  only replaced.
- **The stray project `wt-7273`**: a project Vercel made from a work folder by mistake.

Fewer copies means fewer places a secret can leak from.

## What breaks if it's missed

Nothing stops working. The risk is a leak: every extra copy of a secret, and every secret that can be read back from
the dashboard, is one more way for it to get out. A stray project can also build and bill by itself.

## Steps

1. Vercel › **setnayan-platform-web** › **Settings › Environment Variables**.
2. Filter by **Preview**. Delete every variable whose branch is **preview/final-check** (the "⋯" menu › **Remove**).
   Leave variables for all Preview branches alone.
3. Filter by **Production**. For each secret (keys, tokens, passwords) that does not show **Sensitive**: open it, copy
   the value into the password manager first if you do not already have it, then **Remove** it and add it again with
   the same name, **Production** only, and **Sensitive** switched on. Do one at a time.
4. At the top of Admin › Maintenance press **Redeploy production**, wait for it to finish, and open setnayan.com.
5. Vercel dashboard home › open the project **wt-7273** › **Settings › Domains**. If it has **no** setnayan.com domain,
   go to **Settings › General** › bottom of the page › **Delete Project**. If it does have a setnayan.com domain, stop
   and ask Claude first.
6. Admin › Maintenance › this row › **Mark done**. It will not come back.

## Commands

Check the live site still answers after the redeploy (it shows the build it serves):

```
curl -sL https://setnayan.com/api/health
```

## How to check it worked

1. Environment Variables, filtered by Preview, shows nothing for `preview/final-check`.
2. Every Production secret shows the **Sensitive** label.
3. `wt-7273` is no longer in the project list (or you asked Claude about its domain).
4. setnayan.com opens, sign-in works, and `/api/health` answers.
5. Admin › Maintenance: this row says "Done".

## Where to keep the result

Any value you re-saved as Sensitive must be in the password manager first, because Vercel will never show it again.
Note "Vercel clean-up done <date>" in the entry "Setnayan · Vercel".

## What to send Claude if you're stuck

A screenshot of the Environment Variables list (names only; values are hidden) or of the wt-7273 Domains page, and
the step you were on. Never paste a secret's value into a chat.
