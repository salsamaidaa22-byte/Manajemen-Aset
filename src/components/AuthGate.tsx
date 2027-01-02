import { useCallback, useRef, useState } from 'react';
import {
  Box,
  Check,
  Clock,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  ShieldX,
  User,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { WaitingMascot } from './WaitingMascot';
import type { UserProfile } from '../types';

const REMEMBER_EMAIL_KEY = 'depoaset_remember_email';

interface AuthGateProps {
  onSignInGoogle: (rememberMe: boolean) => void;
  onSignInEmail: (email: string, password: string, rememberMe: boolean) => Promise<void>;
  onCreateAccount: (fullName: string, email: string, password: string) => Promise<void>;
  loading: boolean;
  error: string | null;
  onClearError: () => void;
}

function PrismBackdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden prism-scene" aria-hidden="true">
      {/* Subtle 3D perspective floor/horizon grid */}
      <div className="absolute inset-0 prism-grid opacity-70" />

      {/* Volumetric diagonal indigo & emerald prism light beams */}
      <div
        className="prism-beam absolute -top-24 -left-24 w-[62vw] h-[36vh] rounded-full blur-[90px]"
        style={{
          background:
            'linear-gradient(90deg, rgba(79,70,229,0.52) 0%, rgba(16,185,129,0.34) 55%, transparent 100%)',
        }}
      />
      <div
        className="prism-beam absolute -bottom-28 -right-24 w-[58vw] h-[38vh] rounded-full blur-[100px]"
        style={{
          animationDelay: '-5s',
          background:
            'linear-gradient(270deg, rgba(16,185,129,0.44) 0%, rgba(67,56,202,0.40) 58%, transparent 100%)',
        }}
      />

      {/* Floating 3D translucent crystal prism shards */}
      <div className="prism-shard-a hidden sm:block absolute top-[14%] left-[10%] w-28 h-32 md:w-36 md:h-40 opacity-85" />
      <div className="prism-shard-b hidden sm:block absolute bottom-[14%] right-[9%] w-32 h-28 md:w-44 md:h-36 opacity-80" />
      <div className="prism-shard-c hidden md:block absolute top-[22%] right-[16%] w-16 h-24 opacity-75" />
      <div className="prism-shard-c hidden lg:block absolute bottom-[22%] left-[17%] w-20 h-24 opacity-60" />

      {/* Ambient obsidian vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 75% at 50% 50%, transparent 40%, rgba(2,3,7,0.72) 100%)',
        }}
      />
    </div>
  );
}

export function AuthGate({
  onSignInGoogle,
  onSignInEmail,
  onCreateAccount,
  loading,
  error,
  onClearError,
}: AuthGateProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(() => {
    try {
      return window.localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return Boolean(window.localStorage.getItem(REMEMBER_EMAIL_KEY));
    } catch {
      return true;
    }
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Subtle interactive 3D card tilt + cursor glare
  const cardRef = useRef<HTMLDivElement | null>(null);
  const glareRef = useRef<HTMLDivElement | null>(null);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el || e.pointerType === 'touch') return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * 7;
    const ry = (px - 0.5) * 9;
    el.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateZ(6px)`;
    if (glareRef.current) {
      glareRef.current.style.background = `radial-gradient(360px circle at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(52,211,153,0.16), rgba(99,102,241,0.12) 42%, transparent 72%)`;
    }
  }, []);

  const handlePointerLeave = useCallback(() => {
    const el = cardRef.current;
    if (!el) return;
    el.style.transform = 'rotateX(0deg) rotateY(0deg) translateZ(0px)';
  }, []);

  function switchMode(next: 'signin' | 'signup') {
    setMode(next);
    setLocalError(null);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    onClearError();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);
    onClearError();

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLocalError('Masukkan alamat email yang valid.');
      return;
    }

    if (mode === 'signin') {
      if (!password) {
        setLocalError('Masukkan password akun Anda.');
        return;
      }
      try {
        if (rememberMe) {
          window.localStorage.setItem(REMEMBER_EMAIL_KEY, cleanEmail);
        } else {
          window.localStorage.removeItem(REMEMBER_EMAIL_KEY);
        }
      } catch {
        // Ignore storage errors
      }
      await onSignInEmail(cleanEmail, password, rememberMe);
      return;
    }

    const cleanName = fullName.trim();
    if (cleanName.length < 2) {
      setLocalError('Masukkan nama lengkap minimal 2 karakter.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password minimal terdiri dari 6 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Confirm Password tidak cocok dengan Password.');
      return;
    }
    await onCreateAccount(cleanName, cleanEmail, password);
  }

  const activeError = localError || error;

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center px-4 py-10 overflow-hidden text-slate-100">
      <PrismBackdrop />

      <div className="prism-card-wrap relative z-10 w-full max-w-[448px]">
        <div
          ref={cardRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className="prism-card-frame"
        >
          <div className="prism-card">
            {/* Interactive cursor prism glare */}
            <div ref={glareRef} className="prism-card-glare" />

            {/* Top prismatic bevel bar */}
            <div className="h-[3px] w-full bg-gradient-to-r from-indigo-500 via-emerald-400 to-indigo-500 opacity-90" />

            <div className="relative z-10 p-6 sm:p-8">
              {/* Brand Header */}
              <div className="flex items-center justify-between gap-3 mb-6">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 via-indigo-800 to-emerald-500 text-white flex items-center justify-center shrink-0 shadow-[0_10px_24px_-6px_rgba(16,185,129,0.55),inset_0_1px_0_rgba(255,255,255,0.45)] ring-1 ring-white/30">
                    <Box className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-base font-bold tracking-tight text-white leading-none truncate">
                      Inventaris.Aset
                    </p>
                    <p className="text-[11px] text-emerald-300/80 mt-1 truncate">
                      Sistem Inventaris DEPO
                    </p>
                  </div>
                </div>
                <div className="shrink-0">
                  <PWAInstallButton compact />
                </div>
              </div>

              {/* Mode Switcher: Masuk / Create Account */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-black/45 border border-white/10 mb-6 shadow-[inset_0_2px_6px_rgba(0,0,0,0.5)]">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    mode === 'signin'
                      ? 'bg-gradient-to-r from-indigo-600/90 to-emerald-600/85 text-white shadow-[0_6px_16px_-6px_rgba(16,185,129,0.55),inset_0_1px_0_rgba(255,255,255,0.28)]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-gradient-to-r from-indigo-600/90 to-emerald-600/85 text-white shadow-[0_6px_16px_-6px_rgba(16,185,129,0.55),inset_0_1px_0_rgba(255,255,255,0.28)]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <div className="mb-5">
                <h1 className="text-xl font-semibold tracking-tight text-white">
                  {mode === 'signin' ? 'Selamat datang kembali' : 'Buat Akun Baru'}
                </h1>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  {mode === 'signin'
                    ? 'Masuk dengan email & password terdaftar atau lanjutkan menggunakan Google.'
                    : 'Lengkapi data akun Anda. Akun baru akan masuk ke antrean Menunggu Persetujuan Admin Pusat.'}
                </p>
              </div>

              {activeError && (
                <div className="mb-4 p-3 rounded-xl bg-red-950/65 backdrop-blur-md border border-red-400/35 text-xs text-red-200 leading-relaxed">
                  {activeError}
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5" noValidate>
                {mode === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-fullname"
                      className="block text-[11px] font-medium text-indigo-100/85 mb-1.5"
                    >
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-emerald-300/75 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-fullname"
                        type="text"
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Masukkan nama lengkap Anda"
                        className="prism-input w-full h-11 pl-10 pr-3.5 rounded-xl text-sm"
                        required
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-[11px] font-medium text-indigo-100/85 mb-1.5"
                  >
                    {mode === 'signup' ? 'Email Address' : 'Email'}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-indigo-300/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@email.com"
                      className="prism-input w-full h-11 pl-10 pr-3.5 rounded-xl text-sm"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-[11px] font-medium text-indigo-100/85 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-indigo-300/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'signup' ? 'Minimal 6 karakter' : 'Masukkan password'}
                      className="prism-input w-full h-11 pl-10 pr-10 rounded-xl text-sm"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-300 transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {mode === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-confirm-password"
                      className="block text-[11px] font-medium text-indigo-100/85 mb-1.5"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <ShieldCheck className="w-4 h-4 text-emerald-300/75 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ulangi password Anda"
                        className="prism-input w-full h-11 pl-10 pr-10 rounded-xl text-sm"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        aria-label={
                          showConfirmPassword ? 'Sembunyikan konfirmasi password' : 'Lihat konfirmasi password'
                        }
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-300 transition-colors cursor-pointer"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'signin' ? (
                  <div className="flex items-center justify-between pt-0.5">
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <span className="relative flex h-4 w-4 items-center justify-center">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="peer h-4 w-4 appearance-none rounded border border-indigo-300/40 bg-black/50 checked:bg-emerald-500 checked:border-emerald-400 transition-all cursor-pointer"
                        />
                        <Check className="pointer-events-none absolute w-3 h-3 text-slate-950 opacity-0 peer-checked:opacity-100 stroke-[3]" />
                      </span>
                      <span className="text-xs text-slate-300">Remember me</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode('signup')}
                      className="text-xs font-medium text-emerald-300 hover:text-emerald-200 transition-colors cursor-pointer"
                    >
                      Belum punya akun?
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start gap-2 rounded-xl bg-emerald-950/35 border border-emerald-400/25 p-2.5 text-[11px] text-emerald-200/90 leading-relaxed">
                    <Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      Setelah mendaftar, akun Anda tetap masuk ke{' '}
                      <strong className="font-semibold text-white">Menunggu Persetujuan Admin Pusat</strong>{' '}
                      sebelum bisa membuka data DEPO.
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="prism-btn-primary w-full h-11 px-4 rounded-xl text-sm font-semibold disabled:opacity-60 cursor-pointer mt-1"
                >
                  {loading
                    ? 'Memproses...'
                    : mode === 'signin'
                      ? 'Masuk'
                      : 'Create Account'}
                </button>
              </form>

              {/* Divider */}
              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-gradient-to-r from-transparent via-indigo-300/25 to-indigo-300/25" />
                <span className="text-[11px] uppercase tracking-wider text-slate-400/80">atau</span>
                <div className="h-px flex-1 bg-gradient-to-l from-transparent via-emerald-300/25 to-emerald-300/25" />
              </div>

              {/* Google Sign-In */}
              <button
                type="button"
                onClick={() => onSignInGoogle(rememberMe)}
                disabled={loading}
                className="prism-btn-google w-full h-11 px-4 rounded-xl disabled:opacity-60 text-sm font-medium flex items-center justify-center gap-3 cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#34D399"
                    d="M21.35 11.1H12v2.98h5.36c-.23 1.24-.93 2.3-1.99 3.01v2.5h3.22c1.89-1.74 2.98-4.3 2.98-7.35 0-.69-.06-1.15-.22-1.14Z"
                  />
                  <path
                    fill="#818CF8"
                    d="M12 22c2.7 0 4.96-.9 6.61-2.41l-3.22-2.5c-.9.6-2.04.96-3.39.96-2.61 0-4.82-1.76-5.61-4.13H3.06v2.58C4.7 19.77 8.09 22 12 22Z"
                  />
                  <path
                    fill="#F8FAFC"
                    d="M6.39 13.92A5.99 5.99 0 0 1 6.08 12c0-.66.11-1.31.31-1.92V7.5H3.06A9.99 9.99 0 0 0 2 12c0 1.61.39 3.14 1.06 4.5l3.33-2.58Z"
                  />
                  <path
                    fill="#A5B4FC"
                    d="M12 5.95c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 2.96 14.69 2 12 2 8.09 2 4.7 4.23 3.06 7.5l3.33 2.58C7.18 7.71 9.39 5.95 12 5.95Z"
                  />
                </svg>
                {loading ? 'Menghubungkan...' : 'Masuk dengan Google'}
              </button>

              <p className="text-[11px] text-slate-400 text-center mt-5 leading-relaxed">
                {mode === 'signin' ? (
                  <>
                    Belum punya akun?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signup')}
                      className="font-semibold text-emerald-300 hover:text-emerald-200 underline underline-offset-2 cursor-pointer"
                    >
                      Daftar di Create Account
                    </button>
                  </>
                ) : (
                  <>
                    Sudah punya akun?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signin')}
                      className="font-semibold text-indigo-300 hover:text-indigo-200 underline underline-offset-2 cursor-pointer"
                    >
                      Kembali ke Masuk
                    </button>
                  </>
                )}
              </p>
            </div>
          </div>
        </div>
      </div>

      <p className="relative z-10 text-[11px] text-slate-400/75 mt-6 tracking-wide">
        DepoAset · Inventaris DEPO Terintegrasi
      </p>
    </div>
  );
}

function IndigoPrismBackdrop() {
  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden prism-scene-indigo"
      aria-hidden="true"
    >
      {/* Subtle 3D perspective indigo grid */}
      <div className="absolute inset-0 prism-grid-indigo opacity-75" />

      {/* Volumetric diagonal indigo & violet light beams */}
      <div
        className="prism-beam absolute -top-24 -left-24 w-[64vw] h-[38vh] rounded-full blur-[95px]"
        style={{
          background:
            'linear-gradient(90deg, rgba(99,102,241,0.56) 0%, rgba(55,48,163,0.40) 58%, transparent 100%)',
        }}
      />
      <div
        className="prism-beam absolute -bottom-28 -right-24 w-[60vw] h-[40vh] rounded-full blur-[105px]"
        style={{
          animationDelay: '-5s',
          background:
            'linear-gradient(270deg, rgba(79,70,229,0.50) 0%, rgba(129,140,248,0.28) 58%, transparent 100%)',
        }}
      />

      {/* Floating 3D translucent indigo crystal prism shards */}
      <div className="prism-shard-indigo-a hidden sm:block absolute top-[14%] left-[10%] w-28 h-32 md:w-36 md:h-40 opacity-85" />
      <div className="prism-shard-indigo-b hidden sm:block absolute bottom-[14%] right-[9%] w-32 h-28 md:w-44 md:h-36 opacity-80" />
      <div className="prism-shard-indigo-a hidden md:block absolute top-[22%] right-[16%] w-16 h-20 opacity-65" />
      <div className="prism-shard-indigo-b hidden lg:block absolute bottom-[22%] left-[16%] w-20 h-20 opacity-55" />

      {/* Ambient obsidian vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 75% at 50% 50%, transparent 38%, rgba(2,2,6,0.78) 100%)',
        }}
      />
    </div>
  );
}

interface PendingApprovalScreenProps {
  profile: UserProfile;
  checking: boolean;
  emailVerified?: boolean;
  approvedTransition?: boolean;
  onEnterWorkspace?: () => void;
  onResendVerification?: () => Promise<void>;
  onRefresh: () => void;
  onSignOut: () => void;
}

export function PendingApprovalScreen({
  profile,
  checking,
  emailVerified = true,
  approvedTransition = false,
  onEnterWorkspace,
  onResendVerification,
  onRefresh,
  onSignOut,
}: PendingApprovalScreenProps) {
  const isRejected = !approvedTransition && profile.role === 'rejected';
  const [previewMode, setPreviewMode] = useState<'auto' | 'pending' | 'approved'>('auto');
  const realMascotStatus: 'pending' | 'approved' | 'rejected' = approvedTransition
    ? 'approved'
    : isRejected
      ? 'rejected'
      : 'pending';
  const mascotStatus: 'pending' | 'approved' | 'rejected' =
    previewMode === 'auto' ? realMascotStatus : previewMode;
  const [resending, setResending] = useState(false);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const glareRef = useRef<HTMLDivElement | null>(null);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el || e.pointerType === 'touch') return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * 6;
    const ry = (px - 0.5) * 8;
    el.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateZ(6px)`;
    if (glareRef.current) {
      glareRef.current.style.background = `radial-gradient(360px circle at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(129,140,248,0.22), rgba(79,70,229,0.12) 45%, transparent 74%)`;
    }
  }, []);

  const handlePointerLeave = useCallback(() => {
    const el = cardRef.current;
    if (!el) return;
    el.style.transform = 'rotateX(0deg) rotateY(0deg) translateZ(0px)';
  }, []);

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center px-4 py-10 overflow-hidden text-slate-100">
      <IndigoPrismBackdrop />

      <div className="prism-card-wrap relative z-10 w-full max-w-[440px]">
        {/* Cute whistling golden-orange mascot sitting right on top of the prism box */}
        <WaitingMascot status={mascotStatus} />

        <div
          ref={cardRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className="prism-card-frame-indigo"
        >
          <div className="prism-card-indigo">
            {/* Cursor glare */}
            <div ref={glareRef} className="prism-card-glare" />

            {/* Prismatic indigo top bevel */}
            <div className="h-[3px] w-full bg-gradient-to-r from-indigo-400 via-white/75 to-indigo-500 opacity-90" />

            <div className="relative z-10 px-6 sm:px-8 pt-8 pb-7 text-center">
              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold tracking-wide mb-3 border ${
                  approvedTransition
                    ? 'bg-amber-400/15 text-amber-200 border-amber-300/35'
                    : isRejected
                      ? 'bg-red-950/60 text-red-200 border-red-400/35'
                      : 'bg-indigo-500/15 text-indigo-200 border-indigo-300/30'
                }`}
              >
                {approvedTransition ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-amber-300" />
                    Akses Disetujui
                  </>
                ) : isRejected ? (
                  <>
                    <ShieldX className="w-3.5 h-3.5 text-red-300" />
                    Akses Ditolak
                  </>
                ) : (
                  <>
                    <Clock className="w-3.5 h-3.5 text-indigo-300" />
                    Menunggu ACC
                  </>
                )}
              </div>

              <h1 className="text-xl font-semibold tracking-tight text-white">
                {approvedTransition
                  ? 'Selamat! Akun Anda Disetujui'
                  : isRejected
                    ? 'Akses Belum Diizinkan'
                    : 'Menunggu Persetujuan Admin'}
              </h1>
              <p className="text-sm text-indigo-100/75 mt-2 leading-relaxed">
                {approvedTransition
                  ? 'Admin Pusat telah menyetujui permintaan akses Anda. Membuka ruang kerja DEPO sekarang...'
                  : isRejected
                    ? 'Permintaan akses Anda telah ditolak oleh Admin Pusat. Silakan hubungi Admin Pusat jika ini sebuah kekeliruan.'
                    : 'Akun Anda sudah terdaftar dan sedang menunggu ACC dari Admin Pusat sebelum dapat membuka data DEPO.'}
              </p>

              <div className="mt-5 p-4 rounded-2xl bg-black/50 border border-indigo-300/20 text-left text-xs space-y-2 shadow-[inset_0_2px_10px_rgba(0,0,0,0.45)]">
                <div className="flex justify-between gap-2">
                  <span className="text-indigo-200/60">Nama</span>
                  <span className="font-medium text-white truncate">{profile.displayName}</span>
                </div>
                {profile.email && (
                  <div className="flex justify-between gap-2">
                    <span className="text-indigo-200/60">Email</span>
                    <span className="font-mono text-indigo-200 truncate">{profile.email}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-indigo-200/60">Status</span>
                  <span
                    className={`font-semibold ${
                      approvedTransition
                        ? 'text-amber-300'
                        : isRejected
                          ? 'text-red-300'
                          : 'text-amber-300'
                    }`}
                  >
                    {approvedTransition
                      ? 'Disetujui'
                      : isRejected
                        ? 'Ditolak'
                        : 'Menunggu ACC'}
                  </span>
                </div>
                {!approvedTransition && !isRejected && !emailVerified && (
                  <div className="flex justify-between gap-2 pt-1.5 border-t border-white/10">
                    <span className="text-indigo-200/60">Verifikasi Email</span>
                    <span className="font-medium text-amber-300">Belum terverifikasi</span>
                  </div>
                )}
              </div>

              {!approvedTransition && !isRejected && !emailVerified && onResendVerification && (
                <div className="mt-4">
                  <button
                    type="button"
                    disabled={resending}
                    onClick={async () => {
                      setResending(true);
                      try {
                        await onResendVerification();
                      } finally {
                        setResending(false);
                      }
                    }}
                    className="text-xs font-medium text-indigo-300 hover:text-white underline underline-offset-2 disabled:opacity-60 cursor-pointer"
                  >
                    {resending ? 'Mengirim ulang email...' : 'Kirim ulang email verifikasi'}
                  </button>
                </div>
              )}

              <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                {approvedTransition ? (
                  <button
                    type="button"
                    onClick={onEnterWorkspace}
                    className="prism-btn-indigo w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Masuk ke Aplikasi
                  </button>
                ) : (
                  <>
                    {!isRejected && (
                      <button
                        type="button"
                        onClick={onRefresh}
                        disabled={checking}
                        className="prism-btn-indigo w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold disabled:opacity-60 rounded-xl cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                        {checking ? 'Memeriksa...' : 'Cek Status Akses'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="prism-btn-google w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-xl cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Keluar Akun
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Live visual preview switch (visual only, does not change real account role) */}
      {!approvedTransition && (
        <div className="relative z-20 mt-5 inline-flex items-center gap-1.5 p-1 rounded-full bg-black/50 border border-indigo-300/20 backdrop-blur-xl">
          <button
            type="button"
            onClick={() => setPreviewMode('pending')}
            className={`px-3 py-1 rounded-full text-[11px] font-medium transition-all cursor-pointer ${
              mascotStatus === 'pending'
                ? 'bg-indigo-600/85 text-white shadow-[0_4px_12px_-4px_rgba(99,102,241,0.75)]'
                : 'text-indigo-200/70 hover:text-white'
            }`}
          >
            Preview Menunggu
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode('approved')}
            className={`px-3 py-1 rounded-full text-[11px] font-medium transition-all cursor-pointer ${
              mascotStatus === 'approved'
                ? 'bg-amber-500 text-slate-950 font-semibold shadow-[0_4px_12px_-4px_rgba(251,191,36,0.75)]'
                : 'text-indigo-200/70 hover:text-white'
            }`}
          >
            Preview ACC + Confetti
          </button>
        </div>
      )}

      <p className="relative z-10 text-[11px] text-indigo-200/50 mt-4 tracking-wide">
        DepoAset · Inventaris DEPO Terintegrasi
      </p>
    </div>
  );
}
