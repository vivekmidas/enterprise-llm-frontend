'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Shield } from 'lucide-react';
import { RegisterPayload } from '@/lib/types/login';
import { Button } from '@components/ui/button';
import { TextField } from '@components/ui/form-field';
import { Snackbar, type SnackbarSeverity } from '@components/ui/snackbar';

export default function SignupPage() {
  const router = useRouter();
  const [formData, setFormData] = useState({
    name: '',
    lastname: '',
    email: '',
    password: '',
  });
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.register(formData as RegisterPayload);
      setSnackbar({
        open: true,
        message: 'Registration successful! Please login.',
        severity: 'success',
      });
      setTimeout(() => {
        router.push('/admin');
      }, 1000);
    } catch (err: any) {
      setSnackbar({
        open: true,
        message: err?.message || 'Registration failed. Ensure all fields are filled correctly.',
        severity: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main
      id="main-content"
      className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-background px-4 py-8"
    >
      <Snackbar
        open={snackbar.open}
        message={snackbar.message}
        severity={snackbar.severity}
        autoHideDuration={6000}
        position="top-center"
        onClose={handleCloseSnackbar}
      />

      <div className="w-full max-w-md space-y-6 rounded-2xl bg-card text-card-foreground p-6 sm:p-8 shadow-lg border border-border">
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
            <Shield className="h-7 w-7 text-primary" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-headline text-card-foreground">Create Account</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">Enter your details to register</p>
        </div>

        <form className="space-y-5" onSubmit={handleSubmit}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <TextField
                id="signup-first-name"
                label="First Name"
                type="text"
                autoComplete="given-name"
                required
                placeholder="John"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
              <TextField
                id="signup-last-name"
                label="Last Name"
                type="text"
                autoComplete="family-name"
                required
                placeholder="Doe"
                value={formData.lastname}
                onChange={(e) => setFormData({ ...formData, lastname: e.target.value })}
              />
            </div>

            <TextField
              id="signup-email"
              label="Email Address"
              type="email"
              autoComplete="email"
              required
              placeholder="john.doe@example.com"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            />

            <TextField
              id="signup-password"
              label="Password"
              type="password"
              autoComplete="new-password"
              required
              placeholder="••••••••"
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            />
          </div>

          <Button
            type="submit"
            size="lg"
            loading={loading}
            disabled={loading}
            className="w-full h-11 rounded-xl font-semibold"
          >
            {loading ? 'Creating Account...' : 'Register Now'}
          </Button>
        </form>

        <div className="text-center pt-2 border-t border-border">
          <Link href="/admin" className="text-sm font-medium text-primary hover:underline">
            Already have an account? Login
          </Link>
        </div>
      </div>
    </main>
  );
}
