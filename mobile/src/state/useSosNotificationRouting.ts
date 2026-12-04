import { useRootNavigationState, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Notifications } from '@/lib/notifications';
import { ACCEPT_ACTION, DECLINE_ACTION, isSosData } from '@/lib/push';
import { useAlerts } from './alerts';
import { useAuth } from './auth';

// Turns a tapped SOS notification into navigation / a response:
//   tap body  → open that alert
//   Accept    → open that alert and accept it immediately
//   Decline   → decline without opening the app (if the OS runs our JS)
// useLastNotificationResponse covers both a cold start from the notification
// and taps while the app is running. A tap that arrives before sign-in is kept
// until the session is ready. In Expo Go (no push) there are no taps to handle.
const useLastNotificationResponse = Notifications?.useLastNotificationResponse ?? (() => null);

export function useSosNotificationRouting() {
  const { status } = useAuth();
  const { respond } = useAlerts();
  const router = useRouter();
  const navReady = !!useRootNavigationState()?.key;
  const lastResponse = useLastNotificationResponse();
  const handled = useRef(new Set<string>());

  useEffect(() => {
    if (!Notifications || !lastResponse || status !== 'signedIn' || !navReady) return;

    const { notification, actionIdentifier } = lastResponse;
    const key = `${notification.request.identifier}:${actionIdentifier}`;
    if (handled.current.has(key)) return;
    handled.current.add(key);

    const data = notification.request.content.data;
    if (!isSosData(data)) return;

    void Notifications.dismissNotificationAsync(notification.request.identifier).catch(() => undefined);
    void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);

    if (actionIdentifier === DECLINE_ACTION) {
      void respond(data.sosId, 'rejected');
      return;
    }
    router.push({
      pathname: '/sos/[id]',
      params: actionIdentifier === ACCEPT_ACTION ? { id: data.sosId, action: 'accept' } : { id: data.sosId },
    });
  }, [lastResponse, status, navReady, respond, router]);
}
