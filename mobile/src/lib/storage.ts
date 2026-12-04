import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// On a phone: Keychain (iOS) / Keystore-backed storage (Android). The session
// JWT lives here, never in AsyncStorage.
// On web (`expo start --web`, for testing): secure-store doesn't exist there,
// so the browser's localStorage is used instead. That is less protected than a
// phone's secure storage, so the web build is for development, not real users.
const SESSION_KEY = 'thaiconnect.session';
const PUSH_TOKEN_KEY = 'thaiconnect.pushToken';

const onWeb = Platform.OS === 'web';

function store(key: string) {
  return {
    get: async () => (onWeb ? localStorage.getItem(key) : SecureStore.getItemAsync(key)),
    set: async (value: string) => (onWeb ? localStorage.setItem(key, value) : SecureStore.setItemAsync(key, value)),
    clear: async () => (onWeb ? localStorage.removeItem(key) : SecureStore.deleteItemAsync(key)),
  };
}

export const sessionStore = store(SESSION_KEY);

// Remembered so sign-out can unregister exactly this device on the server.
export const pushTokenStore = store(PUSH_TOKEN_KEY);
