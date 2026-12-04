import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { DonorMap } from '@/components/DonorMap';
import { alertDistanceKm } from '@/components/SosCard';
import { BloodBadge, Button, Card, EmptyState, Notice, Pill, Screen } from '@/components/ui';
import type { SosAlert } from '@/lib/api';
import { minutesLeft, timeAgo } from '@/lib/format';
import { useCurrentCoords } from '@/lib/location';
import { colors, space, type } from '@/lib/theme';
import { useAlerts } from '@/state/alerts';

type Phase = 'idle' | 'accepting' | 'declining' | 'accepted' | 'declined';

function openDirections(alert: SosAlert) {
  const [lng, lat] = alert.location.coordinates;
  const label = encodeURIComponent(alert.hospital || 'Patient location');
  const url =
    Platform.OS === 'ios'
      ? `http://maps.apple.com/?daddr=${lat},${lng}&q=${label}`
      : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  void Linking.openURL(url);
}

export default function SosDetailScreen() {
  const { id, action } = useLocalSearchParams<{ id: string; action?: string }>();
  const router = useRouter();
  const { findAlert, refresh, respond, loading } = useAlerts();
  // Your live position, followed while this screen is open (for the map and distance).
  const me = useCurrentCoords({ follow: true });

  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [fetched, setFetched] = useState(false);
  const autoAccepted = useRef(false);

  const alert = findAlert(id);
  const checked = !!alert || fetched;

  // Opened from a notification: the list may not have this alert yet.
  useEffect(() => {
    if (findAlert(id)) return;
    void refresh().finally(() => setFetched(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const accept = async () => {
    setPhase('accepting');
    setError(null);
    const result = await respond(id, 'accepted');
    if (result.ok) return setPhase('accepted');
    setError(result.message);
    setPhase('idle');
  };

  const decline = async () => {
    setPhase('declining');
    setError(null);
    const result = await respond(id, 'rejected');
    if (result.ok) {
      setPhase('declined');
      router.back();
      return;
    }
    setError(result.message);
    setPhase('idle');
  };

  // "Accept" pressed on the notification itself: the donor already saw the
  // blood group and hospital there, so accept straight away.
  useEffect(() => {
    if (action === 'accept' && alert && !autoAccepted.current && phase === 'idle' && alert.status !== 'resolved') {
      autoAccepted.current = true;
      void accept();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action, alert]);

  if (!alert) {
    return (
      <Screen edges={['bottom']}>
        {!checked || loading ? (
          <ActivityIndicator color={colors.brand} style={{ marginTop: space.xxl }} />
        ) : (
          <>
            <EmptyState
              icon="checkmark-done-circle-outline"
              title="This request is closed"
              body="Another donor accepted it, or it expired. Thank you for responding."
            />
            <Button title="Back to alerts" variant="secondary" onPress={() => router.replace('/alerts')} />
          </>
        )}
      </Screen>
    );
  }

  const km = alertDistanceKm(alert);
  const accepted = phase === 'accepted' || alert.status === 'resolved';
  const busy = phase === 'accepting' || phase === 'declining';

  return (
    <Screen edges={['bottom']}>
      {accepted ? (
        <Notice
          tone="success"
          icon="heart"
          title="You're confirmed. Thank you!"
          body="The patient has been notified that you're on your way. Head to the hospital below."
        />
      ) : null}

      <Card style={{ alignItems: 'center', gap: space.sm }}>
        <BloodBadge group={alert.bloodGroup} size="lg" />
        <Text style={[type.heading, { textAlign: 'center' }]}>{alert.bloodGroup} blood needed</Text>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {alert.requestType === 'direct' ? (
            <Pill label="Requested you directly" tone="brand" icon="person" />
          ) : (
            <Pill label="Emergency SOS" tone="brand" icon="flash" />
          )}
          {!accepted ? <Pill label={`${minutesLeft(alert.expiresAt)} min left`} tone="warning" icon="timer-outline" /> : null}
        </View>
      </Card>

      <Card>
        <Detail icon="business-outline" label="Hospital" value={alert.hospital || 'Not specified'} />
        <Detail icon="person-outline" label="Patient" value={alert.patientId?.name || 'Patient'} />
        {km !== null ? <Detail icon="navigate-outline" label="Distance" value={`${km.toFixed(1)} km from you`} /> : null}
        <Detail icon="time-outline" label="Requested" value={timeAgo(alert.createdAt)} />
      </Card>

      {/* You (red) and where the blood is needed (blue). */}
      <DonorMap
        me={me}
        donors={[
          {
            lat: alert.location.coordinates[1],
            lng: alert.location.coordinates[0],
            name: alert.hospital || 'Patient location',
            bloodGroup: alert.bloodGroup,
            distance: km !== null ? km.toFixed(1) : undefined,
          },
        ]}
        height={220}
      />

      {error ? <Notice tone="brand" title="Could not respond" body={error} /> : null}

      {accepted ? (
        <Button title="Get directions" icon="navigate" onPress={() => openDirections(alert)} />
      ) : (
        <View style={{ gap: space.sm }}>
          <Button title="Accept — I can donate" icon="heart" onPress={accept} loading={phase === 'accepting'} disabled={busy} />
          <Button title="I can't make it" variant="secondary" onPress={decline} loading={phase === 'declining'} disabled={busy} />
          <Text style={[type.caption, { textAlign: 'center' }]}>
            Only accept if you can reach the hospital soon. Accepting marks you Busy for new alerts.
          </Text>
        </View>
      )}
    </Screen>
  );
}

function Detail({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={styles.detail}>
      <Ionicons name={icon} size={18} color={colors.muted} />
      <Text style={[type.caption, { width: 80 }]}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  detail: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  value: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
});
