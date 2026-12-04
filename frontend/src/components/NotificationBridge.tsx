'use client';

import { useEffect } from 'react';
import { useSocket } from '@/context/SocketContext';
import { useNotifications } from '@/context/NotificationContext';
import { SOCKET_EVENTS } from '@thalai/shared';

// Turns real-time socket events into entries in the notification bell. Each user
// only receives events targeted at their own room, so listening to both is safe:
// patients get 'sos-accepted', donors get 'sos-alert'. Renders nothing.
export default function NotificationBridge() {
  const { socket } = useSocket();
  const { addNotification } = useNotifications();

  useEffect(() => {
    if (!socket) return;

    const onAccepted = (data: { donorName?: string }) => {
      addNotification(`${data?.donorName || 'A donor'} accepted your SOS request`);
    };
    const onAlert = (data: { bloodGroup?: string; hospital?: string }) => {
      addNotification(`Urgent: ${data?.bloodGroup || 'blood'} needed${data?.hospital ? ` at ${data.hospital}` : ''}`);
    };

    const onDonationRecorded = (data: { hospital?: string }) => {
      addNotification(`Your donation${data?.hospital ? ` at ${data.hospital}` : ''} was confirmed. Thank you!`);
    };

    socket.on(SOCKET_EVENTS.SOS_ACCEPTED, onAccepted);
    socket.on(SOCKET_EVENTS.SOS_ALERT, onAlert);
    socket.on(SOCKET_EVENTS.DONATION_RECORDED, onDonationRecorded);
    return () => {
      socket.off(SOCKET_EVENTS.SOS_ACCEPTED, onAccepted);
      socket.off(SOCKET_EVENTS.SOS_ALERT, onAlert);
      socket.off(SOCKET_EVENTS.DONATION_RECORDED, onDonationRecorded);
    };
  }, [socket, addNotification]);

  return null;
}
