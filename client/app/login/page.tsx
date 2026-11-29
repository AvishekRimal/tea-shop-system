'use client';

import { useState, useEffect, type FormEvent } from 'react';
import { useAuth } from '@/context/AuthContext';
import api from '@/utils/api';
import LoadingSpinner from '@/component/LoadingSpinner';
import { FiMail, FiLock, FiUser, FiPhone, FiEye, FiEyeOff } from 'react-icons/fi';

export default function LoginPage() {
  const { login, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [checkingSetup, setCheckingSetup] = useState(true);
  const [submittingLogin, setSubmittingLogin] = useState(false);
  const [submittingSetup, setSubmittingSetup] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get('/auth/setup-status')
      .then((res) => {
        if (active) {
          setNeedsSetup(Boolean(res.data?.needsSetup));
        }
      })
      .catch(() => {
        // Fall back to standard login form if setup check is unavailable.
        if (active) {
          setNeedsSetup(false);
        }
      })
      .finally(() => {
        if (active) {
          setCheckingSetup(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setSubmittingLogin(true);
    try {
      const res = await login(email, password);
      if (!res.success) {
        setError(res.message);
        setSubmittingLogin(false);
      }
    } catch {
      setError('Login failed');
      setSubmittingLogin(false);
    }
  };

  const handleSetupSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setSubmittingSetup(true);

    try {
      await api.post('/auth/setup-admin', {
        name,
        email,
        phone,
        password,
      });

      const res = await login(email, password);
      if (!res.success) {
        setError(res.message);
        setNeedsSetup(false);
        setSubmittingSetup(false);
      }
    } catch (err: unknown) {
      const apiError = err as { response?: { data?: { message?: string } } };
      setError(apiError.response?.data?.message || 'Failed to create Admin account');
      setSubmittingSetup(false);
    }
  };

  const isBusy = loading || submittingLogin || submittingSetup;

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 relative overflow-hidden">
      {/* Background Shapes */}
      <div className="absolute top-0 left-0 w-72 h-72 bg-blue-200 rounded-full opacity-50 -translate-x-1/4 -translate-y-1/4"></div>
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-green-200 rounded-full opacity-50 translate-x-1/4 translate-y-1/4"></div>

      <div className="w-full max-w-md bg-white/60 backdrop-blur-xl p-8 rounded-2xl shadow-lg border border-white/20 animate-fade-in-up">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-slate-800">
            {needsSetup ? 'Admin Setup' : 'Welcome Back'}
          </h1>
          <p className="text-slate-500 mt-2">
            {needsSetup
              ? 'No Admin account found. Create your first Admin account to get started.'
              : 'Sign in to access your dashboard'}
          </p>
        </div>

        {error && (
          <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4 rounded-md mb-6 text-sm">
            <p>{error}</p>
          </div>
        )}

        {checkingSetup ? (
          <div className="py-8 flex justify-center">
            <svg
              className="animate-spin h-6 w-6 text-slate-600"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              ></circle>
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              ></path>
            </svg>
          </div>
        ) : needsSetup ? (
          <form onSubmit={handleSetupSubmit} className="space-y-4">
            <div className="relative">
              <FiUser className="absolute top-1/2 left-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full p-3 pl-12 bg-slate-50/50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-shadow"
                placeholder="Admin Full Name"
                required
              />
            </div>

            <div className="relative">
              <FiMail className="absolute top-1/2 left-4 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full p-3 pl-12 bg-slate-50/50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-shadow"
                placeholder="admin@teashop.com"
                required
              />
            </div>

            <div className="relative">
              <FiPhone className="absolute top-1/2 left-4 -translate-y-1/2 text-slate-400" />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full p-3 pl-12 bg-slate-50/50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-shadow"
                placeholder="Phone Number (Optional)"
              />
            </div>

            <div className="relative">
              <FiLock className="absolute top-1/2 left-4 -translate-y-1/2 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                className="w-full p-3 pl-12 pr-12 bg-slate-50/50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-shadow"
                placeholder="Password (min. 6 characters)"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-3.5 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 transition-colors"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <FiEyeOff size={18} /> : <FiEye size={18} />}
              </button>
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="w-full bg-slate-800 text-white p-3 rounded-lg font-bold hover:bg-slate-700 transition-colors transform hover:-translate-y-0.5 disabled:bg-slate-400 disabled:transform-none disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isBusy ? (
                <>
                  <LoadingSpinner className="h-5 w-5 text-white" />
                  <span>Creating Admin...</span>
                </>
              ) : (
                'Create Admin & Login'
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Email Input */}
            <div className="relative">
              <FiMail className="absolute top-1/2 left-4 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full p-3 pl-12 bg-slate-50/50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-shadow"
                placeholder="admin@teashop.com"
                required
              />
            </div>

            {/* Password Input */}
            <div className="relative">
              <FiLock className="absolute top-1/2 left-4 -translate-y-1/2 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full p-3 pl-12 pr-12 bg-slate-50/50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-shadow"
                placeholder="••••••••"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-3.5 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 transition-colors"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <FiEyeOff size={18} /> : <FiEye size={18} />}
              </button>
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="w-full bg-slate-800 text-white p-3 rounded-lg font-bold hover:bg-slate-700 transition-colors transform hover:-translate-y-0.5 disabled:bg-slate-400 disabled:transform-none disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isBusy ? (
                <>
                  <LoadingSpinner className="h-5 w-5 text-white" />
                  <span>Signing in...</span>
                </>
              ) : (
                'Login'
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}