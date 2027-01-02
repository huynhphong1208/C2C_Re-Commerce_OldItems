'use client';

import { io, Socket } from 'socket.io-client';

let socketInstance: Socket | null = null;
let connectingPromise: Promise<Socket | null> | null = null;

const WS_BASE = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:4000';

export async function getSocket(): Promise<Socket | null> {
  if (typeof window === 'undefined') return null;
  if (socketInstance?.connected) return socketInstance;
  if (connectingPromise) return connectingPromise;

  connectingPromise = (async () => {
    try {
      const res = await fetch('/api/v1/auth/socket-token', {
        credentials: 'include',
      });
      if (!res.ok) return null;
      const json = await res.json();
      const token = json?.data?.token ?? json?.token;
      if (!token) return null;

      if (socketInstance) {
        socketInstance.disconnect();
      }

      socketInstance = io(`${WS_BASE}/ws`, {
        auth: { token },
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 1500,
        reconnectionAttempts: 10,
      });

      return socketInstance;
    } catch {
      return null;
    } finally {
      connectingPromise = null;
    }
  })();

  return connectingPromise;
}

export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
