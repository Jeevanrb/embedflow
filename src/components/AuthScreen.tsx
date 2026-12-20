import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe2,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Zap,
} from 'lucide-react';
import { api, setAuthToken } from '../api';
import { COUNTRY_CODES } from '../lib/countryCodes';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { AdminProfile, OwnerProfile, PortalMode } from '../types';

interface PasswordInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  minLength?: number;
  autoComplete?: string;
}

function PasswordInput({
  id,
  value,
  onChange,
  placeholder,
  required = true,
  minLength,
  autoComplete,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-white/75 border border-indigo-200/80 text-sm text-[#111936] placeholder-slate-400 transition-all focus:outline-none focus:bg-white focus:border-[#4338ca] focus:ring-2 focus:ring-[#4338ca]/15"
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-[#4338ca] hover:bg-indigo-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4338ca]/40 cursor-pointer"
      >
        {visible ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
      </button>
    </div>
  );
}

interface AuthScreenProps {
  portalMode: PortalMode;
  onSelectPortal: (mode: PortalMode) => void;
  onAuthenticated: (data: { owner: OwnerProfile; managedGeminiAvailable: boolean }) => void;
  onAdminAuthenticated: (admin: AdminProfile) => void;
  recoveryMode?: boolean;
  onRecoveryComplete?: () => void;
  onBackToShowcase?: () => void;
}

type ClientView = 'login' | 'register' | 'verify-otp' | 'forgot-password' | 'reset-password';

export function AuthScreen({
  portalMode,
  onSelectPortal,
  onAuthenticated,
  onAdminAuthenticated,
  recoveryMode = false,
  onRecoveryComplete,
  onBackToShowcase,
}: AuthScreenProps) {
  const [view, setView] = useState<ClientView>(recoveryMode ? 'reset-password' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [countryIso, setCountryIso] = useState('IN');
  const [contactDetails, setContactDetails] = useState('');
  const [password, setPassword] = useState('');

  const selectedCountry = COUNTRY_CODES.find((c) => c.iso === countryIso) ?? COUNTRY_CODES[0];
  const formatContactDetails = () => {
    const num = contactDetails.trim();
    if (!num) return '';
    return num.startsWith('+') ? num : `${selectedCountry.dialCode} ${num}`;
  };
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
        const formattedContact = formatContactDetails();
        const { data, error: sbError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: redirectBase,
            data: {
              full_name: name.trim(),
              contact_details: formattedContact,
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
          await exchangeAndEnter(data.session.access_token, formattedContact);
          return;
        }
        setOtpDigits(['', '', '', '', '', '']);
        setResendCooldown(60);
        setView('verify-otp');
        setInfo(`We sent a 6-digit verification code to ${trimmedEmail}.`);
        window.setTimeout(() => otpRefs.current[0]?.focus(), 60);
      } else {
        const res = await api.register({ name, email: trimmedEmail, contactDetails: formatContactDetails(), password });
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
      await exchangeAndEnter(data.session.access_token, formatContactDetails());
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
    <div className="min-h-screen relative z-10 flex flex-col text-[#0f172a] overflow-x-hidden">
      {/* Clean vibrant pastel-aurora wash behind the Login card (zero 3D features showing through) */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(160deg, rgba(224,231,255,0.72) 0%, rgba(243,244,255,0.58) 45%, rgba(219,234,254,0.68) 100%)',
          }}
        />
        <div
          className="auth-orb-a absolute -top-24 -left-24 w-[520px] h-[520px] rounded-full blur-[110px] opacity-55"
          style={{
            background: 'radial-gradient(circle, rgba(99,102,241,0.45) 0%, rgba(168,85,247,0.22) 52%, transparent 74%)',
          }}
        />
        <div
          className="auth-orb-b absolute -bottom-24 -right-24 w-[540px] h-[540px] rounded-full blur-[120px] opacity-50"
          style={{
            background: 'radial-gradient(circle, rgba(56,189,248,0.42) 0%, rgba(99,102,241,0.24) 55%, transparent 74%)',
          }}
        />
      </div>

      {/* Minimal matching top bar */}
      <header className="relative z-20 h-20 px-5 sm:px-10 lg:px-14 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onBackToShowcase?.()}
          className="inline-flex items-center gap-2.5 cursor-pointer focus:outline-none group shrink-0"
        >
          <span className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-500 text-white inline-flex items-center justify-center shadow-md shadow-indigo-500/30 transition-transform group-hover:scale-105">
            <ShieldCheck className="w-4.5 h-4.5" aria-hidden="true" />
          </span>
          <span className="text-[19px] font-bold tracking-tight bg-gradient-to-r from-[#0f172a] to-indigo-700 bg-clip-text text-transparent">
            EmbedFlow
          </span>
        </button>

        {onBackToShowcase && (
          <button
            type="button"
            onClick={onBackToShowcase}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-white/80 hover:bg-white border border-indigo-200/80 text-xs font-semibold text-indigo-900 backdrop-blur-md shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Showcase</span>
          </button>
        )}
      </header>

      {/* Centered luminous frosted-glass card that BURST-POPS smoothly after exiting the bot's eyes */}
      <main className="relative z-20 flex-1 flex items-start justify-center px-4 sm:px-6 pt-2 pb-12">
        <div className="login-burst-pop relative overflow-hidden w-full max-w-[464px] min-h-[590px] rounded-[28px] bg-white/86 backdrop-blur-2xl border border-white shadow-[0_30px_90px_rgba(67,56,202,0.22),inset_0_1px_0_rgba(255,255,255,1)] p-6 sm:p-8 flex flex-col">
          {/* Vibrant top prism accent hairline */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-sky-400"
          />
          {/* Client vs Admin Interface Switcher with smooth sliding indicator */}
          <div
            className="relative grid grid-cols-2 p-1 bg-indigo-50/90 border border-indigo-200/80 rounded-2xl shrink-0"
            role="tablist"
            aria-label="Interface selection"
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 shadow-md shadow-indigo-500/30 transition-transform duration-300 ease-[cubic-bezier(0.22,0.61,0.36,1)] ${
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
              className={`relative z-10 py-2.5 px-3 text-xs font-semibold rounded-xl transition-colors duration-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                portalMode === 'client' ? 'text-white' : 'text-indigo-900/75 hover:text-indigo-950'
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
              className={`relative z-10 py-2.5 px-3 text-xs font-semibold rounded-xl transition-colors duration-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                portalMode === 'admin' ? 'text-white' : 'text-indigo-900/75 hover:text-indigo-950'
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
                <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-[#111936]">Admin Login</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Inspect registered clients, threats, and deliver origin-locked embed snippets.
                </p>

                {error && (
                  <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                    {error}
                  </div>
                )}

                <form onSubmit={handleAdminSubmit} className="mt-5 space-y-4">
                  <div>
                    <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Admin Email
                    </label>
                    <input
                      id="admin-email"
                      type="email"
                      required
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="admin@securebot.local"
                      className="w-full h-11 px-3.5 rounded-xl bg-white/75 border border-indigo-200/80 text-sm text-[#111936] placeholder-slate-400 transition-all focus:outline-none focus:bg-white focus:border-[#4338ca] focus:ring-2 focus:ring-[#4338ca]/15"
                    />
                  </div>

                  <div>
                    <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Admin Password
                    </label>
                    <PasswordInput
                      id="admin-password"
                      value={adminPassword}
                      onChange={setAdminPassword}
                      placeholder="Enter admin password"
                      autoComplete="current-password"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 px-4 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 hover:from-indigo-500 hover:via-violet-500 hover:to-blue-500 text-white text-sm font-semibold shadow-lg shadow-indigo-600/30 hover:shadow-xl hover:shadow-violet-600/35 transition-all hover:-translate-y-0.5 disabled:opacity-60 flex items-center justify-center gap-2 whitespace-nowrap mt-2 cursor-pointer"
                  >
                    {loading ? 'Signing in...' : 'Login as Admin'}
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </form>

                <div className="mt-5 pt-4 border-t border-indigo-100 flex items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    Default: <code className="font-mono text-[#312e81]">admin@securebot.local</code> /{' '}
                    <code className="font-mono text-[#312e81]">Admin@123456</code>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAdminEmail('admin@securebot.local');
                      setAdminPassword('Admin@123456');
                      setError(null);
                    }}
                    className="text-[#4338ca] hover:underline font-semibold whitespace-nowrap cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#111936] mb-4 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  Back to Login
                </button>

                <h1 className="text-2xl font-semibold tracking-tight text-[#111936]">Verify Your Email</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Enter the 6-digit verification code sent to <strong className="text-[#111936]">{email}</strong>.
                </p>

                {error && (
                  <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                    {error}
                  </div>
                )}
                {info && (
                  <div role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" aria-hidden="true" />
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
                        className="h-12 text-center text-lg font-semibold font-mono rounded-xl bg-white/85 border border-indigo-200 text-[#111936] focus:outline-none focus:border-[#4338ca] focus:ring-2 focus:ring-[#4338ca]/20"
                      />
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 px-4 rounded-full bg-[#4338ca] hover:bg-[#3730a3] text-white text-sm font-semibold shadow-lg shadow-indigo-600/25 transition-all disabled:opacity-60 cursor-pointer"
                  >
                    {loading ? 'Verifying...' : 'Verify & Continue'}
                  </button>
                </form>

                <div className="mt-5 flex items-center justify-between text-xs text-slate-600">
                  <span>Didn&apos;t receive the code?</span>
                  <button
                    type="button"
                    disabled={loading || resendCooldown > 0}
                    onClick={() => void handleResendOtp()}
                    className="font-semibold text-[#4338ca] hover:underline disabled:opacity-50 cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#111936] mb-4 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  Back to Login
                </button>

                <h1 className="text-2xl font-semibold tracking-tight text-[#111936]">Reset Password</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Enter your email address and we will send you a password recovery link.
                </p>

                {error && (
                  <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                    {error}
                  </div>
                )}
                {info && (
                  <div role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
                    {info}
                  </div>
                )}

                <form onSubmit={handleForgotPassword} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="recovery-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Email Address
                    </label>
                    <input
                      id="recovery-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="mail@website.com"
                      className="w-full h-11 px-3.5 rounded-xl bg-white/75 border border-indigo-200/80 text-sm text-[#111936] placeholder-slate-400 transition-all focus:outline-none focus:bg-white focus:border-[#4338ca] focus:ring-2 focus:ring-[#4338ca]/15"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 px-4 rounded-full bg-[#4338ca] hover:bg-[#3730a3] text-white text-sm font-semibold shadow-lg shadow-indigo-600/25 transition-all disabled:opacity-60 cursor-pointer"
                  >
                    {loading ? 'Sending...' : 'Send Recovery Link'}
                  </button>
                </form>
              </div>
            ) : view === 'reset-password' ? (
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-[#111936]">Set New Password</h1>
                <p className="mt-1 text-sm text-slate-600">Choose a new password for your account.</p>

                {error && (
                  <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                    {error}
                  </div>
                )}
                {info && (
                  <div role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
                    {info}
                  </div>
                )}

                <form onSubmit={handleResetPassword} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="new-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      New Password
                    </label>
                    <PasswordInput
                      id="new-password"
                      minLength={8}
                      value={newPassword}
                      onChange={setNewPassword}
                      placeholder="Min. 8 characters"
                      autoComplete="new-password"
                    />
                  </div>

                  <div>
                    <label htmlFor="confirm-new-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Confirm New Password
                    </label>
                    <PasswordInput
                      id="confirm-new-password"
                      minLength={8}
                      value={confirmNewPassword}
                      onChange={setConfirmNewPassword}
                      placeholder="Repeat new password"
                      autoComplete="new-password"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 px-4 rounded-full bg-[#4338ca] hover:bg-[#3730a3] text-white text-sm font-semibold shadow-lg shadow-indigo-600/25 transition-all disabled:opacity-60 cursor-pointer"
                  >
                    {loading ? 'Updating...' : 'Update Password'}
                  </button>
                </form>
              </div>
            ) : (
              <div>
                <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-[#111936]">
                  {view === 'login' ? 'Welcome Back' : 'Create Account'}
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  {view === 'login'
                    ? 'Sign in with your verified email and password.'
                    : 'Register with your email and password to launch your AI chatbot.'}
                </p>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleDemoAccess}
                  className="mt-4 w-full h-10 px-4 rounded-full bg-white/80 hover:bg-white border border-indigo-200/80 text-[#312e81] text-xs sm:text-sm font-semibold transition-all shadow-sm disabled:opacity-60 inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[#4338ca]" aria-hidden="true" />
                  Explore Demo Workspace
                </button>

                <div className="my-4 flex items-center gap-3 text-xs text-slate-500">
                  <span className="h-px flex-1 bg-indigo-200/70" />
                  <span>{view === 'login' ? 'Or Sign in with Email' : 'Or Register with Email'}</span>
                  <span className="h-px flex-1 bg-indigo-200/70" />
                </div>

                {error && (
                  <div role="alert" className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                    {error}
                  </div>
                )}
                {info && (
                  <div role="status" className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
                    {info}
                  </div>
                )}

                <form onSubmit={view === 'login' ? handleLogin : handleRegister} className="space-y-3.5">
                  {view === 'register' && (
                    <div className="space-y-3">
                      <div>
                        <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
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
                          className="w-full h-11 px-3.5 rounded-xl bg-white/75 border border-indigo-200/80 text-sm text-[#111936] placeholder-slate-400 transition-all focus:outline-none focus:bg-white focus:border-[#4338ca] focus:ring-2 focus:ring-[#4338ca]/15"
                        />
                      </div>
                      <div>
                        <label htmlFor="auth-contact" className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Mobile Number
                        </label>
                        <div className="flex gap-2">
                          <select
                            id="auth-country-code"
                            aria-label="Country code"
                            value={countryIso}
                            onChange={(e) => setCountryIso(e.target.value)}
                            className="h-11 px-2.5 rounded-xl bg-white/75 border border-indigo-200/80 text-sm text-[#111936] transition-all focus:outline-none focus:bg-white focus:border-[#4338ca] focus:ring-2 focus:ring-[#4338ca]/15 shrink-0 cursor-pointer"
                          >
                            {COUNTRY_CODES.map((c) => (
                              <option key={c.iso} value={c.iso}>
                                {c.flag} {c.dialCode} ({c.iso})
                              </option>
                            ))}
                          </select>
                          <input
                            id="auth-contact"
                            type="tel"
                            value={contactDetails}
                            onChange={(e) => setContactDetails(e.target.value)}
                            placeholder="98765 43210"
                            className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-white/75 border border-indigo-200/80 text-sm text-[#111936] placeholder-slate-400 transition-all focus:outline-none focus:bg-white focus:border-[#4338ca] focus:ring-2 focus:ring-[#4338ca]/15"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Email
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="mail@website.com"
                      className="w-full h-11 px-3.5 rounded-xl bg-white/75 border border-indigo-200/80 text-sm text-[#111936] placeholder-slate-400 transition-all focus:outline-none focus:bg-white focus:border-[#4338ca] focus:ring-2 focus:ring-[#4338ca]/15"
                    />
                  </div>

                  <div>
                    <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Password
                    </label>
                    <PasswordInput
                      id="auth-password"
                      minLength={8}
                      value={password}
                      onChange={setPassword}
                      placeholder="Min. 8 characters"
                      autoComplete={view === 'register' ? 'new-password' : 'current-password'}
                    />
                  </div>

                  {view === 'register' && (
                    <div>
                      <label htmlFor="auth-confirm-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Confirm Password
                      </label>
                      <PasswordInput
                        id="auth-confirm-password"
                        minLength={8}
                        value={confirmPassword}
                        onChange={setConfirmPassword}
                        placeholder="Repeat password"
                        autoComplete="new-password"
                      />
                    </div>
                  )}

                  {view === 'login' && (
                    <div className="flex items-center justify-between text-xs pt-0.5">
                      <label className="inline-flex items-center gap-2 text-slate-600 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="h-4 w-4 rounded border-indigo-300 text-[#4338ca] focus:ring-[#4338ca]/30"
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
                        className="text-[#4338ca] hover:underline font-medium cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 px-4 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 hover:from-indigo-500 hover:via-violet-500 hover:to-blue-500 text-white text-sm font-semibold shadow-lg shadow-indigo-600/30 hover:shadow-xl hover:shadow-violet-600/35 transition-all hover:-translate-y-0.5 disabled:opacity-60 flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    {loading
                      ? 'Please wait...'
                      : view === 'register'
                        ? 'Create Account & Verify Email'
                        : 'Sign In'}
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </form>

                <p className="mt-4 text-xs text-slate-600 text-center">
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
                        className="font-semibold text-[#4338ca] hover:underline cursor-pointer"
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
                        className="font-semibold text-[#4338ca] hover:underline cursor-pointer"
                      >
                        Sign In
                      </button>
                    </>
                  )}
                </p>
              </div>
            )}
          </div>

          <div className="mt-5 pt-3 border-t border-indigo-100 flex items-center justify-between text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Globe2 className="w-3.5 h-3.5 text-[#4338ca]" aria-hidden="true" />
              Origin-Locked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[#4338ca]" aria-hidden="true" />
              3D Avatars
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {isSupabaseConfigured ? 'Supabase Auth' : 'Local Auth'}
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
