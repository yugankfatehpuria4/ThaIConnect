# Phase 0: macOS `.app` feasibility (decision note)

**Date:** 2026-10-01 · **Status:** ✅ **Decided: Option C (Electron), approved by you on 2026-10-01.** Spike results are directly below; the original evaluation follows.

## Option C spike: tested results

Built on this Mac with Electron 44.5.1 and `@electron/packager` 20.3, ad-hoc signed (`codesign --sign -`), and launched with `open` (the same as double-clicking in Finder).

| Check | Result |
|---|---|
| Real `.app` bundle | ✅ `Contents/MacOS/ThalAIConnect-Donor` is `Mach-O 64-bit executable arm64`; `Info.plist` has `CFBundleIdentifier=com.thalaiconnect.donor` and location usage strings; `codesign --verify --deep --strict` passes; 289 MB |
| **Same React Native code as the phone app** | ✅ The Expo SDK 57 donor app, exported for web (react-native-web) and served from a private `app://donor` scheme, renders its login and sign-up screens. It first crashed because `expo-notifications` has no web implementation; giving notifications and storage `.web.ts` adapters fixed it. This is the brief's per-platform-adapter architecture. |
| Secure token storage | ✅ `safeStorage` (macOS Keychain-backed): encrypt/decrypt round-trip works and the file holds no plaintext |
| Reach the real backend | ✅ The renderer (origin `app://donor`) gets real API responses once the backend's `FRONTEND_ORIGIN` includes `app://donor`; other origins are still rejected |
| Live SOS over socket | ✅ Same ticket flow as the phone app, verified against the running backend (SOS received in real time, accept works) |
| Desktop notification | ⚠️ `Notification.isSupported()` is true, but macOS returned "Notifications are not allowed for this application" until you allow it in System Settings → Notifications |
| Location | ⚠️ `navigator.geolocation` timed out (90 s) without a fix. Next step: check whether macOS showed the location prompt for the ad-hoc-signed app, and check System Settings → Privacy & Security → Location Services. **Unresolved, carried into Phase 5.** |

**Architecture chosen:** one Expo/React Native codebase. Phones run it natively; the Mac `.app` runs the same screens and logic inside Electron through react-native-web. Platform-specific pieces (secure storage, notifications, location) sit behind small adapters: Electron `safeStorage` and native notifications on Mac, Expo modules on phones. On Mac, push = a local notification raised from the socket event, as the brief allows.

## Environment (measured on this Mac)

| Check | Result | Command |
|---|---|---|
| CPU | Apple silicon (`arm64`) ✅ | `uname -m` |
| macOS | 26.5 (25F71) ✅ | `sw_vers` |
| Xcode | **Not installed.** Only Command Line Tools; `xcodebuild` refuses to run ❌ | `xcode-select -p`, `xcodebuild -version` |
| Free disk | **16 GB** ❌ (Xcode + iOS platform + build caches need roughly 30–40 GB) | `df -h /` |
| CocoaPods / Rust | Not installed | `which pod cargo` |

The reference `FaceLock.app` you sent is a **native SwiftUI/AppKit** app (`Mach-O arm64`, links AppKit, SwiftUI, CoreML, Vision) built with **Xcode 26.6** on a different Mac (build machine 25G83). It confirms the target format: a real bundle with an executable, `Info.plist`, icon and resources.

## Option A: Expo iOS build run on Mac as "Designed for iPad" (preferred)

**Result: blocked by the environment, not ruled out.** Every iOS build path (`npx expo run:ios`, Xcode) needs full Xcode, which isn't installed and doesn't fit in 16 GB.

Verified without Xcode (`npx expo prebuild --platform ios --no-install` on the existing Expo SDK 57 app):
- ✅ The native iOS project generates cleanly (`ThaiConnectDonor.xcodeproj`, `Info.plist`, bundle id `com.thaiconnect.donor`, location usage string).
- ⚠️ `expo-notifications` adds the `aps-environment` entitlement. Remote push needs a team with the Push Notifications capability, which **requires the paid Apple Developer Program**. A free Apple ID (Personal Team) can't sign it. On a free account the Mac build needs push removed, using **local notifications fired from the socket event** instead, as the brief allows.
- ⚠️ `TARGETED_DEVICE_FAMILY = 1` (iPhone only). On a Mac that runs as a fixed-size iPhone window. For a resizable window, set `ios.supportsTablet: true`.
- ⚠️ The `expo-location` plugin adds "Always" location strings with generic text. They should be removed or rewritten, since the brief requires foreground-only by default.

Apple's documentation confirms that iOS apps run unmodified on Apple-silicon Macs, and that Core Location works without GPS (Wi-Fi positioning). Keychain works. PushKit notifications open the app in the foreground on macOS.

**Still unverified until Xcode is installed:** the build succeeds for the "My Mac (Designed for iPad)" destination; the exact `.app` output path; whether that `.app` launches from Finder outside Xcode, or needs an Xcode archive → "Copy App" export; and how secure-store, location and notification permission behave at runtime.

## Option B: `react-native-macos`

**Result: rejected (evidence below). It also needs Xcode, so it isn't a way around the blocker.**
- Latest `react-native-macos` is **0.83.0** (peer `react-native 0.83.10`, `npm view react-native-macos`). Expo SDK 57 ships **React Native 0.86.3**, so we'd have to leave the current Expo SDK.
- `expo-secure-store`, `expo-notifications` and `expo-location` list **no macOS support** in the SDK 57 docs (Android/iOS/tvOS/web only). Each would need a macOS replacement or a custom native module, and Expo Router support on macOS is unconfirmed.
- Estimated cost: a second native app to maintain. That's the opposite of the brief's "one codebase" goal.

## Option C: Electron or Tauri shell

**Result: the only option buildable on this Mac today.** Electron needs no Xcode, and `codesign` is in the Command Line Tools for ad-hoc signing. Tauri needs Rust, which isn't installed. Per the brief, this needs your explicit approval and only applies if A and B fail. A fails here only because Xcode is missing. It would reuse the TypeScript business logic but **not React Native or Expo**: the UI would be a separate web renderer.

## Recommendation

**Option A.** It's the only path that keeps one Expo codebase for iOS, Android and Mac, and produces a real `.app`. What degrades on Mac compared with a phone:

| Feature | Phone (dev build) | Mac "Designed for iPad" |
|---|---|---|
| Login, secure token storage (Keychain) | ✅ | ✅ expected |
| Live SOS over socket | ✅ | ✅ expected |
| Remote push (app closed) | ✅ (paid account for iOS; FCM for Android) | Paid account only; otherwise local notification from socket while running |
| Foreground location | ✅ GPS | ✅ Wi-Fi based, less precise |
| Background location | Optional | Not planned |

## Decision needed [GATE]

1. **Go with A.** You'd need to:
   - Free up about **40 GB** of disk.
   - Install **Xcode 26.x** from the App Store (needs your Apple ID) and open it once.
   - Install the iOS platform when Xcode prompts.
   - Run `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`.
   - Add your Apple ID in Xcode → Settings → Accounts.

   Then I run the real spike (hello + secure-store + location + notification permission as a Mac `.app`) and fill in the unverified items above.

   Also decide: **free Apple ID** (no remote push on Mac/iOS; local notifications instead) or **paid Developer Program** (push works).

   Alternative: the Mac that built `FaceLock.app` already has Xcode 26.6 and could do the build.
2. **Approve Option C** (Electron) if Xcode isn't possible. You get a Mac `.app` now, without the React Native codebase.
