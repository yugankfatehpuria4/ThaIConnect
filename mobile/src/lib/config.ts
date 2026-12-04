import Constants from 'expo-constants';

// Backend base URL (the Express API, e.g. https://thaiconnect-api.onrender.com).
// Set EXPO_PUBLIC_API_URL in mobile/.env. In local development it can be left
// unset: we reuse the host Metro is served from (your computer's LAN IP) with
// the backend's fixed port, so a physical phone on the same Wi-Fi reaches it.
function resolveApiUrl(): string {
  const configured = (process.env.EXPO_PUBLIC_API_URL || '').trim();
  if (configured) return configured.replace(/\/$/, '');

  const metroHost = Constants.expoConfig?.hostUri?.split(':')[0];
  if (__DEV__ && metroHost) return `http://${metroHost}:5002`;

  // In a web browser (`expo start --web`) there is no Metro host: use the
  // page's own host, e.g. http://localhost:5002.
  if (__DEV__ && typeof window !== 'undefined' && window.location?.hostname) {
    return `http://${window.location.hostname}:5002`;
  }

  return '';
}

export const API_URL = resolveApiUrl();

// Expo push tokens are scoped to an EAS project. `npx eas-cli init` writes this
// into app.json (expo.extra.eas.projectId).
export const EAS_PROJECT_ID: string | undefined =
  Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
