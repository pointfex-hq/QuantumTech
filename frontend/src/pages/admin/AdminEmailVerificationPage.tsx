import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { verifyAdminEmailChange } from '../../services/backend';

export const AdminEmailVerificationPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const hasSubmitted = useRef(false);
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(token ? 'loading' : 'error');
  const [message, setMessage] = useState(token ? 'Verifying your email address…' : 'This verification link is missing its token.');

  useEffect(() => {
    if (!token || hasSubmitted.current) return;
    hasSubmitted.current = true;
    verifyAdminEmailChange(token)
      .then((result) => {
        setStatus('success');
        setMessage(result.message);
      })
      .catch((error: unknown) => {
        setStatus('error');
        setMessage(error instanceof Error ? error.message : 'Unable to verify this email address.');
      });
  }, [token]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F3F6FB] px-4 py-8 text-slate-900">
      <section className="w-full max-w-md rounded-[22px] border border-slate-100 bg-white p-6 shadow-[0_12px_40px_rgba(15,23,42,0.06)] sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight">Email address verification</h1>
        <p
          role={status === 'error' ? 'alert' : 'status'}
          className={`mt-3 text-sm leading-6 ${status === 'error' ? 'text-red-600' : status === 'success' ? 'text-emerald-700' : 'text-slate-600'}`}
        >
          {message}
        </p>
        {status === 'success' && (
          <p className="mt-2 text-sm text-slate-500">Sign in again using your new email address.</p>
        )}
        <Link
          to="/admin/login"
          className="mt-6 flex h-11 items-center justify-center rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
        >
          Go to admin sign in
        </Link>
      </section>
    </main>
  );
};
