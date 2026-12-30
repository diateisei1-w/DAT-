# Vellum — Production Readiness & Launch Checklist

This document provides an honest assessment of Vellum's current engineering state, external dependencies, legal reviews, and remaining work required before a public production launch.

> **Policy**: No simulated payments, fake native authentication, fake compliance badges, or hidden AI features exist in this codebase.

## 1. Status Matrix

### A. Implemented and Tested (Web Core & Logic)
- Internationalized interface in **French (`fr`)**, **English (`en`)**, and **Spanish (`es`)**, strictly separate from story languages.
- Liquid Glass design system with Lite/Reduced-Motion accessibility mode and Light/Dark/Sepia reading themes.
- Reading, writing studio, drag-and-drop chapter reordering, library/shelves, reading challenges, clubs, messaging, notifications, author comment moderation, and private writer goals.
- Freemium data model (`PlatformConfig`, Free / Supporter / Patron tiers, read-only entitlement, transactions, author payout requests) with zero fake charges.
- Offline IndexedDB storage (`vellum_offline_v1`), storage quota meter, offline draft fallback (zero silent loss), sync engine (idempotency keys, exponential backoff, conflict detection preserving both versions).
- Installable Web PWA (`manifest.webmanifest`, `sw.js` skipping auth/Firebase/API, exact-size PNG + maskable + apple-touch icons, `OfflineIndicator`, `PWAInstallButton`).
- Copyright & creator protection (infringement reports, counter-notices, attribution appeals, co-authors, Markdown export respecting `downloadAllowed`).
- Content safety preferences (age ratings, hidden content warnings, parental lock PIN) enforced in discovery.
- Literary events, competitions, challenges, and awards with story submission workflow.
- Admin operations console (moderation, copyright notices, literary events, platform config / pricing, payout requests) with in-app confirmation modals.
- Zero AI features anywhere in the application or backend contracts.

### B. Awaiting External Configuration
| Item | Required Action |
| :--- | :--- |
| **Firebase Blaze Plan & Cloud Functions Deployment** | Deploy `/functions/index.ts` webhook endpoints and scheduled maintenance jobs. |
| **Stripe Live Keys & Webhook Secret** | Configure `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and live Price IDs via Secret Manager. |
| **Apple App Store Server API v2** | Configure `APPLE_ISSUER_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`, bundle ID, and server notification URL. |
| **Google Play Billing & RTDN** | Configure service account JSON, Pub/Sub topic, and package name. |
| **OAuth Providers** | Enable/verify Apple, Microsoft, and Passkey providers in Firebase Authentication console and set authorized production domains. |
| **Firebase App Check** | Register reCAPTCHA Enterprise (Web), App Attest (iOS), and Play Integrity (Android) and enable enforcement on Firestore/Storage. |
| **Firebase Storage** | Attach bucket and deploy storage rules for avatar/cover uploads and size/MIME validation. |
| **Production Domain & Deep Links** | Host `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`. |
| **Automated Backups & Monitoring** | Enable scheduled Firestore exports, budget alerts, and Cloud Monitoring uptime checks. |

### C. Awaiting Legal or Provider Approval
- Counsel-reviewed **Terms of Service**, **Privacy Policy** (GDPR / CCPA / CPRA / UK GDPR), **Content Guidelines**, **DMCA / EU DSA Copyright Policy**, and **Age Verification Policy** tailored to operating jurisdictions. (Current hub displays an explicit template disclaimer.)
- Tax & payout compliance (VAT/GST handling, KYC/AML onboarding via Stripe Connect or equivalent before enabling author payouts).
- Apple App Store & Google Play Developer accounts, privacy nutrition labels, Data Safety declarations, and Store Review approval (including UGC moderation and account deletion verification).
- Formal trademark search and brand registration for the Vellum name/logo in target markets.

### D. Remaining Production Work
1. Compile, sign, and test native iOS (`Xcode`) and Android (`Android Studio`) shells based on `/docs/MOBILE_ARCHITECTURE.md` and `/mobile/*` templates.
2. Execute full end-to-end tests against Firebase Emulator Suite (Auth, Firestore rules, Functions webhook verification, multi-device conflict resolution).
3. Perform third-party security penetration testing and OWASP ASVS review (especially rules, webhook signature verification, and payout state machine).
4. Load test Firestore query patterns, composite indexes, and offline sync bursts; optimize CDN caching for cover images.
5. Complete WCAG 2.2 AA manual audit with NVDA, VoiceOver, and TalkBack across all three languages (`en`, `fr`, `es`).
6. Establish 24/7 trust-and-safety escalation runbook for urgent illegal-content takedowns and CSAM reporting obligations (e.g., NCMEC / local authorities).
