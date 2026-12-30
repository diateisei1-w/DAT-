# Vellum — Native Mobile Architecture (iOS & Android)

This document defines the technical architecture for Vellum's native **iOS** and **Android** applications, sharing data schemas, security rules, payment contracts, and Liquid Glass design tokens with the web application.

> **Status**: Architecture and template configurations only. Native Xcode and Gradle projects are **not yet compiled, signed, or submitted** to the Apple App Store or Google Play.

## 1. Platform Strategy & Trade-off Evaluation

| Option | Pros | Cons | Recommendation |
| :--- | :--- | :--- | :--- |
| **Native SwiftUI (iOS) + Jetpack Compose (Android)** | True Apple Liquid Glass (`glassEffect`/materials) and Material You feel, best typography/pagination latency, direct StoreKit 2 & Play Billing Library integration, native offline SQLite/SwiftData/Room, zero WebView overhead. | Highest maintenance cost (two UI codebases), slower initial parity. | **Best long-term target** for flagship reader performance. |
| **Capacitor wrapping the Vite Web App + Native Plugins** | Reuses 90% of existing React 19 / TypeScript / Tailwind UI, `i18n` (`en`/`fr`/`es`), and offline sync engine; fast path to App Store / Play Store with native StoreKit, Play Billing, Biometrics, Push (APNs/FCM), and SQLite plugins. | WebView memory footprint on very large chapters; scroll physics slightly less native than SwiftUI/Compose; requires careful Apple Guideline 4.2 polish. | **Recommended Phase 1 mobile delivery** to reach users quickly without losing feature parity. |
| **React Native / Expo** | Shared TypeScript business logic & services, native rendering primitives. | Requires rewriting the entire Tailwind/Liquid Glass UI layer and rich-text editor; separate rendering stack from Web. | Not recommended since the web codebase is already mature React + Tailwind v4. |

## 2. Shared Contracts & Assets (`/mobile/shared/`)

All client platforms share:
- **`/mobile/shared/designTokens.json`**: Canonical light, dark, and sepia surface colors, Liquid Glass translucency/blur specs, typographic scale, spacing, radii, and motion curves synced with `src/index.css`.
- **`/mobile/shared/apiContracts.ts`**: Shared TypeScript interfaces mirroring Firestore collections and Cloud Functions webhook payloads (`PlatformConfig`, `UserEntitlement`, `BillingTransaction`, `PayoutRequest`, `CopyrightReport`, `LiteraryEvent`, `EventEntry`, `SafetyPreferences`).
- **Firestore Schema & Rules**: Identical database (`ai-studio-vellum-4d1d7409-b63c-49bf-84e7-eb1f854a8ac5`) and `/firestore.rules` enforce authorization server-side across Web, iOS, and Android.
- **Internationalization**: Shared `en`, `fr`, `es` message catalogs (UI language strictly separated from story language; authors' original text is never auto-translated).

## 3. Native Capability Mapping

| Capability | Web (Implemented) | iOS Target | Android Target |
| :--- | :--- | :--- | :--- |
| **Authentication** | Firebase Auth (Email, Google, Apple/Microsoft config-ready) | Firebase Auth + Sign in with Apple (mandatory for iOS social login) + Passkeys (`ASAuthorizationPlatformPublicKeyCredentialProvider`) | Firebase Auth + Credential Manager (Google + Passkeys) + Sign in with Apple web flow |
| **Offline Storage** | IndexedDB (`vellum_offline_v1`) + SW app shell | SwiftData / SQLite + `NSFileProtectionComplete` (excluding auth tokens, kept in Keychain) | Room / SQLite + EncryptedSharedPreferences / Keystore for session |
| **Background Sync** | Client sync queue + idempotency keys + exponential backoff + conflict snapshots | `BGAppRefreshTask` / `BGProcessingTask` respecting battery & Low Data Mode | `WorkManager` with `NetworkType.CONNECTED` constraint |
| **Subscriptions & Billing** | Stripe contract in `functions/index.ts` (awaiting live secrets) | StoreKit 2 → App Store Server API v2 webhook → Cloud Function updates `/users/{uid}/private/entitlement` | Google Play Billing Library v7 → Real-Time Developer Notifications (Pub/Sub) → Cloud Function |
| **Push Notifications** | In-app notifications collection | APNs via Firebase Cloud Messaging (FCM) | FCM |
| **Deep Links** | Hash/path routes (`/#/story/:id`) | Universal Links (`apple-app-site-association`) | Android App Links (`assetlinks.json`) |
| **App Check** | Ready for reCAPTCHA Enterprise | App Attest / DeviceCheck | Play Integrity API |
| **Zero AI Guarantee** | Enforced (no AI SDK calls or UI) | Enforced | Enforced |

## 4. Store Compliance Principles

- **No bypass of store billing**: Digital subscriptions unlocked inside iOS/Android apps must use StoreKit 2 / Google Play Billing unless an eligible regional external-purchase entitlement applies (verified server-side in `PlatformConfig.regionalExternalCheckout`).
- **Age Ratings & Content Safety**: Consistent 12+/16+/17+ declarations matching Vellum's `intendedAudience`, `contentWarnings`, and user-controlled safety filters with parental lock.
- **Account Deletion**: Must provide accessible in-app account deletion workflow before store submission (Apple App Store Guideline 5.1.1(v) and Google Play Data Safety).
- **UGC Moderation**: Story/comment reporting, copyright takedown/counter-notice, blocking, and moderator queue are already implemented and backed by Firestore rules.

## 5. Recommended Rollout Sequence

1. **Pre-requisite**: Enable Firebase Blaze plan, deploy Cloud Functions webhooks, configure App Check and custom domain (`vellum.app` or production domain).
2. **Phase 1 (Capacitor wrapper or Expo-free native shell)**: Generate `/ios` and `/android` workspaces in a local macOS/Linux CI runner (Xcode 16+ / Android Studio Ladybug+).
3. **Integrate StoreKit 2 & Play Billing**: Verify signed transactions exclusively on the backend (`/functions/index.ts` webhook handlers) — clients never write to `/users/{uid}/private/entitlement`.
4. **Device QA**: Test offline reading/writing, airplane-mode sync recovery, conflict preservation, VoiceOver / TalkBack, Dynamic Type / Font Scale, and reduced motion (`liquidGlassLite`).
5. **TestFlight & Play Internal Testing**: Collect crash-free rate and battery telemetry before public rollout.
