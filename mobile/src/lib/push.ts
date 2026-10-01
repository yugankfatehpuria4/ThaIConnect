import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { api } from './api';
import { EAS_PROJECT_ID } from './config';
import { pushTokenStore } from './storage';

// Must match channelId / categoryId sent by backend/src/services/push.ts.
export const SOS_CHANNEL = 'sos';
export const SOS_CATEGORY = 'sos';
export const ACCEPT_ACTION = 'accept';
export const DECLINE_ACTION = 'decline';

export type SosNotificationData = { type: 'sos'; sosId: string; requestType: 'sos' | 'direct' };

export function isSosData(data: unknown): data is SosNotificationData {
  return !!data && typeof data === 'object' && (data as any).type === 'sos' && typeof (data as any).sosId === 'string';
}

// Show SOS banners even while the app is open — an emergency should never be
// silent just because the donor happens to be on another tab.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let configured = false;

// Android channel (importance, sound, vibration) and the Accept / Decline
// buttons shown on the notification. Idempotent; call once at startup.
export async function configureNotifications(): Promise<void> {
  if (configured) return;
  configured = true;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(SOS_CHANNEL, {
      name: 'Emergency SOS',
      description: 'Urgent blood requests from patients near you',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 400, 200, 400, 200, 400],
      lightColor: '#C8102E',
      sound: 'default',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }

  await Notifications.setNotificationCategoryAsync(SOS_CATEGORY, [
    { identifier: ACCEPT_ACTION, buttonTitle: 'Accept', options: { opensAppToForeground: true } },
    { identifier: DECLINE_ACTION, buttonTitle: 'Decline', options: { opensAppToForeground: false, isDestructive: true } },
  ]);
}

export type PushSetupResult =
  | { status: 'registered'; token: string }
  | { status: 'denied' }
  | { status: 'simulator' }
  | { status: 'no-project' }
  | { status: 'error'; message: string };

// Asks for permission (once), gets this device's Expo push token and registers
// it with the backend so SOS alerts reach the phone when the app is closed.
export async function registerForPush({ prompt }: { prompt: boolean }): Promise<PushSetupResult> {
  if (!Device.isDevice) return { status: 'simulator' };
  if (!EAS_PROJECT_ID) return { status: 'no-project' };

  try {
    await configureNotifications();

    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && prompt) {
      ({ status } = await Notifications.requestPermissionsAsync());
    }
    if (status !== 'granted') return { status: 'denied' };

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: EAS_PROJECT_ID });
    await api('/me/push-token', {
      method: 'POST',
      body: { token, platform: Platform.OS === 'ios' ? 'ios' : 'android' },
    });
    await pushTokenStore.set(token);
    return { status: 'registered', token };
  } catch (err) {
    return { status: 'error', message: err instanceof Error ? err.message : 'Push setup failed' };
  }
}

// Best effort: a signed-out phone should stop receiving another person's alerts.
export async function unregisterPush(): Promise<void> {
  const token = await pushTokenStore.get();
  if (!token) return;
  await api('/me/push-token', { method: 'DELETE', body: { token } }).catch(() => undefined);
  await pushTokenStore.clear();
}
