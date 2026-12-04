import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import { api, type SosAlert } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { shareLocation } from '@/lib/location';
import { useAuth } from './auth';

type RespondResult = { ok: true } | { ok: false; message: string };

type AlertsContextValue = {
  alerts: SosAlert[];
  loading: boolean;
  error: string | null;
  live: boolean; // socket connected
  refresh: () => Promise<void>;
  // Alerts this donor accepted during this session, kept so the detail screen
  // can still show hospital + directions after the alert leaves the open list.
  accepted: Record<string, SosAlert>;
  findAlert: (id: string) => SosAlert | undefined;
  respond: (sosId: string, response: 'accepted' | 'rejected') => Promise<RespondResult>;
  // Patients: the latest "a donor accepted your SOS" event from the live
  // connection (null until one arrives). Patient screens refresh on it.
  donorAccepted: DonorAccepted | null;
};

export type DonorAccepted = { donorName?: string; donorPhone?: string; hospital?: string; at: number };

const AlertsContext = createContext<AlertsContextValue | null>(null);

type FetchResult = { list: SosAlert[] } | { error: string };

async function fetchAlerts(): Promise<FetchResult> {
  try {
    return { list: await api<SosAlert[]>('/donor/sos-alerts') };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Could not load alerts' };
  }
}

export function AlertsProvider({ children }: { children: ReactNode }) {
  const { status, user, refreshUser } = useAuth();
  const signedIn = status === 'signedIn';
  // Only donors have SOS alerts to fetch; patients only listen for acceptances.
  const isDonor = user?.role === 'donor';
  const [donorAccepted, setDonorAccepted] = useState<DonorAccepted | null>(null);

  const [alerts, setAlerts] = useState<SosAlert[]>([]);
  const [accepted, setAccepted] = useState<Record<string, SosAlert>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  // Latest list for callbacks (respond/findAlert) without re-creating them.
  const alertsRef = useRef(alerts);
  useEffect(() => {
    alertsRef.current = alerts;
  }, [alerts]);

  const applyFetch = useCallback((result: FetchResult) => {
    if ('error' in result) return setError(result.error);
    setAlerts(result.list);
    setError(null);
  }, []);

  const refresh = useCallback(async () => {
    if (!isDonor) return;
    setLoading(true);
    applyFetch(await fetchAlerts());
    setLoading(false);
  }, [applyFetch, isDonor]);

  // Live updates while the app is open. The backend emits `sos-alert` to this
  // donor's private room; the handshake uses a 60s ticket fetched fresh on
  // every (re)connect, exactly like the web client.
  useEffect(() => {
    if (!signedIn || !API_URL) return;
    const socket: Socket = io(API_URL, {
      transports: ['websocket'],
      auth: (cb) => {
        api<{ ticket: string }>('/auth/socket-ticket')
          .then(({ ticket }) => cb({ token: ticket }))
          .catch(() => cb({ token: '' }));
      },
      reconnectionDelayMax: 10000,
    });
    let retry: ReturnType<typeof setTimeout> | undefined;
    socket.on('connect', () => setLive(true));
    socket.on('disconnect', () => setLive(false));
    // A handshake rejected by the server (e.g. the ticket fetch failed while
    // offline) is not retried automatically by socket.io — retry ourselves.
    socket.on('connect_error', () => {
      if (!socket.active) retry = setTimeout(() => socket.connect(), 5000);
    });
    socket.on('sos-alert', () => void refresh());
    socket.on('sos-accepted', (data: Omit<DonorAccepted, 'at'>) => setDonorAccepted({ ...data, at: Date.now() }));
    return () => {
      clearTimeout(retry);
      socket.removeAllListeners();
      socket.disconnect();
      setLive(false);
    };
  }, [signedIn, refresh]);

  // Refresh alerts and location whenever the app comes to the foreground.
  // (State is reset between sessions by remounting this provider — see the
  // `key` in app/_layout.tsx — so one donor never sees another's list.)
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    if (isDonor) void fetchAlerts().then((result) => active && applyFetch(result));
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void refresh();
      void shareLocation({ prompt: false });
      if (!user) void refreshUser().catch(() => undefined); // session restored offline
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [signedIn, isDonor, refresh, applyFetch, user, refreshUser]);

  const findAlert = useCallback(
    (id: string) => alertsRef.current.find((a) => a._id === id) ?? accepted[id],
    [accepted],
  );

  const respond = useCallback(async (sosId: string, response: 'accepted' | 'rejected'): Promise<RespondResult> => {
    const alert = alertsRef.current.find((a) => a._id === sosId);
    try {
      await api('/sos/respond', { method: 'POST', body: { sosId, response } });
    } catch (err) {
      // "Alert already handled or expired" — another donor got there first.
      void refresh();
      return { ok: false, message: err instanceof Error ? err.message : 'Could not send your response' };
    }
    setAlerts((list) => list.filter((a) => a._id !== sosId));
    if (response === 'accepted') {
      if (alert) setAccepted((m) => ({ ...m, [sosId]: { ...alert, status: 'resolved' } }));
      void refreshUser().catch(() => undefined); // backend marks the donor as committed
    }
    return { ok: true };
  }, [refresh, refreshUser]);

  const value = useMemo(
    () => ({ alerts, loading, error, live, refresh, accepted, findAlert, respond, donorAccepted }),
    [alerts, loading, error, live, refresh, accepted, findAlert, respond, donorAccepted],
  );

  return <AlertsContext.Provider value={value}>{children}</AlertsContext.Provider>;
}

export function useAlerts(): AlertsContextValue {
  const ctx = useContext(AlertsContext);
  if (!ctx) throw new Error('useAlerts must be used inside AlertsProvider');
  return ctx;
}
