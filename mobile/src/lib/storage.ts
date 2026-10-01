import * as SecureStore from 'expo-secure-store';

// Keychain (iOS) / Keystore-backed storage (Android). The session JWT lives
// here, never in AsyncStorage.
const SESSION_KEY = 'thaiconnect.session';
const PUSH_TOKEN_KEY = 'thaiconnect.pushToken';

export const sessionStore = {
  get: () => SecureStore.getItemAsync(SESSION_KEY),
  set: (token: string) => SecureStore.setItemAsync(SESSION_KEY, token),
  clear: () => SecureStore.deleteItemAsync(SESSION_KEY),
};

// Remembered so sign-out can unregister exactly this device on the server.
export const pushTokenStore = {
  get: () => SecureStore.getItemAsync(PUSH_TOKEN_KEY),
  set: (token: string) => SecureStore.setItemAsync(PUSH_TOKEN_KEY, token),
  clear: () => SecureStore.deleteItemAsync(PUSH_TOKEN_KEY),
};
