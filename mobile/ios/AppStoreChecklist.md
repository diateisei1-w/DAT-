# Apple App Store Release Checklist — Vellum iOS

> Not yet submitted. Complete every item in a verified macOS/Xcode environment before App Review.

- [ ] Register Bundle ID, App Store Connect record, and StoreKit 2 Auto-Renewable Subscription Group (`supporter`, `patron`, monthly & annual).
- [ ] Configure App Store Server Notifications v2 URL pointing to deployed Cloud Function `/webhooks/apple-server-v2`.
- [ ] Enable **Sign in with Apple** (mandatory because Google/other social sign-in is offered).
- [ ] Verify in-app **Account Deletion** flow deletes/anonymizes user data and provides clear subscription cancellation link (Guideline 5.1.1(v)).
- [ ] Verify **UGC safety compliance** (Guideline 1.2): terms acceptance, story/comment reporting, copyright takedown/counter-notice, blocking, and 24-hour moderation SLA.
- [ ] Host `/.well-known/apple-app-site-association` for Universal Links and Passkeys.
- [ ] Complete App Privacy nutrition labels (confirm zero AI training / zero third-party ad tracking unless consented via ATT).
- [ ] Set accurate Age Rating questionnaire matching Vellum's `intendedAudience` controls (`17+` if mature literary content is accessible after age gating).
- [ ] Test offline reading, airplane-mode draft saving, conflict preservation, VoiceOver, Dynamic Type, and Reduce Motion / Reduce Transparency on physical iPhone & iPad.
- [ ] Upload screenshots in **English**, **French**, and **Spanish** localizations.
