# Phase 1: Architecture Decision Record

**Date:** 2026-10-02 · **Status:** accepted · **Inputs:** [00-baseline-audit.md](00-baseline-audit.md), the Phase 0 Electron spike ([../donor-app/phase-0-decision.md](../donor-app/phase-0-decision.md))

## 1. Cross-platform stack

| Candidate | Verdict | Evidence |
|---|---|---|
| React Native + RN-Windows + RN-macOS | ❌ Rejected | `react-native-macos` latest is 0.83 (npm), but our Expo SDK 57 needs RN 0.86. Expo secure-store, notifications and location list no macOS/Windows support. Building also needs Xcode / Visual Studio, which this machine lacks. |
| Expo (dev builds) for iOS + Android | ✅ **Chosen for mobile** | The existing `mobile/` app is Expo SDK 57; typecheck, lint, `expo-doctor` 21/21 and both platform bundles already pass. Expo provides SecureStore (Keychain/Keystore), push (FCM/APNs) and location. |
| Electron (desktop) wrapping the **existing Next.js web UI**, statically exported | ✅ **Chosen for Windows + macOS** | The web app already has the full patient and donor UI, built desktop-first (sidebar, multi-column, tables, Leaflet maps), which is exactly §14's desktop layout. `next build` shows all 21 routes as static (○), with no cookies(), route handlers or dynamic routes. The only export blockers are `rewrites` and `proxy.ts`, which a desktop-only build flag handles. Electron packaging and Keychain-backed `safeStorage` were proven on this Mac in the Phase 0 spike. |
| Electron wrapping the Expo app via react-native-web | ❌ Superseded | Proven to work in the spike, but desktop would get the phone UI stretched and would need every desktop screen rebuilt. Reusing the existing desktop-grade web UI is more reuse and less risk. |
| Tauri | ❌ Rejected | Needs a Rust toolchain (not installed), and nothing was proven. |
| Web | ✅ **Keep Next.js unchanged** | §3.1: never rewrite the working web app. Admin stays web-only. |

**Trade-off accepted:** two presentation codebases. **Next.js** serves Web, macOS and Windows; **Expo** serves iOS and Android. Workflows, API contract, validation, types and client logic are shared through one package (§2), so behaviour is identical and only presentation differs, as §14 requires. Neither presentation codebase is role-specific: both contain Patient **and** Donor experiences behind one login. The existing `mobile/` donor-only app becomes the unified Expo app (renamed, with patient screens added). No separate patient or donor app exists.

## 2. Shared code strategy

```
ThaiConnect/
├── packages/shared/          @thalai/shared (TypeScript, built to dist/ with tsc; no React dependency)
│   ├── src/types/            User, Role, BloodGroup, SOS, Donation, Prediction, Session … (API shapes)
│   ├── src/validation/       zod schemas: register, login, password, profile, location, sos, timeline, appointment
│   ├── src/logic/            blood compatibility table, eligibility math, SOS client state machine, formatting
│   ├── src/api-client/       typed endpoint functions over a pluggable transport (cookie | bearer | proxy)
│   └── src/socket/           ticket → connect → reconnect → normalized events
├── backend/                  consumes @thalai/shared (validation, compatibility, eligibility = the SAME code it enforces)
├── frontend/                 Next.js web; consumes @thalai/shared
├── desktop/                  Electron shell (main process: app:// protocol, API proxy, OS vault, OS notifications)
├── mobile/                   Expo app (unified Patient + Donor), consumes @thalai/shared
└── ai-service/               Flask + XGBoost (unchanged location, venv unchanged)
```

- **Linking:** each app depends on `"@thalai/shared": "file:../packages/shared"` (npm symlink). **No root workspace hoisting.** The web app pins React 19.2.4 and Expo pins 19.2.3; hoisting both into one tree risks duplicate-React bugs. Each app keeps its own `node_modules`.
- **The backend stays authoritative:** shared `logic/` holds the single definition of compatibility and eligibility. The backend *enforces* it; clients only *display* it. Clients never gate authorization on it.

## 3. Auth per platform (+ the "secure login" requirement)

One backend auth system; server-side sessions; the transport differs per platform.

| Platform | Credential storage | Transport |
|---|---|---|
| Web | httpOnly cookie `token` (`secure` in prod, `sameSite=lax`), unchanged | Same-origin `/api` via Next rewrite |
| Desktop | JWT held **only in the Electron main process**, encrypted with `safeStorage` (macOS Keychain / Windows DPAPI). The renderer never sees it. | Renderer calls `/api/*` on `app://`; main proxies to the backend and attaches `Authorization: Bearer`. It strips the token from login responses and clears the vault on logout. |
| Mobile | `expo-secure-store` (Keychain / Keystore) | `Authorization: Bearer` |

**Token lifecycle (strengthened, additive):**
1. **Login.** bcrypt verify (cost 12, existing), with a **constant-time path for unknown emails** (compare against a dummy hash) so response time doesn't reveal which accounts exist.
2. **Account lockout.** 5 consecutive failures lock the account for 15 min (per account, on top of the existing per-IP limiter).
3. **Server-side session.** A new `sessions` collection holds `{ _id: sid, userId, client: web|desktop|mobile, createdAt, expiresAt, lastSeenAt, revokedAt, userAgent }`.
4. **JWT.** `{ sub, sid, typ: 'session' }` HS256, with `algorithms` pinned plus `iss`/`aud` checks. The role is **not** trusted from the token; it is read from the DB on every request (existing behaviour, kept).
5. **Every request.** Verify the JWT, require the session to be active, load the user, then apply `requireRole` from the DB role.
6. **Expiry.** Web 24 h, desktop and mobile 30 d. **Revocable:** logout revokes the session (fixing today's "copied JWT stays valid"). A password change revokes all other sessions.
7. **New endpoints.** `POST /auth/password` (change password; requires the current one) and `GET /auth/sessions` / `DELETE /auth/sessions/:sid` (see and revoke your own devices).
8. **Password policy.** 8–128 characters, at least one letter and one digit (applies to new passwords only).
9. **One-time effect.** Existing tokens carry no `sid`, so everyone signs in again once after the change. No data is affected.

**Strict RBAC:**
- Every route declares its guard.
- The current gaps get `requireRole('donor')`: `/donor/dashboard`, `/history`, `/export-*`, `/achievements`.
- An automated **route-inventory test** walks the Express router and fails if any non-public route lacks `authMiddleware`, or a role-scoped route lacks `requireRole`.
- Admin is web-only by UI. Admin APIs stay `requireRole('admin')` regardless of client.

## 4. Notifications

One backend fan-out (`services/notifications`):
- **Socket.IO** to the user's room: web, desktop and mobile in-app.
- **Expo push** (FCM/APNs) to registered mobile devices.
- **Email** fallback.
- A persisted `notifications` collection for the in-app list and unread badge.

Desktop shows an **OS notification** (Electron `Notification`) from the socket event via the preload bridge.

New socket events, all to the user's own room:
- `sos-status` `{sosId, status, reason}`
- `donor-location` `{sosId, lat, lng, accuracy, ts}` (patient room only)
- `location-stop` `{sosId, reason}`
- `notification` `{…}`

The socket **query-string ticket fallback is removed** (§3.4); the ticket travels only in the handshake `auth` payload.

## 5. Data model changes (additive, no destructive migration)

- `users`: `failedLoginAttempts`, `lockUntil`, `passwordChangedAt` (defaults apply; no backfill needed).
- `sessions`: **new**.
- `sosalerts`: extended, not duplicated. "One SOS engine" means planned blood requests are `requestType: 'request'` on the same collection, plus fields `unitsRequired`, `urgency`, `requiredBy`, `notes`, `cancelledAt`, `completedAt`, and statuses `cancelled`/`completed`. **BloodRequest and SOSRequest share one engine.**
- `notifications`, `cbcreports` (OCR text + reviewed values), `predictions` (model outputs + SHAP): **new**, needed for M7 and M9 history.
- Donation is recorded on SOS completion. `User.lastDonated` becomes the single eligibility source; the 90-day interval moves to config.

## 6. Migration risk list

| # | Risk | Mitigation |
|---|---|---|
| 1 | Shared package breaks the Next/Turbopack build (symlink outside `turbopack.root`) | Set Turbopack root to the repo root and add `transpilePackages`; the web build plus smoke suite run every iteration; fallback is consuming the pre-built `dist/` |
| 2 | Backend `tsc` / ts-node can't resolve the shared package | The shared package ships compiled `dist/` + `.d.ts` with `exports`; backend tests and typecheck run every iteration |
| 3 | The JWT format change logs everyone out once | Accepted and documented; no data loss; covered by tests |
| 4 | A per-request session lookup adds latency | `sessions` indexed by `_id` (sid) and `{userId, revokedAt}`; latency observed in the smoke run |
| 5 | Desktop static export conflicts with `rewrites`/`proxy.ts` | Desktop-only flag (`DESKTOP_EXPORT=1`) switches `output:'export'` and drops rewrites; the web config path stays byte-identical; the web build is re-run every iteration |
| 6 | Desktop `app://` origin rejected by CORS in prod | Documented in `.env.example` / `render.yaml` (`FRONTEND_ORIGIN` includes `app://thalai`) |
| 7 | New `requireRole` on donor routes breaks a web page | Those pages are donor-only; the smoke suite covers donor login and dashboard; the route-inventory test |
| 8 | Removing the socket query ticket breaks a client | Web `SocketContext` and mobile already send `auth.token`; checked before removal and covered by the socket smoke check |
| 9 | Removing the `/match` mock-donor fallback shows an empty list | Correct behaviour; the UI shows an empty state; the smoke test checks for no crash |
| 10 | Duplicate React from different versions | No hoisting (see §2); the shared package has no React dependency |
| 11 | Git: local `main` was history-rewritten and not pushed | Work happens on branch `unify/cross-platform`; **no push**; commits only as you, no co-author trailers |
| 12 | Disk (12 GB free) | Electron artifacts are about 300 MB each; Android emulator / Xcode can't fit, so mobile device runs are BLOCKED until you choose a path |

## 7. Deliverables summary

- **Create:**
  - `packages/shared/**`
  - `desktop/**` (Electron main, preload, build scripts)
  - backend `models/Session.ts`, `models/Notification.ts`, `models/CbcReport.ts`, `models/Prediction.ts`, `services/sessions.ts`, `services/notifications.ts`
  - route-inventory test and security probe tests
  - `docs/unified/*`
- **Modify:**
  - backend `routes/api.ts` (auth hardening, RBAC, SOS lifecycle), `routes/donorStats.ts` (RBAC), `index.ts` (socket ticket via `auth` only), `services/sosSweeper.ts` (status events)
  - frontend `next.config.ts` (desktop flag, shared transpile), mock-data removals
  - mobile app (unified roles)
- **New dependencies:**
  - shared: `zod`
  - desktop: `electron`, `@electron/packager` (dev)
  - ai-service: none for SHAP (XGBoost's built-in `pred_contribs` gives exact TreeSHAP values). OCR engine to be decided in M7 with evidence.
- **New routes:** `/auth/password`, `/auth/sessions`, `/sos/:id` (GET), `/sos/:id/cancel`, `/sos/:id/complete`, `/sos/:id/withdraw`, `/sos/:id/location`, `/requests`, `/notifications`, `/ml/ocr`, `/ml/screenings`.
- **New socket events:** `sos-status`, `donor-location`, `location-stop`, `notification`.

**Gate 1:** ADR complete; every risk has a mitigation; no implementation code written. **PASSED.**
