import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { BloodGroupPicker } from '@/components/BloodGroupPicker';
import { DeviceSetupNotices } from '@/components/DeviceSetupNotices';
import { PatientSosCard } from '@/components/PatientSosCard';
import { HeroHeader, Button, Card, Notice, Screen, TextField } from '@/components/ui';
import { api, errorMessage, type NearbyDonor, type PatientSos, type Timeline } from '@/lib/api';
import { firstName, formatDate } from '@/lib/format';
import { getLastCoords, useCurrentCoords } from '@/lib/location';
import { space, type, type BloodGroup } from '@/lib/theme';
import { useAlerts } from '@/state/alerts';
import { useAuth } from '@/state/auth';

const OPEN: PatientSos['status'][] = ['active', 'dispatched', 'resolved'];

// The patient's requests and transfusion timeline (each null if it failed).
const fetchHome = () =>
  Promise.all([api<PatientSos[]>('/sos').catch(() => null), api<Timeline>('/patient/timeline').catch(() => null)]);

export default function PatientHomeScreen() {
  const { user } = useAuth();
  const { live, donorAccepted } = useAlerts();
  const [requests, setRequests] = useState<PatientSos[]>([]);
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [nearbyCount, setNearbyCount] = useState<number | null>(null);
  const router = useRouter();
  const here = useCurrentCoords() ?? user?.location ?? null;
  const hereLat = here?.lat;
  const hereLng = here?.lng;

  const [bloodGroup, setBloodGroup] = useState<BloodGroup | undefined>(user?.bloodGroup);
  const [hospital, setHospital] = useState('');
  const [armed, setArmed] = useState(false); // second tap confirms the SOS
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const apply = useCallback(([list, tl]: Awaited<ReturnType<typeof fetchHome>>) => {
    if (list) setRequests(list);
    if (tl) setTimeline(tl);
  }, []);
  const load = useCallback(async () => apply(await fetchHome()), [apply]);

  // On open, and again when a donor accepts (live) so it shows straight away.
  useEffect(() => {
    let active = true;
    void fetchHome().then((data) => active && apply(data));
    return () => {
      active = false;
    };
  }, [apply, donorAccepted]);

  // How many compatible donors are available within 25 km right now.
  useEffect(() => {
    if (hereLat === undefined || hereLng === undefined) return;
    let active = true;
    api<NearbyDonor[]>(`/donors/nearby?lat=${hereLat}&lng=${hereLng}&maxDistance=25000`)
      .then((list) => active && setNearbyCount(list.length))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [hereLat, hereLng, donorAccepted]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const sendSos = async () => {
    if (!armed) return setArmed(true);
    setArmed(false);
    setSending(true);
    setResult(null);
    // The live position if we have it; otherwise the server uses the saved one.
    const coords = getLastCoords() ?? user?.location ?? null;
    try {
      const res = await api<{ message?: string }>('/sos', {
        method: 'POST',
        body: { bloodGroup, hospital: hospital.trim() || undefined, ...(coords ?? {}) },
      });
      setResult({ ok: true, text: res.message || 'SOS sent to nearby donors.' });
      setHospital('');
      await load();
    } catch (err) {
      setResult({ ok: false, text: errorMessage(err) });
    } finally {
      setSending(false);
    }
  };

  const open = requests.find((r) => OPEN.includes(r.status));

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <HeroHeader
        name={user ? firstName(user.name) : 'there'}
        live={live}
        subtitle="Help is one tap away."
        bloodGroup={user?.bloodGroup}
      />

      <DeviceSetupNotices />

      {donorAccepted ? (
        <Notice
          tone="success"
          icon="checkmark-circle"
          title={`${donorAccepted.donorName || 'A donor'} accepted your SOS`}
          body={donorAccepted.donorPhone ? `Call them on ${donorAccepted.donorPhone}.` : 'They will contact you.'}
        />
      ) : null}

      {open ? (
        <View style={{ gap: space.sm }}>
          <Text style={type.heading}>Your SOS in progress</Text>
          <PatientSosCard sos={open} onChanged={load} />
        </View>
      ) : (
        <Card>
          <Text style={type.heading}>Emergency SOS</Text>
          <Text style={type.caption}>Alerts compatible donors near you straight away.</Text>
          <Text style={type.label}>Blood group needed</Text>
          <BloodGroupPicker value={bloodGroup} onChange={setBloodGroup} />
          <TextField label="Hospital (optional)" value={hospital} onChangeText={setHospital} placeholder="Where should the donor go?" />
          <Button
            title={armed ? 'Tap again to send the SOS' : 'Send emergency SOS'}
            icon="alert-circle"
            onPress={sendSos}
            loading={sending}
            disabled={!bloodGroup}
          />
          {armed ? <Button title="Cancel" variant="ghost" onPress={() => setArmed(false)} /> : null}
        </Card>
      )}

      {result ? (
        <Notice tone={result.ok ? 'success' : 'brand'} title={result.ok ? 'SOS sent' : 'Could not send the SOS'} body={result.text} />
      ) : null}

      <Card>
        <Text style={type.heading}>Donors near you</Text>
        <Text style={type.body}>
          {nearbyCount === null
            ? 'Share your location to see available donors.'
            : nearbyCount === 0
              ? 'No compatible donor is available within 25 km right now.'
              : `${nearbyCount} compatible donor${nearbyCount === 1 ? ' is' : 's are'} available within 25 km.`}
        </Text>
        <Button title="See donors on the map" variant="secondary" icon="map" onPress={() => router.push('/patient/donors')} />
      </Card>

      <Card>
        <Text style={type.heading}>Next transfusion</Text>
        {timeline?.nextTransfusion ? (
          <Text style={type.body}>
            Due {formatDate(timeline.nextTransfusion)}
            {timeline.estimated ? ' (estimate from your last record)' : ''}.
          </Text>
        ) : (
          <Text style={type.caption}>Add your transfusions on the ThaiConnect website to see when the next one is due.</Text>
        )}
      </Card>
    </Screen>
  );
}

