import { StyleSheet, Text, View } from 'react-native';
import { SosCard } from '@/components/SosCard';
import { EmptyState, Notice, Screen } from '@/components/ui';
import { colors, space, type } from '@/lib/theme';
import { useAlerts } from '@/state/alerts';
import { useAuth } from '@/state/auth';

export default function AlertsScreen() {
  const { user } = useAuth();
  const { alerts, loading, error, live, refresh } = useAlerts();

  return (
    <Screen refreshing={loading} onRefresh={refresh}>
      <View style={{ gap: 2, marginTop: space.sm }}>
        <Text style={type.title}>Emergency alerts</Text>
        <Text style={type.caption}>
          {live ? 'Live — new requests appear instantly.' : 'Reconnecting… pull down to refresh.'}
        </Text>
      </View>

      {error ? <Notice tone="brand" title="Could not load alerts" body={error} /> : null}

      {alerts.length === 0 && !error ? (
        <EmptyState
          icon="shield-checkmark-outline"
          title="No one needs you right now"
          body={
            user?.avail === 'Available'
              ? "We'll notify you the moment a nearby patient needs your blood group."
              : 'You are not marked Available, so you will not receive new SOS alerts.'
          }
        />
      ) : (
        <View style={styles.list}>
          {alerts.map((alert) => (
            <SosCard key={alert._id} alert={alert} />
          ))}
        </View>
      )}

      <Text style={styles.footnote}>
        Only one donor is needed per request. If another donor accepts first, the request closes.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  footnote: { ...type.caption, textAlign: 'center', color: colors.muted, paddingHorizontal: space.lg },
});
