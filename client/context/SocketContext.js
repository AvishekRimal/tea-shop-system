'use client';
import { createContext, useContext, useEffect } from 'react';
import io from 'socket.io-client';

// Initialize the socket connection ONCE at the correct URL
const socket = io('http://localhost:5000');

const SocketContext = createContext();

export const useSocket = () => {
  return useContext(SocketContext);
};

export const SocketProvider = ({ children }) => {
  useEffect(() => {
    // Optional: Log connection events for debugging
    socket.on('connect', () => console.log('%cSocket Connected: ' + socket.id, 'color: green; font-weight: bold;'));
    socket.on('disconnect', () => console.log('%cSocket Disconnected', 'color: red;'));

    // Cleanup listeners when the provider unmounts (app closes)
    return () => {
      socket.off('connect');
      socket.off('disconnect');
    };
  }, []);

  return (
    <SocketContext.Provider value={socket}>
      {children}
    </SocketContext.Provider>
  );
};

