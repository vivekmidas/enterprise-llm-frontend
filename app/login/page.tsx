'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Cpu, ArrowRight } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { getDefaultRedirectForPermissions } from '@/lib/config/route_permissions';
import { Button } from '@components/ui/button';
import { TextField } from '@components/ui/form-field';
import { Snackbar, type SnackbarSeverity } from '@components/ui/snackbar';

export default function LoginPage() {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: SnackbarSeverity;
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
    <main
      id="main-content"
      className="min-h-[calc(100vh-4rem)] bg-background flex flex-col items-center justify-center p-6"
    >
      <Snackbar
        open={snackbar.open}
        message={snackbar.message}
        severity={snackbar.severity}
        autoHideDuration={6000}
        position="top-center"
        onClose={handleCloseSnackbar}
      />

      <div className="mb-8 flex flex-col items-center gap-2">
        <div className="bg-primary p-2.5 rounded-xl shadow-md">
          <Cpu className="h-7 w-7 text-primary-foreground" aria-hidden="true" />
        </div>
        <h1 className="text-headline text-foreground">Welcome Back</h1>
      </div>

      <div className="w-full max-w-md bg-card text-card-foreground rounded-2xl shadow-lg border border-border p-6 sm:p-8">
        <form className="space-y-5" onSubmit={handleLogin}>
          <TextField
            id="login-email"
            label="Work Email"
            type="email"
            autoComplete="email"
            required
            placeholder="name@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <TextField
            id="login-password"
            label="Password"
            type="password"
            autoComplete="current-password"
            required
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            labelAction={
              <Link href="/login" className="text-xs font-semibold text-primary hover:underline">
                Forgot?
              </Link>
            }
          />

          <Button
            type="submit"
            size="lg"
            loading={loading}
            disabled={loading}
            className="w-full h-11 rounded-xl font-semibold"
          >
            {loading ? 'Logging in...' : 'Log in to Console'}
            {!loading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
          </Button>
        </form>

        <div className="mt-8 pt-6 border-t border-border flex items-center justify-center gap-2">
          <span className="text-sm text-muted-foreground">New to Gateway?</span>
          <Link href="/signup" className="text-sm font-semibold text-primary hover:underline">
            Create an account
          </Link>
        </div>
      </div>

      <p className="mt-8 text-xs text-muted-foreground">
        Current Version: 0.2.3 • Status: All users default to Admin
      </p>
    </main>
  );
}
