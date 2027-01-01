import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import type { LmsClient } from '@lms/sdk';
import type { AuthResponse } from '@lms/shared';
import authIllustration from '../assets/auth-illustration.jpg';
import { Button } from '../components/button.js';
import { BrandLogo } from './brand-mark.js';
import type { InfoPageSlug } from './router.js';

export interface LoginViewProps {
  api: LmsClient;
  siteName?: string;
  initialMode?: 'login' | 'register';
  initialError?: string | null;
  googleReturnTo?: string;
  onOpenExternalAuth?: (url: string) => void;
  onBack?: () => void;
  onOpenPage?: (slug: InfoPageSlug) => void;
  onSuccess: (auth: AuthResponse) => void;
}

function GoogleMark() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.51h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.86c2.26-2.08 3.58-5.15 3.58-8.85z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.86-3c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.28v3.11A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.37-2.29V6.6H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.4l3.99-3.11z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.6l3.99 3.11c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function LoginView({
  api,
  siteName = 'Nexora',
  initialMode = 'login',
  initialError = null,
  googleReturnTo,
  onOpenExternalAuth,
  onBack,
  onOpenPage,
  onSuccess,
}: LoginViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [tipsOptIn, setTipsOptIn] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [googleNotice, setGoogleNotice] = useState<string | null>(null);
  const [googleStatus, setGoogleStatus] = useState<{
    configured: boolean;
    redirectFlowReady: boolean;
    clientId: string | null;
  }>({ configured: false, redirectFlowReady: false, clientId: null });

  const isRegister = mode === 'register';

  useEffect(() => {
    setError(initialError);
  }, [initialError]);

  useEffect(() => {
    let cancelled = false;
    api
      .googleAuthStatus()
      .then((res) => {
        if (!cancelled) setGoogleStatus(res);
      })
      .catch(() => {
        // Ignore transient status fetch failure
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setError(null);
    setGoogleNotice(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setGoogleNotice(null);
    setLoading(true);
    try {
      const auth = isRegister
        ? await api.register({ name, email, password })
        : await api.login({ email, password });
      onSuccess(auth);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : isRegister
            ? 'Registration failed'
            : 'Login failed',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleContinue = async () => {
    setError(null);
    setGoogleNotice(null);

    let status = googleStatus;
    if (!status.redirectFlowReady) {
      try {
        status = await api.googleAuthStatus();
        setGoogleStatus(status);
      } catch {
        setError(
          'Unable to reach the server to start Google Sign-In. Please check your connection and try again.',
        );
        return;
      }
    }

    if (!status.redirectFlowReady) {
      setGoogleNotice(
        'Google Sign-In is wired on the server and waiting for GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.',
      );
      return;
    }

    const returnTo =
      googleReturnTo ?? (typeof window !== 'undefined' ? window.location.origin : undefined);
    const loginUrl = api.getGoogleLoginUrl(returnTo);
    if (onOpenExternalAuth) {
      onOpenExternalAuth(loginUrl);
      return;
    }
    window.location.href = loginUrl;
  };

  return (
    <div className="min-h-screen bg-white text-[#1c1d1f]">
      {/* Minimal Udemy-style Top Navbar */}
      <header className="border-b border-[#d1d7dc] bg-white">
        <div className="mx-auto flex max-w-[1340px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back to home"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#1c1d1f] transition hover:bg-[#f7f9fa] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            ) : null}
            <BrandLogo siteName={siteName} />
          </div>

          <div className="flex items-center gap-2.5">
            {isRegister ? (
              <Button size="sm" variant="secondary" onClick={() => switchMode('login')}>
                Log in
              </Button>
            ) : (
              <Button size="sm" onClick={() => switchMode('register')}>
                Sign up
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Centered Split Auth Workspace matching Udemy */}
      <main className="mx-auto flex min-h-[calc(100vh-65px)] w-full max-w-[1140px] items-center justify-center px-4 py-12 sm:px-6 lg:py-16">
        <div className="grid w-full grid-cols-1 items-center gap-12 lg:grid-cols-2 lg:gap-16">
          {/* Left Side 3D Illustration with seamless edge feathering */}
          <div className="hidden justify-center lg:flex">
            <div className="flex aspect-[5/4] w-full max-w-[540px] items-center justify-center overflow-hidden [mask-image:radial-gradient(closest-side,black_64%,transparent_98%)]">
              <img
                src={authIllustration}
                alt={`${siteName} learning workspace illustration`}
                className="lms-auth-illustration block w-full scale-[1.8] object-contain mix-blend-multiply"
              />
            </div>
          </div>

          {/* Right Side Auth Form Stack */}
          <div className="mx-auto w-full max-w-[430px] space-y-5">
          <div className="space-y-1.5 text-center lg:text-left">
            <h1 className="text-[28px] font-bold leading-tight tracking-[-0.02em] text-[#1c1d1f] sm:text-[32px]">
              {isRegister
                ? 'Sign up with email'
                : 'Log in to continue your learning journey'}
            </h1>
            <p className="text-sm text-[#6a6f73]">
              {isRegister
                ? `Create your ${siteName} student account in seconds.`
                : `Sign in to access your ${siteName} courses and study materials.`}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {isRegister ? (
              <div>
                <label
                  htmlFor="nexora-name"
                  className="mb-1.5 block text-xs font-bold text-[#1c1d1f]"
                >
                  Full name
                </label>
                <input
                  id="nexora-name"
                  type="text"
                  required
                  minLength={2}
                  autoComplete="name"
                  placeholder="Alex Morgan"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-12 w-full rounded-[4px] border border-[#1c1d1f] bg-white px-4 text-sm text-[#1c1d1f] placeholder:text-[#6a6f73] focus:border-[#6d28d2] focus:outline-none focus:ring-1 focus:ring-[#6d28d2]"
                />
              </div>
            ) : null}

            <div>
              <label
                htmlFor="nexora-email"
                className="mb-1.5 block text-xs font-bold text-[#1c1d1f]"
              >
                Email
              </label>
              <input
                id="nexora-email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12 w-full rounded-[4px] border border-[#1c1d1f] bg-white px-4 text-sm text-[#1c1d1f] placeholder:text-[#6a6f73] focus:border-[#6d28d2] focus:outline-none focus:ring-1 focus:ring-[#6d28d2]"
              />
            </div>

            <div>
              <label
                htmlFor="nexora-password"
                className="mb-1.5 block text-xs font-bold text-[#1c1d1f]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="nexora-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={isRegister ? 6 : 1}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  placeholder={isRegister ? 'At least 6 characters' : 'Enter your password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-12 w-full rounded-[4px] border border-[#1c1d1f] bg-white pl-4 pr-11 text-sm text-[#1c1d1f] placeholder:text-[#6a6f73] focus:border-[#6d28d2] focus:outline-none focus:ring-1 focus:ring-[#6d28d2]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#6a6f73] hover:text-[#1c1d1f] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {isRegister ? (
              <label className="flex cursor-pointer items-start gap-2.5 pt-1 text-xs leading-relaxed text-[#2d2f31]">
                <input
                  type="checkbox"
                  checked={tipsOptIn}
                  onChange={(e) => setTipsOptIn(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#6d28d2]"
                />
                <span>
                  Send me course updates, curated study reminders, and learning tips.
                </span>
              </label>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="rounded-[4px] border border-[#f5c2b8] bg-[#fff5f5] px-4 py-3 text-xs font-medium text-[#b32d0f]"
              >
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-[4px] bg-[#6d28d2] px-4 text-sm font-bold text-white transition hover:bg-[#5022c3] disabled:opacity-60 cursor-pointer"
            >
              {isRegister ? <Mail className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
              {loading
                ? isRegister
                  ? 'Creating account...'
                  : 'Logging in...'
                : isRegister
                  ? 'Sign up'
                  : 'Continue with email'}
            </button>
          </form>

          {/* Divider */}
          <div className="relative flex items-center py-1">
            <div className="grow border-t border-[#d1d7dc]" />
            <span className="shrink px-3 text-xs text-[#6a6f73]">
              {isRegister ? 'Other sign up options' : 'Other log in options'}
            </span>
            <div className="grow border-t border-[#d1d7dc]" />
          </div>

          {/* Google OAuth CTA matching Udemy social login */}
          <button
            type="button"
            onClick={handleGoogleContinue}
            className="flex h-12 w-full items-center justify-center gap-3 rounded-[4px] border border-[#1c1d1f] bg-white px-4 text-sm font-bold text-[#1c1d1f] transition hover:bg-[#f7f9fa] cursor-pointer"
          >
            <GoogleMark />
            <span>Continue with Google</span>
          </button>

          {googleNotice ? (
            <div className="rounded-[4px] border border-[#d1d7dc] bg-[#f7f9fa] px-4 py-3 text-xs leading-relaxed text-[#2d2f31]">
              {googleNotice}
            </div>
          ) : null}

          <p className="text-center text-[11px] leading-relaxed text-[#6a6f73]">
            By {isRegister ? 'signing up' : 'logging in'}, you agree to {siteName}&apos;s{' '}
            <button
              type="button"
              onClick={() => onOpenPage?.('terms')}
              className="underline hover:text-[#1c1d1f] cursor-pointer"
            >
              Terms of Use
            </button>{' '}
            and{' '}
            <button
              type="button"
              onClick={() => onOpenPage?.('privacy')}
              className="underline hover:text-[#1c1d1f] cursor-pointer"
            >
              Privacy Policy
            </button>
            .
          </p>

          {/* Bottom Switch Box mirroring Udemy */}
          <div className="rounded-[4px] bg-[#f7f9fa] px-5 py-4 text-center text-sm text-[#2d2f31]">
            {isRegister ? (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-bold text-[#6d28d2] underline hover:text-[#5022c3] cursor-pointer"
                >
                  Log in
                </button>
              </>
            ) : (
              <>
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-bold text-[#6d28d2] underline hover:text-[#5022c3] cursor-pointer"
                >
                  Sign up
                </button>
              </>
            )}
          </div>
        </div>
        </div>
      </main>
    </div>
  );
}
