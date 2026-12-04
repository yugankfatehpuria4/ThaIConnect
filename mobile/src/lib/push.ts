import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { api } from './api';
import { EAS_PROJECT_ID } from './config';
import { IN_EXPO_GO, Notifications } from './notifications';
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
// silent just because the donor happens to be on another tab. Phones only:
// Expo push doesn't exist in a web browser.
if (Notifications) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

let configured = false;

// Android channel (importance, sound, vibration) and the Accept / Decline
// buttons shown on the notification. Idempotent; call once at startup.
export async function configureNotifications(): Promise<void> {
  if (configured || !Notifications) return;
  configured = true;
  try {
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
  } catch {
    // A device that refuses notification setup still gets live alerts in the app.
    configured = false;
  }
}

export type PushSetupResult =
  | { status: 'registered'; token: string }
  | { status: 'denied' }
  | { status: 'simulator' }
  | { status: 'expo-go' }
  | { status: 'no-project' }
  | { status: 'error'; message: string };

// Asks for permission (once), gets this device's Expo push token and registers
// it with the backend so SOS alerts reach the phone when the app is closed.
export async function registerForPush({ prompt }: { prompt: boolean }): Promise<PushSetupResult> {
  // A simulator or a web browser can't get an Expo push token; the app shows
  // "Push needs a real phone". Live alerts still arrive while the app is open.
  if (!Device.isDevice || Platform.OS === 'web') return { status: 'simulator' };
  if (IN_EXPO_GO || !Notifications) return { status: 'expo-go' };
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
