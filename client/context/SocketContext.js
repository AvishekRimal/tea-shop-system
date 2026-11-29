'use client';
import { createContext, useContext, useEffect } from 'react';
import io from 'socket.io-client';
import { SOCKET_URL } from '@/utils/api';

// Initialize the socket connection ONCE at the configured backend URL (client-side only)
const socket = typeof window !== 'undefined' ? io(SOCKET_URL) : null;

const SocketContext = createContext();

export const useSocket = () => {
  return useContext(SocketContext);
};

export const SocketProvider = ({ children }) => {
  useEffect(() => {
    if (!socket) return;

    // Optional: Log connection events for debugging
    const handleConnect = () => console.log('%cSocket Connected: ' + socket.id, 'color: green; font-weight: bold;');
    const handleDisconnect = () => console.log('%cSocket Disconnected', 'color: red;');

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);

    // Cleanup listeners when the provider unmounts (app closes)
    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
    };
  }, []);

  return (
    <SocketContext.Provider value={socket}>
      {children}
    </SocketContext.Provider>
  );
};

