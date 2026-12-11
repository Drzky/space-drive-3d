import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Database,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Globe,
  Image as ImageIcon,
  Lock,
  Moon,
  Orbit,
  ShieldCheck,
  Sun,
  UserPlus,
} from 'lucide-react';
import { DEFAULT_INSTITUTION_BUCKETS } from '../types/storage';
import { SpaceScene3D } from './SpaceScene3D';

export interface EmailRegisterInput {
  displayName: string;
  email: string;
  password: string;
}

interface AuthGatewayProps {
  onGoogleSignIn: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailRegister: (data: EmailRegisterInput) => Promise<void>;
  isDark: boolean;
  onToggleTheme: () => void;
  authError: string | null;
  onClearError: () => void;
}

export function AuthGateway({
  onGoogleSignIn,
  onEmailSignIn,
  onEmailRegister,
  isDark,
  onToggleTheme,
  authError,
  onClearError,
}: AuthGatewayProps) {
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register fields
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');

  const activeError = localError || authError;

  const switchTab = (tab: 'login' | 'register') => {
    setAuthTab(tab);
    setLocalError(null);
    onClearError();
  };

  const handleGoogleClick = async () => {
    setLocalError(null);
    onClearError();
    setGoogleBusy(true);
    try {
      await onGoogleSignIn();
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();

    if (!loginEmail.trim() || !loginPassword) {
      setLocalError('Masukkan email dan kata sandi akun Anda.');
      return;
    }

    setSubmitting(true);
    try {
      await onEmailSignIn(loginEmail.trim(), loginPassword);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();

    const trimmedName = regName.trim();
    const trimmedEmail = regEmail.trim();

    if (trimmedName.length < 2) {
      setLocalError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (!trimmedEmail) {
      setLocalError('Alamat email wajib diisi.');
      return;
    }
    if (regPassword.length < 6) {
      setLocalError('Kata sandi minimal 6 karakter.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setLocalError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      await onEmailRegister({
        displayName: trimmedName,
        email: trimmedEmail,
        password: regPassword,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#05070E] text-slate-900 dark:text-slate-100 flex flex-col relative overflow-x-hidden">
      {/* Subtle deep-space starfield & orbital zenith sheen */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 dark:space-starfield opacity-80" />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_75%_45%_at_50%_-10%,rgba(6,182,212,0.10),transparent)] dark:bg-[radial-gradient(ellipse_75%_45%_at_50%_-10%,rgba(34,211,238,0.12),transparent)]"
      />

      <header className="relative z-10 w-full border-b border-slate-200 dark:border-slate-800/80 bg-white/85 dark:bg-[#070B14]/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
            <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-cyan-500/15 border border-slate-700 dark:border-cyan-400/40 text-cyan-400 flex items-center justify-center">
              <Orbit className="w-4 h-4" />
            </div>
            <span className="font-display text-base sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
              Cloud Bucket Storage
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#buckets" className="hover:text-slate-950 dark:hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0">
              Struktur Bucket
            </a>
            <a href="#infrastructure" className="hover:text-slate-950 dark:hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0">
              Arsitektur Firebase
            </a>
          </nav>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Ganti tema tampilan"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101D] flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => switchTab(authTab === 'login' ? 'register' : 'login')}
              className="px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {authTab === 'login' ? 'Daftar Email' : 'Masuk Akun'}
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 lg:py-12 flex flex-col gap-12">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-5 relative overflow-hidden flex flex-col justify-between bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800/90 rounded-2xl p-6 sm:p-8">
            <div className="relative z-10">
              <p className="text-xs font-mono uppercase tracking-[0.16em] text-cyan-700 dark:text-cyan-400 mb-3">
                Admin Command · Pengguna Read-Only Real-Time
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white leading-[1.15] text-balance mb-3">
                Pusat arsip orbital terkelola Admin & sinkron real-time.
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-5">
                Admin mengelola seluruh bucket, folder, dan dokumen. Pengguna memiliki akses baca, pratinjau, dan unduh dokumen yang langsung terbarui otomatis secara real-time.
              </p>

              {/* Auth Mode Switcher */}
              <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 rounded-xl mb-5">
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    authTab === 'login'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-cyan-300'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Masuk Akun
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('register')}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    authTab === 'register'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-cyan-300'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Daftar Email
                </button>
              </div>

              {activeError && (
                <div className="mb-4 p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs sm:text-sm text-red-700 dark:text-red-300 leading-relaxed">
                  {activeError}
                </div>
              )}

              {authTab === 'login' ? (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={handleGoogleClick}
                    disabled={submitting || googleBusy}
                    className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
                  >
                    <span>{googleBusy ? 'Menghubungkan Akun Google...' : 'Masuk dengan Akun Google'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <div className="flex items-center gap-3 text-xs text-slate-400">
                    <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                    <span>atau masuk dengan email</span>
                    <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                  </div>

                  <form onSubmit={handleLoginSubmit} className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Email
                      </label>
                      <input
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="nama@email.com"
                        required
                        className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Kata Sandi
                      </label>
                      <input
                        type="password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Masukkan kata sandi"
                        required
                        className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting || googleBusy}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-[#05070E] hover:bg-slate-200/80 dark:hover:bg-slate-800/70 border border-slate-200 dark:border-slate-700 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
                    >
                      <span>{submitting ? 'Memeriksa Akun...' : 'Masuk dengan Email'}</span>
                    </button>
                  </form>
                </div>
              ) : (
                <div className="space-y-3.5">
                  <form onSubmit={handleRegisterSubmit} className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Nama Lengkap
                      </label>
                      <input
                        type="text"
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="Masukkan nama Anda"
                        maxLength={120}
                        required
                        className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Email Aktif
                      </label>
                      <input
                        type="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="nama@email.com"
                        required
                        className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Kata Sandi
                        </label>
                        <input
                          type="password"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Min. 6 karakter"
                          minLength={6}
                          required
                          className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Konfirmasi Sandi
                        </label>
                        <input
                          type="password"
                          value={regConfirmPassword}
                          onChange={(e) => setRegConfirmPassword(e.target.value)}
                          placeholder="Ulangi kata sandi"
                          minLength={6}
                          required
                          className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || googleBusy}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>{submitting ? 'Mendaftarkan Akun...' : 'Daftar & Buat Workspace'}</span>
                    </button>
                  </form>

                  <button
                    type="button"
                    onClick={handleGoogleClick}
                    disabled={submitting || googleBusy}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#05070E] hover:bg-slate-200/80 dark:hover:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl transition-colors whitespace-nowrap"
                  >
                    <span>Atau Masuk Langsung via Google</span>
                  </button>
                </div>
              )}
            </div>

            <div className="relative z-10 mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-3">
              <div>
                <p className="font-mono text-lg sm:text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
                  02<span className="text-[10px] font-mono uppercase text-amber-600 dark:text-amber-400 ml-1">Peran</span>
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Admin & Pengguna</p>
              </div>
              <div>
                <p className="font-mono text-lg sm:text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
                  Live<span className="text-[10px] font-mono uppercase text-cyan-600 dark:text-cyan-400 ml-1">Sync</span>
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Update Real-Time</p>
              </div>
              <div>
                <p className="font-mono text-lg sm:text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
                  50<span className="text-[10px] font-mono uppercase text-slate-400 ml-1">MB</span>
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Maks / File</p>
              </div>
            </div>
          </div>

          {/* Interactive 3D Outer Space Showcase */}
          <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800/90 min-h-[380px] sm:min-h-[460px] lg:min-h-[540px] bg-[#040711]">
            <SpaceScene3D variant="hero" interactive />

            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#040711]/95 via-[#040711]/55 to-transparent p-6 sm:p-8">
              <p className="text-xs font-mono tracking-wider uppercase text-cyan-300 mb-1.5">
                Firebase Auth · Firestore Real-Time · Cloud Vault
              </p>
              <p className="font-display text-lg sm:text-xl font-semibold text-white max-w-lg text-balance leading-snug mb-2.5">
                Kelola dokumen terpusat di tangan Admin dan distribusikan langsung secara real-time ke seluruh Pengguna.
              </p>
              <div className="flex items-center gap-2 text-xs text-slate-300 font-mono">
                <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Proteksi RBAC Firestore Rules · Pengguna Read-Only & Unduh</span>
              </div>
            </div>
          </div>
        </section>

        <section id="buckets" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Lima Sektor Bucket Utama
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Dikelola Admin & langsung tersinkron ke seluruh Pengguna
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {DEFAULT_INSTITUTION_BUCKETS.map((bucket) => (
              <div
                key={bucket.name}
                className="bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800/90 rounded-xl p-5 flex flex-col justify-between hover:border-cyan-500/50 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3.5">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-cyan-500/10 border border-slate-200 dark:border-cyan-500/25 flex items-center justify-center text-cyan-700 dark:text-cyan-400">
                      <FolderKanban className="w-4 h-4" />
                    </div>
                    <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">
                      {bucket.storageClass}
                    </span>
                  </div>
                  <h3 className="font-mono text-sm font-semibold text-slate-900 dark:text-white mb-2 truncate">
                    {bucket.name}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {bucket.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section
          id="infrastructure"
          className="grid grid-cols-1 md:grid-cols-3 gap-5 border-t border-slate-200 dark:border-slate-800/90 pt-8"
        >
          <div className="bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800/90 rounded-xl p-6">
            <div className="flex items-center gap-3 mb-3">
              <FileText className="w-5 h-5 text-rose-500 dark:text-rose-400" />
              <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <ImageIcon className="w-5 h-5 text-amber-500 dark:text-amber-400" />
            </div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-1.5">
              Kendali Penuh Admin
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Admin mengelola bucket, struktur folder, unggah/ubah/hapus dokumen (PDF, DOCX, XLSX, JPG), serta mengatur peran akun pengguna.
            </p>
          </div>

          <div className="bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800/90 rounded-xl p-6">
            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-cyan-500/10 border border-slate-200 dark:border-cyan-500/20 flex items-center justify-center text-cyan-700 dark:text-cyan-400 mb-3">
              <Database className="w-5 h-5" />
            </div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-1.5">
              Portal Baca & Unduh Real-Time
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Pengguna hanya dapat membaca, pratinjau, dan mengunduh dokumen. Setiap pembaruan Admin langsung tampil otomatis tanpa refresh.
            </p>
          </div>

          <div className="bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800/90 rounded-xl p-6">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-amber-500/10 border border-slate-200 dark:border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <Globe className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            </div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-1.5">
              Siap GitHub & Vercel
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Arsitektur React SPA 100% Firebase dengan tata letak responsif di desktop, tablet, dan smartphone untuk kedua entitas.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
