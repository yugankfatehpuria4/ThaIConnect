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

## M2: Server-side sessions and sign-in hardening ✅ DONE

**What changed**
- New `sessions` collection (`models/Session.ts`, `services/sessions.ts`). Every sign-in creates one; the JWT carries only `{ sub, sid, typ: 'session' }` (HS256, `iss`/`aud` pinned). Each request checks the session is active; the role still comes from the database.
- Expiry: web 24 h, desktop and mobile 30 d, public-SOS guest 12 h. Expired sessions are deleted by a TTL index.
- Logout revokes the session on the server, so a copied token stops working. The mobile app now calls `/auth/logout` on sign-out (it only cleared local storage before).
- Lockout: 5 wrong passwords in a row lock the account for 15 min (429, password not checked while locked). Unknown emails run a bcrypt compare against a dummy hash, so timing doesn't reveal which accounts exist.
- New endpoints: `POST /auth/password` (needs the current password, signs out every other device), `GET /auth/sessions`, `DELETE /auth/sessions/:sid` (own sessions only, someone else's id → 404).
- Password policy for new passwords: 8–128 characters, at least one letter and one number (`PasswordSchema` in `@thalai/shared`).
- Socket: the ticket is bound to the session that minted it and is read only from the handshake `auth` payload; the URL query fallback is removed.
- **One-time effect:** old tokens have no session id, so everyone signs in again once.

**Fixed along the way (existing bugs)**
- **Security:** `POST /sos/public` signed the caller in as *any* patient whose phone number they typed, and overwrote that patient's name, blood group and location. Now only guest accounts made by that page (`@emergency.thalai`) get a session or a profile update; for a registered patient the SOS still goes out but the caller is not signed in.
- **Web production build was broken** since `502ca6b`: Turbopack's root had been set back to `frontend/`, so `next build` couldn't resolve `@thalai/shared` (9 errors). Root restored to the repo folder (dev runs on webpack, so the earlier dev crash loop doesn't return).

**Evidence**
```
packages/shared  npm test        → tests 15, pass 15 (new: password policy, change-password schema)
backend          tsc --noEmit    → 0 errors · npm run build OK
backend          jest            → Tests: 130 passed, 130 total (21 new; stable over 3 runs)
web              next build      → ✓ Compiled; TypeScript OK; 21 routes static (was FAILING before the root fix)
web              DESKTOP_EXPORT=1 next build → ✓ static export OK
web              eslint src      → 0 problems
mobile           tsc / eslint    → 0 errors / 0 errors (1 warning in generated .expo types)
mobile           expo export     → android 3.4 MB, ios 3.2 MB
mobile           expo-doctor     → 19/21 (see open items)

scripts/web-smoke.mjs        → 7/7 PASS
scripts/security-probes.mjs  → 41/41 PASS (24 new), e.g.
  401 old-style token without a session id · 401 copied token after logout
  sessions list shows 3 devices, current one marked · 404 ×3 donor revokes patient's sessions
  socket: ticket in URL refused · ticket from logged-out session refused · session token as ticket refused
  password change: wrong current → 400 · other device → 401 · changing device stays signed in · old password → 401
  lockout: 401,401,401,401,429 then right password → 429 · unknown email → 401

browser (test patient): login → /dashboard/patient renders, 0 console errors; /api/auth/sessions lists web (current) + mobile;
  Log Out → landing page, /api/auth/me 401, /dashboard/patient redirects; DB shows the web session revoked.
```

**Open items found during the full test pass (not fixed here)**
- ML: Hb ≥ 10 is labelled "Mild" anemia even when normal (Hb 15 → "Mild"), in both `ai-service/app.py` and `backend/services/clinicalPrediction.ts`.
- ML: `predictedHemoglobin` is the regressor's estimate of the *current* Hb from other CBC values, not a future value, so "decline rate", urgency and required units built on it are not meaningful (iron deficiency at Hb 9.0 → "predicted" 7.8 → urgency HIGH).
- ML: the anemia-type model has no thalassemia class; β-thal trait and thal major both come back as "Iron deficiency anemia". The thal screener does flag them, and also flags iron deficiency (false positive, expected at threshold 0.2).
- ML: no range checks on MCV/MCH/MCHC/RBC/RDW (MCV 5000 is accepted and predicted "Healthy").
- Patient dashboard invents a "last transfusion" (today) and "next due in 22 days" for a patient with no transfusions.
- `Sidebar.tsx` counts nearby donors from hardcoded Delhi coordinates.
- expo-doctor: 7 Expo packages one patch behind (`npx expo install --check`), and a second React copy in `~/node_modules` outside the project.
- Two test users from a 2026-11-05 run are still in the database (`*1793904381@test.local`).

## Readability clean-up ✅ DONE

Code moved and tidied, with behaviour kept the same except where noted below.

**What changed**
- `backend/src/routes/api.ts` (1,872 lines) split by feature: `auth.ts`, `sos.ts`, `donors.ts`, `patient.ts`, `admin.ts`, `ai.ts`; `api.ts` now only combines them (18 lines). Sign-in checks live in `middleware/auth.ts`, rate limits in `middleware/rateLimits.ts`, small shared helpers in `routes/helpers.ts`. The route-inventory test walks into the feature routers; the access policy is unchanged.
- Donor ranking: one file (`services/scoring.ts`, `scoreDonor` + `scoreDonorUser`) instead of two functions both called `calculateScore` (they already gave the same result; the names were the problem). `utils/bloodCompatibility.ts` (a one-line re-export) removed; routes import from `@thalai/shared`.
- SOS: the two SOS routes share `findSosDonors` and `alertDonorsLive` instead of repeating the code.
- Types: `req.user`, `req.sessionId`, `req.io` are typed once in `types/express.d.ts`; untyped `any` in the backend went from 67 to 31.
- Web: `dashboard/patient/predictions/page.tsx` (1,226 lines) split into `types.ts`, `sampleData.ts`, `utils.ts`, `reportParsing.ts`, `HbTrendChart.tsx`, `StatTile.tsx`; the page is 724 lines.
- New tests: ranking formula (6), SOS donor search, first-SOS location.

**Behaviour changes (small, on purpose)**
- Both SOS routes now search 15 km, then 50 km if nobody is nearer, and alert the best-ranked donors. Before, the signed-in SOS never widened and the public SOS didn't rank.
- Removed the `sos-public-alert` broadcast: nothing listened to it, and it sent the patient's name, phone, age and reason to every connected user.
- **Bug fix:** a patient's first SOS failed ("Failed to create SOS alert") when their location only arrived with the request. The alert now uses the coordinates just saved.

**Evidence**
```
shared  npm test → 15/15 · backend jest → 138/138 · backend tsc (with --noUnusedLocals) → 0 errors · build OK
web     next build → ✓ 21 routes · eslint src → 0 problems · mobile tsc → 0 errors
live    web smoke 7/7 · security probes 41/41 · first SOS for a new patient (empty area) → 201, saved at the sent coordinates
browser predictions page renders (chart, form, ML screen); all /api calls 200; no app console errors after reload
```

**Still open (not changed here)**
- The predictions page draws the same made-up Hb history (`hbData` in `sampleData.ts`) for every patient, and fills missing report values with sample numbers.
- `SOSModal.tsx` (807 lines) left as one component; splitting it would mean passing a lot of state around.

## Public SOS reaches donors whose app is closed ✅ DONE

- The public (no-login) SOS now sends the same push notification and email to matched donors as the signed-in SOS. Before, it only reached donors with the app or website open, plus SMS/WhatsApp if configured.
- Both routes use one helper, `notifyDonorsOffline` in `routes/sos.ts`, which sends push, email and WhatsApp/SMS and records every attempt in the SOS log (admin → SOS logs). The public SOS used to send its texts without recording the results.
- The public route now waits for the sends before replying, the same as the signed-in route.

**Evidence:** backend jest 139/139 (new: public SOS pushes to the matched donor and logs socket, push, email, SMS and the patient confirmation) · tsc clean · web smoke 7/7 · security probes 41/41.

## Map and repeated /api/auth/me ✅ DONE

- **Wrong donors:** `GET /donors/nearby` returned every nearby donor, so an A+ patient saw B+ donors and donors with no blood group as "compatible matches", on the map and in the list. It now returns only donors who can give to the patient's blood group (admins still see all). Test: `donorsNearby.test.ts`.
- **Your own pin hidden:** a donor at the same spot was drawn on top of the patient's red pin. The patient's pin is now always on top.
- **Sidebar used Delhi:** the "Find Donors" badge searched around hardcoded Delhi coordinates (10 km) when the browser had no live position. It now uses the patient's real or saved location and the same 100 km search as the dashboard, so the numbers match.
- **Repeated `/api/auth/me`:** the dashboard, SOS window and sidebar each looked up the location separately. `useUserLocation` now shares one lookup per page (reused for a minute; "Use my location" asks again).
- **304 responses:** every `/api` response now sends `Cache-Control: no-store`, so personal data is never served from a cache.

**Evidence:** backend jest 141/141 · web tsc + eslint clean · smoke 7/7 · probes 41/41 · browser (A+ test patient in Jaipur): only the O+ donor is shown, red pin visible, badge 1 = "1 Active", one /api/auth/me per page, no console errors in a fresh tab.

## Map moved to Leaflet 2, with road routes ✅ DONE

- **Leaflet 2.0.0-beta.5** (pinned exactly, since it is a beta) replaces Leaflet 1.9.4 + react-leaflet, which doesn't support 2.0. `MapComponent.tsx` now drives Leaflet directly. Donor popups are built from text nodes, so a donor's name can't inject HTML.
- **Map pictures:** OpenStreetMap's tile server is no longer used, and no OpenStreetMap references remain in the web code. CARTO turned out to need an API key now (every style returns an "API KEY REQUIRED" tile), so the default is **Esri World Street Map** (no key). The provider is a setting: `NEXT_PUBLIC_MAP_TILE_URL` and `NEXT_PUBLIC_MAP_TILE_CREDIT` in `frontend/.env.local`. Each provider requires its credit line on the map, and it stays visible.
- **Road routes:** clicking a donor pin → **Show route** draws the road route from you to the donor, with distance and travel time, plus **Navigate** (opens Google Maps) and **Clear**. The browser asks our backend (`GET /api/directions`, signed-in users only), which asks an OSRM routing server: by default the free public demo (light use only); set `ROUTING_URL` for your own.

**Evidence:** backend jest 145/145 (new: 4 directions tests) · web tsc + eslint clean · production builds pass with webpack and Turbopack (desktop export) · smoke 7/7 · probes 41/41 · browser (A+ patient in Jaipur): Esri street map, both pins, route to the O+ donor "3.2 km by road, about 4 min" on Find Donors and the dashboard, no console errors.

## Real data everywhere, working SOS-to-donation flow, fresh database ✅ DONE

**Database**
- Registrations "not saving": if Atlas didn't answer within 5 s at startup, the backend silently switched to a local MongoDB, so accounts were split between two databases. The fallback is gone; the backend now stops with a clear message instead.
- The connection string named no database, so everything lived in MongoDB's default `test`. The app now always uses `thaiconnect` (`MONGODB_DB`). The old `test` database (18 users, 6 SOS alerts, demo donor profiles) was deleted at the user's request; `thaiconnect` starts empty.

**Donations are now recorded** (nothing did this before, so donor stats, history and badges could never change)
- New `POST /api/sos/:id/complete`: the patient confirms "Donation received" on an SOS a donor accepted. This records the donation and updates the donor's totals, last-donation date and points; the donor gets a live "donation confirmed" notification.
- Responding to an SOS updates the donor's response rate (+20 points for accepting).
- Donors are not matched for 90 days after a donation (`eligibleToDonateFilter`).

**Dummy data removed**
- Donor Donation History page (fully hardcoded list, "56 days", "B+") → real history, real eligibility, CSV export.
- Patient SOS History ("18 min" twice) → real response times, accepted donor's name and phone, "Donation received" button.
- Patient dashboard: invented last/next transfusion dates for new patients; "Add record" saved a fake transfusion (Hb 11, "Local Clinic") → real form (date, Hb, units, hospital).
- Schedule: invented "AIIMS Delhi / Assigned by care team / 09:30" appointment and "10:00 AM" times → predicted only from a real last transfusion.
- Sidebar badges hardcoded ("Find Donors 4", "SOS Alerts 1", "Users 18") → real counts only.
- SOS window: without a location it assumed central Delhi, pre-selected a Delhi hospital and **sent the SOS with Delhi coordinates**; it also filled age 24 → real location only (guests must allow location; signed-in patients fall back to their saved location on the server).

**Matching and map**
- Radius filters (10–750 km) now really search that far (backend limit raised from 100 km to 750 km); added to Find Donors too.
- The group filter lists all eight groups and marks the ones that can't give to the patient.
- Location: always a fresh, high-accuracy reading; the map says when it shows a saved or imprecise position; "Locate me" button.
- Notifications survive a page refresh (kept per user in the browser).

**Evidence**
```
scripts/sos-flow.mjs (new)  → 14/14 PASS: match → SOS → donor gets it live → pending list → accept →
                              patient told live → donation confirmed → can't record twice → donor history,
                              dashboard (1 donation, 90 days, 100%), 'First Drop' badge → not matched for 90 days
backend jest → 149/149 · shared 15/15 · web tsc + eslint clean · production build OK · mobile tsc OK
smoke 7/7 · security probes 41/41
browser: sign-up through the real form → saved in "thaiconnect" → dashboard shows only real data;
         transfusion form → timeline, next-due date (estimate) and schedule correct; no errors after sign-in
```

## Location that always works ✅ DONE

Reported: no "allow location" prompt, map stuck on "We couldn't get your location", SOS window on "regional coordinates".
No header blocks location (checked), so the cause is the browser/OS: on a Mac with Location Services off for the browser, or a site previously blocked, the browser fails at once without asking.

- `useUserLocation`: precise reading, then one quicker Wi-Fi-based retry (Macs often pass that one), then the saved location. The status now says *why* (`denied`, `unavailable`, `timeout`, `insecure`) and `LOCATION_HELP` gives the exact fix (address-bar permission, macOS Location Services, use localhost).
- **Pick on map**: when the device can't give a position (or it's wrong), click your spot once; it's saved to the account and every part of the page (map, donors, sidebar, SOS) uses it straight away.
- The SOS window names the real source ("Live location detected" / "picked on the map" / "last saved") instead of always "Live", and shows the fix instead of "regional coordinates".
- Dashboard form fields have `name` attributes (clears the 4 DevTools notices).

**Evidence:** browser with location blocked → specific message + Try again + Pick on map → picked spot saved, sidebar and search use it, Jaipur donor found within 250 km; next visit shows it as the saved location; fresh tab: no console errors. Web build OK · smoke 7/7 · SOS flow 14/14.

## Map back on OpenStreetMap; location always found; donors findable ✅ DONE

- Map pictures are OpenStreetMap again (the user's choice), with its required credit; still switchable via `NEXT_PUBLIC_MAP_TILE_URL`.
- Why no donors were found: the user's only donor account had **no location** (the donor's browser couldn't give one and the donor dashboard had no way to set it), and the patient's saved spot was a mis-pick in Madhya Pradesh.
- Location order: live (precise, then quick) → on page load the saved location → **approximate from the internet connection** (`GET /api/me/approx-location`, via ipwho.is, city level, labelled approximate). "Locate me" skips the saved spot. Every fallback note says why the live reading failed and how to fix it.
- The sidebar's shared lookup saves a live or approximate position for every role, replacing `LocationSync` (live-only).
- Donor dashboard: new **Your location** card (map, Pick on map, Locate me).

**Evidence:** browser with location blocked: new patient placed near Sonipat (approximate), test donor 4.9 km away found on the map and list; donor dashboard shows its location card. Backend 149/149 · web build OK · smoke 7/7 · SOS flow 14/14.

## 401 errors fixed; donor app runs in a browser ✅ DONE

**401s in the backend log**
- "Your session has ended" (57 bytes) on whole dashboard loads: the browser kept a cookie for a session that no longer existed (e.g. from before the move to the `thaiconnect` database), and nothing told it to delete it. `authMiddleware` now deletes the cookie whenever it rejects one, and the dashboard asks the server once on load: if the session has ended it clears the saved profile and goes to the login page.
- "Authorization token is required" (43 bytes) from signed-out pages (landing page SOS window): the location lookup called signed-in APIs. The rough location is now public (`GET /api/location/approx`, rate-limited), and account calls are skipped when nobody is signed in.

**Expo app on web (`w`)** failed with `Unable to resolve "react-dom/client"`.
- Installed `react-dom` 19.2.3 and `@expo/metro-runtime` (`npx expo install`).
- Phone-only parts made web-safe: sign-in storage uses localStorage on web (secure-store has no web version); notification handler, categories and tap routing run on phones only; push shows "needs a real phone".
- Backend address on web: the page's own host with port 5002. Development CORS allows `http://localhost:8081`.

**Evidence:** web bundle builds; in the browser: sign-in → home, alerts, history, profile all load, every API call 200, no new console errors. iOS/Android bundles still build. Backend 150/150 · web lint clean · smoke 7/7. Ended-session test: dashboard → login page, profile cleared, cookie gone.

## One phone app for donors and patients ✅ DONE

- Sign-in and sign-up accept both roles (sign-up has "I'm a donor / I'm a patient"); only admins are sent to the web dashboard. The app is now called "ThaiConnect" (bundle IDs unchanged).
- `app/_layout.tsx` shows each role its own screens: donors the existing `(tabs)` + SOS detail; patients the new `app/patient/` tabs:
  - **Home**: Emergency SOS (blood group, optional hospital, confirm with a second tap), the SOS in progress with the accepting donor and "Donation received", next transfusion date.
  - **Donors**: compatible, available donors within 10/25/50/100 km, "Request blood" (direct request).
  - **My SOS**: every request with its status (`components/PatientSosCard.tsx`).
  - **Profile**: blood group, location, sign out.
- Live connection: donors still get `sos-alert`; patients now get `sos-accepted`, which refreshes their screens straight away. Push setup is donor-only; location is shared for both.

**Evidence (Expo web, test users in open ocean, no phones):** patient sign-in → patient tabs; donor 2 km away listed; SOS sent ("1 compatible donor"); donor accepted → patient screen updated live; "Donation received" → donor dashboard 1 donation / 90 days / 100% / 120 pts; donor sign-in → donor tabs with those stats. No console errors. tsc + lint clean; iOS and Android bundles build.

## Phone app upgraded to Expo SDK 58 ✅ DONE

- Why: the Expo Go app from the store now runs only SDK 58 projects ("Project is incompatible with this version of Expo Go").
- `npx expo install expo@^58` + `npx expo install --fix`: expo 58.1.1, React 19.3.0, React Native 0.88.1, all expo-* packages on 58.x. `expo-doctor` 20/20 (the duplicate-React warning is gone: React now matches).
- Breaking changes fixed: tab icon colours can be `null` in the new types (new `components/TabIcon.tsx` helper, also removes the repeated icon code); `AndroidImportance` / `AndroidNotificationVisibility` imported by name (they exist at runtime; the lint plugin couldn't see them through the namespace).
- Phone on the network: the user's router blocks devices from reaching each other; the phone hotspot works.

**Evidence:** tsc + lint clean · Android, iOS and web bundles build · web build opened in a browser: sign-in and sign-up (role choice) render, no console errors.

## Phone app: crash and button fixes, map, ML predictions, new look ✅ DONE

- **Android crash in Expo Go** (`setNotificationChannelAsync` NullPointerException): Expo Go has no remote push on Android, and channel setup fails there. Push setup is now skipped in Expo Go (`ExecutionEnvironment.StoreClient`) and wrapped so a refusing device can never crash the app; push still works in a development/store build.
- **"Push not configured" banner** no longer shows in Expo Go (new status `expo-go`; Profile says "Not in Expo Go").
- **"Donation received" error**: the donation had been recorded by the first tap; a second tap (slow network) was refused. The card now blocks a second tap and updates at once, and the server answers "already recorded" (200) to a repeat. Test: double-click sends one request.
- **Donor availability for patients**: Donors list shows each donor's real status and when they last donated; patient Home shows how many compatible donors are available within 25 km.
- **Map on mobile** (Leaflet + OpenStreetMap, like the website): `components/DonorMap.tsx` (WebView on phones, `.web.tsx` iframe on web) on the patient Donors screen and the donor's SOS detail; Directions open Google Maps. Leaflet from the CDN with integrity hashes. Fixed a blank map when the screen wasn't laid out yet (redraw on resize).
- **ML predictions on mobile**: new patient **Health** tab (CBC form → `/patient/predictions/model`, same service as the website) with anaemia, pattern, estimated Hb, thalassaemia screen and disclaimer.
- **Look**: shared red `HeroHeader` on both home screens; softer card shadows; `TabIcon` helper.

**Evidence (Expo web):** patient home with new header and donor count; Donors map renders (markers, zoom, credit); Health prediction returns results; SOS → donor accepts → double-click "Donation received" → one request, 200, no error. tsc + lint clean; Android, iOS and web bundles build; backend 151/151.
