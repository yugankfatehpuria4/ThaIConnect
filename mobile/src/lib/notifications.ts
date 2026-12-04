import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

// Expo Go (the store app used for testing) can't receive remote push, and just
// loading expo-notifications there prints warnings. A web browser has no Expo
// push either. So the module is only loaded in a development or store build;
// everywhere else this is null and the app relies on live (WebSocket) alerts.
export const IN_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
export const PUSH_POSSIBLE = Platform.OS !== 'web' && !IN_EXPO_GO;

type NotificationsModule = typeof import('expo-notifications');

export const Notifications: NotificationsModule | null = PUSH_POSSIBLE
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('expo-notifications') as NotificationsModule)
  : null;
