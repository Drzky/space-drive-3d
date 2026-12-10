import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  Lock,
  Rocket,
  UserCheck,
  X,
} from 'lucide-react';
import { firebaseConfig } from '../lib/firebase';
import {
  BUCKET_SLUG_REGEX,
  FOLDER_NAME_REGEX,
  formatBytes,
  formatDateId,
  normalizeBucketSlug,
} from '../lib/formatters';
import { fetchFileContentBlob, updateOwnDisplayName } from '../services/firestoreService';
import { getStorageFileUrl } from '../services/storageApi';
import type { BucketCategory, StorageClassType, StorageFile, UserProfile } from '../types/storage';
import { SpaceScene3D } from './SpaceScene3D';

interface CreateBucketModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    description: string;
    category: BucketCategory;
    storageClass: StorageClassType;
    region: string;
  }) => Promise<void>;
}

export function CreateBucketModal({ open, onClose, onSubmit }: CreateBucketModalProps) {
  const [rawName, setRawName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<BucketCategory>('kustom');
  const [storageClass, setStorageClass] = useState<StorageClassType>('STANDARD');
  const [region, setRegion] = useState('asia-southeast2');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const normalizedSlug = normalizeBucketSlug(rawName);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!BUCKET_SLUG_REGEX.test(normalizedSlug)) {
      setError('Nama bucket harus 3–63 karakter (huruf kecil, angka, dan tanda hubung).');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: normalizedSlug,
        description: description.trim() || 'Bucket penyimpanan pribadi.',
        category,
        storageClass,
        region,
      });
      setRawName('');
      setDescription('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat bucket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Buat Sektor Bucket Baru
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Nama Bucket
            </label>
            <input
              type="text"
              value={rawName}
              onChange={(e) => setRawName(e.target.value)}
              placeholder="mis. bucket-penelitian"
              maxLength={63}
              required
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-slate-50 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
            />
            {rawName && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Slug tersimpan:{' '}
                <span className="font-mono text-cyan-700 dark:text-cyan-400">
                  {normalizedSlug || '-'}
                </span>
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Deskripsi
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Keterangan singkat peruntukan dokumen di bucket ini"
              maxLength={300}
              rows={2}
              className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Kelas Penyimpanan
              </label>
              <select
                value={storageClass}
                onChange={(e) => setStorageClass(e.target.value as StorageClassType)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              >
                <option value="STANDARD">STANDARD</option>
                <option value="NEARLINE">NEARLINE</option>
                <option value="COLDLINE">COLDLINE</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Region
              </label>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              >
                <option value="asia-southeast2">asia-southeast2 (Jakarta)</option>
                <option value="asia-southeast1">asia-southeast1 (Singapore)</option>
                <option value="us-central1">us-central1</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Kategori
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as BucketCategory)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
            >
              <option value="kustom">Kustom</option>
              <option value="akademik">Akademik</option>
              <option value="dosen">Dosen</option>
              <option value="materi">Materi</option>
              <option value="administrasi">Administrasi</option>
              <option value="arsip">Arsip</option>
            </select>
          </div>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Bucket'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface CreateFolderModalProps {
  open: boolean;
  bucketName: string;
  parentPath: string;
  onClose: () => void;
  onSubmit: (folderName: string) => Promise<void>;
}

export function CreateFolderModal({
  open,
  bucketName,
  parentPath,
  onClose,
  onSubmit,
}: CreateFolderModalProps) {
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = name.trim();
    if (!trimmed || !FOLDER_NAME_REGEX.test(trimmed)) {
      setError('Nama folder tidak boleh kosong atau mengandung karakter "/" atau "\\".');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(trimmed);
      setName('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat folder.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2.5">
            <FolderPlus className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Buat Folder Baru
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mb-4 truncate">
          Lokasi: {bucketName}/{parentPath || ''}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Nama Folder
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="mis. Semester Ganjil 2026"
              maxLength={100}
              required
              autoFocus
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
            />
          </div>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {submitting ? 'Membuat...' : 'Buat Folder'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ConfirmDeleteModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  loading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDeleteModal({
  open,
  title,
  description,
  confirmLabel,
  loading,
  onCancel,
  onConfirm,
}: ConfirmDeleteModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex items-start gap-3.5 mb-4">
          <div className="w-10 h-10 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 flex items-center justify-center text-red-600 dark:text-red-400 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {title}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {loading ? 'Menghapus...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

interface FilePreviewModalProps {
  file: StorageFile | null;
  onClose: () => void;
  onDownload: (file: StorageFile) => Promise<void>;
}

export function FilePreviewModal({ file, onClose, onDownload }: FilePreviewModalProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setObjectUrl(null);
      return;
    }

    if (file.extension !== 'pdf' && file.extension !== 'jpg') {
      setObjectUrl(null);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;
    setLoading(true);
    setError(null);

    fetchFileContentBlob(file)
      .then((blob) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(async (err) => {
        if (cancelled) return;
        if (file.storageProvider === 'firestore-vault') {
          setError(err instanceof Error ? err.message : 'Gagal memuat pratinjau file.');
          return;
        }
        try {
          const directUrl = await getStorageFileUrl(file.storagePath);
          if (!cancelled) {
            setObjectUrl(directUrl);
          }
        } catch (urlErr) {
          if (!cancelled) {
            setError(urlErr instanceof Error ? urlErr.message : 'Gagal memuat pratinjau file.');
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [file]);

  if (!file) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-4xl bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
              {file.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {file.bucketName} · {file.folderPath || 'Root'} ·{' '}
              <span className="font-mono tabular-nums">{formatBytes(file.sizeBytes)}</span> ·{' '}
              <span className="font-mono tabular-nums">{formatDateId(file.createdAtMs)}</span>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onDownload(file)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-50 dark:bg-[#05070E] p-6 flex items-center justify-center min-h-[360px]">
          {loading ? (
            <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
              <span className="text-sm">Memuat objek dari Firebase Storage...</span>
            </div>
          ) : error ? (
            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
          ) : file.extension === 'jpg' && objectUrl ? (
            <img
              src={objectUrl}
              alt={file.name}
              className="max-h-[65vh] max-w-full rounded-xl border border-slate-200 dark:border-slate-800 object-contain"
            />
          ) : file.extension === 'pdf' && objectUrl ? (
            <iframe
              src={objectUrl}
              title={file.name}
              className="w-full h-[65vh] rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
            />
          ) : (
            <div className="text-center max-w-md py-8">
              <div className="w-14 h-14 mx-auto mb-4 rounded-xl bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 flex items-center justify-center text-cyan-600 dark:text-cyan-400">
                {file.extension === 'xlsx' ? (
                  <FileSpreadsheet className="w-7 h-7" />
                ) : file.extension === 'jpg' ? (
                  <ImageIcon className="w-7 h-7" />
                ) : (
                  <FileText className="w-7 h-7" />
                )}
              </div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-1.5">
                Dokumen .{file.extension.toUpperCase()} Siap Diunduh
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-5">
                Pratinjau langsung tersedia untuk PDF dan JPG. Klik Unduh untuk membuka dokumen Word atau Excel di perangkat Anda.
              </p>
              <button
                type="button"
                onClick={() => onDownload(file)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors"
              >
                <Download className="w-4 h-4" />
                Unduh {file.name}
              </button>
            </div>
          )}
        </div>

        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101D] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono truncate max-w-xl">Path: {file.storagePath}</span>
          <span>
            Driver: {file.storageProvider === 'firestore-vault' ? 'Firestore Vault' : 'Firebase Storage'}
          </span>
        </div>
      </div>
    </div>
  );
}

interface InfraGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const STORAGE_RULES_SNIPPET = `rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /vault/{userId}/{allPaths=**} {
      allow read, delete: if request.auth != null
        && request.auth.token.email_verified == true
        && request.auth.uid == userId;
      allow create, update: if request.auth != null
        && request.auth.token.email_verified == true
        && request.auth.uid == userId
        && request.resource.size <= 52428800;
    }
  }
}`;

export function InfraGuideModal({ open, onClose }: InfraGuideModalProps) {
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [copiedRules, setCopiedRules] = useState(false);

  if (!open) return null;

  const envVars = [
    { key: 'VITE_FIREBASE_API_KEY', value: firebaseConfig.apiKey },
    { key: 'VITE_FIREBASE_AUTH_DOMAIN', value: firebaseConfig.authDomain },
    { key: 'VITE_FIREBASE_PROJECT_ID', value: firebaseConfig.projectId },
    { key: 'VITE_FIREBASE_STORAGE_BUCKET', value: firebaseConfig.storageBucket },
    { key: 'VITE_FIREBASE_MESSAGING_SENDER_ID', value: firebaseConfig.messagingSenderId },
    { key: 'VITE_FIREBASE_APP_ID', value: firebaseConfig.appId },
    { key: 'VITE_FIREBASE_DATABASE_ID', value: firebaseConfig.firestoreDatabaseId },
  ];

  const handleCopyEnv = async () => {
    try {
      await navigator.clipboard.writeText(envVars.map((v) => `${v.key}=${v.value}`).join('\n'));
      setCopiedEnv(true);
      window.setTimeout(() => setCopiedEnv(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyRules = async () => {
    try {
      await navigator.clipboard.writeText(STORAGE_RULES_SNIPPET);
      setCopiedRules(true);
      window.setTimeout(() => setCopiedRules(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="w-full max-w-2xl bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-2.5">
            <Cloud className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Panduan Firebase, GitHub & Vercel
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-5">
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2 text-xs sm:text-sm bg-slate-50 dark:bg-[#05070E]">
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500 dark:text-slate-400">Firebase Project ID</span>
              <span className="font-mono text-slate-900 dark:text-white">{firebaseConfig.projectId}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500 dark:text-slate-400">Firebase Storage Bucket</span>
              <span className="font-mono text-slate-900 dark:text-cyan-300 truncate">
                {firebaseConfig.storageBucket}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500 dark:text-slate-400">Firestore Database ID</span>
              <span className="font-mono text-slate-900 dark:text-white truncate">
                {firebaseConfig.firestoreDatabaseId}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                1. Environment Variable untuk Vercel (Opsional jika pakai Project Baru)
              </h3>
              <button
                type="button"
                onClick={handleCopyEnv}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
              >
                {copiedEnv ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedEnv ? 'Disalin' : 'Salin .env'}
              </button>
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {envVars.map((item) => (
                    <tr key={item.key}>
                      <td className="py-2 px-3 font-mono font-medium text-cyan-700 dark:text-cyan-400 whitespace-nowrap">
                        {item.key}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-300 break-all">
                        {item.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                2. Aturan Keamanan Firebase Storage (Tempel di Console → Storage → Rules)
              </h3>
              <button
                type="button"
                onClick={handleCopyRules}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
              >
                {copiedRules ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedRules ? 'Disalin' : 'Salin Rules'}
              </button>
            </div>
            <pre className="p-3.5 rounded-xl bg-[#05070E] text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed border border-slate-800">
              {STORAGE_RULES_SNIPPET}
            </pre>
          </div>

          <div className="space-y-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            <p className="flex items-start gap-2">
              <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5 text-cyan-500" />
              <span>
                Aktifkan <strong className="text-slate-900 dark:text-white">Google</strong> dan{' '}
                <strong className="text-slate-900 dark:text-white">Email/Password</strong> di Firebase Console → Authentication → Sign-in method, lalu tambahkan domain Vercel Anda (mis. <code className="font-mono">*.vercel.app</code>) di Authorized domains.
              </span>
            </p>
          </div>

          <div className="flex items-center justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors whitespace-nowrap"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ProfileModalProps {
  open: boolean;
  userProfile: UserProfile;
  onClose: () => void;
  onUpdated: (updated: UserProfile) => void;
}

export function ProfileModal({ open, userProfile, onClose, onUpdated }: ProfileModalProps) {
  const [displayName, setDisplayName] = useState(userProfile.displayName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDisplayName(userProfile.displayName);
      setError(null);
    }
  }, [open, userProfile]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (displayName.trim().length < 2) {
      setError('Nama tampilan minimal 2 karakter.');
      return;
    }

    setSaving(true);
    try {
      await updateOwnDisplayName({
        uid: userProfile.uid,
        displayName,
      });
      onUpdated({
        ...userProfile,
        displayName: displayName.trim(),
        updatedAtMs: Date.now(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui nama profil.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-2.5">
            <UserCheck className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Akun & Privasi Ruang Pribadi
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mb-5 p-3.5 rounded-xl bg-slate-50 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-500 dark:text-slate-400">Email</span>
            <span className="font-mono text-slate-900 dark:text-white truncate">{userProfile.email}</span>
          </div>
          <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-200 dark:border-slate-800/80">
            <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-amber-500" />
              Privasi Data
            </span>
            <span className="font-medium text-slate-800 dark:text-slate-200">
              Terisolasi penuh per akun
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Nama Tampilan
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={120}
              required
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
            />
          </div>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface SpaceObservatoryModalProps {
  open: boolean;
  onClose: () => void;
}

export function SpaceObservatoryModal({ open, onClose }: SpaceObservatoryModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85">
      <div className="w-full max-w-5xl bg-[#040711] border border-slate-800 rounded-2xl overflow-hidden flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Rocket className="w-4 h-4 text-amber-400" />
            <h2 className="font-display text-sm sm:text-base font-semibold text-white">
              Jelajah 3D Orbit Luar Angkasa
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="h-[65vh] min-h-[380px] w-full">
          <SpaceScene3D variant="hero" interactive />
        </div>
      </div>
    </div>
  );
}
