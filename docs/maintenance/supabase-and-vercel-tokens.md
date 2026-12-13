# The Supabase access token and the Vercel API token

Shown on Admin › Maintenance, rows "Supabase personal access token (CI)" and "Vercel API token".

## What it is and why it matters

Two passwords that let our automatic jobs act for you:

- **Supabase access token** (GitHub secret `SUPABASE_ACCESS_TOKEN`): lets GitHub apply database changes, watch for
  drift, and run the monthly Apple sign-in renewal. Made at **Supabase › Account › Access Tokens**. Change it every 180
  days.
- **Vercel API token** (`VERCEL_API_TOKEN`): lives in **two** places. In Vercel's own settings it lets this Maintenance
  page save secrets and press "Redeploy production", and powers custom domains. In GitHub it lets the batched
  production deploy publish the site. Made at **Vercel › Account Settings › Tokens**. Change it every 90 days.

The rule for both: **make the new one first, swap it in, check, and only then delete the old one.**

## What breaks if it's missed

- An expired or deleted **Supabase** token: database changes stop deploying, and the Apple sign-in secret stops
  renewing (its row turns red).
- An expired or deleted **Vercel** token: the site stops deploying, this page can no longer save to Vercel or redeploy,
  and new custom domains can't be added. The live site keeps running.

## Steps

**Supabase access token**

1. **Supabase › Account (your avatar) › Access Tokens › Generate new token**. Name it "GitHub Actions <month year>".
   Copy it.
2. GitHub › setnayan-platform › **Settings › Secrets and variables › Actions › Secrets** › `SUPABASE_ACCESS_TOKEN` ›
   **Update** › paste › **Update secret**.
3. GitHub › **Actions** › **Apple sign-in secret · renew** › **Run workflow**. A green run proves the new token works.
4. Back in Supabase › Access Tokens, delete the **old** token.
5. Admin › Maintenance › "Supabase personal access token (CI)" › **Mark rotated**.

**Vercel API token**

1. **Vercel › Account Settings › Tokens › Create**. Scope it to the team that owns setnayan-platform-web. Copy it.
2. Admin › Maintenance › "Vercel API token": paste it into the box and press **Save to Vercel**. (This save still uses
   the old token; that is expected.)
3. Press **Redeploy production** at the top of the page and wait for it to finish.
4. GitHub › setnayan-platform › **Settings › Secrets and variables › Actions › Secrets** › `VERCEL_API_TOKEN` ›
   **Update** › paste the same token.
5. Only now, Vercel › Account Settings › Tokens › delete the **old** token.

## Commands

Check a Supabase token works (paste the token in place of `<token>`; it lists your projects):

```
curl -s -H "Authorization: Bearer <token>" https://api.supabase.com/v1/projects | head -c 300
```

Check a Vercel token works (it shows your Vercel user name):

```
curl -s -H "Authorization: Bearer <token>" https://api.vercel.com/v2/user | head -c 300
```

Check the live site and which build it serves:

```
curl -sL https://setnayan.com/api/health
```

## How to check it worked

1. Supabase: the Apple sign-in renew run you started is green.
2. Vercel: "Redeploy production" finished, and the next batched deploy (GitHub › Actions › deploy-prod) is green.
3. Admin › Maintenance: both rows are green, with new due dates.

## Where to keep the result

Do not keep the tokens: GitHub and Vercel hold them, and a new one can always be made. In the password manager, note
only the token **names** and the date you made them, in the entry "Setnayan · automation tokens".

## What to send Claude if you're stuck

The link to the failed GitHub run, or a screenshot of the error on this page. Name which token you were changing.
Never paste a token into a chat.
