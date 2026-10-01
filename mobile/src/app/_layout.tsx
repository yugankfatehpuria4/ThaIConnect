import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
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
          <RootStack />
        </SessionScope>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

// Remounts the alerts state whenever the session starts or ends.
function SessionScope({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  return <AlertsProvider key={status === 'signedIn' ? 'session' : 'none'}>{children}</AlertsProvider>;
}

function RootStack() {
  const { status } = useAuth();
  useSosNotificationRouting();

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  const signedIn = status === 'signedIn';
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={signedIn}>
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
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
      </Stack.Protected>
    </Stack>
  );
}
