'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginForm() {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function requestOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');

    if (!/^[6-9]\d{9}$/.test(phone)) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Unable to request OTP.');
      }

      setOtpRequested(true);
      setMessage(data.message || 'If the number is registered, an OTP will be sent.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to request OTP.');
    } finally {
      setLoading(false);
    }
  }

  async function verifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');

    if (!/^\d{6}$/.test(otp)) {
      setError('Enter the 6-digit OTP.');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, otp }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'OTP verification failed.');
      }

      const landing = data.user?.role === 'PARTNER' ? '/partner' : data.user?.role === 'VENDOR' ? '/vendor' : '/dashboard';
      router.replace(landing);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-5 py-12">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-2xl lg:grid-cols-2">
        <section className="hidden flex-col justify-between bg-blue-700 p-12 text-white lg:flex">
          <div>
            <div className="mb-12 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-xl font-black text-blue-700">
                F
              </div>
              <span className="text-2xl font-bold tracking-tight">FleetTrack</span>
            </div>
            <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-blue-200">
              Fleet management platform
            </p>
            <h1 className="max-w-sm text-4xl font-bold leading-tight">
              Your fleet operations, all in one place.
            </h1>
            <p className="mt-6 max-w-sm leading-7 text-blue-100">
              Manage drivers, vehicles, trips and expenses through one
              centralized dashboard.
            </p>
          </div>
          <p className="text-sm text-blue-200">
            Secure access for authorized administrators.
          </p>
        </section>

        <section className="flex flex-col justify-center px-7 py-12 sm:px-12">
          <div className="mb-10 lg:hidden">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-lg font-black text-white">
                F
              </div>
              <span className="text-2xl font-bold text-slate-900">FleetTrack</span>
            </div>
          </div>

          <div className="mb-8">
            <p className="text-sm font-semibold uppercase tracking-wider text-blue-700">
              Admin portal
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Sign in to your account
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-500">
              Use your registered mobile number to receive a one-time password.
            </p>
          </div>

          <form
            onSubmit={otpRequested ? verifyOtp : requestOtp}
            className="space-y-5"
          >
            <div>
              <label htmlFor="phone" className="mb-2 block text-sm font-semibold text-slate-700">
                Mobile number
              </label>
              <div className="flex overflow-hidden rounded-xl border border-slate-300 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-100">
                <span className="flex items-center border-r border-slate-200 bg-slate-50 px-4 text-sm font-medium text-slate-600">
                  +91
                </span>
                <input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={10}
                  value={phone}
                  onChange={(event) => setPhone(event.target.value.replace(/\D/g, ''))}
                  disabled={otpRequested || loading}
                  placeholder="10-digit mobile number"
                  className="min-w-0 flex-1 px-4 py-3.5 text-slate-900 outline-none disabled:bg-slate-50"
                  required
                />
              </div>
            </div>

            {otpRequested && (
              <div>
                <label htmlFor="otp" className="mb-2 block text-sm font-semibold text-slate-700">
                  One-time password
                </label>
                <input
                  id="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otp}
                  onChange={(event) => setOtp(event.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit OTP"
                  className="w-full rounded-xl border border-slate-300 px-4 py-3.5 tracking-[0.35em] text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  required
                />
                <button
                  type="button"
                  onClick={() => {
                    setOtpRequested(false);
                    setOtp('');
                    setError('');
                    setMessage('');
                  }}
                  className="mt-2 text-sm font-medium text-blue-700 hover:text-blue-900"
                >
                  Change mobile number
                </button>
              </div>
            )}

            {error && (
              <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </p>
            )}

            {message && (
              <p role="status" className="rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-800">
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-blue-700 px-5 py-3.5 font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading
                ? 'Please wait...'
                : otpRequested
                  ? 'Verify and sign in'
                  : 'Send OTP'}
            </button>
          </form>

          <p className="mt-8 text-center text-xs leading-5 text-slate-400">
            Access is restricted to active FleetTrack administrators and
            authorized managers.
          </p>
        </section>
      </div>
    </main>
  );
}
