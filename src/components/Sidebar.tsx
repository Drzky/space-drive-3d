import {
  Archive,
  BookOpen,
  Briefcase,
  FolderKanban,
  GraduationCap,
  Orbit,
  Plus,
  RefreshCw,
  Rocket,
  Server,
  Shield,
  Trash2,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { formatBytes } from '../lib/formatters';
import type { BucketCategory, StorageBucket, UserProfile } from '../types/storage';

interface SidebarProps {
  buckets: StorageBucket[];
  activeBucketId: string | null;
  fileCountByBucket: Record<string, number>;
  bytesByBucket: Record<string, number>;
  totalBytes: number;
  missingDefaultCount: number;
  mobileOpen: boolean;
  userProfile: UserProfile;
  onCloseMobile: () => void;
  onSelectBucket: (bucketId: string) => void;
  onOpenCreateBucket: () => void;
  onRequestDeleteBucket: (bucket: StorageBucket) => void;
  onRestoreDefaults: () => void;
  restoringDefaults: boolean;
  onOpenAdminUsers: () => void;
  onOpenInfraModal: () => void;
  onOpenSpaceModal: () => void;
  onOpenProfileModal: () => void;
  onSignOut: () => Promise<void>;
}

function getBucketIcon(category: BucketCategory) {
  switch (category) {
    case 'akademik':
      return GraduationCap;
    case 'dosen':
      return Users;
    case 'materi':
      return BookOpen;
    case 'administrasi':
      return Briefcase;
    case 'arsip':
      return Archive;
    default:
      return FolderKanban;
  }
}

export function Sidebar({
  buckets,
  activeBucketId,
  fileCountByBucket,
  bytesByBucket,
  totalBytes,
  missingDefaultCount,
  mobileOpen,
  userProfile,
  onCloseMobile,
  onSelectBucket,
  onOpenCreateBucket,
  onRequestDeleteBucket,
  onRestoreDefaults,
  restoringDefaults,
  onOpenAdminUsers,
  onOpenInfraModal,
  onOpenSpaceModal,
  onOpenProfileModal,
  onSignOut,
}: SidebarProps) {
  const quotaBytes = 1024 * 1024 * 1024;

  const sidebarBody = (
    <div className="h-full flex flex-col bg-white dark:bg-[#070B14] border-r border-slate-200 dark:border-slate-800/90 w-[280px]">
      <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-500 flex items-center justify-center shrink-0">
            <Orbit className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white truncate">
              Admin Command
            </span>
            <span className="block text-[10px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400">
              Pusat Kontrol Proyek
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup navigasi"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Admin Identity Card */}
      <div className="px-4 pt-3.5 pb-2">
        <button
          type="button"
          onClick={() => {
            onOpenProfileModal();
            onCloseMobile();
          }}
          className="w-full text-left rounded-xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 hover:border-amber-400 p-3 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {userProfile.displayName}
            </p>
            <Shield className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          </div>
          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
            {userProfile.email}
          </p>
          <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 mt-1.5 truncate">
            Administrator · Kendali Penuh
          </p>
        </button>
      </div>

      {/* Orbital Storage Usage Gauge */}
      <div className="px-4 pt-1 pb-3 border-b border-slate-200 dark:border-slate-800/80">
        <div className="rounded-xl bg-slate-50 dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 p-3.5">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="text-slate-500 dark:text-slate-400">Total Proyek</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-cyan-300 tabular-nums">
              {formatBytes(totalBytes)} / 1 GB
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-cyan-400 transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.max(totalBytes > 0 ? 8 : 0, (totalBytes / quotaBytes) * 100))}%`,
              }}
            />
          </div>
          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-2 tabular-nums">
            {buckets.length} bucket · Sinkron ke Pengguna
          </p>
        </div>
      </div>

      <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Kelola Bucket
        </span>
        <button
          type="button"
          onClick={onOpenCreateBucket}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Buat Bucket
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-1 space-y-1">
        {buckets.map((bucket) => {
          const Icon = getBucketIcon(bucket.category);
          const isActive = bucket.id === activeBucketId;
          const count = fileCountByBucket[bucket.id] ?? 0;
          const bBytes = bytesByBucket[bucket.id] ?? 0;

          return (
            <div
              key={bucket.id}
              className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 transition-colors border ${
                isActive
                  ? 'bg-slate-900 dark:bg-amber-500/12 text-white border-slate-800 dark:border-amber-400/50'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/50 border-transparent'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  onSelectBucket(bucket.id);
                  onCloseMobile();
                }}
                className="flex-1 flex items-center gap-3 min-w-0 text-left"
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                    isActive
                      ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                      : 'bg-slate-100 dark:bg-[#0E1525] border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-xs font-semibold truncate">{bucket.name}</div>
                  <div
                    className={`text-[11px] truncate tabular-nums ${
                      isActive ? 'text-amber-200/80' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {count} file · {formatBytes(bBytes)}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRequestDeleteBucket(bucket);
                }}
                title={`Hapus bucket ${bucket.name}`}
                aria-label={`Hapus bucket ${bucket.name}`}
                className={`p-1.5 rounded-md opacity-70 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 transition-opacity shrink-0 ${
                  isActive
                    ? 'hover:bg-white/10 text-amber-100'
                    : 'hover:bg-red-50 dark:hover:bg-red-950/60 text-slate-400 hover:text-red-600 dark:hover:text-red-400'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </nav>

      <div className="p-3.5 border-t border-slate-200 dark:border-slate-800/90 space-y-2">
        {missingDefaultCount > 0 && (
          <button
            type="button"
            onClick={onRestoreDefaults}
            disabled={restoringDefaults}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-500/10 hover:bg-amber-100 dark:hover:bg-amber-500/20 rounded-lg transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${restoringDefaults ? 'animate-spin' : ''}`} />
            Pulihkan {missingDefaultCount} Bucket Default
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            onOpenAdminUsers();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 hover:bg-amber-100 dark:hover:bg-amber-500/20 border border-amber-200 dark:border-amber-500/30 rounded-lg transition-colors whitespace-nowrap"
        >
          <span className="flex items-center gap-2">
            <UserCog className="w-3.5 h-3.5" />
            <span>Kelola Akun Pengguna</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenSpaceModal();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 bg-cyan-50/70 dark:bg-cyan-500/10 hover:bg-cyan-100 dark:hover:bg-cyan-500/20 border border-cyan-200 dark:border-cyan-500/30 rounded-lg transition-colors whitespace-nowrap"
        >
          <span className="flex items-center gap-2">
            <Rocket className="w-3.5 h-3.5 text-amber-500" />
            <span>Jelajah 3D Orbit</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenInfraModal();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#0B101D] hover:bg-slate-200/70 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-lg transition-colors whitespace-nowrap"
        >
          <span className="flex items-center gap-2">
            <Server className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
            <span>Panduan Firebase & Vercel</span>
          </span>
        </button>

        <div className="sm:hidden pt-2 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-2">
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
            {userProfile.email}
          </span>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50 rounded-md whitespace-nowrap shrink-0"
          >
            Keluar
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0">{sidebarBody}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarBody}</div>
        </div>
      )}
    </>
  );
}
