import { AdminSession } from '../types';
import { getItem, setItem, removeItem, STORAGE_KEYS } from '../utilities/storage';
import { api, ApiError, refreshAdminCatalog, refreshAdminPromotions, reportBackendError, setAdminToken } from './backend';

const FAILED_ATTEMPTS_KEY = 'qt_admin_failed_attempts';
const LOCKED_UNTIL_KEY = 'qt_admin_locked_until';
const REMEMBERED_EMAIL_KEY = 'qt_admin_remembered_email';
export const authService = {
  getSession(): AdminSession | null {
    const session = getItem<AdminSession | null>(STORAGE_KEYS.ADMIN_SESSION, null);
    if (!session) return null;

    // 30-minute inactivity auto-logout check
    const sessionDuration = 30 * 60 * 1000;
    if (Date.now() - session.loginTime > sessionDuration) {
      this.logout();
      return null;
    }

    return session;
  },

  getLockoutState(): { isLocked: boolean; lockTimeRemaining: number; failedAttempts: number } {
    const now = Date.now();
    const lockedUntil = getItem<number>(LOCKED_UNTIL_KEY, 0);
    const failedAttempts = getItem<number>(FAILED_ATTEMPTS_KEY, 0);
    const isLocked = lockedUntil > now;
    const lockTimeRemaining = isLocked ? Math.ceil((lockedUntil - now) / 1000) : 0;

    return { isLocked, lockTimeRemaining, failedAttempts };
  },

  getRememberedEmail(): string {
    return getItem<string>(REMEMBERED_EMAIL_KEY, '');
  },

  setRememberedEmail(email: string): void {
    setItem(REMEMBERED_EMAIL_KEY, email);
  },

  acceptLogin(
    result: {
      token: string;
      email: string;
      name: string;
      role: string;
      profileImageUrl?: string | null;
      emailVerified?: boolean;
    },
    rememberMe: boolean = true
  ): AdminSession {
    setAdminToken(result.token);
    const session: AdminSession = {
      email: result.email,
      name: result.name,
      role: result.role === 'Staff' ? 'Staff' : 'Owner',
      loginTime: Date.now(),
      rememberMe,
      profileImageUrl: result.profileImageUrl || undefined,
      emailVerified: result.emailVerified,
    };
    setItem(STORAGE_KEYS.ADMIN_SESSION, session);
    setItem(FAILED_ATTEMPTS_KEY, 0);
    removeItem(LOCKED_UNTIL_KEY);
    if (rememberMe) this.setRememberedEmail(result.email);
    window.dispatchEvent(new Event('quantum_auth_updated'));
    return session;
  },

  async login(
    emailOrPassword: string,
    passwordArg?: string,
    rememberMe: boolean = true
  ): Promise<{
    success: boolean;
    session?: AdminSession;
    error?: string;
    isLocked?: boolean;
    requiresCode?: boolean;
    challengeToken?: string;
  }> {
    const { isLocked, lockTimeRemaining } = this.getLockoutState();

    if (isLocked) {
      const mins = Math.ceil(lockTimeRemaining / 60);
      return {
        success: false,
        isLocked: true,
        error: `Account locked due to multiple failed attempts. Please retry in ${mins} minute(s).`,
      };
    }

    let email = '';
    let password = '';

    if (passwordArg !== undefined) {
      email = emailOrPassword.trim();
      password = passwordArg;
    } else {
      password = emailOrPassword;
    }

    if (passwordArg !== undefined && (!email || !email.includes('@'))) {
      return {
        success: false,
        error: 'Please enter a valid administrator email address.',
      };
    }

    try {
      const result = await api<{
        token: string | null;
        email: string;
        name: string;
        role: string;
        profileImageUrl?: string | null;
        emailVerified?: boolean;
        requiresCode?: boolean;
        challengeToken?: string | null;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, rememberMe }),
      });
      if (result.requiresCode) {
        if (!result.challengeToken) throw new Error('The server did not create a sign-in challenge.');
        return { success: false, requiresCode: true, challengeToken: result.challengeToken };
      }
      if (!result.token) throw new Error('The server did not return an administrator session.');
      const session = this.acceptLogin({ ...result, token: result.token }, rememberMe);
      await Promise.all([refreshAdminCatalog(), refreshAdminPromotions()]).catch(reportBackendError);
      return { success: true, session };
    } catch (error) {
      if (error instanceof ApiError) {
        const message = error.message || 'Invalid administrator email or password.';
        const locked = error.status === 423 || message.toLowerCase().includes('locked');
        return { success: false, isLocked: locked, error: message };
      }
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unable to reach the authentication service. Please try again.',
      };
    }
  },

  async verifyLoginCode(
    challengeToken: string,
    code: string,
    rememberMe: boolean = true
  ): Promise<{ success: boolean; session?: AdminSession; error?: string }> {
    try {
      const result = await api<{
        token: string;
        email: string;
        name: string;
        role: string;
        profileImageUrl?: string | null;
        emailVerified?: boolean;
      }>('/api/auth/verify-admin-login-code', {
        method: 'POST',
        body: JSON.stringify({ challengeToken, code }),
      });
      if (!result.token) throw new Error('The server did not return an administrator session.');
      const session = this.acceptLogin({ ...result, token: result.token }, rememberMe);
      await Promise.all([refreshAdminCatalog(), refreshAdminPromotions()]).catch(reportBackendError);
      return { success: true, session };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to verify sign-in code.',
      };
    }
  },

  logout(): void {
    removeItem(STORAGE_KEYS.ADMIN_SESSION);
    setAdminToken(null);
    window.dispatchEvent(new Event('quantum_auth_updated'));
  },

  resetLockout(): void {
    setItem(FAILED_ATTEMPTS_KEY, 0);
    removeItem(LOCKED_UNTIL_KEY);
  },

  async forgotPassword(email: string): Promise<{ success: boolean; message: string }> {
    try {
      const res = await api<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      return { success: true, message: res.message || 'If the account exists, a reset link will be sent.' };
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : 'Failed to send reset link.' };
    }
  },

  async resetPassword(token: string, newPassword: string): Promise<{ success: boolean; message: string }> {
    try {
      const res = await api<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      });
      return { success: true, message: res.message || 'Password has been reset successfully.' };
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : 'Failed to reset password.' };
    }
  },
};
