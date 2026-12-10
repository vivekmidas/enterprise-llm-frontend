'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Cpu, ArrowRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { getDefaultRedirectForPermissions } from '@/lib/config/route_permissions';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: 'error' | 'success' | 'warning' | 'info';
  }>({
    open: false,
    message: '',
    severity: 'error',
  });

  const handleCloseSnackbar = () => {
    setSnackbar((prev) => ({ ...prev, open: false }));
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      /* ==============================================================================
         BLOCK COMMENT: AUTHENTICATION VIA HTTPONLY COOKIE
         Server sets HttpOnly cookie via response header. No localStorage or document.cookie.
         ============================================================================== */
      const data = await api.login({ email, password });

      // Clear any previous user's cached queries before fetching the newly authenticated profile
      queryClient.clear();

      // Fetch user profile & permissions for dynamic domain routing
      const currentUser = await api.getCurrentUser().catch(() => null);
      const userPermissions = currentUser?.permissions || data.permissions || [];
      const userRole = currentUser?.role || data.role;
      const domainId = currentUser?.domain_id || data.domain_id;
      const defaultRoute = data.default_route || currentUser?.default_route;

      const targetRoute =
        defaultRoute ||
        getDefaultRedirectForPermissions(userPermissions, userRole, domainId) ||
        (domainId ? `/${domainId}` : '/');

      // Full navigation guarantees cookie synchronization with proxy
      window.location.href = targetRoute;
    } catch (err: any) {
      const isInvalidCreds =
        err?.message === 'Invalid credentials' ||
        err?.message?.toLowerCase().includes('invalid credential');
      const message = isInvalidCreds
        ? 'Invalid credential or password does not match'
        : err?.message || 'Login failed. Please check your credentials.';

      setSnackbar({
        open: true,
        message,
        severity: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-6">
      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          onClose={handleCloseSnackbar}
          severity={snackbar.severity}
          variant="filled"
          sx={{ width: '100%' }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>

      <div className="mb-8 flex flex-col items-center gap-2">
        <div className="bg-primary p-2 rounded-xl shadow-lg shadow-blue-200">
          <Cpu className="h-8 w-8 text-white" />
        </div>
        <h1 className="text-2xl font-bold text-gray-900">Welcome Back</h1>
      </div>

      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl shadow-gray-200/50 border border-gray-100 p-8">
        <form className="space-y-6" onSubmit={handleLogin}>
          <div className="space-y-2">
            <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">
              Work Email
            </label>
            <input
              type="email"
              required
              className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all text-gray-900 bg-gray-50/50"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <label className=" font-bold text-gray-500 uppercase tracking-wider">Password</label>
              <Link href="#" className=" font-bold text-bg-primary hover:text-blue-700">
                Forgot?
              </Link>
            </div>
            <input
              type="password"
              required
              className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all text-gray-900 bg-gray-50/50"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 bg-primary text-white py-4 rounded-xl font-bold hover:bg-blue-700 transition-all shadow-lg hover:shadow-blue-200 disabled:opacity-50"
          >
            {loading ? 'Logging in...' : 'Log in to Console'} <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-gray-100 flex items-center justify-center gap-2">
          <span className="text-sm text-gray-500">New to Gateway?</span>
          <Link href="/signup" className="text-sm font-bold text-bg-primary hover:text-blue-700">
            Create an account
          </Link>
        </div>
      </div>

      <p className="mt-8 text-xs text-gray-400">
        Current Version: 0.2.3 • Status: All users default to Admin
      </p>
    </div>
  );
}
