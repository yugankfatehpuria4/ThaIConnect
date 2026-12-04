import { Tabs } from 'expo-router';
import { tabIcon } from '@/components/TabIcon';
import { colors } from '@/lib/theme';

// The patient's tabs. Donors use the tabs in app/(tabs); app/_layout.tsx
// shows each signed-in user only their own role's screens.
export default function PatientTabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: tabIcon('home-outline', 'home'),
        }}
      />
      <Tabs.Screen
        name="donors"
        options={{
          title: 'Donors',
          tabBarIcon: tabIcon('people-outline', 'people'),
        }}
      />
      <Tabs.Screen
        name="health"
        options={{
          title: 'Health',
          tabBarIcon: tabIcon('pulse-outline', 'pulse'),
        }}
      />
      <Tabs.Screen
        name="requests"
        options={{
          title: 'My SOS',
          tabBarIcon: tabIcon('medkit-outline', 'medkit'),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: tabIcon('person-circle-outline', 'person-circle'),
        }}
      />
    </Tabs>
  );
}
