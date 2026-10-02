# Phase 0: Baseline Audit (ground truth)

**Date:** 2026-10-02 · **Scope:** the repo as it is now, before any unification work. Every runtime claim below comes from a command run during this audit. The command output is in the "Gate 0 evidence" section.

## Section 0 values (measured)

| Key | Value |
|---|---|
| REPO_PATH | `/Users/yugankfatehpuria/Desktop/MINOR/ThaiConnect` |
| HOST_OS | macOS 26.5 (25F71), Apple silicon `arm64`, about 12 GB free disk |
| MONGO_URI | MongoDB Atlas `cluster0.axmtqqd.mongodb.net`, database `test` (the URI has no db name). Dev fallback: `mongodb://127.0.0.1:27017/thaiconnect` |
| PYTHON_VENV_PATH | `ai-service/venv` (Python 3.11, xgboost 3.0.5). `ai-service/.venv` is a stale second venv without xgboost |
| TEST_DEVICE_ANDROID | **No** emulator (no Android SDK installed). Physical phone: unknown |
| TEST_DEVICE_IOS | **No** simulator (no Xcode, only Command Line Tools) |
| Windows machine | **None** available |
| APPLE_DEV_ACCOUNT | Unknown |
| MAX_ATTEMPTS_PER_GATE | 5 |

## Repo structure

No root `package.json` and no workspaces: three independent npm packages plus a Python service.

```
ThaiConnect/
├── backend/      Express 5 + TypeScript 6, Mongoose 9, Socket.IO 4 (npm)   src/{routes,models,services,utils,data,types,__tests__}
│   └── ml-data/  training data, train_models.py, 4 live .joblib models + model_metadata.json (+ legacy models)
├── frontend/     Next.js 16.2.6 (App Router, Turbopack), React 19.2.4, Tailwind 4 (npm; a stray yarn.lock also exists)
├── ai-service/   Flask 3.0.2 app.py + venv (pip, requirements.txt)
├── mobile/       Expo SDK 57 / RN 0.86 donor-only app (from the previous session, uncommitted)
├── docs/         donor-app/phase-0-decision.md (superseded by this directive)
├── render.yaml, DEPLOYMENT.md, SECURITY.md, README.md
```

**Uncommitted work at baseline** (from earlier sessions): backend mobile-token login, push tokens and push service, `PATCH /me/profile`, socket-ticket hardening, sweeper logging fix, 2 test files, `mobile/` app, docs.

## Frontend (web)

- **Framework:** Next.js 16 App Router, all 21 routes prerendered static (○). `/api/*` is rewritten to the backend (`next.config.ts`), so cookies are same-origin.
- **State:** React Context only (`SocketContext`, `NotificationContext`, `ToastContext`) plus `useState`. There is no state library.
- **Routes:** `/`, `/login`, `/register`, `/dashboard` (role redirect), patient (`/`, ai-assistant, find-donors, predictions, schedule, sos-history), donor (`/`, achievements, history, sos-alerts), admin (`/`, settings, sos-logs, users).
- **Role routing:** `dashboard/layout.tsx:29` derives the shell from the URL; `localStorage.role` is only a display hint. Authorization is enforced by the backend (`requireRole`), and `proxy.ts` (Next 16) does an optimistic cookie check.
- **OCR already exists, but is client-side and Hb-only:** `predictions/page.tsx` uses tesseract.js plus pdf.js. It extracts **hemoglobin only**; the other CBC values come from an editable form whose defaults are a hardcoded profile.

## Backend

- **Middleware:** helmet (CSP `default-src 'none'`, HSTS in prod), CORS allow-list from `FRONTEND_ORIGIN`, cookie-parser, JSON 1 MB limit, morgan, rate limiters (auth 20/15 min, SOS 5/5 min, general 100/min), global JSON error handler and JSON 404, fail-fast environment validation in prod.
- **Routes** (all in `routes/api.ts` and `routes/donorStats.ts`, mounted at `/api` and `/api/donor`):

| Route | Guard |
|---|---|
| `POST /auth/register`, `/auth/login` | authLimiter |
| `POST /auth/logout`; `GET /auth/me`, `/auth/socket-ticket` | auth |
| `POST /me/location`, `/me/push-token`; `DELETE /me/push-token` | auth |
| `PATCH /me/profile` | auth + role donor\|patient |
| `GET /donors`, `/donors/nearby`, `/donors/:id/profile`, `/match`; `POST /match` | auth |
| `GET/PUT/DELETE /users`, `GET /admin/stats`, `/admin/sos-delivery-logs`; `POST /seed`, `/patient/predictions/build-dataset` | auth + admin |
| `POST /sos`, `/patient/donation-request`, `/patient/timeline`, `/patient/appointments`, `/patient/predictions/model`; `GET /patient/timeline`, `/patient/appointments` | auth + patient |
| `POST /sos/respond` | auth + donor |
| `GET /sos` | auth + admin\|patient |
| `POST /ai/chat` | auth |
| `GET /donor/dashboard`, `/history`, `/export-pdf`, `/export-csv`, `/achievements`, `/leaderboard` | **auth only, no role check** |
| `GET /donor/sos-alerts` | auth + inline donor check |

## Database (Mongoose, Atlas db `test`)

| Model → collection | Key fields | Indexes |
|---|---|---|
| User → `users` | name, email (unique, sparse), phone, password (bcrypt), role enum patient/donor/admin, bloodGroup enum, location GeoJSON, lastDonated, donationsCount, score, avail enum Available/Maybe/Offline, transfusions[], pushTokens[] (select:false) | email unique, location 2dsphere |
| SOSAlert → `sosalerts` | patientId, bloodGroup, location, hospital, status enum active/resolved/expired/dispatched, responders[], acceptedDonor, targetedDonor, requestType sos/direct, escalated, escalateAt, deliveryLogs[] (socket/email/push), expiresAt (+10 min) | location 2dsphere; {patientId,status}; {status,expiresAt}; {status,escalated,escalateAt} |
| DonorProfile → `donorprofiles` | userId (unique), totalDonations, lastDonationDate, responseStats{totalSOS,acceptedSOS}, impactPoints | impactPoints |
| Donation → `donations` | donorId, date, location, type, recipientType, status, unitsDonated, verified | {donorId,date} |
| Appointment → `appointments` | patientId, date (String), time, type, hospital, source, status | {patientId,date} |
| Achievement → `achievements` | donorId (unique), badges[], milestones | donorId unique |

These collections do **not** exist yet: BloodRequest, Notification, CBCReport, Prediction, DonorResponse. SOS responses live inside `SOSAlert.responders`.

## Auth

- **Passwords:** bcrypt cost 12. Registration requires min 8 / max 128 characters; admin self-registration is rejected (verified, 400).
- **Tokens:**
  - JWT HS256 `{id, role}`.
  - Web: 24 h, in an httpOnly cookie `token` (`secure` in prod, `sameSite: lax`, path `/`).
  - Mobile (`X-Client-Type: mobile`): 30 d, Bearer token, kept in secure storage.
- **No refresh flow, no server-side session, so no revocation:** logout clears the cookie, but a copied JWT stays valid until it expires.
- **RBAC:** `authMiddleware` reloads the user from the DB on every request, so the role comes from the DB, not the token. `requireRole(...)` is applied per route. Socket tickets (`purpose: 'socket'`) are rejected as session tokens.
- **Weaknesses** (for the "secure login" requirement):
  1. `jwt.verify` does not pin `algorithms`.
  2. Login skips bcrypt when the email is unknown, a timing signal for user enumeration.
  3. No per-account lockout (IP rate-limit only).
  4. Password rules are length-only.
  5. Sessions can't be revoked (logout or password change doesn't kill existing tokens).
  6. No password-change endpoint.

## Socket.IO

- **Handshake:** `auth.token` **or `query.token`** (`index.ts:195`) = a 60 s JWT ticket from `GET /auth/socket-ticket`. It is not single-use. ⚠️ The query-string fallback conflicts with §3.4.
- **Rooms:** each socket joins its own user-id room (server-assigned).
- **Events (complete list):**
  - Server emits `sos-alert` to donor rooms (`{sosId, bloodGroup, location, hospital, patientName, requestType, note?}`, `api.ts:698, 1063`).
  - Server emits `sos-accepted` to the patient room (`{donorId, donorName}`, `api.ts:834`).
  - Client listens: `sos-alert`, `sos-accepted`, `connect`, `disconnect`.
  - **No** cancelled, expired, updated or location events exist.

## SOS workflow (current state machine)

```
POST /sos (patient; needs saved location; max 1 active per 5 min)
  → donors: role donor, avail 'Available', $near ≤ 15 km, limit 25 → blood-compatible → scored → top 5
  → SOSAlert{status: active, expiresAt +10 min, escalateAt +30 s}
  → notify: socket sos-alert + push + email + SMS/WhatsApp (Twilio mocked unless configured)
POST /sos/respond (donor): atomic; 'accepted' → status resolved, acceptedDonor, donor avail→'Maybe', patient gets sos-accepted
                          'rejected' → recorded (direct request → expired)
sweeper (15 s): escalateAt passed → WhatsApp HOSPITAL_PHONE (if set) → escalated; expiresAt passed → expired (silent, no event)
```

Gaps:
- There is no cancel or complete.
- `dispatched` is never set.
- **Eligibility (last donation interval) is not checked anywhere in SOS matching.**
- Accepting doesn't record a Donation.
- The 90-day interval is hardcoded in `donorStats.ts:14`.
- Two last-donation fields exist: `User.lastDonated` and `DonorProfile.lastDonationDate`.

## Matching (rule-based)

There are **three different scoring formulas**:
1. `utils/scoring.ts`, used by `/match` and SOS: distance 0.4 (linear to 50 km) + availability 0.3 + recency 0.2 (days since donation / 90) + response rate 0.1 (`User.score/100`).
2. `services/scoring.ts`: an adapter onto (1).
3. `/donors/nearby` (`api.ts`), inline: compatibility 0.4 + distance 0.3 + donation count 0.2 + availability 0.1.

Hard filters: compatibility (`utils/bloodCompatibility.ts`) and availability. **No eligibility filter.**

## AI service (`ai-service/app.py`, port 5001)

- **Routes:**
  - `GET /api/ml/health` (public, reports model files).
  - `POST /api/ml/predict` and `POST /api/ml/build-dataset`, both behind `X-API-Key` with a constant-time compare.
  - `POST /api/chat`.
- **Models** (lazy-loaded from `backend/ml-data`, feature order in `model_metadata.json`):

| key | file | features | metrics (from metadata) |
|---|---|---|---|
| binary | anemia_binary.joblib | Gender, Hemoglobin, MCH, MCHC, MCV | test_acc 1.0, n=1421 |
| type | anemia_type.joblib | WBC, LYMp, NEUTp, LYMn, NEUTn, RBC, HGB, HCT, MCV, MCH, MCHC, PLT, PDW, PCT | test_acc 0.9883, n=1281, 9 classes |
| hgb | hgb_regressor.joblib | age, sex, rbc, pcv, mcv, mch, mchc, rdw, tlc, plt__per_mm3 | R² 0.9372, MAE 0.3709, n=364 |
| thal | thal_screener.joblib | age, sex, rbc, hemoglobin, mcv, mch, mchc, rdw | acc 0.8845, sens 0.8032, spec 0.8115 @ threshold 0.2, n=13025 |

- **SHAP is not installed and not implemented.**
- **Chat:** OpenAI-compatible client. Configured for Gemini (`gemini-3.8-flash`), but `OPENAI_API_KEY` is **empty** (waiting for your key), so chat returns its built-in fallback.

## Existing tests (run during this audit, output below)

| Package | Result |
|---|---|
| backend jest | **19/19 pass** (2 suites: auth routes, push service) |
| backend tsc | 0 errors |
| web `next build` | **PASS**, 21 routes, TypeScript clean |
| web eslint | 7 errors + 1,612 warnings, **all in vendored `public/pdf.worker.min.mjs`**; app source: 0 errors, 3 warnings (`MapComponent.tsx:46`) |
| web unit tests | **none exist** |
| ai-service tests | **none exist** |
| mobile tsc / eslint | 0 errors / 0 problems |

**Known-bad baseline:** the vendored-file lint noise; the 3 MapComponent hook warnings; the Mongoose deprecation warning for the `new: true` option on `findOneAndUpdate` (`api.ts` PATCH `/me/profile`, PUT `/users/:id`).

## Baseline security probes (running backend)

```
status expect     probe
403  expect 403  OK   patient → GET /users (admin)
403  expect 403  OK   patient → GET /admin/stats
403  expect 403  OK   donor → POST /sos (patient-only)
403  expect 403  OK   patient → POST /sos/respond (donor-only)
200  expect 403  GAP  patient → GET /donor/dashboard (donor data)
200  expect 403  GAP  patient → GET /donor/history
500  expect 403  GAP  patient → GET /donor/export-csv  {"error":"Failed to generate CSV"}
400  expect 400  OK   register with role=admin  {"error":"Invalid option: expected one of \"patient\"|\"donor\""}
401  expect 401  OK   forged JWT (wrong signature)
```

## Dead / mock data currently shipping

| Where | What |
|---|---|
| `frontend/.../donor/page.tsx:28-31` | Initial SOS list = 2 fake alerts ("Rohan M.", "Anita V.", ids `demo1`/`demo2`) |
| `frontend/.../donor/page.tsx:36` | `defaultDonationHistory`: a brand-new donor sees 5 fake donation rows (AIIMS Delhi, Safdarjung, …). Found during the M0 browser check |
| `frontend/.../donor/achievements/page.tsx:252` | Fallback leaderboard of fake names (Priya K., Vikram M., …) |
| `frontend/.../patient/ai-assistant/page.tsx:25` | Greeting hardcoded "Hello Rohan!" |
| `frontend/.../patient/predictions/page.tsx:106-135` | `patientProfile` defaults (age 24, AIIMS Delhi, …) seed the form; `hbData` is a hardcoded Hb trend chart |
| `backend/src/routes/api.ts:990, 1010` | `/match` silently falls back to `data/mockDonors.ts` when the DB has no donors |
| `backend /seed` | Dev-only (gated by NODE_ENV + `ALLOW_SEED_DATA`), acceptable |

## Gate 0 evidence

**1. Web app starts**
```
> next dev -p 3010
▲ Next.js 16.2.6 (Turbopack)
- Local:         http://localhost:3010
✓ Ready in 371ms
GET / -> HTTP 200; GET /login -> HTTP 200
```
**2. Backend health**
```
✅ Connected to MongoDB Atlas
{"status":"ok","service":"ThalAI Connect API","version":"1.0.0","db":"connected"}  (HTTP 200)
```
**3. AI service loads models** (a real prediction forces all 4 to load)
```
GET /api/ml/health → {"dataset_builder":true,"models":{"binary":true,"hgb":true,"thal":true,"type":true}}
POST /api/ml/predict → anemiaBinary "Anemia", anemiaType "Iron deficiency anemia", predictedHemoglobin 9.66,
  thalassaemiaScreen {"flagged": true, "likelyType": "Beta Thalassaemia", "riskProbability": 0.9954,
  "disclaimer": "CBC-based screening only — not a diagnosis. Confirm with HPLC."}
POST /api/ml/predict {gender only} → 400 {"error":"age is required"};  no API key → 401
```
**4. Baseline tests:** see the table above (backend 19/19; build pass; lint noise isolated to a vendored file).

**Gate 0: PASSED.**
