import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { space } from '@/lib/theme';
import { useAuth } from '@/state/auth';
import { Notice } from './ui';

// Everything that silently stops a donor from receiving SOS alerts, each with
// the fix. Renders nothing once the donor is fully reachable.
export function DeviceSetupNotices() {
  const { user, pushStatus, locationStatus, enablePush, enableLocation } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState<'push' | 'location' | null>(null);

  const run = async (which: 'push' | 'location') => {
    setBusy(which);
    const result = which === 'push' ? await enablePush() : await enableLocation();
    setBusy(null);
    // The OS won't show the dialog again after a denial; send them to Settings.
    if (result === 'denied') void Linking.openSettings();
  };

  const notices = [];

  if (user && !user.bloodGroup) {
    notices.push(
      <Notice
        key="blood"
        tone="brand"
        title="Add your blood group"
        body="Without it you can't be matched to any SOS."
        action={{ label: 'Set blood group', onPress: () => router.push('/profile') }}
      />,
    );
  }

  if (pushStatus === 'denied' || pushStatus === 'error') {
    notices.push(
      <Notice
        key="push"
        title="Emergency notifications are off"
        body="You'll only see SOS requests while the app is open."
        action={{ label: 'Turn on notifications', onPress: () => void run('push'), loading: busy === 'push' }}
      />,
    );
  } else if (pushStatus === 'no-project') {
    notices.push(
      <Notice
        key="push-config"
        tone="neutral"
        icon="construct"
        title="Push not configured in this build"
        body="Run `npx eas-cli init` in mobile/ to add the EAS project ID, then rebuild. Live alerts still work while the app is open."
      />,
    );
  } else if (pushStatus === 'simulator') {
    notices.push(
      <Notice
        key="push-sim"
        tone="neutral"
        icon="phone-portrait"
        title="Push needs a real phone"
        body="Simulators can't receive remote notifications. Live alerts still work while the app is open."
      />,
    );
  }

  if (locationStatus === 'denied' || locationStatus === 'error') {
    notices.push(
      <Notice
        key="location"
        title="Location is off"
        body="Patients are matched to donors within 15 km. Share your location so they can find you."
        action={{ label: 'Share location', onPress: () => void run('location'), loading: busy === 'location' }}
      />,
    );
  }

  if (notices.length === 0) return null;
  return <View style={{ gap: space.sm }}>{notices}</View>;
}
