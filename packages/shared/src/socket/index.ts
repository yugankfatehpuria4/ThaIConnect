// Connects to the backend's Socket.IO server using a short-lived ticket.
// The ticket goes in the handshake `auth` field, never in the URL, and a new
// one is fetched every time the socket (re)connects.
//
// Each app passes in its own socket.io-client `io` function, so this package
// doesn't pin a socket.io version.

export interface MinimalSocket {
  on(event: string, listener: (...args: any[]) => void): unknown;
  off(event: string, listener?: (...args: any[]) => void): unknown;
  connect(): unknown;
  disconnect(): unknown;
  readonly active?: boolean;
  readonly connected: boolean;
}

export type IoFactory = (url: string, opts: Record<string, unknown>) => MinimalSocket;

export interface TicketSocketOptions {
  url: string;
  fetchTicket: () => Promise<string>;
  transports?: string[];
  retryAfterRejectMs?: number;
}

export function createTicketSocket(io: IoFactory, options: TicketSocketOptions): MinimalSocket {
  const socket = io(options.url, {
    transports: options.transports ?? ['websocket'],
    reconnectionDelayMax: 10000,
    auth: (cb: (data: { token: string }) => void) => {
      options
        .fetchTicket()
        .then((token) => cb({ token }))
        .catch(() => cb({ token: '' }));
    },
  });

  // If the server refuses the handshake, socket.io gives up. Try again later.
  socket.on('connect_error', () => {
    if (socket.active === false) {
      setTimeout(() => socket.connect(), options.retryAfterRejectMs ?? 5000);
    }
  });

  return socket;
}
