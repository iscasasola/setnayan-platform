# Apple signing certificates and the iOS provisioning profile

Shown on Admin › Maintenance, row "Apple signing certificates + iOS provisioning profile". Every year.

## What it is and why it matters

Apple only accepts an app that is **signed** with a certificate it issued.

- **Apple Distribution certificate** + **App Store provisioning profile**: sign the iPhone app (bundle
  `com.setnayan.app`) for the App Store. The iPhone app is built in Xcode on the Mac. There is no GitHub secret for it.
- **Developer ID Application certificate**: signs the Mac app. GitHub builds it in
  `.github/workflows/build-desktop.yml`, which reads these GitHub secrets: `APPLE_CERTIFICATE` (the .p12, as base64
  text), `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, and also `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID`
  for notarising.

Each certificate lasts about a year (Developer ID longer), and a provisioning profile stops working when its
certificate does. The Wallet pass certificate is a different row ("Apple Wallet pass certificate").

## What breaks if it's missed

- No new iPhone build can be uploaded to the App Store, and no new Mac build is signed (the Mac build falls back to
  unsigned, which macOS refuses to open).
- Apps people already installed keep working.

## Steps

1. Open **Apple Developer › Certificates, Identifiers & Profiles › Certificates**. Note the expiry of **Apple
   Distribution** and **Developer ID Application**.
2. **iPhone (Apple Distribution).** On the Mac, open Xcode › **Settings › Accounts**, choose the team, press **Manage
   Certificates**, press **+** › **Apple Distribution**. Xcode creates it and keeps the private key in Keychain.
3. **Profile.** Apple Developer › **Profiles** › the App Store profile for `com.setnayan.app` › **Edit** › choose the new
   certificate › **Save** › **Download**. Double-click the downloaded file to install it (Xcode with automatic signing
   does this by itself).
4. **Mac app (Developer ID), only when it is close to expiry.** In Keychain Access, find "Developer ID Application:
   …", right-click › **Export** as a `.p12` with a strong password. Turn it into text with the first command below.
5. GitHub › setnayan-platform › **Settings › Secrets and variables › Actions › Secrets**: update
   `APPLE_CERTIFICATE` (the base64 text), `APPLE_CERTIFICATE_PASSWORD` (the .p12 password) and, if the name changed,
   `APPLE_SIGNING_IDENTITY` (the full "Developer ID Application: … (P95JPDWWB3)" name).
6. GitHub › **Actions** › **build-desktop** › **Run workflow**, and check the macOS job is green and says it signed.
7. Revoke the old certificate in Apple Developer only after the new one has signed a build.
8. Admin › Maintenance › this row › **Mark done**.

## Commands

Turn the exported .p12 into one line of text for `APPLE_CERTIFICATE` (Mac Terminal; it copies the result):

```
base64 -i ~/Downloads/DeveloperID.p12 | pbcopy
```

The exact identity name for `APPLE_SIGNING_IDENTITY`:

```
security find-identity -v -p codesigning
```

## How to check it worked

1. Apple Developer › Certificates lists the new certificates with expiry dates a year or more away.
2. Xcode › Product › **Archive** for the iPhone app succeeds, and **Distribute App** uploads to App Store Connect.
3. The build-desktop run is green and its summary does not say "ad-hoc signed".
4. Admin › Maintenance: this row is green.

## Where to keep the result

The exported `.p12` file and its password: in the password manager, entry "Apple · Developer ID certificate". Note the
new expiry dates in the entry. Delete the `.p12` from Downloads afterwards.

## What to send Claude if you're stuck

A screenshot of the Certificates list (names and expiry dates), the exact Xcode or GitHub error text, and which step
you were on. Never send the `.p12` file or its password.
