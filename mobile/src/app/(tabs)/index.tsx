import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DeviceSetupNotices } from '@/components/DeviceSetupNotices';
import { SosCard } from '@/components/SosCard';
import { BloodBadge, Card, Notice, Pill, Screen, Segmented, Stat } from '@/components/ui';
import { api, errorMessage, type Availability, type DonorDashboard } from '@/lib/api';
import { firstName } from '@/lib/format';
import { colors, space, type } from '@/lib/theme';
import { useAlerts } from '@/state/alerts';
import { useAuth } from '@/state/auth';

const fetchStats = () => api<DonorDashboard>('/donor/dashboard');

const AVAILABILITY: { value: Availability; label: string }[] = [
  { value: 'Available', label: 'Available' },
  { value: 'Maybe', label: 'Busy' },
  { value: 'Offline', label: 'Offline' },
];

const AVAILABILITY_HINT: Record<Availability, string> = {
  Available: "You'll receive SOS alerts from patients within 15 km.",
  // The backend sets this automatically after you accept an SOS.
  Maybe: "You won't get new SOS alerts or appear in patients' donor search.",
  Offline: "You won't receive any requests until you switch back.",
};

export default function HomeScreen() {
  const { user, updateProfile } = useAuth();
  const { alerts, live, refresh: refreshAlerts } = useAlerts();
  const [stats, setStats] = useState<DonorDashboard | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [availError, setAvailError] = useState<string | null>(null);
  const [savingAvail, setSavingAvail] = useState(false);

  // Stats are secondary: on failure the rest of the screen stays usable.
  useEffect(() => {
    let active = true;
    fetchStats().then((s) => active && setStats(s)).catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    const [fresh] = await Promise.all([fetchStats().catch(() => null), refreshAlerts()]);
    if (fresh) setStats(fresh);
    setRefreshing(false);
  };

  const changeAvailability = async (avail: Availability) => {
    if (avail === user?.avail) return;
    setSavingAvail(true);
    setAvailError(null);
    try {
      await updateProfile({ avail });
    } catch (err) {
      setAvailError(errorMessage(err));
    } finally {
      setSavingAvail(false);
    }
  };

  const eligibleIn = stats?.daysUntilEligible ?? 0;
  const avail = user?.avail ?? 'Available';

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={type.caption}>{live ? '● Live' : '○ Connecting…'}</Text>
          <Text style={type.title}>Hi, {user ? firstName(user.name) : 'donor'}</Text>
        </View>
        <BloodBadge group={user?.bloodGroup} size="lg" />
      </View>

      <DeviceSetupNotices />

      {alerts.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <View style={styles.rowBetween}>
            <Text style={[type.heading, { color: colors.brandDark }]}>
              {alerts.length === 1 ? 'Someone needs blood now' : `${alerts.length} people need blood now`}
            </Text>
            {alerts.length > 2 ? (
              <Link href="/alerts" style={styles.link}>
                See all
              </Link>
            ) : null}
          </View>
          {alerts.slice(0, 2).map((alert) => (
            <SosCard key={alert._id} alert={alert} />
          ))}
        </View>
      ) : null}

      <Card>
        <View style={styles.rowBetween}>
          <Text style={type.heading}>Your availability</Text>
          {eligibleIn > 0 ? (
            <Pill label={`Eligible in ${eligibleIn} days`} tone="warning" icon="hourglass" />
          ) : (
            <Pill label="Eligible to donate" tone="success" icon="checkmark-circle" />
          )}
        </View>
        <Segmented options={AVAILABILITY} value={avail} onChange={changeAvailability} disabled={savingAvail} />
        <Text style={type.caption}>{AVAILABILITY_HINT[avail]}</Text>
        {availError ? <Notice tone="brand" title="Could not update" body={availError} /> : null}
      </Card>

      <Card>
        <Text style={type.heading}>Your impact</Text>
        <View style={styles.stats}>
          <Stat label="Donations" value={stats?.totalDonations ?? '–'} />
          <Stat label="Response rate" value={stats?.responseRate ?? '–'} />
          <Stat label="Impact points" value={stats?.impactPoints ?? '–'} />
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  stats: { flexDirection: 'row', gap: space.md },
  link: { fontSize: 14, fontWeight: '700', color: colors.brand },
});
