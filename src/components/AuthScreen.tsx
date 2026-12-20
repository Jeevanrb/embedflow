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
import { CountryCodePicker } from './CountryCodePicker';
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
        className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-white/80 border border-[#a28089]/30 text-sm text-[#161925] placeholder-[#525866]/60 transition-all focus:outline-none focus:bg-white focus:border-[#51e2f5] focus:ring-2 focus:ring-[#51e2f5]/25"
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#525866]/70 hover:text-[#161925] hover:bg-[#9df9ef]/30 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#51e2f5]/40 cursor-pointer"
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
    <div className="min-h-screen relative z-10 flex flex-col text-[#161925] overflow-x-hidden">
      {/* Gentle sunlit flash veil that dissolves smoothly right as the Login screen arrives */}
      <div
        aria-hidden="true"
        className="ef-login-flash pointer-events-none fixed inset-0 z-50"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(255,255,255,0.96) 0%, rgba(232,253,250,0.90) 58%, rgba(255,244,246,0.82) 100%)',
        }}
      />

      {/* Airy Cotton-Candy pastel wash harmonizing seamlessly with the homepage sky & water */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(160deg, rgba(157,249,239,0.22) 0%, rgba(255,255,255,0.12) 48%, rgba(255,168,182,0.20) 100%)',
          }}
        />
        <div
          className="auth-orb-a absolute -top-24 -left-24 w-[480px] h-[480px] rounded-full blur-[110px] opacity-40"
          style={{
            background: 'radial-gradient(circle, rgba(157,249,239,0.55) 0%, rgba(81,226,245,0.18) 56%, transparent 76%)',
          }}
        />
        <div
          className="auth-orb-b absolute -bottom-24 -right-24 w-[500px] h-[500px] rounded-full blur-[120px] opacity-38"
          style={{
            background: 'radial-gradient(circle, rgba(255,168,182,0.50) 0%, rgba(237,247,86,0.22) 56%, transparent 76%)',
          }}
        />
      </div>

      {/* Minimal matching top bar (identical brand mark to homepage) */}
      <header className="relative z-20 h-20 px-5 sm:px-10 lg:px-14 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onBackToShowcase?.()}
          className="inline-flex items-center gap-2.5 cursor-pointer focus:outline-none group shrink-0"
        >
          <span
            className="w-8 h-8 rounded-full text-[#161925] inline-flex items-center justify-center shadow-sm transition-transform group-hover:scale-105"
            style={{ background: 'linear-gradient(135deg, #51e2f5 0%, #9df9ef 60%, #ffa8b6 100%)' }}
          >
            <ShieldCheck className="w-4.5 h-4.5" aria-hidden="true" />
          </span>
          <span className="text-[19px] font-semibold tracking-tight text-[#161925]">
            EmbedFlow
          </span>
        </button>

        {onBackToShowcase && (
          <button
            type="button"
            onClick={onBackToShowcase}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-white/75 hover:bg-white border border-white/95 text-xs font-semibold text-[#161925] backdrop-blur-md shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Showcase</span>
          </button>
        )}
      </header>

      {/* Centered luminous frosted-glass card revealed cleanly after the gentle eye-flight flash */}
      <main className="relative z-20 flex-1 flex items-start justify-center px-4 sm:px-6 pt-2 pb-12">
        <div className="login-burst-pop relative overflow-hidden w-full max-w-[464px] min-h-[590px] rounded-[28px] bg-white/85 backdrop-blur-2xl border border-white/95 shadow-[0_28px_80px_rgba(162,128,137,0.18),inset_0_1px_0_rgba(255,255,255,1)] p-6 sm:p-8 flex flex-col">
          {/* Pastel prism accent hairline matching homepage progress bar */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1"
            style={{
              background: 'linear-gradient(90deg, #9df9ef 0%, #51e2f5 38%, #ffa8b6 76%, #edf756 100%)',
            }}
          />
          {/* Client vs Admin Interface Switcher with smooth sliding indicator */}
          <div
            className="relative grid grid-cols-2 p-1 bg-[#f0fbfa] border border-[#9df9ef]/60 rounded-2xl shrink-0"
            role="tablist"
            aria-label="Interface selection"
          >
            <span
              aria-hidden="true"
              style={{
                background: 'linear-gradient(90deg, #51e2f5 0%, #9df9ef 100%)',
                boxShadow: '0 6px 18px rgba(81, 226, 245, 0.30)',
              }}
              className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-xl transition-transform duration-300 ease-[cubic-bezier(0.22,0.61,0.36,1)] ${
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
                portalMode === 'client' ? 'text-[#161925]' : 'text-[#525866] hover:text-[#161925]'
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
                portalMode === 'admin' ? 'text-[#161925]' : 'text-[#525866] hover:text-[#161925]'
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
                <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-[#161925]">Admin Login</h1>
                <p className="mt-1 text-sm text-[#525866]">
                  Inspect registered clients, threats, and deliver origin-locked embed snippets.
                </p>

                {error && (
                  <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                    {error}
                  </div>
                )}

                <form onSubmit={handleAdminSubmit} className="mt-5 space-y-4">
                  <div>
                    <label htmlFor="admin-email" className="block text-xs font-semibold text-[#161925] mb-1.5">
                      Admin Email
                    </label>
                    <input
                      id="admin-email"
                      type="email"
                      required
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="admin@securebot.local"
                      className="w-full h-11 px-3.5 rounded-xl bg-white/80 border border-[#a28089]/30 text-sm text-[#161925] placeholder-[#525866]/60 transition-all focus:outline-none focus:bg-white focus:border-[#51e2f5] focus:ring-2 focus:ring-[#51e2f5]/25"
                    />
                  </div>

                  <div>
                    <label htmlFor="admin-password" className="block text-xs font-semibold text-[#161925] mb-1.5">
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
                    style={{
                      background: 'linear-gradient(90deg, #51e2f5 0%, #9df9ef 100%)',
                      boxShadow: '0 10px 26px rgba(81, 226, 245, 0.34)',
                    }}
                    className="w-full h-11 px-4 rounded-full text-[#161925] text-sm font-semibold hover:brightness-105 transition-all hover:-translate-y-0.5 disabled:opacity-60 flex items-center justify-center gap-2 whitespace-nowrap mt-2 cursor-pointer"
                  >
                    {loading ? 'Signing in...' : 'Login as Admin'}
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </form>

                <div className="mt-5 pt-4 border-t border-[#a28089]/20 flex items-center justify-between gap-2 text-xs text-[#525866]">
                  <span>
                    Default: <code className="font-mono text-[#161925]">admin@securebot.local</code> /{' '}
                    <code className="font-mono text-[#161925]">Admin@123456</code>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAdminEmail('admin@securebot.local');
                      setAdminPassword('Admin@123456');
                      setError(null);
                    }}
                    className="text-[#0891b2] hover:text-[#161925] hover:underline font-semibold whitespace-nowrap cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525866] hover:text-[#161925] mb-4 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  Back to Login
                </button>

                <h1 className="text-2xl font-semibold tracking-tight text-[#161925]">Verify Your Email</h1>
                <p className="mt-1 text-sm text-[#525866]">
                  Enter the 6-digit verification code sent to <strong className="text-[#161925]">{email}</strong>.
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
                        className="h-12 text-center text-lg font-semibold font-mono rounded-xl bg-white/85 border border-[#a28089]/35 text-[#161925] focus:outline-none focus:border-[#51e2f5] focus:ring-2 focus:ring-[#51e2f5]/25"
                      />
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    style={{
                      background: 'linear-gradient(90deg, #51e2f5 0%, #9df9ef 100%)',
                      boxShadow: '0 10px 26px rgba(81, 226, 245, 0.34)',
                    }}
                    className="w-full h-11 px-4 rounded-full text-[#161925] text-sm font-semibold hover:brightness-105 transition-all disabled:opacity-60 cursor-pointer"
                  >
                    {loading ? 'Verifying...' : 'Verify & Continue'}
                  </button>
                </form>

                <div className="mt-5 flex items-center justify-between text-xs text-[#525866]">
                  <span>Didn&apos;t receive the code?</span>
                  <button
                    type="button"
                    disabled={loading || resendCooldown > 0}
                    onClick={() => void handleResendOtp()}
                    className="font-semibold text-[#0891b2] hover:text-[#161925] hover:underline disabled:opacity-50 cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525866] hover:text-[#161925] mb-4 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  Back to Login
                </button>

                <h1 className="text-2xl font-semibold tracking-tight text-[#161925]">Reset Password</h1>
                <p className="mt-1 text-sm text-[#525866]">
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
                    <label htmlFor="recovery-email" className="block text-xs font-semibold text-[#161925] mb-1.5">
                      Email Address
                    </label>
                    <input
                      id="recovery-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="mail@website.com"
                      className="w-full h-11 px-3.5 rounded-xl bg-white/80 border border-[#a28089]/30 text-sm text-[#161925] placeholder-[#525866]/60 transition-all focus:outline-none focus:bg-white focus:border-[#51e2f5] focus:ring-2 focus:ring-[#51e2f5]/25"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    style={{
                      background: 'linear-gradient(90deg, #51e2f5 0%, #9df9ef 100%)',
                      boxShadow: '0 10px 26px rgba(81, 226, 245, 0.34)',
                    }}
                    className="w-full h-11 px-4 rounded-full text-[#161925] text-sm font-semibold hover:brightness-105 transition-all disabled:opacity-60 cursor-pointer"
                  >
                    {loading ? 'Sending...' : 'Send Recovery Link'}
                  </button>
                </form>
              </div>
            ) : view === 'reset-password' ? (
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-[#161925]">Set New Password</h1>
                <p className="mt-1 text-sm text-[#525866]">Choose a new password for your account.</p>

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
                    <label htmlFor="new-password" className="block text-xs font-semibold text-[#161925] mb-1.5">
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
                    <label htmlFor="confirm-new-password" className="block text-xs font-semibold text-[#161925] mb-1.5">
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
                    style={{
                      background: 'linear-gradient(90deg, #51e2f5 0%, #9df9ef 100%)',
                      boxShadow: '0 10px 26px rgba(81, 226, 245, 0.34)',
                    }}
                    className="w-full h-11 px-4 rounded-full text-[#161925] text-sm font-semibold hover:brightness-105 transition-all disabled:opacity-60 cursor-pointer"
                  >
                    {loading ? 'Updating...' : 'Update Password'}
                  </button>
                </form>
              </div>
            ) : (
              <div>
                <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-[#161925]">
                  {view === 'login' ? 'Welcome Back' : 'Create Account'}
                </h1>
                <p className="mt-1 text-sm text-[#525866]">
                  {view === 'login'
                    ? 'Sign in with your verified email and password.'
                    : 'Register with your email and password to launch your AI chatbot.'}
                </p>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleDemoAccess}
                  className="mt-4 w-full h-10 px-4 rounded-full bg-white/85 hover:bg-white border border-[#9df9ef] text-[#161925] text-xs sm:text-sm font-semibold transition-all shadow-sm disabled:opacity-60 inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[#0891b2]" aria-hidden="true" />
                  Explore Demo Workspace
                </button>

                <div className="my-4 flex items-center gap-3 text-xs text-[#a28089]">
                  <span className="h-px flex-1 bg-[#a28089]/25" />
                  <span>{view === 'login' ? 'Or Sign in with Email' : 'Or Register with Email'}</span>
                  <span className="h-px flex-1 bg-[#a28089]/25" />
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
                        <label htmlFor="auth-name" className="block text-xs font-semibold text-[#161925] mb-1.5">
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
                          className="w-full h-11 px-3.5 rounded-xl bg-white/80 border border-[#a28089]/30 text-sm text-[#161925] placeholder-[#525866]/60 transition-all focus:outline-none focus:bg-white focus:border-[#51e2f5] focus:ring-2 focus:ring-[#51e2f5]/25"
                        />
                      </div>
                      <div>
                        <label htmlFor="auth-contact" className="block text-xs font-semibold text-[#161925] mb-1.5">
                          Mobile Number
                        </label>
                        <div className="flex gap-2">
                          <CountryCodePicker
                            value={countryIso}
                            onChange={(option) => setCountryIso(option.iso)}
                          />
                          <input
                            id="auth-contact"
                            type="tel"
                            value={contactDetails}
                            onChange={(e) => setContactDetails(e.target.value)}
                            placeholder="98765 43210"
                            className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-white/80 border border-[#a28089]/30 text-sm text-[#161925] placeholder-[#525866]/60 transition-all focus:outline-none focus:bg-white focus:border-[#51e2f5] focus:ring-2 focus:ring-[#51e2f5]/25"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label htmlFor="auth-email" className="block text-xs font-semibold text-[#161925] mb-1.5">
                      Email
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="mail@website.com"
                      className="w-full h-11 px-3.5 rounded-xl bg-white/80 border border-[#a28089]/30 text-sm text-[#161925] placeholder-[#525866]/60 transition-all focus:outline-none focus:bg-white focus:border-[#51e2f5] focus:ring-2 focus:ring-[#51e2f5]/25"
                    />
                  </div>

                  <div>
                    <label htmlFor="auth-password" className="block text-xs font-semibold text-[#161925] mb-1.5">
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
                      <label htmlFor="auth-confirm-password" className="block text-xs font-semibold text-[#161925] mb-1.5">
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
                      <label className="inline-flex items-center gap-2 text-[#525866] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="h-4 w-4 rounded border-[#a28089]/40 accent-[#0891b2] focus:ring-[#51e2f5]/40"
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
                        className="text-[#0891b2] hover:text-[#161925] hover:underline font-medium cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    style={{
                      background: 'linear-gradient(90deg, #51e2f5 0%, #9df9ef 100%)',
                      boxShadow: '0 10px 26px rgba(81, 226, 245, 0.34)',
                    }}
                    className="w-full h-11 px-4 rounded-full text-[#161925] text-sm font-semibold hover:brightness-105 transition-all hover:-translate-y-0.5 disabled:opacity-60 flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    {loading
                      ? 'Please wait...'
                      : view === 'register'
                        ? 'Create Account & Verify Email'
                        : 'Sign In'}
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </form>

                <p className="mt-4 text-xs text-[#525866] text-center">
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
                        className="font-semibold text-[#0891b2] hover:text-[#161925] hover:underline cursor-pointer"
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
                        className="font-semibold text-[#0891b2] hover:text-[#161925] hover:underline cursor-pointer"
                      >
                        Sign In
                      </button>
                    </>
                  )}
                </p>
              </div>
            )}
          </div>

          <div className="mt-5 pt-3 border-t border-[#a28089]/20 flex items-center justify-between text-[11px] text-[#525866]">
            <span className="inline-flex items-center gap-1.5">
              <Globe2 className="w-3.5 h-3.5 text-[#0891b2]" aria-hidden="true" />
              Origin-Locked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[#a28089]" aria-hidden="true" />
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
