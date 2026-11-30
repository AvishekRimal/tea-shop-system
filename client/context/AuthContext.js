// client/src/context/AuthContext.js
'use client'; // This directive is required for Next.js App Router

import { createContext, useState, useEffect, useContext } from 'react';
import Cookies from 'js-cookie';
import api from '../utils/api';
import { useRouter } from 'next/navigation';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  // Check if user is already logged in when app loads
  useEffect(() => {
    const token = Cookies.get('token');
    const userData = Cookies.get('user');

    if (token && userData) {
      setUser(JSON.parse(userData));
    }
    setLoading(false);
  }, []);

  // Login Function
  const login = async (email, password) => {
    try {
      const { data } = await api.post('/auth/login', { email, password });
      
      // Save data to state and cookies
      setUser(data.user);
      Cookies.set('token', data.token, { expires: 1 }); // Expires in 1 day
      Cookies.set('user', JSON.stringify(data.user), { expires: 1 });

      // Redirect based on Role
      const role = data.user?.role?.toLowerCase();
      if (role === 'admin' || role === 'shopkeeper') router.push('/dashboard');
      else if (role === 'waiter') router.push('/waiter');
      else if (role === 'kitchen') router.push('/kitchen');
      else if (role === 'reception') router.push('/reception');
      
      return { success: true };
    } catch (err) {
      return { success: false, message: err.response?.data?.message || 'Login failed' };
    }
  };

  // Logout Function
  const logout = () => {
    Cookies.remove('token');
    Cookies.remove('user');
    setUser(null);
    router.push('/login');
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);