import React, { FormEvent, useState } from 'react';
import { Link, Location, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { authService } from '../../services/authService';
import { isValidEmail } from '../../utilities/validation';
import { Icons } from '../../utilities/icons';
import logoIcon from '../../assets/brand/logo-icon.png';

const AdminAuthShell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="grid min-h-screen grid-cols-1 bg-[#F3F6FB] text-slate-900 lg:grid-cols-2">
    <section className="flex min-h-[250px] flex-col justify-end bg-[#050B18] px-6 pb-8 pt-10 text-white sm:min-h-[280px] sm:px-10 lg:min-h-screen lg:px-[12%] lg:pb-16 lg:pt-12">
      <Link to="/" className="mb-5 inline-flex w-fit items-center gap-2.5" aria-label="QuantumTech storefront">
        <img src={logoIcon} alt="" className="h-9 w-9 object-contain" />
        <span className="text-xl font-bold tracking-tight text-white">QuantumTech</span>
      </Link>
      <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
        Run the <span className="text-blue-500">store, calmly.</span>
      </h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-slate-400 sm:text-base">
        Manage products, orders, delivery and offers for QuantumTech.
      </p>
    </section>
    <main className="flex min-w-0 items-center justify-center px-4 py-8 sm:px-6 lg:px-10">
      {children}
    </main>
  </div>
);

const AuthCard: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <section className="w-full max-w-[390px] rounded-[22px] border border-slate-100 bg-white p-6 shadow-[0_12px_40px_rgba(15,23,42,0.06)] sm:p-8">
    {children}
  </section>
);

export const AdminLoginPage: React.FC = () => {
  const { isAuthenticated, login, verifyLoginCode, rememberedEmail } = useAdminAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const redirectState = location.state as { from?: Location } | null;
  const from = redirectState?.from;
  const destination = from?.pathname.startsWith('/admin/')
    ? { pathname: from.pathname, search: from.search, hash: from.hash }
    : '/admin/dashboard';

  const [email, setEmail] = useState(rememberedEmail);
  const [password, setPassword] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [isForgotMode, setIsForgotMode] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldError, setFieldError] = useState<'email' | 'password' | null>(null);
  const [success, setSuccess] = useState('');

  if (isAuthenticated) return <Navigate to={destination} replace />;

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setFieldError(null);
    setSuccess('');

    if (!isValidEmail(email.trim())) {
      setError('Enter a valid email address.');
      setFieldError('email');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      setFieldError('password');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await login(email.trim(), password, rememberMe);
      if (result.requiresCode && result.challengeToken) {
        setChallengeToken(result.challengeToken);
        setVerificationCode('');
        return;
      }
      if (!result.success) {
        setError(result.error || 'Unable to sign in. Please try again.');
        return;
      }
      navigate(destination, { replace: true });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to sign in. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setFieldError(null);
    setSuccess('');

    if (!isValidEmail(email.trim())) {
      setError('Enter a valid email address.');
      setFieldError('email');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authService.forgotPassword(email.trim());
      if (result.success) setSuccess(result.message);
      else setError(result.message);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to request a reset link.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AdminAuthShell>
      <AuthCard>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          {isForgotMode ? 'Reset your password' : challengeToken ? 'Verify your sign in' : 'Admin sign in'}
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          {isForgotMode
            ? 'We’ll email a reset link if the account is eligible.'
            : challengeToken
              ? `Enter the six-digit code sent to ${email}.`
              : 'Use your store admin account.'}
        </p>

        <form
          noValidate
          className="mt-5 space-y-4"
          onSubmit={(event) => {
            if (challengeToken) {
              event.preventDefault();
              void (async () => {
                setError('');
                if (!/^\d{6}$/.test(verificationCode)) {
                  setError('Enter the six-digit verification code.');
                  return;
                }
                setIsSubmitting(true);
                try {
                  const result = await verifyLoginCode(challengeToken, verificationCode, rememberMe);
                  if (!result.success) {
                    setError(result.error || 'Unable to verify the code. Request a new sign-in code.');
                    return;
                  }
                  navigate(destination, { replace: true });
                } catch (submitError) {
                  setError(submitError instanceof Error ? submitError.message : 'Unable to verify the code.');
                } finally {
                  setIsSubmitting(false);
                }
              })();
            } else {
              void (isForgotMode ? handleForgotPassword(event) : handleLogin(event));
            }
          }}
        >
          {!challengeToken && <div>
            <label htmlFor="admin-login-email" className="mb-1.5 block text-sm font-medium text-slate-800">
              Email
            </label>
            <input
              id="admin-login-email"
              type="email"
              autoComplete="username"
              maxLength={254}
              required
              value={email}
              aria-invalid={fieldError === 'email'}
              onChange={(event) => {
                setEmail(event.target.value);
                setError('');
                setFieldError(null);
                setSuccess('');
              }}
              placeholder="admin@example.com"
              className={`h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-slate-900 outline-none transition focus:ring-2 ${
                fieldError === 'email'
                  ? 'border-red-500 focus:border-red-500 focus:ring-red-100'
                  : 'border-slate-200 focus:border-blue-600 focus:ring-blue-100'
              }`}
            />
          </div>}

          {!isForgotMode && !challengeToken && (
            <div>
              <label htmlFor="admin-login-password" className="mb-1.5 block text-sm font-medium text-slate-800">
                Password
              </label>
              <input
                id="admin-login-password"
                type="password"
                autoComplete="current-password"
                maxLength={72}
                required
                value={password}
                aria-invalid={fieldError === 'password'}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError('');
                  setFieldError(null);
                }}
                placeholder="Enter your password"
                className={`h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-slate-900 outline-none transition focus:ring-2 ${
                  fieldError === 'password'
                    ? 'border-red-500 focus:border-red-500 focus:ring-red-100'
                    : 'border-slate-200 focus:border-blue-600 focus:ring-blue-100'
                }`}
              />
            </div>
          )}

          {challengeToken && (
            <div>
              <label htmlFor="admin-login-code" className="mb-1.5 block text-sm font-medium text-slate-800">
                Verification code
              </label>
              <input
                id="admin-login-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={verificationCode}
                onChange={(event) => {
                  setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6));
                  setError('');
                }}
                placeholder="000000"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-center font-mono text-lg tracking-[0.4em] text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          )}

          {!isForgotMode && !challengeToken && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <label className="inline-flex cursor-pointer items-center gap-2 text-slate-600">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-blue-600"
                />
                Remember me
              </label>
              <button
                type="button"
                onClick={() => {
                  setIsForgotMode(true);
                  setError('');
                  setFieldError(null);
                  setSuccess('');
                }}
                className="font-semibold text-blue-600 hover:text-blue-700 hover:underline"
              >
                Forgot password?
              </button>
            </div>
          )}

          {error && <p role="alert" className="text-sm leading-5 text-red-600">{error}</p>}
          {success && <p role="status" className="text-sm leading-5 text-emerald-700">{success}</p>}

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex h-11 w-full items-center justify-center rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
          >
            {isSubmitting
              ? (isForgotMode ? 'Sending…' : challengeToken ? 'Verifying…' : 'Signing in…')
              : (isForgotMode ? 'Send reset link' : challengeToken ? 'Verify and sign in' : 'Sign in')}
          </button>
        </form>

        {challengeToken ? (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              setChallengeToken('');
              setVerificationCode('');
              setPassword('');
              setError('');
            }}
            className="mt-4 w-full text-sm font-semibold text-blue-600 hover:underline disabled:opacity-60"
          >
            Back to sign in
          </button>
        ) : isForgotMode ? (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              setIsForgotMode(false);
              setError('');
              setFieldError(null);
              setSuccess('');
            }}
            className="mt-4 w-full text-sm font-semibold text-blue-600 hover:underline disabled:opacity-60"
          >
            Back to sign in
          </button>
        ) : (
          <Link to="/" className="mt-5 flex items-center justify-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-600">
            <FontAwesomeIcon icon={Icons.store} className="h-3.5 w-3.5" />
            Back to storefront
          </Link>
        )}
      </AuthCard>
    </AdminAuthShell>
  );
};

export const AdminPasswordResetPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    const passwordBytes = new TextEncoder().encode(password).length;
    if (!token) {
      setError('This reset link is invalid or has expired. Request a new one.');
      return;
    }
    if (passwordBytes < 8 || passwordBytes > 72) {
      setError('Password must be between 8 and 72 bytes.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authService.resetPassword(token, password);
      if (result.success) setSuccess(result.message);
      else setError(result.message);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to reset the password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AdminAuthShell>
      <AuthCard>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Set a new password</h2>
        <p className="mt-2 text-sm text-slate-500">Choose a strong password for your store admin account.</p>

        {success ? (
          <div className="mt-5">
            <p role="status" className="text-sm leading-5 text-emerald-700">{success}</p>
            <Link to="/admin/login" className="mt-5 flex h-11 items-center justify-center rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700">
              Back to sign in
            </Link>
          </div>
        ) : !token ? (
          <div className="mt-5">
            <p role="alert" className="text-sm leading-5 text-red-600">
              This reset link is invalid or has expired. Request a new one.
            </p>
            <Link to="/admin/login" className="mt-5 flex h-11 items-center justify-center rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700">
              Return to sign in
            </Link>
          </div>
        ) : (
          <form noValidate onSubmit={(event) => void handleReset(event)} className="mt-5 space-y-4">
            <div>
              <label htmlFor="admin-new-password" className="mb-1.5 block text-sm font-medium text-slate-800">
                New password
              </label>
              <input
                id="admin-new-password"
                type="password"
                autoComplete="new-password"
                maxLength={72}
                required
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError('');
                }}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              />
            </div>
            <div>
              <label htmlFor="admin-confirm-password" className="mb-1.5 block text-sm font-medium text-slate-800">
                Confirm new password
              </label>
              <input
                id="admin-confirm-password"
                type="password"
                autoComplete="new-password"
                maxLength={72}
                required
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  setError('');
                }}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              />
            </div>
            {error && <p role="alert" className="text-sm leading-5 text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={isSubmitting || !token}
              className="flex h-11 w-full items-center justify-center rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Updating…' : 'Update password'}
            </button>
          </form>
        )}

        {!success && token && (
          <Link to="/admin/login" className="mt-5 flex items-center justify-center text-sm font-medium text-blue-600 hover:underline">
            Back to sign in
          </Link>
        )}
      </AuthCard>
    </AdminAuthShell>
  );
};
