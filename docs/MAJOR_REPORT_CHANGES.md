# MAJOR report: what to change from the MINOR report

This compares the MINOR report (April 2026, web only) with the project as it is now (web + mobile app).
Each item says which MINOR section to change and what to write instead.

---

## A. Front matter

| Section | Change |
|---|---|
| Title page | Add mobile to the subtitle, e.g. *"AI-Powered Real-Time Blood Donation & Patient Support Platform — Web and Mobile"*. Change "April 2026" to the new submission date. |
| Certificate / Declaration | Say "Major Project". Fix "carried out by me" → "by us" (two authors). |
| Acknowledgments | Replace "his/her" with the supervisor's correct pronoun. Change "full-stack web development" to "full-stack and mobile app development". |
| Abstract | Rewrite (see section G). The current one says *Next.js 15*, *GPT-3*, *"five quick response stages"*, and lists SMS and location matching as future work. All of that has changed. Also fix the garbled text: "Next. Js", "Express. Also, js", "Socket, and iO". |
| Abbreviations | **Add:** APNs, CDN, CORS, FCM, GPS, HPLC, OSM, OSRM, RN (React Native), SDK, SRI, TTL, WebView. **Remove:** RAG, unless you add retrieval to the chat. |
| Keywords | Add *React Native, Expo, Mobile Application, Push Notifications, Geolocation, Leaflet/OpenStreetMap*. |
| List of Figures / Tables | Add the new figures and tables listed in section F. |

## B. Chapter 1 — Preamble

- **1.1 Introduction:** fix the factual errors.
  - "over 300 patients" should be about **1–1.5 lakh patients**. The abstract says 100,000, so the two must agree.
  - "up to 30 children born each year" should be about **10,000–15,000 a year**.
  - Transfusions are needed "every **2 to 4 weeks**", not "hours".
  - Change "full-stack, AI-augmented web platform" to "web and mobile platform".
  - Check every number against a cited source before you submit.
- **1.2 Problem Statement:** add one point: patients and donors are on their phones, not at a desk. A web-only system misses donors who are not logged in at the moment of an emergency.
- **1.3 Motivation:** add the move from web to mobile. Push alerts reach a donor whose phone is locked; GPS gives exact location.
- **1.4 Objectives:** keep the 6 MINOR objectives and add these:
  7. A cross-platform mobile app (Android, iOS) built with React Native and Expo, sharing one backend with the website.
  8. Offline SOS delivery: phone push notifications, email and SMS for donors who are not online.
  9. Map-based matching and routing: live GPS location, a donor map, and a drawn route to the donor (OpenStreetMap and OSRM).
  10. Secure sessions: server-side sessions with logout and revoke, account lockout, and role-based access tested on every route.
  11. Public emergency SOS without an account.

## C. Chapter 2 — Literature Review

- Add **2.x Mobile Health (mHealth) and Cross-Platform Frameworks**: React Native vs Flutter vs native, and why Expo was chosen (one TypeScript codebase, shared types with the web app).
- Add **2.x Push Notification Systems**: FCM and APNs through the Expo Push Service.
- Add **2.x Geospatial Matching**: MongoDB 2dsphere queries, OpenStreetMap, and OSRM routing.
- Section 2.5 still says "GPT-3.5". Write about LLMs in general, since the code now calls an OpenAI-compatible API: Groq (Llama 3.3 / GPT-OSS), OpenAI or xAI. If none is reachable, a built-in rule-based thalassaemia assistant answers.
- Update the research gap. The gap is now "no single **mobile + web** platform with real-time SOS, offline delivery, maps and ML screening".

## D. Chapter 3 — System Design and Architecture

- **3.1 / 3.2 Architecture:** it was 4 services; now it is 5 parts plus a shared package:
  1. Web client (Next.js 16)
  2. **Mobile client (React Native / Expo SDK 58)** — new
  3. Backend API + Socket.io (Node / Express 5 / TypeScript)
  4. AI service (Python / Flask)
  5. MongoDB Atlas
  6. **packages/shared:** the Zod schemas, types, socket event names and API client that both clients use — new
  - Add external services: Expo Push, SMTP email, SMS gateway or Twilio, OSRM, OpenStreetMap tiles, IP geolocation.
- Remove "supports live chatting of matched patients and donors". **In-app chat does not exist in the code.** Instead, the donor's phone number is shown once they accept.
- **Table 3.1 Technology Stack:** update it.

| Layer | MINOR | MAJOR |
|---|---|---|
| Web UI | Next.js 15, Tailwind v4 | **Next.js 16**, React 19, Tailwind v4 |
| Mobile | — | **React Native 0.88, Expo SDK 58, Expo Router, expo-notifications, expo-location, expo-secure-store, react-native-webview** |
| Backend | Node, Express, TS | **Express 5, TypeScript 6, Mongoose 9, Zod 4** |
| Maps | — | **Leaflet 2 (web), Leaflet 1.9 in WebView (mobile), OpenStreetMap tiles, OSRM routing** |
| Notifications | Socket.io only | **Socket.io + Expo Push + Email (Nodemailer) + SMS (Android SMS gateway / Twilio)** |
| ML | XGBoost, scikit-learn | XGBoost 3, scikit-learn 1.7, **4 models** (see E) |
| LLM | OpenAI GPT-3.5 | **OpenAI-compatible API (Groq Llama 3.3 / GPT-OSS, OpenAI, xAI) + rule-based fallback** |
| Auth | JWT | **JWT holding a server-side session id (revocable), HttpOnly cookie on web, SecureStore token on mobile, short-lived socket tickets** |
| Testing | Jest | **Jest + Supertest (151 tests), smoke, security and SOS-flow scripts** |

- **3.4 Database Design:** update the models.
  - The models now are **User, DonorProfile, SOSAlert, Donation, Achievement, Appointment, Session.**
  - "DonationHistory" is now **Donation**.
  - **Add Session** (one row per login; enables logout-everywhere and revoke) and **Appointment**.
  - User now stores a GeoJSON `location` (2dsphere index), `pushTokens` (ios/android) and availability (`Available / Maybe / Offline`). Fix "Available / Unavailable / In Recovery".
  - **SOSAlert statuses** are `active → dispatched → resolved → completed`, or `expired / cancelled`. Fix "PENDING / ACCEPTED / RESOLVED".
  - SOSAlert also stores `requestType` (sos / direct), `escalateAt` and `escalated`, and a **delivery log** per channel (socket, push, email, sms, whatsapp → sent / failed / skipped).
- **3.5 Diagrams:** redraw the architecture diagram with the mobile app, and redraw the SOS workflow with push, SMS and email plus escalation. Add the new diagrams in section F.

## E. Chapter 4 — Implementation

### 4.1 Web frontend
- Next.js 15 → 16.
- Add the map: Leaflet 2, "Locate me", "Pick on map", a drawn route with distance and time, and a Navigate button.
- Add the location fallback chain: live GPS → quick GPS → saved location → approximate IP location.
- Remove "chat with matched donors". Write "the patient sees the accepting donor's name and phone number" instead.
- All dashboards now show **real data only** (no sample or dummy numbers). Say so.

### NEW 4.x Mobile application (the main new chapter)
- Expo SDK 58 + Expo Router; protected routes by role (`Stack.Protected`). Donors see the donor tabs; patients see the patient tabs; admins are refused on mobile.
- **Donor app:** Home (availability toggle, live status), Alerts, SOS detail with a map to the patient and Accept, History, Profile.
- **Patient app:** Home (send SOS with confirmation, SOS in progress, count of donors near you, next transfusion), Donors (map + list, radius filter, "Available now", last donated, request blood), **Health (ML prediction)**, My SOS ("Donation received"), Profile.
- Push notifications: an Android notification channel, Expo push tokens saved to the server, and tapping a notification opens that SOS.
- Secure token storage (SecureStore) and GPS location (expo-location).
- Map in a WebView. Leaflet is loaded from the CDN with integrity (SRI) hashes, and popups are built from text so names cannot inject code.
- The same backend and the same shared types as the web app. Runs in Expo Go for testing; a development build is needed for push.

### 4.2 Backend
- Remove "Routes → Controllers → Services → Models" unless you add controllers. The code is **Routes → Services → Models**.
- **4.2.1 Authentication:** rewrite.
  - JWT signed HS256 with fixed issuer and audience. It carries a **session id** checked against the Session collection, so logout really ends the session.
  - Sessions can be listed and revoked.
  - Password rules: 8–128 characters, a letter and a digit.
  - **Lockout:** 5 failed logins lock the account for 15 minutes. Unknown emails take the same time, so they cannot be guessed.
  - Rate limits on auth, SOS and location.
  - Socket connections need a 60-second **socket ticket**.
- **Table 4.1 SOS API:** replace it. The endpoints in the MINOR report (`/sos/:id/accept`, `/sos/:id/resolve`, `/sos/active`) **do not exist**. The real ones are:

| Method | Endpoint | What it does |
|---|---|---|
| POST | /api/sos | Patient creates an SOS; matching + live, push, email and SMS alerts |
| POST | /api/sos/public | Emergency SOS without an account (guest session) |
| POST | /api/sos/respond | Donor accepts or declines; first accept wins |
| POST | /api/sos/:id/complete | Patient confirms the donation was received; recorded once (repeat taps are safe) |
| GET | /api/sos | The patient's own SOS list with the accepting donor |
| GET | /api/sos-alerts | Donor's incoming alerts |
| GET | /api/admin/sos-delivery-logs | Admin view of every delivery attempt |
| GET | /api/donors/nearby | Compatible available donors near a point (patient) |
| GET | /api/directions | Route between two points (OSRM) |
| GET | /api/location/approx | Approximate location from IP |

- **4.2.3 Donor matching:**
  - Search **15 km first, then 50 km**.
  - Filter by blood compatibility, availability, and the **90-day gap** since the last donation.
  - Rank with a score (distance, response history, reliability).
  - `/donors/nearby` only shows donors whose blood suits the patient, up to 750 km and 50 results.
- **4.2.4 Race condition:** keep, but use the real status names (active → dispatched).
- **NEW 4.2.5 Offline delivery and escalation:**
  - Donors who are not online get push, email and SMS.
  - Every attempt is logged on the SOS.
  - A background **sweeper** escalates or expires an unanswered SOS. Its state is stored in the database, so it survives a server restart (the old in-memory timer did not).
- **NEW 4.2.6 Gamification:** achievements, points and leaderboard (already in MINOR objective 6 but not described in the implementation).
- **NEW 4.2.7 Reports:** CSV and PDF export.

### 4.3 AI service — rewrite to match the trained models

| MINOR says | Code now |
|---|---|
| 2 models (Hb regressor, anemia classifier) | **4 models:** anemia yes/no, anemia type, Hb regressor, **thalassaemia screener** |
| Hb features: age, gender, RBC, PCV, MCV, MCH, MCHC, RDW | age, sex, RBC, PCV, MCV, MCH, MCHC, RDW, **TLC, platelets** (10 features) |
| Anemia classifier: 6 classes incl. "Thalassemia-Associated" | **9 classes:** Healthy, Iron deficiency, Leukemia, Leukemia with thrombocytopenia, Macrocytic, Normocytic hypochromic, Normocytic normochromic, Other microcytic, Thrombocytopenia (no thalassaemia class) |
| — | **Thalassaemia screener** (4 classes: Beta thal, HbE, Normal, Other). Flags when P(abnormal) ≥ 0.2 → "refer for HPLC", not a diagnosis |
| Saved with pickle | Saved with **joblib**; feature order and labels come from `model_metadata.json` |
| Endpoint `/predict/hb` | `/api/ml/predict` (Flask), called through backend `/api/patient/predictions/model`. If Flask is down, the backend's own clinical engine answers |
| GPT-3.5 chatbot | OpenAI-compatible API (Groq / OpenAI / xAI) with model fallback, plus a built-in rule-based assistant when no API is available |

## F. New figures and tables to add

- **Figures:**
  - Updated architecture with the mobile app.
  - Mobile navigation map (donor tabs vs patient tabs).
  - SOS sequence diagram: patient app → API → matching → socket / push / SMS / email → donor app → accept → patient notified.
  - Session-auth sequence (login → session → token → socket ticket).
  - Location fallback flowchart.
  - Mobile screenshots: login, register (role choice), donor home, SOS alert notification, SOS detail map, patient home, donors map, Health prediction, My SOS.
  - Web map with route.
  - Admin delivery logs.
- **Tables:**
  - Web vs mobile feature comparison.
  - Updated API table.
  - Updated ML metrics.
  - Test summary.
  - MINOR → MAJOR change summary.

## G. Chapter 5 — Results

- **Table 5.1 (Hb regressor):** update it from `model_metadata.json`.
  - Test **R² 0.937**, **MAE 0.371 g/dL**, 364 rows.
  - The MINOR report had validation R² 0.845, RMSE 0.939 and MAE 0.247.
  - Retrain and report RMSE too if you want the same columns.
- **Table 5.2 (anemia type):** test accuracy **0.988** on 9 classes (1,281 rows).
  - The training accuracy of 1.0 shows overfitting; mention it.
  - Recompute macro F1, precision and recall from `train_models.py`. Don't reuse the old numbers.
- **New table, thalassaemia screener:**
  - Accuracy **0.885**
  - **Sensitivity 0.803, specificity 0.812**
  - 13,025 rows
  - Threshold 0.2
- **Anemia yes/no model:** it shows 1.0 accuracy because Hb is one of its inputs. Say that it is close to a rule, not a learned result.
- **Known model limits to state honestly:**
  - "Predicted Hb" is an estimate of the *current* value, not a future one.
  - Hb ≥ 10 is still labelled "Mild".
  - Inputs have no range checks on the web form.
- **5.2 SOS performance:** re-measure on phones, not only on a local network. Report:
  - socket time to the donor app;
  - push delivery time;
  - first-accept-wins with two phones.
  - **Don't reuse "<300 ms" and "100% accuracy" unless you measure them again.**
- **5.4 Testing:** replace it with the real numbers.
  - **151 automated backend tests (Jest + Supertest, 9 suites):**
    - Auth and sessions.
    - **Role access on every route.**
    - Public SOS.
    - SOS completion.
    - Scoring.
    - Nearby donors.
    - Directions.
    - Push.
    - SOS messages.
  - **41 security probes:** expired, forged and wrong-audience tokens, lockout, CORS, rate limits.
  - **14-step end-to-end SOS flow.**
  - **7 web smoke checks.**
  - Type checks and lint clean on web, mobile and backend.
  - Mobile builds for Android, iOS and web.
  - **Manual testing on a real Android phone (Expo Go over a phone hotspot).**

## H. Chapter 6 — Conclusion and Future Scope

- **Conclusion:** add the mobile app, offline delivery, maps and routing, and secure sessions to the achievements.
- **Limitations:** remove the ones now solved and add the current ones.
  - Remove "No SMS/WhatsApp": SMS and Twilio are now in the code.
  - Remove "Incomplete geospatial visualization": maps now exist for patients and donors. An *admin* live map is still missing; keep that part.
  - Remove "Cross-platform mobile": done.
  - Add: push needs a development build (not Expo Go).
  - Add: no live chat yet.
  - Add: ML data is not from Indian patients.
  - Add: no app-store release yet.
- **Future scope:**
  - Keep OCR, clinical biomarkers (ferritin) and federated learning.
  - Add:
    - App-store release with EAS Build.
    - In-app patient–donor chat.
    - Admin live map.
    - Offline mode.
    - Hindi and regional languages.
    - Blood-bank stock integration (e-RaktKosh).
  - Note that item 6 in the MINOR report ("Cross-Platform Mobile Application Development") had the wrong paragraph pasted under it (federated learning text).

## I. References to add

- React Native docs.
- Expo docs (SDK 58, expo-notifications, expo-location).
- Expo Push Service / FCM / APNs.
- Leaflet.
- OpenStreetMap tile usage policy.
- OSRM (Luxen & Vetter, 2011).
- MongoDB geospatial queries.
- OWASP Authentication & Session Management cheat sheets.
- The datasets used in `backend/ml-data`.
- Update [4] to Next.js 16 and [5] to the LLM provider actually used.
- Drop [9] RAG unless used.

## J. Consistency checks before submitting

- One project name throughout. The report says **"ThalAI Connect"**, but the mobile app is named **"ThaiConnect"** in `mobile/app.json` (the folder is also ThaiConnect). Pick one.
- Every screenshot taken from the current build (the MINOR screenshots show the old UI and sample data).
- Every endpoint, status name and number in the text checked against the code.
