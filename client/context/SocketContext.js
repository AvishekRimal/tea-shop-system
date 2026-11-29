'use client';
import { createContext, useContext, useEffect } from 'react';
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

export const useSocket = () => {
  return useContext(SocketContext);
};

export const SocketProvider = ({ children }) => {
  useEffect(() => {
    if (!socket) {
      if (typeof window !== 'undefined' && disableSocket) {
        console.info('Socket.IO disabled for serverless backend.');
      }
      return;
    }

    let errorCount = 0;

    const handleConnect = () => {
      errorCount = 0;
      console.log('%cSocket Connected: ' + socket.id, 'color: green; font-weight: bold;');
    };

    const handleDisconnect = () => {
      console.log('%cSocket Disconnected', 'color: orange;');
    };

    const handleConnectError = (err) => {
      errorCount += 1;
      if (errorCount >= 3) {
        // Stop endless 400/handshake retry storms when host doesn't support stateful sockets
        socket.io.opts.reconnection = false;
        socket.disconnect();
        console.warn(
          'Socket.IO unavailable (' + (err?.message || 'connection error') + ').'
        );
      }
    };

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
      {children}
    </SocketContext.Provider>
  );
};
