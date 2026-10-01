# ThaiConnect Donor (mobile app)

React Native app for **blood donors**, built with Expo (SDK 57) and Expo Router. Patients and admins keep using the web dashboard in `frontend/`. Both clients talk to the same Express backend.

The app exists for one reason: **an SOS must reach a donor whose app is closed.** The web app can only alert donors who have a browser tab open. The mobile app gets a push notification with **Accept / Decline** buttons on the lock screen.

## What the donor can do

| Screen | What it does | Backend |
|---|---|---|
| Sign up / Sign in | Donor-only accounts, blood group chosen at sign-up | `POST /api/auth/register`, `/auth/login` (with `X-Client-Type: mobile`) |
| Home | Availability toggle (Available / Busy / Offline), eligibility countdown, impact stats, open SOS requests | `PATCH /api/me/profile`, `GET /api/donor/dashboard` |
| Alerts | Live list of SOS and direct requests near the donor | `GET /api/donor/sos-alerts` + Socket.IO `sos-alert` |
| SOS detail | Blood group, hospital, distance, time left, Accept / Decline, directions after accepting | `POST /api/sos/respond` |
| History | Donation history and top donors | `GET /api/donor/history`, `/donor/leaderboard` |
| Profile | Blood group, badges, device status, sign out | `GET /api/donor/achievements` |

## How an SOS reaches the phone

```
Patient (web) ── POST /api/sos ──▶ Backend
                                   │ 1. finds compatible, Available donors within 15 km
                                   │ 2. Socket.IO  → donors with the app open (instant, in-app)
                                   │ 3. Expo push  → every registered phone (app closed or open)
                                   │ 4. email      → fallback
                                   ▼
            Phone shows: "🚨 Emergency: B+ blood needed" [Accept] [Decline]
                                   │
         Accept → app opens on the request and accepts it (POST /api/sos/respond)
         Decline → declined without opening the app
         Tap     → app opens on the request details
```

Every push attempt is recorded on the SOS (`deliveryLogs`, channel `push`), so the admin **SOS logs** page shows whether each donor's phone was reached.

## Run it locally

Prerequisites: Node 20+, the backend running (`cd ../backend && npm run dev`, port 5002), and a phone with **Expo Go** or a development build (see below).

```bash
cd mobile
npm install
npx expo start
```

- **Phone on the same Wi-Fi as your computer:** no configuration needed. The app finds the backend at `http://<your computer's IP>:5002`.
- **Deployed backend:** copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL`.

Scan the QR code with the camera (iOS) or Expo Go (Android).

### Expo Go vs a development build

| | Expo Go | Development build |
|---|---|---|
| Sign in, alerts, live socket updates, accept/decline in the app | ✅ | ✅ |
| **Push notifications** | iOS only | ✅ iOS and Android |
| Setup | none | EAS account (free) |

Since SDK 53, **Expo Go on Android cannot receive push notifications**. For the full push demo on Android you need a development build. Run `npx expo start --go` to force Expo Go if the dev-client screen appears.

## Enable push notifications (one-time setup)

These steps need your own accounts, so they can't be committed to the repo.

1. **Link an EAS project.** This gives the app a `projectId`, which Expo push tokens require:
   ```bash
   npx eas-cli@latest login
   npx eas-cli@latest init
   ```
   This writes `expo.extra.eas.projectId` into `app.json`. Until then, the app shows "Push not configured in this build".

2. **Android: add Firebase Cloud Messaging credentials.**
   - Create a Firebase project and add an Android app with package `com.thaiconnect.donor`.
   - Download `google-services.json` into `mobile/` and add `"googleServicesFile": "./google-services.json"` under `expo.android` in `app.json`.
   - Upload an FCM V1 service-account key to EAS (`npx eas-cli@latest credentials`).
   - Guide: https://docs.expo.dev/push-notifications/fcm-credentials/

3. **iOS:** requires a paid Apple Developer account. EAS generates the push key during the first iOS build.

4. **Build and install a development build:**
   ```bash
   npx eas-cli@latest build --profile development --platform android
   ```
   Install the APK from the link EAS prints, then run `npx expo start`.

5. **Backend:** nothing to configure. `EXPO_ACCESS_TOKEN` is only needed if you turn on "enhanced push security" in the Expo dashboard.

## Test the whole flow

1. Sign up in the app as a donor (for example B+) and allow notifications and location.
2. On the web, sign up as a patient with a compatible blood group, near the donor. Location comes from the browser.
3. Lock the phone. Send an SOS from the patient dashboard.
4. The phone shows the notification. Tap **Accept**, and the patient's dashboard shows that a donor accepted.

## Security notes

- The session JWT is kept in the iOS Keychain / Android Keystore (`expo-secure-store`) and sent as a Bearer header. Mobile sessions last 30 days, web sessions 24 hours. There is no server-side revocation yet, so a stolen mobile token stays valid until it expires.
- The backend returns the token in the response body **only** for requests marked `X-Client-Type: mobile`. The web keeps its httpOnly cookie.
- Socket tickets (60 s, `purpose: socket`) are refused as session tokens.
- A push token belongs to one account at a time. Signing in on a phone moves it to that account, and signing out removes it, so a shared phone never shows another person's medical alerts.
- Location is foreground-only and refreshed when the app opens. There is no background tracking.

## Project layout

```
src/
  app/                  Expo Router screens (every file is a route)
    _layout.tsx         providers, auth gate, notification routing
    login.tsx, register.tsx
    (tabs)/             Home, Alerts, History, Profile
    sos/[id].tsx        SOS detail, accept/decline
  state/                auth session, alerts + socket, notification routing
  lib/                  API client, push, location, secure storage, theme
  components/           UI primitives, SOS card, blood group picker
```

Checks: `npm run typecheck`, `npm run lint`, `npm run doctor`.
