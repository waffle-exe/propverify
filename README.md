# PropVerify — Vercel-ready website + Firebase enquiry inbox

## Included
- Existing landing page, premium full-screen animated mobile navigation, synthetic comparison demo and downloadable sample report.
- Public enquiry form writes a new lead to Firebase Realtime Database using your supplied web-app configuration. No visitor login or email-app handoff is required.
- Private owner inbox at `/admin.html`: email/password authentication, search, status filters, status changes, CSV export, refresh and sign-out.
- Privacy notice, database rules templates, and Vercel configuration.

## 1. Configure Firebase first (required)
Open Firebase Console: https://console.firebase.google.com/project/sitee-f6a0c/overview

1. Select **Authentication → Sign-in method → Email/Password** and enable it if it is not already enabled. In Authentication → Users, create an owner account with your own email and a strong, unique password (or use an existing appropriate account). Copy its **User UID**. Do not put your password or service-account credentials in any website file.
2. In the Realtime Database → Rules tab, back up the CURRENT rules before making changes. The supplied project appears to be shared with Sitee or other applications. **Do not replace existing database rules wholesale.** Use `setup/firebase-rules-merge.json`: replace EVERY occurrence of `REPLACE_WITH_YOUR_FIREBASE_AUTH_UID` with your actual owner UID and merge the `propverifyLeads` branch into the existing top-level `rules` object. Keep every unrelated rule intact. If the database is a fresh, dedicated database only, you may instead use `setup/firebase-rules-new-database.json` after replacing the placeholder and adjusting `firebase-config.js` if the database URL changes.
3. IMPORTANT: Firebase rules cascade. If any ancestor of `propverifyLeads` (especially the database root) grants public or broad authenticated read/write access, the child rules cannot revoke that access. Fix those broader permissions safely before deploying, or create a separate, locked-down Firebase project/database for PropVerify. Do not blindly change shared root rules and break other applications. Do not enable test mode or publish `.read: true` / `.write: true` at the root.
4. Publish the merged rules and test them with the Firebase Rules Playground. Verify a public **GET** of `/propverifyLeads` is denied, a valid new lead can be created, public edits/deletions are denied, and only your exact owner UID can read the lead list and update status. The rules validate required fields, lengths, accepted interest values, consent, source, initial status and timestamp; extra fields are rejected.
5. If App Check enforcement is already enabled for your Realtime Database, this unauthenticated REST form will be rejected until you implement a compatible App Check token flow. Do not disable existing security protection merely to make the form work. If your Firebase web API key has HTTP-referrer restrictions, permit the actual deployment domain for the Auth REST sign-in flow or configure an appropriate project-specific web key.

The rules template is append-only for anonymous visitors, with private owner reads and owner-only status updates. Public form submissions are necessarily possible: client-side honeypot/cooldown and input validation are basic spam deterrents, not robust anti-bot security. For a larger public launch, add Firebase App Check and/or a Vercel server-side endpoint using server-only credentials with persistent rate limiting and CAPTCHA; close direct public writes once that endpoint is deployed. No private credentials were provided or embedded. Review Firebase costs/quotas and monitor for abuse.

## 2. Deploy to Vercel
Extract the ZIP. Keep `index.html`, `firebase-config.js`, `enquiries.js`, `admin.html`, `admin.js`, `privacy.html`, `vercel.json`, `robots.txt` together at the project root. `setup/` is local configuration guidance and is not needed by the site.

**Terminal:**
```
cd /path/to/extracted/folder
npx vercel --prod
```
Choose a new project (or link your existing PropVerify project), select the static/Other framework, no build command, and use the project root as the output directory. Or upload the extracted files to GitHub and import the repository in Vercel. `.vercelignore` excludes setup and this README from CLI deployments; do not publish your edited rules or any secrets to a public repository. No npm install/build is needed.

After deployment, the public site is `https://YOUR-PROJECT.vercel.app/`. The private inbox is `https://YOUR-PROJECT.vercel.app/admin.html`. Sign in using the owner account you configured. You can also see submitted records in Firebase Console → Realtime Database → Data → `propverifyLeads`.

## 3. Verify after deployment
- Open the public site, use a pricing CTA, fill the form with your own test business details, check consent, and submit. A success message with a Firebase record reference is displayed only after Firebase confirms the write.
- In Firebase Console, verify the record under `propverifyLeads/<generated-key>`. Check all fields. Sign into `/admin.html`, refresh, verify the record, change its status, and test CSV export. Remove your test record in the console afterward.
- Sign out and verify that the inbox does not load private data. Use the Rules Playground to confirm anonymous read/edit denial. Test an invalid input and a network error; the public form retains entries on failure. Check mobile menu and sample demo.

No live database access, real credentials sign-in, or test writes were performed by the developer of this ZIP; the browser flows were tested using mocked Firebase responses. The actual database rules, authentication settings, existing data and deployment have not been changed or verified. A Firebase web app configuration alone cannot authorize private reads or configure rules automatically.

## What the product does and doesn't do
The public review demo uses editable synthetic reference records. It performs deterministic comparisons, not production OCR, real QR decoding, or live DLD permit verification. The real lead inbox is separate. The form saves enquiries; it does not automatically email the founder or send notifications. Check the private inbox or Firebase Console. Optional email alerts need a separate server-side notification integration. Review the included privacy notice and actual retention, cross-border data handling, tax/legal arrangements and brand availability before launch. Do not claim DLD affiliation or official approval.
