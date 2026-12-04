import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, api, setAuthToken, setUnauthorizedHandler, type Availability, type User } from '@/lib/api';
import { shareLocation } from '@/lib/location';
import { registerForPush, unregisterPush, type PushSetupResult } from '@/lib/push';
import { sessionStore } from '@/lib/storage';
import type { BloodGroup } from '@/lib/theme';

type Status = 'loading' | 'signedOut' | 'signedIn';
type PushStatus = PushSetupResult['status'] | 'unknown';
type LocationStatus = 'shared' | 'denied' | 'off' | 'error' | 'unknown';

export type AppRole = 'donor' | 'patient';
type RegisterInput = { name: string; email: string; phone?: string; password: string; bloodGroup: BloodGroup; role: AppRole };
type ProfilePatch = { bloodGroup?: BloodGroup; avail?: Availability; phone?: string };

type AuthContextValue = {
  status: Status;
  user: User | null;
  pushStatus: PushStatus;
  locationStatus: LocationStatus;
  signIn: (email: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateProfile: (patch: ProfilePatch) => Promise<void>;
  enablePush: () => Promise<PushStatus>;
  enableLocation: () => Promise<LocationStatus>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

// The app is for donors and patients; admins use the web dashboard.
const NOT_FOR_ADMINS = 'Admin accounts use the ThaiConnect web dashboard.';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [pushStatus, setPushStatus] = useState<PushStatus>('unknown');
  const [locationStatus, setLocationStatus] = useState<LocationStatus>('unknown');

  const clearSession = useCallback(async () => {
    setAuthToken(null);
    await sessionStore.clear();
    setUser(null);
    setPushStatus('unknown');
    setLocationStatus('unknown');
    setStatus('signedOut');
  }, []);

  // Shares location (both roles: donors are matched by it, a patient's SOS uses
  // it) and, for donors, registers for SOS push alerts. `prompt` is true right
  // after an explicit sign-in (permission dialogs are expected then), false on
  // silent session restore so reopening the app never nags.
  const setUpDevice = useCallback(async (prompt: boolean, role: User['role']) => {
    const [push, location] = await Promise.all([
      role === 'donor' ? registerForPush({ prompt }) : Promise.resolve(null),
      shareLocation({ prompt, force: true }),
    ]);
    if (push) setPushStatus(push.status);
    setLocationStatus(location.status);
    if (location.status === 'shared') setUser((u) => (u ? { ...u, hasLocation: true } : u));
  }, []);

  const startSession = useCallback(async (token: string, prompt: boolean) => {
    setAuthToken(token);
    const { user: me } = await api<{ user: User }>('/auth/me');
    if (me.role === 'admin') {
      await clearSession();
      throw new ApiError(NOT_FOR_ADMINS, 403);
    }
    await sessionStore.set(token);
    setUser(me);
    setStatus('signedIn');
    void setUpDevice(prompt, me.role);
  }, [clearSession, setUpDevice]);

  // Restore a saved session on launch.
  useEffect(() => {
    setUnauthorizedHandler(() => void clearSession());
    (async () => {
      const token = await sessionStore.get().catch(() => null);
      if (!token) return setStatus('signedOut');
      try {
        await startSession(token, false);
      } catch (err) {
        // Offline at launch: keep the session rather than logging the donor out.
        if (err instanceof ApiError && err.status === 0) {
          setAuthToken(token);
          setStatus('signedIn');
          return;
        }
        await clearSession();
      }
    })();
    return () => setUnauthorizedHandler(null);
  }, [clearSession, startSession]);

  const signIn = useCallback(async (email: string, password: string) => {
    const res = await api<{ token?: string; user: User }>('/auth/login', {
      method: 'POST',
      body: { email: email.trim(), password },
    });
    if (res.user.role === 'admin') throw new ApiError(NOT_FOR_ADMINS, 403);
    if (!res.token) throw new ApiError('The server did not return a mobile session. Update the backend.', 500);
    await startSession(res.token, true);
  }, [startSession]);

  const register = useCallback(async (input: RegisterInput) => {
    const res = await api<{ token?: string }>('/auth/register', {
      method: 'POST',
      body: { ...input, email: input.email.trim(), phone: input.phone?.trim() || undefined },
    });
    if (!res.token) throw new ApiError('The server did not return a mobile session. Update the backend.', 500);
    await startSession(res.token, true);
  }, [startSession]);

  const signOut = useCallback(async () => {
    await unregisterPush();
    // End the session on the server too, so the stored token stops working
    // even if it was copied. Signing out locally still happens if this fails.
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    await clearSession();
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    const { user: me } = await api<{ user: User }>('/auth/me');
    setUser(me);
  }, []);

  const updateProfile = useCallback(async (patch: ProfilePatch) => {
    const previous = user;
    setUser((u) => (u ? { ...u, ...patch } : u)); // optimistic
    try {
      await api('/me/profile', { method: 'PATCH', body: patch });
    } catch (err) {
      setUser(previous);
      throw err;
    }
  }, [user]);

  const enablePush = useCallback(async () => {
    const result = await registerForPush({ prompt: true });
    setPushStatus(result.status);
    return result.status;
  }, []);

  const enableLocation = useCallback(async () => {
    const result = await shareLocation({ prompt: true, force: true });
    setLocationStatus(result.status);
    if (result.status === 'shared') setUser((u) => (u ? { ...u, hasLocation: true } : u));
    return result.status;
  }, []);

  const value = useMemo(
    () => ({ status, user, pushStatus, locationStatus, signIn, register, signOut, refreshUser, updateProfile, enablePush, enableLocation }),
    [status, user, pushStatus, locationStatus, signIn, register, signOut, refreshUser, updateProfile, enablePush, enableLocation],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
