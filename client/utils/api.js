// client/src/utils/api.js
import axios from 'axios';
import Cookies from 'js-cookie';

const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api').trim();

export const SOCKET_URL = (
  process.env.NEXT_PUBLIC_SOCKET_URL?.trim() || API_URL.replace(/\/api\/?$/, '')
).replace(/\/+$/, '');

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Automatically add the Token to every request if it exists
api.interceptors.request.use((config) => {
  const token = Cookies.get('token'); // Read token from browser cookie
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;