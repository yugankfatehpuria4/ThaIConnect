import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { configureNotifications } from '@/lib/push';
import { colors } from '@/lib/theme';
import { AlertsProvider } from '@/state/alerts';
import { AuthProvider, useAuth } from '@/state/auth';
import { useSosNotificationRouting } from '@/state/useSosNotificationRouting';

export default function RootLayout() {
  useEffect(() => {
    void configureNotifications();
  }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <SessionScope>
          <StatusBar style="dark" />
          <View style={styles.page}>
            <View style={styles.frame}>
              <RootStack />
            </View>
          </View>
        </SessionScope>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

// On a phone the app fills the screen. In a desktop browser it would stretch
// across the whole window, so there it is shown at phone width, centred.
const onWeb = Platform.OS === 'web';
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: onWeb ? '#E9E5E3' : colors.bg },
  frame: onWeb
    ? {
        flex: 1,
        width: '100%',
        maxWidth: 480,
        alignSelf: 'center',
        backgroundColor: colors.bg,
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderColor: colors.border,
        boxShadow: '0 0 24px rgba(0, 0, 0, 0.08)',
      }
    : { flex: 1 },
});

// Remounts the alerts state whenever the session starts or ends.
function SessionScope({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  return <AlertsProvider key={status === 'signedIn' ? 'session' : 'none'}>{children}</AlertsProvider>;
}

// Opens or answers an SOS when its push notification is tapped. Phones only:
// a web browser has no Expo push notifications to tap.
function SosNotificationRouting() {
  useSosNotificationRouting();
  return null;
}

function RootStack() {
  const { status, user } = useAuth();

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  // Each role sees only its own screens: donors the (tabs) group and the SOS
  // detail, patients the patient/ tabs. Until the profile has loaded (e.g. a
  // session restored offline) a signed-in user is treated as a donor, the
  // app's original audience.
  const signedIn = status === 'signedIn';
  const isPatient = signedIn && user?.role === 'patient';
  const isDonor = signedIn && !isPatient;
  return (
    <>
      {Platform.OS !== 'web' && <SosNotificationRouting />}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Protected guard={isDonor}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="sos/[id]"
            options={{
              headerShown: true,
              title: 'Emergency request',
              headerTintColor: colors.brand,
              headerTitleStyle: { color: colors.text },
              headerBackTitle: 'Back',
            }}
          />
        </Stack.Protected>
        <Stack.Protected guard={isPatient}>
          <Stack.Screen name="patient" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" />
          <Stack.Screen name="register" />
        </Stack.Protected>
      </Stack>
    </>
  );
}
