# Unification progress log

One entry per milestone, with the evidence that closed it. Test accounts used in checks are created with throwaway `@test.local` emails and deleted at the end of each run.

## M0: Monorepo and shared core ✅ DONE (2 attempts)

**What changed**
- New `packages/shared` (`@thalai/shared`): blood groups, roles, socket event names, the blood-compatibility table, request validation schemas, an API client and a ticket-based socket helper. Built with `tsc`; each app links it with `file:../packages/shared` and builds it in `postinstall`.
- Backend: request schemas and the compatibility table now come from the shared package (the same rules, moved, not changed).
- Web: role guard, SOS blood-group list and socket event names come from the shared package. `next.config.ts` widens Turbopack's root to the repo folder, because Turbopack won't resolve files outside its root.
- Mobile: blood-group list comes from the shared package. Metro resolved the link without config changes.
- **Existing code changed (bug fix, §3.1.4):** `POST /patient/donation-request` crashed with a 500 when the patient had never shared a location, because Mongoose returns an empty location object, which skipped the fallback. It now returns a 400 asking for location, like `POST /sos` already did. The fake Delhi-coordinates fallback is gone.
- `scripts/web-smoke.mjs`: the web smoke suite (§8.1), run after every change.

**Attempt 1:** web build FAIL. `Module not found: Can't resolve '@thalai/shared'` in 8 files. Root cause: Turbopack root pinned to `frontend/` (the Next 16 docs say files outside the root are not resolved). Fix: root set to the repo folder.

**Attempt 2: evidence**
```
packages/shared  npm test        → tests 7, pass 7, fail 0
backend          tsc --noEmit    → 0 errors
backend          jest            → Tests: 20 passed, 20 total (new: donation-request without location → 400)
backend          npm run build   → OK; dist resolves @thalai/shared at runtime
web              next build      → ✓ Compiled successfully; TypeScript OK; 21 routes, all static (same as baseline)
web              eslint (changed files) → 0 problems
mobile           tsc / eslint    → 0 errors / 0 problems; expo-doctor 21/21
mobile           expo export     → android 3.4 MB, ios 3.2 MB bundles (≈0.5 MB larger: zod via the shared entry; optimise later)

web smoke (scripts/web-smoke.mjs, against the running stack):
PASS  backend is up and connected to the database
PASS  AI service loads its models and predicts  (Iron deficiency anemia, screen flagged=true)
PASS  patient logs in and opens the dashboard  (login 200, role patient, page 200)
PASS  donor logs in and opens the dashboard  (login 200, stats 200, page 200)
PASS  request without a location gets a clear message, not a crash  (HTTP 400)
PASS  patient creates a blood request and it is saved  (create 201, found in list: true)
PASS  socket connects with a ticket from the web session
WEB SMOKE: PASS

browser (logged in as test patient, then test donor):
/dashboard/patient → renders, console errors: none; SOS modal lists O-, O+, A-, A+, B-, B+, AB-, AB+
/dashboard/donor   → renders, console errors: none
```

**Noted for later milestones:** the donor dashboard still shows hardcoded demo history and SOS alerts (baseline mock data; removal is part of M4/M6).

## M1: Backend security and access control ✅ DONE

**What changed**
- Every route declares who may call it. `requireRole` records its allowed roles so a test can check them; "any signed-in user" routes say so explicitly.
- Closed 3 gaps: patients could call donor-only routes (`/donor/dashboard`, `/history`, `/export-*`).
- `/match` no longer reads a role sent by the client; only the database role counts.
- Validation added to every route that changes data (SOS, AI chat, push token removal, admin user update, ML prediction input).
- Admins can't demote or delete their own account; a duplicate email on admin update returns 409.
- Fixed: `/donor/export-csv` crashed for a donor with no donations.

**Evidence**
```
backend jest → Tests: 100 passed (80 new access/validation tests)
  route inventory: every non-public route requires sign-in and declares roles → PASS
  roles match the written access policy (35 routes) → PASS
  mutation check: removing one guard → 2 failures; restored → 80/80
scripts/security-probes.mjs (live) → 17/17 PASS, e.g.
  403 patient → GET /donor/dashboard · 403 donor claims admin in a header → GET /users
  400 sign up as admin · 401 forged token · 400 incompatible donor (B+ → A+)
scripts/web-smoke.mjs → 7/7 PASS · web build PASS · web lint 0 problems
```

## Demo-readiness fixes (outside the milestone plan, done for the professor demo)
- Removed every fake record shown to users: donor dashboard SOS alerts/stats/history/badges, achievements points/leaderboard/history, the "Hello Rohan" greeting, patient timeline transfusions, and the backend's mock donors.
- Real location on the map: live device position (or the account's saved one), accuracy circle, real donors within 100 km; no more silent Delhi fallback.
- "Download app" button on the landing page header detects Mac / Android and offers the app file from `public/downloads/` when it exists ("Coming soon" until then).
- AI assistant switched to Groq (`llama-3.3-70b-versatile`); the key goes in `ai-service/.env`.
