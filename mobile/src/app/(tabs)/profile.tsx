import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { BloodGroupPicker } from '@/components/BloodGroupPicker';
import { Button, Card, Notice, Pill, Screen } from '@/components/ui';
import { api, errorMessage, type Achievements } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { colors, space, type, type BloodGroup } from '@/lib/theme';
import { useAuth } from '@/state/auth';

const PUSH_LABEL: Record<string, { label: string; tone: 'success' | 'warning' | 'neutral' }> = {
  registered: { label: 'On', tone: 'success' },
  denied: { label: 'Off', tone: 'warning' },
  error: { label: 'Error', tone: 'warning' },
  simulator: { label: 'Needs a real phone', tone: 'neutral' },
  'expo-go': { label: 'Not in Expo Go', tone: 'neutral' },
  'no-project': { label: 'Not configured', tone: 'neutral' },
  unknown: { label: 'Checking…', tone: 'neutral' },
};

export default function ProfileScreen() {
  const { user, pushStatus, locationStatus, updateProfile, signOut } = useAuth();
  const [achievements, setAchievements] = useState<Achievements | null>(null);
  const [savingGroup, setSavingGroup] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    api<Achievements>('/donor/achievements')
      .then((a) => active && setAchievements(a))
      .catch(() => undefined); // non-critical
    return () => {
      active = false;
    };
  }, []);

  const changeGroup = (group: BloodGroup) => {
    if (group === user?.bloodGroup) return;
    const apply = async () => {
      setSavingGroup(true);
      setError(null);
      try {
        await updateProfile({ bloodGroup: group });
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setSavingGroup(false);
      }
    };
    // Changing an existing blood group changes who you're matched to — confirm.
    if (!user?.bloodGroup) return void apply();
    Alert.alert('Change blood group?', `You'll be matched to patients as ${group} instead of ${user.bloodGroup}.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Change', onPress: () => void apply() },
    ]);
  };

  const confirmSignOut = () => {
    Alert.alert('Sign out?', 'This phone will stop receiving emergency alerts for your account.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          setSigningOut(true);
          await signOut();
        },
      },
    ]);
  };

  const push = PUSH_LABEL[pushStatus] ?? PUSH_LABEL.unknown;
  const badges = achievements?.badges ?? [];

  return (
    <Screen>
      <View style={{ gap: 2, marginTop: space.sm }}>
        <Text style={type.title}>{user?.name ?? 'Profile'}</Text>
        <Text style={type.caption}>{user?.email}</Text>
        {user?.phone ? <Text style={type.caption}>{user.phone}</Text> : null}
      </View>

      <Card>
        <Text style={type.heading}>Blood group</Text>
        <BloodGroupPicker value={user?.bloodGroup} onChange={changeGroup} disabled={savingGroup} />
        {error ? <Notice tone="brand" title="Could not save" body={error} /> : null}
      </Card>

      <Card>
        <Text style={type.heading}>Badges</Text>
        {badges.length === 0 ? (
          <Text style={type.caption}>Complete your first donation to earn “First Drop”.</Text>
        ) : (
          <View style={styles.badges}>
            {badges.map((b) => (
              <Pill key={b} label={b} tone="brand" icon="ribbon" />
            ))}
          </View>
        )}
      </Card>

      <Card>
        <Text style={type.heading}>This device</Text>
        <Row icon="notifications-outline" label="Emergency notifications">
          <Pill label={push.label} tone={push.tone} />
        </Row>
        <Row icon="location-outline" label="Location shared">
          <Pill
            label={locationStatus === 'shared' || user?.hasLocation ? 'Yes' : 'No'}
            tone={locationStatus === 'shared' || user?.hasLocation ? 'success' : 'warning'}
          />
        </Row>
        <Row icon="server-outline" label="Server">
          <Text style={[type.caption, { flexShrink: 1 }]} numberOfLines={1}>
            {API_URL || 'not set'}
          </Text>
        </Row>
      </Card>

      <Button title="Sign out" variant="danger" icon="log-out-outline" onPress={confirmSignOut} loading={signingOut} />
    </Screen>
  );
}

function Row({ icon, label, children }: { icon: keyof typeof Ionicons.glyphMap; label: string; children: ReactNode }) {
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={18} color={colors.muted} />
      <Text style={[type.body, { flex: 1 }]}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
