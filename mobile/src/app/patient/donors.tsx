import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DonorMap } from '@/components/DonorMap';
import { BloodBadge, Button, Card, EmptyState, Notice, Pill, Screen, Segmented } from '@/components/ui';
import { api, errorMessage, type NearbyDonor } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { useCurrentCoords } from '@/lib/location';
import { space, type } from '@/lib/theme';
import { useAuth } from '@/state/auth';

const RADII = [
  { value: '10', label: '10 km' },
  { value: '25', label: '25 km' },
  { value: '50', label: '50 km' },
  { value: '100', label: '100 km' },
];

// Compatible, available donors near the patient. The server only returns
// donors whose blood can be given to this patient.
export default function DonorsScreen() {
  const { user, enableLocation } = useAuth();
  const [radius, setRadius] = useState('25');
  const [donors, setDonors] = useState<NearbyDonor[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [requested, setRequested] = useState<Record<string, string>>({}); // donorId → result text
  const [sendingId, setSendingId] = useState<string | null>(null);

  // The phone's live position (followed while this screen is open), else the
  // one saved on the account.
  const live = useCurrentCoords({ follow: true });
  const coords = live ?? user?.location ?? null;
  // Rounded (~100 m) so the list isn't reloaded for every small GPS update.
  const lat = coords ? Number(coords.lat.toFixed(3)) : undefined;
  const lng = coords ? Number(coords.lng.toFixed(3)) : undefined;

  const load = useCallback(async () => {
    if (lat === undefined || lng === undefined) return;
    try {
      const list = await api<NearbyDonor[]>(`/donors/nearby?lat=${lat}&lng=${lng}&maxDistance=${Number(radius) * 1000}`);
      setDonors(list);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [lat, lng, radius]);

  useEffect(() => {
    void load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const request = async (donor: NearbyDonor) => {
    setSendingId(donor._id);
    try {
      await api('/patient/donation-request', { method: 'POST', body: { donorId: donor._id } });
      setRequested((m) => ({ ...m, [donor._id]: 'Request sent' }));
    } catch (err) {
      setRequested((m) => ({ ...m, [donor._id]: errorMessage(err) }));
    } finally {
      setSendingId(null);
    }
  };

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <View style={{ gap: space.xs, marginTop: space.sm }}>
        <Text style={type.title}>Donors near you</Text>
        <Text style={type.caption}>Available donors whose blood group can be given to you.</Text>
      </View>

      <Segmented options={RADII} value={radius} onChange={setRadius} />

      {!coords ? (
        <Notice
          title="Location needed"
          body="Share your location to see donors near you."
          action={{ label: 'Share location', onPress: () => void enableLocation() }}
        />
      ) : null}
      {error ? <Notice tone="brand" title="Could not load donors" body={error} /> : null}

      {coords ? (
        <DonorMap
          me={coords}
          donors={(donors ?? [])
            .filter((d) => d.location?.coordinates)
            .map((d) => ({
              lat: d.location!.coordinates[1],
              lng: d.location!.coordinates[0],
              name: d.name,
              bloodGroup: d.bloodGroup,
              distance: d.distance,
            }))}
        />
      ) : null}

      {coords && donors && donors.length === 0 ? (
        <EmptyState icon="people-outline" title="No donors in this range" body="Try a larger distance, or send an emergency SOS from Home." />
      ) : null}

      {(donors ?? []).map((donor) => (
        <Card key={donor._id}>
          <View style={styles.row}>
            <BloodBadge group={donor.bloodGroup} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={type.heading}>{donor.name}</Text>
              <Text style={type.caption}>
                {donor.distance} km away · {donor.lastDonated ? `last donated ${timeAgo(donor.lastDonated)}` : 'no donations yet'}
              </Text>
            </View>
            <Pill label={donor.status === 'Available' ? 'Available now' : donor.status || 'Unknown'} tone={donor.status === 'Available' ? 'success' : 'neutral'} />
          </View>
          {requested[donor._id] ? (
            <Text style={type.caption}>{requested[donor._id]}</Text>
          ) : (
            <Button title="Request blood" variant="secondary" icon="send" onPress={() => void request(donor)} loading={sendingId === donor._id} />
          )}
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
