import { useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './auth';

declare global {
  interface ImportMetaEnv {
    readonly VITE_SENTRY_DSN?: string;
    readonly VITE_WS_URL?: string;
    readonly MODE: string;
  }
  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

const SOCKET_URL = import.meta.env.VITE_WS_URL || window.location.origin;

let socket: Socket | null = null;

function getSocket(): Socket {
  if (!socket) {
    const token = localStorage.getItem('accessToken');
    socket = io(SOCKET_URL, {
      autoConnect: false,
      withCredentials: true,
      auth: { token: token || undefined },
    });
  }
  return socket;
}

export function useSocket() {
  const { user } = useAuth();
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!user) return;

    const s = getSocket();
    socketRef.current = s;

    if (!s.connected) {
      const token = localStorage.getItem('accessToken');
      s.auth = { token: token || undefined };
      s.connect();
    }

    // Join company room
    if (user.companyId) {
      s.emit('join:company', user.companyId);
    }

    return () => {
      // Don't disconnect, just leave rooms
    };
  }, [user]);

  const on = useCallback((event: string, callback: (...args: any[]) => void) => {
    const s = socketRef.current;
    if (s) {
      s.on(event, callback);
      return () => s.off(event, callback);
    }
    return () => {};
  }, []);

  return { socket: socketRef.current, on };
}
