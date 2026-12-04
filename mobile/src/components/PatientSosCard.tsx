import { useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { api, errorMessage, type PatientSos } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { colors, space, type } from '@/lib/theme';
import { BloodBadge, Button, Card, Notice, Pill } from './ui';

// What each status means to the patient.
const STATUS: Record<PatientSos['status'], { label: string; tone: 'brand' | 'success' | 'warning' | 'neutral' }> = {
  active: { label: 'Waiting for a donor', tone: 'warning' },
  dispatched: { label: 'Waiting for a donor', tone: 'warning' },
  resolved: { label: 'Donor accepted', tone: 'success' },
  completed: { label: 'Donation received', tone: 'success' },
  expired: { label: 'No donor in time', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

// One of the patient's SOS requests. When a donor has accepted, shows who
// (with a call button) and lets the patient confirm the donation, which is
// what records it on the donor's history.
export function PatientSosCard({ sos, onChanged }: { sos: PatientSos; onChanged: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false); // confirmed here, before the list reloads
  const sending = useRef(false); // blocks a second tap before the screen updates
  const current: PatientSos['status'] = done ? 'completed' : sos.status;
  const status = STATUS[current] ?? { label: current, tone: 'neutral' as const };
  const donor = sos.acceptedDonor;

  const confirmDonation = async () => {
    if (sending.current) return;
    sending.current = true;
    setSaving(true);
    setError(null);
    try {
      await api(`/sos/${sos._id}/complete`, { method: 'POST' });
      setDone(true);
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      sending.current = false;
      setSaving(false);
    }
  };

  return (
    <Card>
      <View style={styles.row}>
        <BloodBadge group={sos.bloodGroup} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={type.heading}>{sos.requestType === 'direct' ? 'Request to a donor' : 'Emergency SOS'}</Text>
          <Text style={type.caption}>
            {sos.hospital || 'Hospital not given'} · {timeAgo(sos.createdAt)}
          </Text>
        </View>
        <Pill label={status.label} tone={status.tone} />
      </View>

      {donor ? (
        <View style={styles.donor}>
          <Text style={type.body}>
            <Text style={{ fontWeight: '700' }}>{donor.name || 'A donor'}</Text> ({donor.bloodGroup || '–'}) accepted.
          </Text>
          {donor.phone ? (
            <Button title={`Call ${donor.phone}`} icon="call" variant="secondary" onPress={() => void Linking.openURL(`tel:${donor.phone}`)} />
          ) : null}
        </View>
      ) : null}

      {current === 'resolved' ? (
        <Button title="Donation received" icon="checkmark-circle" onPress={confirmDonation} loading={saving} />
      ) : null}
      {error ? <Notice tone="brand" title="Could not record the donation" body={error} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  donor: { gap: space.sm, paddingTop: space.xs, borderTopWidth: 1, borderTopColor: colors.border },
});
