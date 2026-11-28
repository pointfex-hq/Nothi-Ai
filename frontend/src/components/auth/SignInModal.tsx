'use client';

import { useState, useEffect, useMemo, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { serverApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { isAdmin } from '@/lib/role';
import { ConfirmDialog } from '@/components/ui/Primitives';

interface SignInModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: 'register' | 'signin';
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function getPasswordStrength(pwd: string) {
  const hasMinLen = pwd.length >= 8;
  const hasUpperAndLower = /[a-z]/.test(pwd) && /[A-Z]/.test(pwd);
  const hasNumberOrSymbol = /[\d!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(pwd);
  const isLong = pwd.length >= 12;

  let score = 0;
  if (hasMinLen) score += 1;
  if (hasUpperAndLower) score += 1;
  if (hasNumberOrSymbol) score += 1;
  if (isLong && hasUpperAndLower && hasNumberOrSymbol) score += 1;

  const label =
    pwd.length === 0
      ? ''
      : score <= 1
      ? 'Weak'
      : score === 2
      ? 'Fair'
      : score === 3
      ? 'Good'
      : 'Strong';

  const barColor =
    score <= 1
      ? 'bg-vermillion'
      : score === 2
      ? 'bg-brass'
      : score === 3
      ? 'bg-green-mid'
      : 'bg-green-deep';

  return {
    score,
    label,
    barColor,
    checks: { hasMinLen, hasUpperAndLower, hasNumberOrSymbol },
  };
}

function GoogleLogoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function EyeIcon({ open }: { open: boolean }) {
  return open ? (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function friendlyErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const msg = err.message || '';
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    return 'Unable to connect to the server. Please check your connection and try again.';
  }
  return msg || fallback;
}

export function SignInModal({ isOpen, onClose, defaultTab = 'signin' }: SignInModalProps) {
  const router = useRouter();
  const { signIn, register, user, signOut } = useAuth();

  const [activeTab, setActiveTab] = useState<'register' | 'signin'>(defaultTab);

  // Sign In fields
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPwd, setShowSignInPwd] = useState(false);
  const [signInScope, setSignInScope] = useState(false);
  const [signInTouched, setSignInTouched] = useState<{ email?: boolean; password?: boolean; scope?: boolean }>({});

  // Registration fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegPwd, setShowRegPwd] = useState(false);
  const [showRegConfirmPwd, setShowRegConfirmPwd] = useState(false);
  const [registerScope, setRegisterScope] = useState(false);
  const [regTouched, setRegTouched] = useState<{
    name?: boolean;
    email?: boolean;
    password?: boolean;
    confirmPassword?: boolean;
    scope?: boolean;
  }>({});

  const [isLoading, setIsLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicateEmailPrompt, setDuplicateEmailPrompt] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);

  const strength = useMemo(() => getPasswordStrength(password), [password]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const switchTab = (tab: 'signin' | 'register') => {
    setActiveTab(tab);
    setError(null);
    setDuplicateEmailPrompt(false);
    setSignInTouched({});
    setRegTouched({});
  };

  // Sign-In field errors
  const signInFieldErrors = {
    email: !signInEmail.trim() ? 'Enter your email address or username.' : '',
    password: !signInPassword ? 'Enter your password.' : '',
    scope: !signInScope ? 'Please confirm the workspace scope notice.' : '',
  };

  // Registration field errors
  const regFieldErrors = {
    name: !name.trim()
      ? 'Enter your full name.'
      : name.trim().length < 2 || name.trim().length > 80
      ? 'Name must be between 2 and 80 characters.'
      : '',
    email: !email.trim()
      ? 'Enter your email address.'
      : !EMAIL_REGEX.test(email.trim())
      ? 'Enter a valid email address (e.g., name@domain.com).'
      : '',
    password: !password
      ? 'Create a password.'
      : password.length < 8 || password.length > 128
      ? 'Password must be between 8 and 128 characters.'
      : !/\S/.test(password)
      ? 'Password cannot be only spaces.'
      : '',
    confirmPassword: !confirmPassword
      ? 'Confirm your password.'
      : confirmPassword !== password
      ? 'Passwords do not match.'
      : '',
    scope: !registerScope ? 'Please confirm the workspace scope notice.' : '',
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setDuplicateEmailPrompt(false);
    setGoogleLoading(true);
    setIsLoading(true);
    try {
      const { url } = await serverApi.auth.beginGoogleSignIn(true);
      window.location.assign(url);
    } catch (err: unknown) {
      setError(friendlyErrorMessage(err, 'Google sign-in is currently unavailable.'));
      setGoogleLoading(false);
      setIsLoading(false);
    }
  };

  const isSignInValid =
    !signInFieldErrors.email && !signInFieldErrors.password && !signInFieldErrors.scope;

  const isRegisterValid =
    !regFieldErrors.name &&
    !regFieldErrors.email &&
    !regFieldErrors.password &&
    !regFieldErrors.confirmPassword &&
    !regFieldErrors.scope;

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setRegTouched({ name: true, email: true, password: true, confirmPassword: true, scope: true });
    setError(null);
    setDuplicateEmailPrompt(false);

    if (
      regFieldErrors.name ||
      regFieldErrors.email ||
      regFieldErrors.password ||
      regFieldErrors.confirmPassword ||
      regFieldErrors.scope
    ) {
      return;
    }

    setIsLoading(true);
    try {
      await register({
        email: email.trim().toLowerCase(),
        password,
        acknowledgeScope: registerScope,
        name: name.trim(),
      });
      setIsLoading(false);
      onClose();
      router.push('/chat');
    } catch (err: unknown) {
      setIsLoading(false);
      const status = (err as { status?: number })?.status;
      const msg = friendlyErrorMessage(err, 'Could not create your account. Please try again.');
      setError(msg);
      if (status === 409 || /already exists|already taken/i.test(msg)) {
        setDuplicateEmailPrompt(true);
      }
    }
  };

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setSignInTouched({ email: true, password: true, scope: true });
    setError(null);
    setDuplicateEmailPrompt(false);

    if (signInFieldErrors.email || signInFieldErrors.password || signInFieldErrors.scope) {
      return;
    }

    setIsLoading(true);
    try {
      const authUser = await signIn({
        email: signInEmail.trim().toLowerCase(),
        password: signInPassword,
        acknowledgeScope: signInScope,
      });
      setIsLoading(false);
      onClose();
      if (isAdmin(authUser)) {
        router.push('/admin');
      } else {
        router.push('/chat');
      }
    } catch (err: unknown) {
      setIsLoading(false);
      setError(friendlyErrorMessage(err, 'The email/username or password you entered is incorrect.'));
    }
  };

  const inputBase =
    'w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border bg-paper-light text-sm font-sans text-ink focus-visible:ring-2 focus-visible:ring-brass focus-visible:outline-hidden transition-all placeholder:text-ink-muted/55';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-ink/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl border border-border bg-paper shadow-2xl p-5 sm:p-7 space-y-5 relative text-ink animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header & Close Button */}
        <div className="flex items-start justify-between gap-3 border-b border-border/70 pb-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-brass font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-green-deep" />
              <span>Nothi AI v1.2.0</span>
            </div>
            <h2 id="auth-modal-title" className="font-heading text-2xl font-bold text-green-deep mt-1">
              {user
                ? 'Account Session'
                : activeTab === 'register'
                ? 'Create Your Account'
                : 'Sign In to Nothi AI'}
            </h2>
            <p className="text-xs text-ink-muted font-sans mt-0.5 leading-relaxed">
              {user
                ? 'You are currently signed in to your workspace.'
                : activeTab === 'register'
                ? 'Register to browse chats, request a free trial, and access property law tools.'
                : 'Welcome back. Enter your credentials to continue.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-2 rounded-full text-ink-muted hover:text-ink hover:bg-paper-dark font-mono text-sm focus-visible:ring-2 focus-visible:ring-brass focus-visible:outline-hidden cursor-pointer transition-colors shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Already Signed In View */}
        {user ? (
          <div className="space-y-5 py-1">
            <div className="p-4 rounded-xl bg-paper-dark/60 border border-border space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono font-bold text-green-deep uppercase tracking-wider flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                  Active Session
                </span>
                <span
                  className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold font-mono uppercase tracking-wider ${
                    user.role === 'admin' ? 'bg-green-deep text-paper' : 'bg-brass/20 text-ink'
                  }`}
                >
                  {user.role === 'admin' ? 'Administrator' : 'Member'}
                </span>
              </div>
              <div className="font-heading text-xl font-bold text-ink truncate">{user.name}</div>
              <div className="text-xs font-mono text-ink-muted truncate">{user.email}</div>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setSignOutConfirmOpen(true)}
                className="flex-1 py-2.5 rounded-xl border border-vermillion/40 text-vermillion hover:bg-vermillion/10 font-sans text-xs font-bold transition-all cursor-pointer"
              >
                Sign Out
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 rounded-xl bg-green-deep text-paper hover:bg-green-mid font-sans text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Tab Switcher */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-paper-dark/70 border border-border">
              <button
                type="button"
                onClick={() => switchTab('signin')}
                className={`py-2 text-xs font-sans font-semibold rounded-lg transition-all cursor-pointer ${
                  activeTab === 'signin'
                    ? 'bg-green-deep text-paper shadow-xs font-bold'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchTab('register')}
                className={`py-2 text-xs font-sans font-semibold rounded-lg transition-all cursor-pointer ${
                  activeTab === 'register'
                    ? 'bg-green-deep text-paper shadow-xs font-bold'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Create Account
              </button>
            </div>

            {/* Google Sign-In / Sign-Up at Top (No checkbox required) */}
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={isLoading}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-border bg-white/90 text-ink text-xs font-sans font-semibold hover:border-brass hover:bg-paper-light focus-visible:ring-2 focus-visible:ring-brass focus-visible:outline-hidden transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2.5 shadow-2xs"
            >
              <GoogleLogoIcon />
              <span>{googleLoading ? 'Redirecting to Google...' : 'Continue with Google'}</span>
            </button>

            <div className="relative flex items-center">
              <div className="flex-grow border-t border-border" />
              <span className="mx-3 text-[11px] font-sans text-ink-muted">or continue with email</span>
              <div className="flex-grow border-t border-border" />
            </div>

            {/* Form-level Error Alert */}
            {error && (
              <div role="alert" className="p-3 rounded-xl bg-vermillion/10 border border-vermillion/30 text-vermillion text-xs font-sans space-y-2">
                <p>{error}</p>
                {duplicateEmailPrompt && (
                  <button
                    type="button"
                    onClick={() => {
                      setSignInEmail(email.trim().toLowerCase());
                      switchTab('signin');
                    }}
                    className="font-semibold underline text-green-deep hover:text-green-mid cursor-pointer"
                  >
                    Sign in with this email instead →
                  </button>
                )}
              </div>
            )}

            {activeTab === 'signin' ? (
              <form onSubmit={handleSignIn} noValidate className="space-y-4">
                <div>
                  <label htmlFor="signin-identifier" className="block text-xs font-sans font-semibold text-ink mb-1.5">
                    Email or Username
                  </label>
                  <input
                    id="signin-identifier"
                    type="text"
                    autoComplete="username"
                    value={signInEmail}
                    onChange={(e) => setSignInEmail(e.target.value)}
                    onBlur={() => setSignInTouched((t) => ({ ...t, email: true }))}
                    placeholder="name@chamber.com"
                    autoFocus
                    className={`${inputBase} ${
                      signInTouched.email && signInFieldErrors.email ? 'border-vermillion' : 'border-border'
                    }`}
                  />
                  {signInTouched.email && signInFieldErrors.email && (
                    <p className="text-[11px] font-sans text-vermillion mt-1">{signInFieldErrors.email}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="signin-password" className="block text-xs font-sans font-semibold text-ink mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="signin-password"
                      type={showSignInPwd ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={signInPassword}
                      onChange={(e) => setSignInPassword(e.target.value)}
                      onBlur={() => setSignInTouched((t) => ({ ...t, password: true }))}
                      placeholder="Enter your password"
                      className={`${inputBase} pr-10 ${
                        signInTouched.password && signInFieldErrors.password ? 'border-vermillion' : 'border-border'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignInPwd((v) => !v)}
                      aria-label={showSignInPwd ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <EyeIcon open={showSignInPwd} />
                    </button>
                  </div>
                  {signInTouched.password && signInFieldErrors.password && (
                    <p className="text-[11px] font-sans text-vermillion mt-1">{signInFieldErrors.password}</p>
                  )}
                </div>

                <div>
                  <label className="flex items-start gap-2.5 text-xs font-sans text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={signInScope}
                      onChange={(e) => {
                        setSignInScope(e.target.checked);
                        setSignInTouched((t) => ({ ...t, scope: true }));
                      }}
                      className="mt-0.5 rounded border-border"
                    />
                    <span className="leading-snug">
                      I understand that Nothi AI assists with Bangladeshi property law research and is not legal advice.
                    </span>
                  </label>
                  {signInTouched.scope && signInFieldErrors.scope && (
                    <p className="text-[11px] font-sans text-vermillion mt-1">{signInFieldErrors.scope}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isLoading || !isSignInValid}
                  className="w-full min-h-[44px] py-3 rounded-xl bg-green-deep hover:bg-green-mid text-paper font-sans text-xs font-bold uppercase tracking-wider transition-all shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-green-deep"
                >
                  {isLoading && !googleLoading ? 'Signing In...' : 'Sign In →'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} noValidate className="space-y-3.5">
                <div>
                  <label htmlFor="reg-name" className="block text-xs font-sans font-semibold text-ink mb-1">
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onBlur={() => setRegTouched((t) => ({ ...t, name: true }))}
                    placeholder="e.g. Adv. Rafiqul Islam"
                    autoFocus
                    className={`${inputBase} ${
                      regTouched.name && regFieldErrors.name ? 'border-vermillion' : 'border-border'
                    }`}
                  />
                  {regTouched.name && regFieldErrors.name && (
                    <p className="text-[11px] font-sans text-vermillion mt-1">{regFieldErrors.name}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="reg-email" className="block text-xs font-sans font-semibold text-ink mb-1">
                    Email Address
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setDuplicateEmailPrompt(false);
                    }}
                    onBlur={() => setRegTouched((t) => ({ ...t, email: true }))}
                    placeholder="name@chamber.com"
                    className={`${inputBase} ${
                      regTouched.email && regFieldErrors.email ? 'border-vermillion' : 'border-border'
                    }`}
                  />
                  {regTouched.email && regFieldErrors.email && (
                    <p className="text-[11px] font-sans text-vermillion mt-1">{regFieldErrors.email}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="reg-password" className="block text-xs font-sans font-semibold text-ink mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="reg-password"
                      type={showRegPwd ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onBlur={() => setRegTouched((t) => ({ ...t, password: true }))}
                      placeholder="Minimum 8 characters"
                      className={`${inputBase} pr-10 ${
                        regTouched.password && regFieldErrors.password ? 'border-vermillion' : 'border-border'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPwd((v) => !v)}
                      aria-label={showRegPwd ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <EyeIcon open={showRegPwd} />
                    </button>
                  </div>
                  {regTouched.password && regFieldErrors.password && (
                    <p className="text-[11px] font-sans text-vermillion mt-1">{regFieldErrors.password}</p>
                  )}

                  {/* Password Strength Meter & Checklist */}
                  {password.length > 0 && (
                    <div className="mt-2 p-2.5 rounded-lg bg-paper-light border border-border/80 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-sans">
                        <span className="text-ink-muted font-medium">Password strength</span>
                        <span className="font-semibold text-ink">{strength.label}</span>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {[1, 2, 3, 4].map((idx) => (
                          <div
                            key={idx}
                            className={`h-1.5 rounded-full transition-colors ${
                              strength.score >= idx ? strength.barColor : 'bg-paper-dark'
                            }`}
                          />
                        ))}
                      </div>
                      <ul className="space-y-1 text-[11px] font-sans">
                        <li className={strength.checks.hasMinLen ? 'text-green-deep font-medium' : 'text-ink-muted'}>
                          {strength.checks.hasMinLen ? '✓' : '○'} Minimum 8 characters
                        </li>
                        <li className={strength.checks.hasUpperAndLower ? 'text-green-deep font-medium' : 'text-ink-muted'}>
                          {strength.checks.hasUpperAndLower ? '✓' : '○'} Uppercase &amp; lowercase letters
                        </li>
                        <li className={strength.checks.hasNumberOrSymbol ? 'text-green-deep font-medium' : 'text-ink-muted'}>
                          {strength.checks.hasNumberOrSymbol ? '✓' : '○'} Number or special character
                        </li>
                      </ul>
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="reg-confirm-password" className="block text-xs font-sans font-semibold text-ink mb-1">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <input
                      id="reg-confirm-password"
                      type={showRegConfirmPwd ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      onBlur={() => setRegTouched((t) => ({ ...t, confirmPassword: true }))}
                      placeholder="Re-enter your password"
                      className={`${inputBase} pr-10 ${
                        (regTouched.confirmPassword || confirmPassword.length > 0) && regFieldErrors.confirmPassword
                          ? 'border-vermillion'
                          : 'border-border'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegConfirmPwd((v) => !v)}
                      aria-label={showRegConfirmPwd ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <EyeIcon open={showRegConfirmPwd} />
                    </button>
                  </div>
                  {(regTouched.confirmPassword || confirmPassword.length > 0) && regFieldErrors.confirmPassword && (
                    <p className="text-[11px] font-sans text-vermillion mt-1">{regFieldErrors.confirmPassword}</p>
                  )}
                </div>

                <div>
                  <label className="flex items-start gap-2.5 text-xs font-sans text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={registerScope}
                      onChange={(e) => {
                        setRegisterScope(e.target.checked);
                        setRegTouched((t) => ({ ...t, scope: true }));
                      }}
                      className="mt-0.5 rounded border-border"
                    />
                    <span className="leading-snug">
                      I understand that Nothi AI assists with Bangladeshi property law research and is not legal advice.
                    </span>
                  </label>
                  {regTouched.scope && regFieldErrors.scope && (
                    <p className="text-[11px] font-sans text-vermillion mt-1">{regFieldErrors.scope}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isLoading || !isRegisterValid}
                  className="w-full min-h-[44px] py-3 rounded-xl bg-green-deep hover:bg-green-mid text-paper font-sans text-xs font-bold uppercase tracking-wider transition-all shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-green-deep"
                >
                  {isLoading && !googleLoading ? 'Creating Account...' : 'Create Account →'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={signOutConfirmOpen}
        title="Sign Out?"
        description="Are you sure you want to sign out of your Nothi AI account?"
        confirmLabel="Yes, Sign Out"
        destructive
        loading={isLoading}
        onConfirm={async () => {
          setIsLoading(true);
          await signOut();
          setIsLoading(false);
          setSignOutConfirmOpen(false);
        }}
        onCancel={() => setSignOutConfirmOpen(false)}
      />
    </div>
  );
}
