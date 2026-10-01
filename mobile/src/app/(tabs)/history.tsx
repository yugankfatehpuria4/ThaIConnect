import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card, EmptyState, Notice, Pill, Screen } from '@/components/ui';
import { api, errorMessage, type Donation } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { colors, space, type } from '@/lib/theme';
import { useAuth } from '@/state/auth';

type LeaderboardEntry = { rank: number; name: string; points: number; userId: string };

type HistoryResult = { history: Donation[]; board: LeaderboardEntry[] } | { error: string };

async function fetchHistory(): Promise<HistoryResult> {
  try {
    const [history, board] = await Promise.all([
      api<Donation[]>('/donor/history'),
      api<LeaderboardEntry[]>('/donor/leaderboard').catch(() => [] as LeaderboardEntry[]),
    ]);
    return { history, board };
  } catch (err) {
    return { error: errorMessage(err) };
  }
}

export default function HistoryScreen() {
  const { user } = useAuth();
  const [donations, setDonations] = useState<Donation[] | null>(null);
  const [leaders, setLeaders] = useState<LeaderboardEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const apply = useCallback((result: HistoryResult) => {
    if ('error' in result) return setError(result.error);
    setDonations(result.history);
    setLeaders(result.board);
    setError(null);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchHistory().then((result) => active && apply(result));
    return () => {
      active = false;
    };
  }, [apply]);

  const onRefresh = async () => {
    setRefreshing(true);
    apply(await fetchHistory());
    setRefreshing(false);
  };

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Text style={[type.title, { marginTop: space.sm }]}>Donation history</Text>

      {error ? <Notice tone="brand" title="Could not load history" body={error} /> : null}

      {donations && donations.length === 0 ? (
        <EmptyState
          icon="water-outline"
          title="No donations yet"
          body="When you accept an SOS and donate, it will be recorded here."
        />
      ) : null}

      {donations && donations.length > 0 ? (
        <Card style={{ gap: 0, paddingVertical: space.xs }}>
          {donations.map((d, i) => (
            <View key={d._id} style={[styles.row, i > 0 && styles.divider]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.primary}>{d.location}</Text>
                <Text style={type.caption}>
                  {formatDate(d.date)} · {d.type}
                  {d.unitsDonated ? ` · ${d.unitsDonated} unit${d.unitsDonated > 1 ? 's' : ''}` : ''}
                </Text>
                <Text style={type.caption}>{d.recipientType}</Text>
              </View>
              {d.verified ? <Pill label="Verified" tone="success" icon="checkmark" /> : <Pill label={d.status} />}
            </View>
          ))}
        </Card>
      ) : null}

      {leaders.length > 0 ? (
        <Card>
          <Text style={type.heading}>Top donors</Text>
          {leaders.map((l) => {
            const me = l.userId === user?.id;
            return (
              <View key={l.userId || l.rank} style={styles.leader}>
                <Text style={styles.rank}>{l.rank}</Text>
                <Text style={[styles.primary, { flex: 1 }, me && { color: colors.brand }]} numberOfLines={1}>
                  {l.name}
                  {me ? ' (you)' : ''}
                </Text>
                <Text style={type.caption}>{l.points} pts</Text>
              </View>
            );
          })}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  primary: { fontSize: 15, fontWeight: '600', color: colors.text },
  leader: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  rank: { width: 24, fontSize: 15, fontWeight: '800', color: colors.muted },
});
