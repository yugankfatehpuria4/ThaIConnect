'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

export type AppNotification = {
  id: number;
  title: string;
  time: number; // epoch ms
  read: boolean;
};

type NotificationContextValue = {
  notifications: AppNotification[];
  unreadCount: number;
  addNotification: (title: string) => void;
  markAllRead: () => void;
};

const NotificationContext = createContext<NotificationContextValue>({
  notifications: [],
  unreadCount: 0,
  addNotification: () => {},
  markAllRead: () => {},
});

export const useNotifications = () => useContext(NotificationContext);

// Fed by real socket events (see NotificationBridge). Kept in this browser per
// signed-in user, so a page refresh doesn't empty the bell.
function storageKey(): string | null {
  try {
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    const id = user?.id || user?._id;
    return id ? `notifications:${id}` : null;
  } catch {
    return null;
  }
}

export const NotificationProvider = ({ children }: { children: React.ReactNode }) => {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const loaded = useRef(false);

  // Load this user's saved notifications once, just after the first render.
  useEffect(() => {
    const timer = setTimeout(() => {
      const key = storageKey();
      try {
        const saved = key ? JSON.parse(localStorage.getItem(key) || '[]') : [];
        if (Array.isArray(saved) && saved.length) setNotifications((current) => [...current, ...saved].slice(0, 30));
      } catch {
        /* ignore a broken saved list */
      }
      loaded.current = true;
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  // Save after every change (not before loading, or we'd overwrite the saved list).
  useEffect(() => {
    const key = storageKey();
    if (key && loaded.current) localStorage.setItem(key, JSON.stringify(notifications));
  }, [notifications]);

  const addNotification = useCallback((title: string) => {
    setNotifications((prev) => [
      { id: Date.now() + Math.random(), title, time: Date.now(), read: false },
      ...prev,
    ].slice(0, 30));
  }, []);

  const markAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <NotificationContext.Provider value={{ notifications, unreadCount, addNotification, markAllRead }}>
      {children}
    </NotificationContext.Provider>
  );
};
