import Ionicons from '@expo/vector-icons/Ionicons';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { SosAlert } from '@/lib/api';
import { minutesLeft, timeAgo } from '@/lib/format';
import { distanceKm, getLastCoords, useCurrentCoords } from '@/lib/location';
import { colors, radius, space, type } from '@/lib/theme';
import { BloodBadge, Pill } from './ui';

export function alertDistanceKm(alert: SosAlert): number | null {
  const me = getLastCoords();
  const [lng, lat] = alert.location?.coordinates || [];
  if (!me || typeof lat !== 'number' || typeof lng !== 'number') return null;
  return distanceKm(me, { lat, lng });
}

export function SosCard({ alert }: { alert: SosAlert }) {
  useCurrentCoords(); // redraw the distance when the position changes
  const km = alertDistanceKm(alert);
  const left = minutesLeft(alert.expiresAt);
  const direct = alert.requestType === 'direct';

  return (
    <Link href={{ pathname: '/sos/[id]', params: { id: alert._id } }} asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${alert.bloodGroup} blood needed at ${alert.hospital || 'hospital'}`}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
      >
        <BloodBadge group={alert.bloodGroup} />
        <View style={styles.body}>
          <View style={styles.row}>
            {direct ? <Pill label="Direct request" tone="brand" icon="person" /> : <Pill label="SOS" tone="brand" icon="flash" />}
            <Text style={type.caption}>{timeAgo(alert.createdAt)}</Text>
          </View>
          <Text style={styles.hospital} numberOfLines={1}>
            {alert.hospital || 'Hospital not specified'}
          </Text>
          <Text style={type.caption} numberOfLines={1}>
            {alert.patientId?.name ? `For ${alert.patientId.name}` : 'Patient'}
            {km !== null ? ` · ${km.toFixed(1)} km away` : ''}
            {` · ${left} min left`}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.muted} />
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.md,
    borderWidth: 1,
    borderColor: colors.brandSoft,
  },
  body: { flex: 1, gap: 3 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hospital: { fontSize: 16, fontWeight: '700', color: colors.text },
});
