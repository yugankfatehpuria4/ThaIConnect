import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { PatientSosCard } from '@/components/PatientSosCard';
import { EmptyState, Notice, Screen } from '@/components/ui';
import { api, errorMessage, type PatientSos } from '@/lib/api';
import { space, type } from '@/lib/theme';
import { useAlerts } from '@/state/alerts';

// Every SOS and donor request this patient has sent, newest first.
export default function RequestsScreen() {
  const { donorAccepted } = useAlerts();
  const [requests, setRequests] = useState<PatientSos[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setRequests(await api<PatientSos[]>('/sos'));
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  // On open, and again when a donor accepts (live).
  useEffect(() => {
    let active = true;
    api<PatientSos[]>('/sos')
      .then((list) => active && setRequests(list))
      .catch((err) => active && setError(errorMessage(err)));
    return () => {
      active = false;
    };
  }, [donorAccepted]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <View style={{ gap: space.xs, marginTop: space.sm }}>
        <Text style={type.title}>My SOS</Text>
        <Text style={type.caption}>Your requests and what happened to each.</Text>
      </View>
      {error ? <Notice tone="brand" title="Could not load your requests" body={error} /> : null}
      {requests && requests.length === 0 ? (
        <EmptyState icon="medkit-outline" title="No requests yet" body="Send an emergency SOS from Home, or request a donor from Donors." />
      ) : null}
      {(requests ?? []).map((sos) => (
        <PatientSosCard key={sos._id} sos={sos} onChanged={load} />
      ))}
    </Screen>
  );
}
