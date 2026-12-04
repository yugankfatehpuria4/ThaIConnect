# Getting started

How to run ThalAI Connect on your own computer, from a fresh copy of the code to a working app. Follow the sections in order the first time. After that you only need [Start everything](#3-start-everything).

## What you are starting

ThalAI Connect has four parts. Three run on your computer, and the database lives in the cloud (or locally):

```
 Browser (web app)          Phone (Expo app)
 http://localhost:3010            │
        │  /api/* is forwarded    │  calls the API directly
        ▼                         ▼
 ┌──────────────────────────────────────┐        ┌───────────────────────┐
 │ backend/   Express + Socket.IO :5002 │──────▶│ ai-service/ Flask :5001│
 │ sign-in, SOS, donors, live updates   │  API  │ ML predictions, AI chat│
 └──────────────────────────────────────┘  key  └───────────────────────┘
        │
        ▼
   MongoDB (Atlas or local)
```

| Folder | What it is | Port |
|---|---|---|
| `frontend/` | Web app (Next.js): patient, donor and admin dashboards. Also the source of the desktop app. | 3010 |
| `backend/` | API server (Express + TypeScript): accounts, sessions, SOS, matching, notifications | 5002 |
| `ai-service/` | Python service: the XGBoost models and the AI assistant | 5001 |
| `mobile/` | Phone app (Expo / React Native) for donors and patients | Expo's own |
| `packages/shared/` | Code used by all of the above: blood-group rules, input checks, API client | (built automatically) |

## 1. Install the tools (once per computer)

| Tool | Version | Check with |
|---|---|---|
| Node.js | 20 or newer | `node -v` |
| Python | 3.10 or newer | `python3 --version` |
| Git | any | `git --version` |
| MongoDB | an [Atlas](https://www.mongodb.com/atlas) connection string, or MongoDB running locally | |

For the phone app you also need the **Expo Go** app on your phone (App Store / Play Store).

## 2. One-time project setup

Run these from the `ThaiConnect/` folder.

### 2.1 Install packages

```bash
cd backend && npm install && cd ..
cd frontend && npm install && cd ..
cd mobile && npm install && cd ..
```

Each `npm install` also builds `packages/shared` for you, so there is no separate step for it.

```bash
cd ai-service
python3 -m venv venv
venv/bin/pip install -r requirements.txt
cd ..
```

### 2.2 Create the settings files (`.env`)

Each service reads its settings from a `.env` file. Copy the examples, then fill them in:

```bash
cp backend/.env.example backend/.env
cp ai-service/.env.example ai-service/.env
cp frontend/.env.example frontend/.env.local
```

`.env` files hold secrets. They are already in `.gitignore`. Never commit them.

Make two random secrets:

```bash
openssl rand -hex 32
```

Run it twice. Then set:

| File | Setting | What to put |
|---|---|---|
| `backend/.env` | `MONGODB_URI` | Your Atlas connection string, or keep `mongodb://127.0.0.1:27017/thaiconnect` for a local MongoDB |
| `backend/.env` | `MONGODB_DB` | The database name inside it. Keep `thaiconnect`. If the backend can't reach the database it stops with a clear message; it never saves to another database instead. |
| `backend/.env` | `JWT_SECRET` | The first random secret (signs sign-in tokens) |
| `backend/.env` | `AI_SERVICE_API_KEY` | The second random secret |
| `ai-service/.env` | `AI_SERVICE_API_KEY` | **The same** second secret, so the backend may call the AI service |
| `ai-service/.env` | `OPENAI_API_KEY` | A Groq key from https://console.groq.com/keys, for the AI chat. Without it, chat gives a built-in fallback answer and everything else still works. |

Everything else can stay as it is for local development. WhatsApp/SMS settings are optional. Leave them empty and SOS still works through the app and live updates.

## 3. Start everything

One command starts all three services in one terminal:

```bash
./scripts/dev.sh
```

Wait until the `[web]` lines say **Ready**, then open **http://localhost:3010**. Press **Ctrl+C** once to stop everything.

<details>
<summary>Or start them one by one, in three terminals</summary>

```bash
cd backend && npm run dev
```

```bash
cd ai-service && venv/bin/python app.py
```

```bash
cd frontend && npm run dev
```

</details>

### Check it is running

| Open | You should see |
|---|---|
| http://localhost:5002/ | `{"status":"ok", ... "db":"connected"}`. `db: disconnected` means `MONGODB_URI` is wrong or MongoDB isn't reachable. |
| http://localhost:5001/api/ml/health | every model `true` |
| http://localhost:3010 | the landing page |

## 4. First use

1. **Create a patient and a donor.** Use two different browsers (or one normal and one private window), because each window holds one sign-in. Register one account as Patient and one as Donor.
2. **Allow location** when the browser asks. The SOS and the donor search need a real location. Nobody is placed at a made-up location.
3. **Try an SOS.** As the patient, press **Emergency SOS**. The donor's window shows the alert straight away. Donors are matched by blood group and distance.
4. **Make an admin (optional).** You can't sign up as admin. Sign up normally, then run:

   ```bash
   node scripts/make-admin.mjs you@example.com
   ```

   Sign in again and you get the admin dashboard.

> Signing in creates a **session** on the server. Logging out ends it everywhere, and changing your password signs out your other devices. Five wrong passwords in a row lock the account for 15 minutes.

## 5. The phone app

The backend must be running (step 3).

```bash
cd mobile
npm start
```

1. Install **Expo Go** on your phone (App Store / Play Store).
2. Scan the QR code with the camera (iPhone) or Expo Go (Android). **The phone must be on the same Wi-Fi as your computer.** The app then finds the backend on its own.
3. Sign in with a **donor or patient** account. Each sees their own screens: donors get SOS alerts, availability and history; patients get Emergency SOS, nearby donors, their SOS list (with "Donation received") and profile.

`npm start` opens the app in Expo Go. Pressing `a` (Android emulator) or `i` (iPhone simulator) needs Android Studio or Xcode installed, each over 10 GB of disk. Without them you get `spawn adb ENOENT`; use your phone instead.

**To try it in a browser instead of a phone:** press `w` in the Expo terminal (or run `npx expo start --web`), sign in with a donor account. Everything works except push notifications, which need a real phone. The web version is for testing: it keeps the sign-in in the browser's storage instead of the phone's secure storage.

Push notifications while the app is closed need a one-time Expo/Firebase setup. See [mobile/README.md](mobile/README.md).

## 6. The desktop app (Windows / macOS)

Not packaged yet (planned in [docs/unified/01-adr.md](docs/unified/01-adr.md)). The web app already builds as static files for it:

```bash
cd frontend
DESKTOP_EXPORT=1 npx next build
```

## 7. Check that nothing is broken

Run these before you commit. They are the same checks recorded in [docs/unified/progress.md](docs/unified/progress.md).

| What | Command | Needs services running? |
|---|---|---|
| Shared package tests | `cd packages/shared && npm run build && npm test` | no |
| Backend tests (access rules, sign-in, SOS) | `cd backend && npm test` | no |
| Backend type check | `cd backend && npx tsc --noEmit` | no |
| Web production build | `cd frontend && npm run build` | no (stop `npm run dev` first, both use `.next/`) |
| Mobile type check | `cd mobile && npx tsc --noEmit` | no |
| Whole-stack smoke test | `node scripts/web-smoke.mjs` | yes, all three |
| SOS flow end to end (SOS → live alert → accept → donation recorded) | `node scripts/sos-flow.mjs` | yes, the backend |
| Security probes | `node scripts/security-probes.mjs` | yes, the backend |

The last three create throwaway `@test.local` accounts and delete them when they finish.

## 8. When something goes wrong

| Problem | Fix |
|---|---|
| `Port 5002 is already in use` | An old copy is still running. Find it with `lsof -nP -iTCP:5002 -sTCP:LISTEN`, then stop it with `kill <PID>`. |
| Backend says `db: disconnected` | Check `MONGODB_URI`. On Atlas, allow your IP under **Network Access**. |
| Predictions fail with 401 | `AI_SERVICE_API_KEY` is not the same in `backend/.env` and `ai-service/.env`. |
| "Your session has ended. Please sign in again." | You logged out elsewhere, changed your password, or the session expired (24 h on the web, 30 days on the phone). Sign in again. |
| "Too many failed sign-in attempts" | Wait 15 minutes. Five wrong passwords lock the account. |
| "Too many attempts" from the server | The per-computer sign-in limit (20 per 15 min). Wait, or restart the backend during development. |
| Phone app can't reach the server | Same Wi-Fi as the computer? Backend running? Is a firewall blocking port 5002? |
| Web build: `Can't resolve '@thalai/shared'` | Run `npm install` in `frontend/` again (it rebuilds the shared package). |

## 9. Where to find things in the code

| You want to change... | Look in |
|---|---|
| Blood-group compatibility, input rules (passwords, SOS form) | `packages/shared/src/logic/`, `packages/shared/src/validation/` |
| An API endpoint | `backend/src/routes/<feature>.ts`: `auth`, `sos`, `donors`, `patient`, `admin`, `ai`, `donorStats`. `routes/api.ts` only combines them. |
| Who may call a route, sign-in checks | `backend/src/middleware/auth.ts` (rate limits: `middleware/rateLimits.ts`) |
| Sign-in sessions | `backend/src/services/sessions.ts`, `backend/src/models/Session.ts` |
| Donor matching and ranking | `backend/src/services/scoring.ts` (the formula), `services/matchingService.ts`; the SOS donor search is `findSosDonors` in `routes/sos.ts` |
| SOS expiry and escalation | `backend/src/services/sosSweeper.ts` |
| WhatsApp / SMS / push messages | `backend/src/services/notify.ts`, `sosMessages.ts`, `push.ts` |
| A web page | `frontend/src/app/<path>/page.tsx` (the folder path is the URL) |
| Shared web pieces (sidebar, SOS popup, map) | `frontend/src/components/` |
| ML models and the AI chat | `ai-service/app.py`, model files in `backend/ml-data/` |
| Phone app screens | `mobile/src/app/` (the file path is the screen route) |
| The donor map (Leaflet 2) and its map pictures | `frontend/src/components/MapComponent.tsx`; change the picture provider with `NEXT_PUBLIC_MAP_TILE_URL` / `NEXT_PUBLIC_MAP_TILE_CREDIT` in `frontend/.env.local` |
| Road routes on the map | `backend/src/routes/directions.ts` (OSRM; set `ROUTING_URL` in `backend/.env` to use your own server) |
| Who may call which endpoint | the `EXPECTED_ROLES` list in `backend/src/__tests__/access.test.ts` |
