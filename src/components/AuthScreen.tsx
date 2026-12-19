import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Lock, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { api, setAuthToken } from '../api';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { AdminProfile, OwnerProfile, PortalMode } from '../types';

interface AuthScreenProps {
  portalMode: PortalMode;
  onSelectPortal: (mode: PortalMode) => void;
  onAuthenticated: (data: { owner: OwnerProfile; managedGeminiAvailable: boolean }) => void;
  onAdminAuthenticated: (admin: AdminProfile) => void;
  recoveryMode?: boolean;
  onRecoveryComplete?: () => void;
}

type ClientView = 'login' | 'register' | 'verify-otp' | 'forgot-password' | 'reset-password';

export function AuthScreen({
  portalMode,
  onSelectPortal,
  onAuthenticated,
  onAdminAuthenticated,
  recoveryMode = false,
  onRecoveryComplete,
}: AuthScreenProps) {
  const [view, setView] = useState<ClientView>(recoveryMode ? 'reset-password' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [contactDetails, setContactDetails] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);

  // 6-digit OTP state
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resendCooldown, setResendCooldown] = useState(0);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Password recovery state
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Admin login state
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (recoveryMode) {
      setView('reset-password');
      setError(null);
      setInfo(null);
    }
  }, [recoveryMode]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const exchangeAndEnter = async (accessToken: string, contact?: string) => {
    const exchanged = await api.exchangeSupabaseSession({
      accessToken,
      contactDetails: contact,
    });
    setAuthToken(exchanged.token);
    onAuthenticated({
      owner: exchanged.owner,
      managedGeminiAvailable: exchanged.managedGeminiAvailable,
    });
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (isSupabaseConfigured && supabase) {
        const { data, error: sbError } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (sbError) {
          if (sbError.message.toLowerCase().includes('email not confirmed')) {
            setView('verify-otp');
            setInfo('Your email is not verified yet. Enter the 6-digit code sent to your inbox or resend a new code.');
            return;
          }
          throw new Error(sbError.message);
        }
        if (!data.session?.access_token) {
          throw new Error('Unable to establish an authenticated session.');
        }
        if (!data.user?.email_confirmed_at) {
          setView('verify-otp');
          setInfo('Please verify your email address with the 6-digit OTP before continuing.');
          return;
        }
        await exchangeAndEnter(data.session.access_token);
      } else {
        const res = await api.login({ email, password });
        setAuthToken(res.token);
        onAuthenticated({
          owner: res.owner,
          managedGeminiAvailable: res.managedGeminiAvailable,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      if (isSupabaseConfigured && supabase) {
        const redirectBase =
          typeof window !== 'undefined' && !/localhost|127\.0\.0\.1/i.test(window.location.origin)
            ? window.location.origin
            : 'https://embedflow-studio.netlify.app';
        const { data, error: sbError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: redirectBase,
            data: {
              full_name: name.trim(),
              contact_details: contactDetails.trim(),
            },
          },
        });
        if (sbError) {
          throw new Error(sbError.message);
        }
        // Supabase returns user with empty identities if already registered and confirmed
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          throw new Error('An account with this email already exists. Please sign in.');
        }
        if (data.session?.access_token && data.user?.email_confirmed_at) {
          await exchangeAndEnter(data.session.access_token, contactDetails.trim());
          return;
        }
        setOtpDigits(['', '', '', '', '', '']);
        setResendCooldown(60);
        setView('verify-otp');
        setInfo(`We sent a 6-digit verification code to ${trimmedEmail}.`);
        window.setTimeout(() => otpRefs.current[0]?.focus(), 60);
      } else {
        const res = await api.register({ name, email: trimmedEmail, contactDetails, password });
        setAuthToken(res.token);
        onAuthenticated({
          owner: res.owner,
          managedGeminiAvailable: res.managedGeminiAvailable,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }
    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6).split('');
      const next = [...otpDigits];
      chars.forEach((ch, offset) => {
        if (index + offset < 6) next[index + offset] = ch;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(index + chars.length, 5);
      otpRefs.current[focusIdx]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = cleaned;
    setOtpDigits(next);
    if (index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((ch, idx) => {
      next[idx] = ch;
    });
    setOtpDigits(next);
    otpRefs.current[Math.min(pasted.length, 6) - 1]?.focus();
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    const token = otpDigits.join('');
    if (token.length !== 6) {
      setError('Please enter all 6 digits of the verification code.');
      return;
    }
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const { data, error: sbError } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token,
        type: 'signup',
      });
      if (sbError) {
        throw new Error(sbError.message);
      }
      if (!data.session?.access_token) {
        throw new Error('Verification succeeded, but no active session was returned. Please sign in.');
      }
      await exchangeAndEnter(data.session.access_token, contactDetails.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!supabase || resendCooldown > 0) return;
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const { error: sbError } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim().toLowerCase(),
      });
      if (sbError) throw new Error(sbError.message);
      setResendCooldown(60);
      setInfo(`A new 6-digit verification code was sent to ${email.trim().toLowerCase()}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resend verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setError('Password recovery requires Supabase configuration.');
      return;
    }
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const redirectBase =
        typeof window !== 'undefined' && !/localhost|127\.0\.0\.1/i.test(window.location.origin)
          ? window.location.origin
          : 'https://embedflow-studio.netlify.app';
      const { error: sbError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: redirectBase,
      });
      if (sbError) throw new Error(sbError.message);
      // Never disclose whether an email address exists
      setInfo('If an account exists for that email address, a password recovery link has been sent.');
    } catch {
      setInfo('If an account exists for that email address, a password recovery link has been sent.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setError(null);
    setInfo(null);
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const { error: sbError } = await supabase.auth.updateUser({ password: newPassword });
      if (sbError) throw new Error(sbError.message);
      setInfo('Your password has been updated. You can now sign in.');
      setNewPassword('');
      setConfirmNewPassword('');
      onRecoveryComplete?.();
      setView('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password. Your recovery link may have expired.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await api.adminLogin({ email: adminEmail, password: adminPassword });
      setAuthToken(res.token);
      onAdminAuthenticated(res.admin);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoAccess = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await api.loginDemo();
      setAuthToken(res.token);
      onAuthenticated({
        owner: res.owner,
        managedGeminiAvailable: res.managedGeminiAvailable,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open demo workspace.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative lg:grid lg:grid-cols-12 bg-[#070B14] text-white overflow-hidden">
      {/* Atmospheric horizon backdrop */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 22% 28%, rgba(56, 189, 248, 0.16), transparent 45%), radial-gradient(circle at 78% 18%, rgba(59, 130, 246, 0.14), transparent 42%), linear-gradient(180deg, #091122 0%, #0E172A 48%, #060913 100%)',
          }}
        />
        <svg
          viewBox="0 0 1440 640"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute bottom-0 left-0 w-full h-[62%] opacity-65"
        >
          <defs>
            <linearGradient id="mtn-far" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1E293B" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#090F1D" stopOpacity="0.95" />
            </linearGradient>
            <linearGradient id="mtn-mid" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#162033" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#050811" stopOpacity="1" />
            </linearGradient>
            <linearGradient id="mtn-near" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0B1324" stopOpacity="0.96" />
              <stop offset="100%" stopColor="#03060C" stopOpacity="1" />
            </linearGradient>
          </defs>
          <path
            d="M0,330 L140,250 L260,165 L390,265 L520,195 L660,295 L810,235 L980,310 L1140,220 L1290,290 L1440,240 L1440,640 L0,640 Z"
            fill="url(#mtn-far)"
          />
          <path
            d="M0,410 L190,320 L340,375 L490,280 L670,385 L860,315 L1030,400 L1220,335 L1440,390 L1440,640 L0,640 Z"
            fill="url(#mtn-mid)"
          />
          <path
            d="M0,485 Q360,445 720,490 T1440,475 L1440,640 L0,640 Z"
            fill="url(#mtn-near)"
          />
        </svg>
      </div>

      {/* Left 6 columns: Brand Showcase */}
      <div className="relative z-10 lg:col-span-6 p-8 sm:p-12 lg:p-16 flex flex-col justify-between min-h-[240px] lg:min-h-screen">
        <div key={`brand-title-${portalMode}-${view}`} className="tab-panel-enter">
          <p className="text-2xl sm:text-3xl font-bold tracking-tight text-white/95 leading-snug">
            {portalMode === 'admin' ? (
              <>
                Admin
                <br />
                Console,
              </>
            ) : view === 'login' ? (
              <>
                Welcome
                <br />
                Back,
              </>
            ) : (
              <>
                Start Your
                <br />
                Chatbot,
              </>
            )}
          </p>
        </div>

        <div className="my-10 lg:my-0 flex flex-col items-center text-center max-w-md mx-auto">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white text-slate-950 flex items-center justify-center shadow-lg shadow-blue-950/50">
              <ShieldCheck className="w-7 h-7" aria-hidden="true" />
            </div>
            <span className="text-4xl sm:text-5xl font-bold tracking-tight text-white">EmbedFlow</span>
          </div>

          <p className="mt-5 text-sm sm:text-base text-slate-200/90 leading-relaxed">
            {portalMode === 'admin'
              ? 'Manage registered clients, inspect chatbot configurations, and deliver isolated website embed codes.'
              : 'Enter your details and connect your website to launch a prompt-hardened AI assistant in minutes.'}
          </p>
        </div>

        <div className="hidden lg:flex items-center justify-between text-xs text-slate-400/80">
          <span>EmbedFlow Multi-Tenant Chatbot Platform</span>
          <span>{isSupabaseConfigured ? 'Supabase Auth Active' : 'Local Auth Mode'}</span>
        </div>
      </div>

      {/* Right 6 columns: Frosted Glass Authentication Panel */}
      <main className="relative z-10 lg:col-span-6 backdrop-blur-2xl bg-slate-950/65 border-t lg:border-t-0 lg:border-l border-white/10 flex flex-col items-center justify-start pt-8 sm:pt-12 lg:pt-16 pb-10 px-6 sm:px-10 lg:px-14">
        <div className="w-full max-w-md min-h-[620px] flex flex-col">
          {/* Client vs Admin Interface Switcher with smooth sliding indicator */}
          <div
            className="relative grid grid-cols-2 p-1 bg-white/[0.06] border border-white/10 rounded-xl shrink-0"
            role="tablist"
            aria-label="Interface selection"
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-white shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,0.61,0.36,1)] ${
                portalMode === 'admin' ? 'translate-x-full' : 'translate-x-0'
              }`}
            />
            <button
              type="button"
              role="tab"
              aria-selected={portalMode === 'client'}
              onClick={() => {
                onSelectPortal('client');
                setError(null);
                setInfo(null);
              }}
              className={`relative z-10 py-2.5 px-3 text-xs font-semibold rounded-lg transition-colors duration-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                portalMode === 'client' ? 'text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Client Interface
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={portalMode === 'admin'}
              onClick={() => {
                onSelectPortal('admin');
                setError(null);
                setInfo(null);
              }}
              className={`relative z-10 py-2.5 px-3 text-xs font-semibold rounded-lg transition-colors duration-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                portalMode === 'admin' ? 'text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              Admin Interface
            </button>
          </div>

          <div
            key={`${portalMode}-${portalMode === 'admin' ? 'admin' : view}`}
            className="mt-6 flex-1 flex flex-col tab-panel-enter"
          >
          {portalMode === 'admin' ? (
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Admin Login</h1>
              <p className="mt-1.5 text-sm text-slate-300">
                Inspect client registrations, threats, and deliver website embed snippets.
              </p>

              {error && (
                <div role="alert" className="mt-5 rounded-lg border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-sm text-red-200">
                  {error}
                </div>
              )}

              <form onSubmit={handleAdminSubmit} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="admin-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Admin Email
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@securebot.local"
                    className="w-full h-11 px-3.5 rounded-lg bg-white/[0.04] border border-white/20 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-white/60 focus:ring-2 focus:ring-white/15"
                  />
                </div>

                <div>
                  <label htmlFor="admin-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Admin Password
                  </label>
                  <input
                    id="admin-password"
                    type="password"
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Enter admin password"
                    className="w-full h-11 px-3.5 rounded-lg bg-white/[0.04] border border-white/20 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-white/60 focus:ring-2 focus:ring-white/15"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 px-4 rounded-lg bg-white hover:bg-slate-100 text-slate-950 text-sm font-semibold transition-colors disabled:opacity-60 flex items-center justify-center gap-2 whitespace-nowrap mt-2"
                >
                  {loading ? 'Signing in...' : 'Login as Admin'}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>

              <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between gap-2 text-xs text-slate-400">
                <span>
                  Default: <code className="font-mono text-slate-200">admin@securebot.local</code> /{' '}
                  <code className="font-mono text-slate-200">Admin@123456</code>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAdminEmail('admin@securebot.local');
                    setAdminPassword('Admin@123456');
                    setError(null);
                  }}
                  className="text-white hover:underline font-semibold whitespace-nowrap"
                >
                  Auto-fill
                </button>
              </div>
            </div>
          ) : view === 'verify-otp' ? (
            <div>
              <button
                type="button"
                onClick={() => {
                  setView('login');
                  setError(null);
                  setInfo(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white mb-4"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                Back to Login
              </button>

              <h1 className="text-2xl font-bold tracking-tight text-white">Verify Your Email</h1>
              <p className="mt-1.5 text-sm text-slate-300">
                Enter the 6-digit verification code sent to <strong className="text-white">{email}</strong>.
              </p>

              {error && (
                <div role="alert" className="mt-4 rounded-lg border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-sm text-red-200">
                  {error}
                </div>
              )}
              {info && (
                <div role="status" className="mt-4 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2.5 text-sm text-emerald-200 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{info}</span>
                </div>
              )}

              <form onSubmit={handleVerifyOtp} className="mt-6 space-y-5">
                <div className="grid grid-cols-6 gap-2.5" role="group" aria-label="6-digit verification code">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        otpRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={1}
                      aria-label={`Digit ${idx + 1}`}
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      onPaste={handleOtpPaste}
                      className="h-12 text-center text-lg font-semibold font-mono rounded-lg bg-white/[0.06] border border-white/25 text-white focus:outline-none focus:border-white focus:ring-2 focus:ring-white/20"
                    />
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 px-4 rounded-lg bg-white hover:bg-slate-100 text-slate-950 text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {loading ? 'Verifying...' : 'Verify & Continue'}
                </button>
              </form>

              <div className="mt-5 flex items-center justify-between text-xs text-slate-300">
                <span>Didn&apos;t receive the code?</span>
                <button
                  type="button"
                  disabled={loading || resendCooldown > 0}
                  onClick={() => void handleResendOtp()}
                  className="font-semibold text-white hover:underline disabled:opacity-50"
                >
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
                </button>
              </div>
            </div>
          ) : view === 'forgot-password' ? (
            <div>
              <button
                type="button"
                onClick={() => {
                  setView('login');
                  setError(null);
                  setInfo(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white mb-4"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                Back to Login
              </button>

              <h1 className="text-2xl font-bold tracking-tight text-white">Reset Password</h1>
              <p className="mt-1.5 text-sm text-slate-300">
                Enter your email address and we will send you a password recovery link.
              </p>

              {error && (
                <div role="alert" className="mt-4 rounded-lg border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-sm text-red-200">
                  {error}
                </div>
              )}
              {info && (
                <div role="status" className="mt-4 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2.5 text-sm text-emerald-200">
                  {info}
                </div>
              )}

              <form onSubmit={handleForgotPassword} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="recovery-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="recovery-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="mail@website.com"
                    className="w-full h-11 px-3.5 rounded-lg bg-white/[0.04] border border-white/20 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-white/60 focus:ring-2 focus:ring-white/15"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 px-4 rounded-lg bg-white hover:bg-slate-100 text-slate-950 text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {loading ? 'Sending...' : 'Send Recovery Link'}
                </button>
              </form>
            </div>
          ) : view === 'reset-password' ? (
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">Set New Password</h1>
              <p className="mt-1.5 text-sm text-slate-300">Choose a new password for your account.</p>

              {error && (
                <div role="alert" className="mt-4 rounded-lg border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-sm text-red-200">
                  {error}
                </div>
              )}
              {info && (
                <div role="status" className="mt-4 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2.5 text-sm text-emerald-200">
                  {info}
                </div>
              )}

              <form onSubmit={handleResetPassword} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="new-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                    New Password
                  </label>
                  <input
                    id="new-password"
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min. 8 characters"
                    className="w-full h-11 px-3.5 rounded-lg bg-white/[0.04] border border-white/20 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-white/60 focus:ring-2 focus:ring-white/15"
                  />
                </div>

                <div>
                  <label htmlFor="confirm-new-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Confirm New Password
                  </label>
                  <input
                    id="confirm-new-password"
                    type="password"
                    required
                    minLength={8}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Repeat new password"
                    className="w-full h-11 px-3.5 rounded-lg bg-white/[0.04] border border-white/20 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-white/60 focus:ring-2 focus:ring-white/15"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 px-4 rounded-lg bg-white hover:bg-slate-100 text-slate-950 text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {loading ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            </div>
          ) : (
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {view === 'login' ? 'Login' : 'Create Account'}
              </h1>
              <p className="mt-1.5 text-sm text-slate-300">
                {view === 'login'
                  ? 'Sign in with your verified email and password.'
                  : 'Register with your email and password to connect your website.'}
              </p>

              <button
                type="button"
                disabled={loading}
                onClick={handleDemoAccess}
                className="mt-5 w-full h-10 px-4 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/20 text-white text-xs sm:text-sm font-medium transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 text-sky-300" aria-hidden="true" />
                Explore Demo Workspace
              </button>

              <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                <span className="h-px flex-1 bg-white/15" />
                <span>{view === 'login' ? 'Or Sign in with Email' : 'Or Register with Email'}</span>
                <span className="h-px flex-1 bg-white/15" />
              </div>

              {error && (
                <div role="alert" className="mb-4 rounded-lg border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-sm text-red-200">
                  {error}
                </div>
              )}
              {info && (
                <div role="status" className="mb-4 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2.5 text-sm text-emerald-200">
                  {info}
                </div>
              )}

              <form onSubmit={view === 'login' ? handleLogin : handleRegister} className="space-y-3.5">
                {view === 'register' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="auth-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Full Name
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        required
                        minLength={2}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Alex Rivera"
                        className="w-full h-11 px-3.5 rounded-lg bg-white/[0.04] border border-white/20 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-white/60 focus:ring-2 focus:ring-white/15"
                      />
                    </div>
                    <div>
                      <label htmlFor="auth-contact" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Contact Details
                      </label>
                      <input
                        id="auth-contact"
                        type="text"
                        value={contactDetails}
                        onChange={(e) => setContactDetails(e.target.value)}
                        placeholder="+1 (555) 234-5678"
                        className="w-full h-11 px-3.5 rounded-lg bg-white/[0.04] border border-white/20 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-white/60 focus:ring-2 focus:ring-white/15"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="mail@website.com"
                    className="w-full h-11 px-3.5 rounded-lg bg-white/[0.04] border border-white/20 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-white/60 focus:ring-2 focus:ring-white/15"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min. 8 characters"
                    className="w-full h-11 px-3.5 rounded-lg bg-white/[0.04] border border-white/20 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-white/60 focus:ring-2 focus:ring-white/15"
                  />
                </div>

                {view === 'register' && (
                  <div>
                    <label htmlFor="auth-confirm-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Confirm Password
                    </label>
                    <input
                      id="auth-confirm-password"
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      className="w-full h-11 px-3.5 rounded-lg bg-white/[0.04] border border-white/20 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-white/60 focus:ring-2 focus:ring-white/15"
                    />
                  </div>
                )}

                {view === 'login' && (
                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-4 w-4 rounded border-white/30 bg-white/5 text-white focus:ring-white/30"
                      />
                      Remember me
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setView('forgot-password');
                        setError(null);
                        setInfo(null);
                      }}
                      className="text-slate-300 hover:text-white transition-colors"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 px-4 rounded-lg bg-white hover:bg-slate-100 text-slate-950 text-sm font-semibold transition-colors disabled:opacity-60 flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  {loading
                    ? 'Please wait...'
                    : view === 'register'
                      ? 'Create Account & Verify Email'
                      : 'Login'}
                </button>
              </form>

              <p className="mt-5 text-xs text-slate-300">
                {view === 'login' ? (
                  <>
                    Not registered yet?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setView('register');
                        setError(null);
                        setInfo(null);
                      }}
                      className="font-semibold text-white hover:underline"
                    >
                      Create an Account
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setView('login');
                        setError(null);
                        setInfo(null);
                      }}
                      className="font-semibold text-white hover:underline"
                    >
                      Sign In
                    </button>
                  </>
                )}
              </p>
            </div>
          )}
          </div>
        </div>
      </main>
    </div>
  );
}
