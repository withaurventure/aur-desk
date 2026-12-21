# AUR Desk

Personal app for client onboarding, quotations, invoices and payments across
AUR Ventures, AUR Studio and AUR Printing Studio. Installs on Android from Chrome.
No app store, no build tools.

## What works so far
- Step 1: app shell, offline support, home-screen install, company switcher that recolours the app
- Step 2: PIN + fingerprint lock, client onboarding with checklists, Settings (company details,
  payment details you add yourself, rate card editor and import), backup and restore
- Step 3: quotations built from the rate card (validity, 50% / 60% / full payment, ad-spend and GST
  switches, editable terms), branded PDFs shared to WhatsApp or email, approve a quotation to turn it
  into an editable invoice
- Step 4: Money tab to record money in and out by hand (who, which account, method, reference,
  what for), payments linked to invoices update them to Part paid / Paid, receipts as PDFs,
  UPI QR on invoices once a UPI ID is added, real Received / Still due figures on Home
- Swipe a document or a money entry right to send (PDF, receipt or summary), left to edit or delete
  (always asks first; gestures in `js/swipe.js`); Back always returns
  to where you came from
- Calculator: price check from the rate card (with your hourly floor), profit plan against this
  month's Money entries, printing size calculator; price check and printing turn into a quotation in one tap
- Money tab shows all three companies together: total in / out / net for the month, one line per
  company, and a detail view per company (money in by source, expenses by type, all entries)
- Group structure: AUR Ventures is the parent (shared costs, funding, projects, group GSTIN) and is
  not a profit centre; AUR Studio and AUR Printing Studio are the brands. Home shows the group's net
  profit or loss with a drop-down line per company. Rules live in `js/finance.js`
- Premium launch (navy + gold, short animation on fresh opens), compact lock screen with three
  password types (numbers 4–8, letters 6–8, letters + numbers 6–8, case-sensitive) plus
  fingerprint, and a Settings → Privacy & Security page (lock, fingerprint, auto-lock timing,
  backup password). All privacy and security code lives in `js/security/`
- Cloud sync (version 1.0.6 and later): every change is saved to Firebase (Firestore, Mumbai) and
  only withaurventure@gmail.com can read it. The Google sign-in Web client ID is built into
  `js/firebase-config.js`, so nothing has to be pasted in Settings
- Version 1.0.8: the Google Drive backup section is gone. Settings → Privacy & Security has
  "Download a copy of all my data" (one file, encrypted with the backup password) and "Restore from a copy"

Clients, prices and payment details are stored on the phone (IndexedDB) and in your own Firebase
project. They are never part of this repository. The rate card is imported from a private file that is not kept here.

## Put it online (GitHub Pages, free)
1. On github.com (account withaurventure), create a new repository named `aur-desk`. Public is fine:
   no prices or client data are in the code. They stay on your phone only.
2. Open the repository, choose **Add file → Upload files**, drag in everything from this folder
   (keep the folders `css`, `js`, `icons`, `logos`), then **Commit changes**.
3. Go to **Settings → Pages**. Under "Build and deployment", pick **Deploy from a branch**,
   branch `main`, folder `/ (root)`, then **Save**.
4. After a minute or two the app is live at `https://withaurventure.github.io/aur-desk/`.

## Install on your phone
1. Open that link in **Chrome** on your Android phone.
2. Tap the **⋮ menu → Add to Home screen → Install**.
3. AUR Desk now opens from its own icon, full screen, and works offline.

## Updating later
Upload the changed files to the same repository, and change `VERSION` in `sw.js`
(for example `aur-desk-v2`). The next time you open the app with internet, it updates itself.

## Files
- `index.html`: the page
- `css/app.css`: all styling
- `js/companies.js`: the three companies, colours, number prefixes, starting contact details, onboarding checklists
- `js/app.js`: launch, navigation and the Home screen
- `js/security/`: Privacy & Security folder: `lock.js` (app lock, password types, fingerprint) and `privacy.js` (the Privacy & Security page). Future privacy and security features go here.
- `js/db.js`: on-phone storage
- `js/clients.js`: client list, onboarding form and client page
- `js/settings.js`: cloud card, company details, rate cards, restoring a copy
- `js/ui.js`: shared helpers and icons
- `js/docs.js`: quotation and invoice numbers, totals and terms
- `js/quote.js`: Documents tab, quotation/invoice editor and document page
- `js/pdf.js`: PDF layout (quotations, invoices, receipts, UPI QR) and sharing
- `js/money.js`: Money tab and the money in / out form
- `js/calc.js`: Calculator (price check, profit, printing size)
- `js/finance.js`: group profit rules (brands, shared costs, funding, internal transfers)
- `js/backup.js`: the encrypted "copy of all my data" file and restoring from it
- `vendor/qrcode.js`: QR code generator (MIT licence, see `vendor/qrcode-LICENSE.txt`)
- `vendor/jspdf.umd.min.js`: PDF engine (jsPDF, MIT licence, see `vendor/jspdf-LICENSE.txt`)
- `fonts/`: Montserrat for PDFs, includes the ₹ sign (SIL Open Font Licence, see `fonts/OFL.txt`)
- `sw.js`: offline support
- `manifest.webmanifest`, `icons/`: install name and app icon

## Step 9
- Settings: Companies (AUR Ventures with its two brands) and one Rate cards folder for both brands.
- Brand page: details, rate card, onboarding steps, and "Work in this brand".
- Rate cards: category → type → service, each with price and what it includes. New units: Per 1,000, and per book/page/card/etc.
- Calculator, quotation picker and client services all read the same rate cards; chosen services turn green with a bottom bar.
- Client page: onboarding tracker (progress ring, next step, dated timeline) and a Services picker that builds the first quotation.

## Android app (step 10)
The same code runs as an installed Android app through Capacitor. `js/native.js` switches to Android features when running inside the app (share sheet, saving files, fingerprint, Google sign-in for Drive, back button, updates).
- Every push to `main` builds a signed APK with GitHub Actions (`.github/workflows/android.yml`) and publishes it as a release. The app's **Check for updates** button looks at the latest release.
- Needs two repository secrets: `AUR_KEYSTORE_B64` and `AUR_KEYSTORE_PASSWORD`. The signing key is never in this repo. Keep a safe copy: losing it means phones can't take updates.
- Package name: `com.aurventures.desk`.
- The web version on GitHub Pages keeps working as before.
