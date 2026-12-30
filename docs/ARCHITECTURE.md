# Vellum Technical Documentation

## Implemented in This Workspace
- **Frontend:** React 19, strict TypeScript, Vite, Tailwind CSS v4 (`@custom-variant dark`), Motion (`motion/react` with `reducedMotion="user"`), Lucide icons, Zod validation.
- **Design System:** Liquid Glass editorial minimalism with 3 density presets (`Compact`, `Balanced`, `Spacious`), light/dark/system themes, and 5 independent customization systems (`App`, `Library`, `Reader`, `Profile`, `Navigation`) persisted in `localStorage` and debounced to `/users/{uid}/private/preferences`.
- **Backend (Firebase):** Google Authentication (`signInWithPopup`), Cloud Firestore (explicit `firestoreDatabaseId`), hardened `firestore.rules` audited via `@firebase/eslint-plugin-security-rules`, composite index definitions in `firestore.indexes.json`, and structured error handling (`OperationType` + `handleFirestoreError`).
- **Core Modules:** Discovery & tokenized search, Story Detail & TOC, Immersive Reader with inline paragraph comments & voting, Author Studio with debounced auto-save drafts/publishing, Personal Library shelves & reading lists, Public/Private split Profiles, Participant-gated 1:1 Messaging, Live Notifications, Settings & connected device log + JSON export, Content Reporting & Role-gated Moderation Console.
- **No AI User-Facing Features:** Strictly omitted per project requirements.

## Production Extensions (Require External Console / Credentials)
1. **Firebase App Check:** Set `recaptchaSiteKey` in your Firebase project, initialize `initializeAppCheck` in `src/config/firebase.ts`, and toggle enforcement in Firebase Console.
2. **Firebase Storage Rules:** Deploy `/storage.rules` via `firebase deploy --only storage` to protect uploaded avatars, banners, and cover artwork.
3. **Cloud Functions:** Upgrade to Blaze plan and deploy `/functions/index.ts` for server-authoritative counter aggregation, anti-spam rate limiting, email digests, and scheduled backups.
4. **Native Passkeys / WebAuthn:** Requires a production HTTPS custom domain configured as the relying-party ID alongside a WebAuthn backend challenge store.
5. **Subscriptions & Payments:** Integrate Stripe/Paddle Checkout with HMAC-verified webhooks updating `/users/{uid}/private/account.subscriptionTier`.
6. **Firestore Emulator Rules Tests:** Run `firebase emulators:exec "npm test"` in CI to execute live Dirty Dozen rules tests against `firestore.rules`.

## Commands
- `npm run dev` — Run Vite development server (port 3000).
- `npm run build` — Production build.
- `npm run lint` — Strict TypeScript check (`tsc --noEmit`).
- `npm run lint:rules` — Static security analysis on `firestore.rules`.
- `npm test` — Run Vitest unit suite.
