'use client';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import io from 'socket.io-client';
import { SOCKET_URL } from '@/utils/api';

function isVercelServerlessUrl(url) {
  if (!url) return false;
  try {
    const { hostname } = new URL(url);
    return hostname.endsWith('.vercel.app');
  } catch {
    return /\.vercel\.app(\/|$)/i.test(url);
  }
}

const forceSocket = process.env.NEXT_PUBLIC_FORCE_SOCKET === 'true';
const disableSocket =
  process.env.NEXT_PUBLIC_DISABLE_SOCKET === 'true' ||
  (!forceSocket && isVercelServerlessUrl(SOCKET_URL));

// Initialize Socket.IO client only when not targeting a stateless Vercel serverless URL
const socket =
  typeof window !== 'undefined' && !disableSocket
    ? io(SOCKET_URL, {
        transports: ['websocket', 'polling'],
        reconnectionAttempts: 5,
        reconnectionDelay: 2000,
        reconnectionDelayMax: 10000,
      })
    : null;

const SocketContext = createContext(null);
const SocketStatusContext = createContext(false);

export const useSocket = () => {
  return useContext(SocketContext);
};

export const useSocketConnected = () => {
  return useContext(SocketStatusContext);
};

/**
 * Runs a periodic silent refresh while Socket.IO is disconnected (e.g., on serverless hosts).
 * Automatically pauses when the browser tab is hidden and refreshes when visible again.
 */
export const useRealtimeFallback = (callback, intervalMs = 4000, enabled = true) => {
  const isConnected = useSocketConnected();
  const callbackRef = useRef(callback);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled || isConnected) return;

    const run = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      callbackRef.current?.();
    };

    const timer = setInterval(run, intervalMs);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        callbackRef.current?.();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isConnected, intervalMs, enabled]);
};

export const SocketProvider = ({ children }) => {
  const [isConnected, setIsConnected] = useState(() => Boolean(socket?.connected));

  useEffect(() => {
    if (!socket) {
      if (typeof window !== 'undefined' && disableSocket) {
        console.info(
          'Socket.IO disabled for serverless backend; using automatic polling sync.'
        );
      }
      return;
    }

    let errorCount = 0;

    const handleConnect = () => {
      errorCount = 0;
      setIsConnected(true);
      console.log('%cSocket Connected: ' + socket.id, 'color: green; font-weight: bold;');
    };

    const handleDisconnect = () => {
      setIsConnected(false);
      console.log('%cSocket Disconnected', 'color: orange;');
    };

    const handleConnectError = (err) => {
      errorCount += 1;
      setIsConnected(false);
      if (errorCount >= 3) {
        // Stop endless 400/handshake retry storms when host doesn't support stateful sockets
        socket.io.opts.reconnection = false;
        socket.disconnect();
        console.warn(
          'Socket.IO unavailable (' + (err?.message || 'connection error') + '); falling back to polling sync.'
        );
      }
    };

    if (socket.connected) {
      setIsConnected(true);
    }

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
    };
  }, []);

  return (
    <SocketContext.Provider value={socket}>
      <SocketStatusContext.Provider value={isConnected}>
        {children}
      </SocketStatusContext.Provider>
    </SocketContext.Provider>
  );
};
