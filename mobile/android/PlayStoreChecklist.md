# Google Play Release Checklist — Vellum Android

> Not yet submitted. Complete every item in Android Studio / Google Play Console before production rollout.

- [ ] Register package `app.vellum.reader`, upload signing key via Play App Signing, and record SHA-256 fingerprint in Firebase Console (required for App Links, Google Sign-In, and Passkeys).
- [ ] Configure Google Play Billing Library v7 subscriptions (`supporter`, `patron`, monthly & annual base plans + optional offers).
- [ ] Connect Real-Time Developer Notifications (Pub/Sub) to deployed Cloud Function `/webhooks/google-play-rtdn`.
- [ ] Enable Firebase App Check with **Play Integrity API**.
- [ ] Verify in-app and web-accessible **Account Deletion URL** (mandatory Google Play User Data policy).
- [ ] Verify **UGC policy** compliance: reporting, copyright/DMCA takedown, counter-notice, parental lock, blocking, and moderation SLA.
- [ ] Complete Google Play **Data Safety** form (confirm no unencrypted token storage in local caches and zero AI processing of user works).
- [ ] Complete **IARC Content Rating** questionnaire aligned with Vellum's `intendedAudience` ratings.
- [ ] Test offline reading, WorkManager sync after airplane mode, TalkBack, font scaling, edge-to-edge display, and predictive back gestures.
- [ ] Upload store listings in **English**, **French**, and **Spanish**.
