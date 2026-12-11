import { useCallback, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { Loader2, LogOut, MailCheck, RefreshCw } from 'lucide-react';
import { AuthGateway, type EmailRegisterInput } from './components/AuthGateway';
import { BucketDashboard } from './components/BucketDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { auth, googleProvider } from './lib/firebase';
import { ensureUserWorkspace, subscribeUserProfile } from './services/firestoreService';
import type { UserProfile } from './types/storage';

const THEME_STORAGE_KEY = 'cbs-theme-preference';

function mapFirebaseAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: string }).code) : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Login Email/Password belum diaktifkan di Firebase Console (Authentication → Sign-in method → Email/Password). Aktifkan metode tersebut atau masuk langsung dengan Akun Google.';
    case 'auth/email-already-in-use':
      return 'Email ini sudah terdaftar. Silakan masuk melalui tab Masuk Akun.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email atau kata sandi salah, atau akun belum terdaftar.';
    case 'auth/weak-password':
      return 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.';
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/unauthorized-domain':
      return 'Domain aplikasi ini belum ditambahkan ke Authorized Domains di Firebase Console (Authentication → Settings → Authorized domains).';
    case 'auth/popup-closed-by-user':
      return 'Popup login Google ditutup sebelum selesai.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan. Tunggu beberapa saat sebelum mencoba lagi.';
    default:
      return err instanceof Error ? err.message : 'Terjadi kendala saat memproses otentikasi.';
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [resendingVerification, setResendingVerification] = useState(false);
  const [checkingVerification, setCheckingVerification] = useState(false);
  const [verificationFeedback, setVerificationFeedback] = useState<string | null>(null);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light') return false;
      if (saved === 'dark') return true;
      return true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [isDark]);

  const hydrateWorkspace = useCallback(async (firebaseUser: User) => {
    if (!firebaseUser.emailVerified) {
      setUserProfile(null);
      setWorkspaceLoading(false);
      return;
    }

    setWorkspaceLoading(true);
    setWorkspaceError(null);
    try {
      const profile = await ensureUserWorkspace(firebaseUser);
      setUserProfile(profile);
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Gagal menyiapkan ruang penyimpanan.');
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        void hydrateWorkspace(firebaseUser);
      } else {
        setUserProfile(null);
        setWorkspaceError(null);
        setWorkspaceLoading(false);
      }
    });
    return unsubscribe;
  }, [hydrateWorkspace]);

  useEffect(() => {
    if (!user || !user.emailVerified) return;
    const unsub = subscribeUserProfile(user.uid, (liveProfile) => {
      if (liveProfile) {
        setUserProfile(liveProfile);
      }
    });
    return unsub;
  }, [user]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    }
  };

  const handleEmailRegister = async (data: EmailRegisterInput) => {
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, data.email, data.password);
      await updateProfile(cred.user, { displayName: data.displayName });
      await sendEmailVerification(cred.user);
      setVerificationFeedback('Tautan verifikasi telah dikirim ke email Anda.');
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    }
  };

  const handleCheckEmailVerification = async () => {
    if (!auth.currentUser) return;
    setCheckingVerification(true);
    setVerificationFeedback(null);
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      const refreshed = auth.currentUser;
      setUser(refreshed);
      if (refreshed.emailVerified) {
        await hydrateWorkspace(refreshed);
      } else {
        setVerificationFeedback('Email masih terdeteksi belum diverifikasi. Silakan klik tautan di email Anda terlebih dahulu.');
      }
    } catch (err) {
      setVerificationFeedback(mapFirebaseAuthError(err));
    } finally {
      setCheckingVerification(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setResendingVerification(true);
    setVerificationFeedback(null);
    try {
      await sendEmailVerification(auth.currentUser);
      setVerificationFeedback('Email verifikasi berhasil dikirim ulang. Periksa Inbox atau Spam.');
    } catch (err) {
      setVerificationFeedback(mapFirebaseAuthError(err));
    } finally {
      setResendingVerification(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const toggleTheme = () => setIsDark((prev) => !prev);

  return (
    <ErrorBoundary>
      {!authReady || (user && workspaceLoading) ? (
        <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#05070E] flex items-center justify-center p-4">
          <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300 text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-cyan-600 dark:text-cyan-400" />
            <span>Menyiapkan Cloud Bucket Storage...</span>
          </div>
        </div>
      ) : !user ? (
        <AuthGateway
          onGoogleSignIn={handleGoogleSignIn}
          onEmailSignIn={handleEmailSignIn}
          onEmailRegister={handleEmailRegister}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          authError={authError}
          onClearError={() => setAuthError(null)}
        />
      ) : !user.emailVerified ? (
        <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#05070E] text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="w-12 h-12 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 flex items-center justify-center text-cyan-600 dark:text-cyan-300">
              <MailCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                Verifikasi Email Anda
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                Akun <span className="font-mono text-slate-900 dark:text-cyan-300">{user.email}</span> perlu diverifikasi terlebih dahulu sebelum mengakses portal penyimpanan dokumen.
              </p>
            </div>

            {verificationFeedback && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {verificationFeedback}
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => void handleCheckEmailVerification()}
                disabled={checkingVerification}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 rounded-xl transition-colors"
              >
                <RefreshCw className={`w-4 h-4 ${checkingVerification ? 'animate-spin' : ''}`} />
                <span>{checkingVerification ? 'Memeriksa...' : 'Saya Sudah Verifikasi'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleResendVerification()}
                disabled={resendingVerification}
                className="w-full px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
              >
                {resendingVerification ? 'Mengirim Ulang...' : 'Kirim Ulang Email Verifikasi'}
              </button>

              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar atau Ganti Akun</span>
              </button>
            </div>
          </div>
        </div>
      ) : workspaceError || !userProfile ? (
        <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#05070E] text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#0B101D] border border-red-200 dark:border-red-900/60 rounded-2xl p-6 space-y-4">
            <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Gagal Memuat Workspace
            </h1>
            <p className="text-xs text-red-600 dark:text-red-400 leading-relaxed">
              {workspaceError || 'Profil workspace tidak dapat dimuat.'}
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => void hydrateWorkspace(user)}
                className="px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg"
              >
                Coba Lagi
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                Keluar
              </button>
            </div>
          </div>
        </div>
      ) : (
        <BucketDashboard
          user={user}
          userProfile={userProfile}
          onProfileUpdated={(updated) => setUserProfile(updated)}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          onSignOut={handleSignOut}
        />
      )}
    </ErrorBoundary>
  );
}
