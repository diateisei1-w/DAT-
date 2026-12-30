# Vellum Security Specification (Payload-First Security TDD)

## 1. Data Invariants

1. **Identity & PII Isolation**: A user's email, role, subscription tier, connected devices, preferences, and private notifications live under `/users/{uid}/private/*`, `/users/{uid}/devices/*`, or `/users/{uid}/notifications/*`. Public profile documents (`/users/{uid}`) never store email addresses or private flags.
2. **Self-Assigned Privilege Prevention**: Creating or updating `/users/{uid}/private/account` cannot grant `role: 'admin'` or `'moderator'`, nor upgrade `subscriptionTier` from the client SDK. Admin authority is verified strictly by document existence in `/admins/{uid}` (or the bootstrapped verified runtime owner email).
3. **Story Ownership & Visibility Gate**: Every story mutation requires `request.auth.uid == existing().authorId` (and `incoming().authorId == existing().authorId`). Unpublished/private stories are readable only by their author or an admin.
4. **Master Gate for Chapters, Votes & Comments**: Chapters, votes, and comments verify parent story existence/visibility via `get()`. Draft chapters are unreadable by non-authors. A user may cast at most one vote per chapter (`/votes/{uid}` keyed by caller UID).
5. **Bounded Growth & Resource Exhaustion Guards**: All document IDs match `^[a-zA-Z0-9_-]+$` (`<= 128` chars). Every string field enforces `.size() <= MAX`. Arrays (`tags`, `searchTokens`) enforce strict size caps (`<= 10`, `<= 20`) and first-element type validation.
6. **Temporal Integrity**: `createdAt` must equal `request.time` on create and remain immutable on update. `updatedAt` must equal `request.time` on create and update.
7. **Participant-Gated Messaging**: Conversations enforce a `/members/{uid}` subcollection gate so only the two participants can read or append messages.
8. **Terminal Moderation Reports**: Once a report reaches `resolved` or `dismissed`, non-admins cannot reopen or alter it.

## 2. The "Dirty Dozen" Attack Payloads

| # | Target Path | Attack Vector | Malicious Payload Snippet | Expected Result |
|---|---|---|---|---|
| 1 | `/users/victimUid` | Identity Spoofing (write another user's profile) | `{ uid: "victimUid", displayName: "Hacked" }` by `attackerUid` | `PERMISSION_DENIED` |
| 2 | `/users/alice/private/account` | Privilege Escalation on create | `{ uid: "alice", role: "admin", subscriptionTier: "patron" }` | `PERMISSION_DENIED` |
| 3 | `/users/alice/private/account` | PII Blanket Read by non-owner | `GET /users/alice/private/account` by `bob` | `PERMISSION_DENIED` |
| 4 | `/users/alice` | Shadow Field Injection | `{ ..., isVerifiedAuthor: true, ghostField: "x" }` | `PERMISSION_DENIED` |
| 5 | `/stories/story1` | Author Spoofing | `{ ..., authorId: "otherUid" }` by `alice` | `PERMISSION_DENIED` |
| 6 | `/stories/story1` | ID Poisoning (>128 chars / bad chars) | `storyId = "../admin$poison..."` | `PERMISSION_DENIED` |
| 7 | `/stories/story1` | Array Resource Poisoning | `{ ..., tags: [1, 2, 3, ... (50 items)] }` | `PERMISSION_DENIED` |
| 8 | `/stories/story1/chapters/ch1` | Orphaned Chapter Write | `storyId = "nonExistentStory"` | `PERMISSION_DENIED` |
| 9 | `/stories/privateStory/chapters/ch1` | Unauthorized Draft Read | `GET` by non-author on private story chapter | `PERMISSION_DENIED` |
| 10 | `/stories/story1/chapters/ch1/votes/bob` | Vote Spoofing | `alice` writing `/votes/bob` | `PERMISSION_DENIED` |
| 11 | `/conversations/conv1/messages/m1` | Eavesdropping / Non-Member Injection | `eve` reading or writing message in `alice`/`bob` thread | `PERMISSION_DENIED` |
| 12 | `/reports/rep1` | Unverified Admin Tampering / Spoofed Status | `alice` updating report `status: "resolved"` | `PERMISSION_DENIED` |

## 3. Production Security Extensions (Outside Workspace Sandbox)

These controls are architectural/console-activated and NOT claimed as active inside the sandboxed preview:
- **Firebase App Check** (reCAPTCHA Enterprise provider; requires site key & enforcement toggle in Firebase Console).
- **Firebase Storage Rules** (`storage.rules` included in repo; deploy via Firebase CLI/Console when using binary cover/avatar uploads).
- **Cloud Functions** (`functions/` scaffolded; requires Blaze plan for server-side counter aggregation, webhook verification, and scheduled exports).
- **WebAuthn / Passkeys** (requires production HTTPS custom domain matching RP ID).
- **Live Billing Webhooks** (requires Stripe/payment provider secret keys server-side).
