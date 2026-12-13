# The setnayan.com domain

Shown on Admin › Maintenance, row "setnayan.com domain registration". Every year.

## What it is and why it matters

**setnayan.com** is registered at **GoDaddy**, and GoDaddy also holds its DNS (the records that point the name at
Vercel and at our email). Cloudflare is only used for file storage and does not hold the name. A domain is rented a
year (or more) at a time. We do not own `setnayan.ph`.

## What breaks if it's missed

- setnayan.com stops opening, so does every Event Hub link and every QR pass guests hold.
- Email from Setnayan stops arriving (the sending records live on the domain).
- After the grace period someone else can buy the name.

## Steps

1. Sign in at **godaddy.com** › **My Products** › **Domains** › **setnayan.com**.
2. Read the **Expires** date.
3. Make sure **Auto-renew** is **On**.
4. Check the payment method: **Account Settings › Payments › Payment methods**. Replace a card that expires before the
   renewal date.
5. To renew now, press **Renew** and choose at least one year. Keep **Domain Protection** as it is.
6. Do **not** change the nameservers or DNS records while you are there.
7. When GoDaddy's receipt arrives, open Admin › Maintenance › this row › **Mark done**.

## Commands

Check the expiry date from any Mac or Linux Terminal:

```
whois setnayan.com | grep -i "expir"
```

Check the site still answers and which build it serves:

```
curl -sL https://setnayan.com/api/health
```

## How to check it worked

1. GoDaddy › Domains › setnayan.com shows the new Expires date, with Auto-renew On.
2. The `whois` command above shows the same date.
3. setnayan.com opens normally.
4. Admin › Maintenance: this row is green.

## Where to keep the result

The GoDaddy receipt (email or PDF) in the password manager entry "GoDaddy · setnayan.com", with the new expiry date in
its notes.

## What to send Claude if you're stuck

A screenshot of the setnayan.com page in GoDaddy (Expires date and Auto-renew), and the exact words of any error.
Never send the GoDaddy password or card details.
