import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  Archive,
  BookOpen,
  Briefcase,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderKanban,
  FolderOpen,
  FolderPlus,
  GraduationCap,
  Image as ImageIcon,
  LayoutGrid,
  LayoutList,
  Loader2,
  Lock,
  LogOut,
  Menu,
  Moon,
  Plus,
  Rocket,
  Search,
  Server,
  Sun,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { detectAllowedExtension, formatBytes, formatDateId, MAX_UPLOAD_BYTES } from '../lib/formatters';
import {
  createBucket,
  createFileMetadata,
  createFolder,
  deleteBucketCascade,
  deleteFolderCascade,
  deleteSingleFile,
  listBucketFiles,
  listBucketFolders,
  listUserBuckets,
  restoreMissingDefaultBuckets,
} from '../services/firestoreService';
import {
  fetchStorageFileBlob,
  getStorageFileUrl,
  uploadFileToFirebaseStorage,
} from '../services/storageApi';
import {
  DEFAULT_INSTITUTION_BUCKETS,
  type AllowedExtension,
  type BucketCategory,
  type StorageBucket,
  type StorageClassType,
  type StorageFile,
  type StorageFolder,
  type UserProfile,
} from '../types/storage';
import {
  ConfirmDeleteModal,
  CreateBucketModal,
  CreateFolderModal,
  FilePreviewModal,
  InfraGuideModal,
  ProfileModal,
  SpaceObservatoryModal,
} from './Modals';
import { Sidebar } from './Sidebar';
import { SpaceScene3D } from './SpaceScene3D';

interface BucketDashboardProps {
  user: User;
  userProfile: UserProfile;
  onProfileUpdated: (updated: UserProfile) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onSignOut: () => Promise<void>;
}

type TypeFilter = 'all' | AllowedExtension;
type SearchScope = 'current' | 'all';
type ViewMode = 'table' | 'grid';

interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  text: string;
}

type DeleteTarget =
  | { kind: 'file'; file: StorageFile }
  | { kind: 'folder'; folder: StorageFolder }
  | { kind: 'bucket'; bucket: StorageBucket }
  | null;

function getCategoryIcon(category: BucketCategory) {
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

function FileTypeBadgeIcon({ ext, size = 'sm' }: { ext: AllowedExtension; size?: 'sm' | 'lg' }) {
  const dim = size === 'lg' ? 'w-5 h-5' : 'w-4 h-4';
  if (ext === 'xlsx') {
    return <FileSpreadsheet className={`${dim} text-emerald-600 dark:text-emerald-400 shrink-0`} />;
  }
  if (ext === 'jpg') {
    return <ImageIcon className={`${dim} text-amber-600 dark:text-amber-400 shrink-0`} />;
  }
  if (ext === 'docx') {
    return <FileText className={`${dim} text-cyan-700 dark:text-cyan-400 shrink-0`} />;
  }
  return <FileText className={`${dim} text-rose-600 dark:text-rose-400 shrink-0`} />;
}

export function BucketDashboard({
  user,
  userProfile,
  onProfileUpdated,
  isDark,
  onToggleTheme,
  onSignOut,
}: BucketDashboardProps) {
  const [buckets, setBuckets] = useState<StorageBucket[]>([]);
  const [activeBucketId, setActiveBucketId] = useState<string | null>(null);
  const [activeFolderId, setActiveFolderId] = useState<string>('root');

  const [foldersByBucket, setFoldersByBucket] = useState<Record<string, StorageFolder[]>>({});
  const [filesByBucket, setFilesByBucket] = useState<Record<string, StorageFile[]>>({});
  const [loadingBuckets, setLoadingBuckets] = useState(true);
  const [loadingContents, setLoadingContents] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<SearchScope>('current');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('table');

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [createBucketOpen, setCreateBucketOpen] = useState(false);
  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [infraModalOpen, setInfraModalOpen] = useState(false);
  const [spaceModalOpen, setSpaceModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState<StorageFile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [deleting, setDeleting] = useState(false);
  const [restoringDefaults, setRestoringDefaults] = useState(false);

  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadCurrentName, setUploadCurrentName] = useState('');
  const [uploadPercent, setUploadPercent] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const pushToast = useCallback((tone: ToastMessage['tone'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const loadBucketContents = useCallback(
    async (bucketId: string) => {
      setLoadingContents(true);
      try {
        const [folders, files] = await Promise.all([
          listBucketFolders(user.uid, bucketId),
          listBucketFiles(user.uid, bucketId),
        ]);
        setFoldersByBucket((prev) => ({ ...prev, [bucketId]: folders }));
        setFilesByBucket((prev) => ({ ...prev, [bucketId]: files }));
      } finally {
        setLoadingContents(false);
      }
    },
    [user.uid]
  );

  const loadAllBucketsData = useCallback(
    async (bucketList: StorageBucket[]) => {
      const results = await Promise.all(
        bucketList.map(async (b) => {
          const [folders, files] = await Promise.all([
            listBucketFolders(user.uid, b.id),
            listBucketFiles(user.uid, b.id),
          ]);
          return { id: b.id, folders, files };
        })
      );
      const nextFolders: Record<string, StorageFolder[]> = {};
      const nextFiles: Record<string, StorageFile[]> = {};
      for (const item of results) {
        nextFolders[item.id] = item.folders;
        nextFiles[item.id] = item.files;
      }
      setFoldersByBucket(nextFolders);
      setFilesByBucket(nextFiles);
    },
    [user.uid]
  );

  useEffect(() => {
    let active = true;
    setLoadingBuckets(true);

    (async () => {
      try {
        const loadedBuckets = await listUserBuckets(user.uid);
        if (!active) return;

        setBuckets(loadedBuckets);
        if (loadedBuckets.length > 0) {
          setActiveBucketId((prev) =>
            prev && loadedBuckets.some((b) => b.id === prev) ? prev : loadedBuckets[0].id
          );
        }
        await loadAllBucketsData(loadedBuckets);
      } catch (err) {
        if (active) {
          pushToast('error', err instanceof Error ? err.message : 'Gagal memuat data workspace.');
        }
      } finally {
        if (active) setLoadingBuckets(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [user.uid, loadAllBucketsData, pushToast]);

  const activeBucket = useMemo(
    () => buckets.find((b) => b.id === activeBucketId) || null,
    [buckets, activeBucketId]
  );

  const currentBucketFolders = useMemo(
    () => (activeBucketId ? foldersByBucket[activeBucketId] || [] : []),
    [foldersByBucket, activeBucketId]
  );

  const currentBucketFiles = useMemo(
    () => (activeBucketId ? filesByBucket[activeBucketId] || [] : []),
    [filesByBucket, activeBucketId]
  );

  const folderBreadcrumbs = useMemo(() => {
    const chain: StorageFolder[] = [];
    let cursor = activeFolderId;
    const map = new Map(currentBucketFolders.map((f) => [f.id, f]));
    let guard = 0;
    while (cursor && cursor !== 'root' && guard < 20) {
      const found = map.get(cursor);
      if (!found) break;
      chain.unshift(found);
      cursor = found.parentId;
      guard++;
    }
    return chain;
  }, [activeFolderId, currentBucketFolders]);

  const activeFolderObj = folderBreadcrumbs[folderBreadcrumbs.length - 1] || null;
  const activeFolderPath = activeFolderObj ? activeFolderObj.path : '';

  const isGlobalSearchActive = searchScope === 'all' && searchQuery.trim().length > 0;

  const visibleFolders = useMemo(() => {
    if (isGlobalSearchActive) return [];
    const term = searchQuery.trim().toLowerCase();
    return currentBucketFolders.filter((folder) => {
      if (term) {
        return folder.parentId === activeFolderId && folder.name.toLowerCase().includes(term);
      }
      return folder.parentId === activeFolderId;
    });
  }, [currentBucketFolders, activeFolderId, searchQuery, isGlobalSearchActive]);

  const visibleFiles = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    const pool = isGlobalSearchActive
      ? Object.values(filesByBucket).flat()
      : currentBucketFiles.filter((f) => (term ? true : f.folderId === activeFolderId));

    return pool.filter((file) => {
      if (typeFilter !== 'all' && file.extension !== typeFilter) return false;
      if (term && !file.nameLower.includes(term)) return false;
      return true;
    });
  }, [
    isGlobalSearchActive,
    filesByBucket,
    currentBucketFiles,
    activeFolderId,
    searchQuery,
    typeFilter,
  ]);

  const fileCountByBucket = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const bucket of buckets) {
      counts[bucket.id] = (filesByBucket[bucket.id] || []).length;
    }
    return counts;
  }, [buckets, filesByBucket]);

  const bytesByBucket = useMemo(() => {
    const sums: Record<string, number> = {};
    for (const bucket of buckets) {
      sums[bucket.id] = (filesByBucket[bucket.id] || []).reduce((acc, f) => acc + f.sizeBytes, 0);
    }
    return sums;
  }, [buckets, filesByBucket]);

  const folderItemCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const folder of currentBucketFolders) {
      const subFolders = currentBucketFolders.filter((f) => f.parentId === folder.id).length;
      const subFiles = currentBucketFiles.filter((f) => f.folderId === folder.id).length;
      counts[folder.id] = subFolders + subFiles;
    }
    return counts;
  }, [currentBucketFolders, currentBucketFiles]);

  const totalStats = useMemo(() => {
    const allFiles = Object.values(filesByBucket).flat();
    const totalBytes = allFiles.reduce((sum, f) => sum + f.sizeBytes, 0);
    const activeBytes = currentBucketFiles.reduce((sum, f) => sum + f.sizeBytes, 0);
    const byExt: Record<AllowedExtension, number> = {
      pdf: 0,
      docx: 0,
      xlsx: 0,
      jpg: 0,
    };
    for (const f of currentBucketFiles) {
      byExt[f.extension] += f.sizeBytes;
    }
    return {
      totalFiles: allFiles.length,
      totalBytes,
      activeBytes,
      activeFileCount: currentBucketFiles.length,
      currentFolderCount: currentBucketFolders.length,
      byExt,
    };
  }, [filesByBucket, currentBucketFiles, currentBucketFolders]);

  const missingDefaultCount = useMemo(() => {
    const existingNames = new Set(buckets.map((b) => b.name));
    return DEFAULT_INSTITUTION_BUCKETS.filter((d) => !existingNames.has(d.name)).length;
  }, [buckets]);

  const handleSelectBucket = (bucketId: string) => {
    setActiveBucketId(bucketId);
    setActiveFolderId('root');
    if (searchScope === 'all') setSearchScope('current');
    if (!filesByBucket[bucketId]) {
      void loadBucketContents(bucketId);
    }
  };

  const handleCreateBucket = async (data: {
    name: string;
    description: string;
    category: BucketCategory;
    storageClass: StorageClassType;
    region: string;
  }) => {
    const created = await createBucket({ uid: user.uid, ...data });
    setBuckets((prev) => [...prev, created]);
    setFoldersByBucket((prev) => ({ ...prev, [created.id]: [] }));
    setFilesByBucket((prev) => ({ ...prev, [created.id]: [] }));
    setActiveBucketId(created.id);
    setActiveFolderId('root');
    pushToast('success', `Bucket "${created.name}" berhasil dibuat.`);
  };

  const handleRestoreDefaults = async () => {
    setRestoringDefaults(true);
    try {
      const count = await restoreMissingDefaultBuckets(user.uid, buckets);
      if (count > 0) {
        const refreshed = await listUserBuckets(user.uid);
        setBuckets(refreshed);
        await loadAllBucketsData(refreshed);
        pushToast('success', `${count} bucket default berhasil dipulihkan.`);
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memulihkan bucket default.');
    } finally {
      setRestoringDefaults(false);
    }
  };

  const handleCreateFolder = async (folderName: string) => {
    if (!activeBucket) return;
    const duplicate = currentBucketFolders.some(
      (f) => f.parentId === activeFolderId && f.name.toLowerCase() === folderName.toLowerCase()
    );
    if (duplicate) {
      throw new Error(`Folder "${folderName}" sudah ada di lokasi ini.`);
    }

    const created = await createFolder({
      uid: user.uid,
      bucketId: activeBucket.id,
      parentId: activeFolderId,
      parentPath: activeFolderPath,
      name: folderName,
    });

    setFoldersByBucket((prev) => ({
      ...prev,
      [activeBucket.id]: [...(prev[activeBucket.id] || []), created].sort((a, b) =>
        a.name.localeCompare(b.name)
      ),
    }));
    pushToast('success', `Folder "${created.name}" berhasil dibuat.`);
  };

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    if (!activeBucket) {
      pushToast('error', 'Pilih atau buat bucket terlebih dahulu sebelum mengunggah file.');
      return;
    }

    const files = Array.from(fileList);
    if (files.length === 0) return;

    const validFiles: File[] = [];
    for (const file of files) {
      const ext = detectAllowedExtension(file.name);
      if (!ext) {
        pushToast('error', `Format "${file.name}" tidak didukung. Gunakan PDF, DOCX, XLSX, atau JPG.`);
        continue;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        pushToast('error', `File "${file.name}" melebihi batas 50 MB.`);
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) return;

    setUploadingCount(validFiles.length);
    let successCount = 0;

    for (const file of validFiles) {
      setUploadCurrentName(file.name);
      setUploadPercent(0);
      try {
        const uploaded = await uploadFileToFirebaseStorage({
          file,
          bucketName: activeBucket.name,
          folderPath: activeFolderPath || 'root',
          onProgress: (pct) => setUploadPercent(pct),
        });

        const metadata = await createFileMetadata({
          uid: user.uid,
          uploaderName: userProfile.displayName || user.email || 'Pengguna',
          bucketId: activeBucket.id,
          bucketName: activeBucket.name,
          folderId: activeFolderId,
          folderPath: activeFolderPath,
          name: uploaded.name,
          extension: uploaded.extension,
          mimeType: uploaded.mimeType,
          sizeBytes: uploaded.sizeBytes,
          storagePath: uploaded.storagePath,
          storageBucket: uploaded.storageBucket,
        });

        setFilesByBucket((prev) => ({
          ...prev,
          [activeBucket.id]: [metadata, ...(prev[activeBucket.id] || [])],
        }));
        successCount++;
      } catch (err) {
        pushToast(
          'error',
          `Gagal mengunggah "${file.name}": ${err instanceof Error ? err.message : 'Kesalahan Firebase Storage'}`
        );
      }
    }

    setUploadingCount(0);
    setUploadCurrentName('');
    setUploadPercent(0);

    if (successCount > 0) {
      pushToast('success', `${successCount} file berhasil disimpan ke ${activeBucket.name}.`);
    }
  };

  const handleDownloadFile = async (file: StorageFile) => {
    try {
      const blob = await fetchStorageFileBlob(file.storagePath);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      try {
        const directUrl = await getStorageFileUrl(file.storagePath);
        const a = document.createElement('a');
        a.href = directUrl;
        a.download = file.name;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Gagal mengunduh file.');
      }
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);

    try {
      if (deleteTarget.kind === 'file') {
        const target = deleteTarget.file;
        await deleteSingleFile(target);
        setFilesByBucket((prev) => ({
          ...prev,
          [target.bucketId]: (prev[target.bucketId] || []).filter((f) => f.id !== target.id),
        }));
        if (previewFile?.id === target.id) setPreviewFile(null);
        pushToast('success', `File "${target.name}" telah dihapus.`);
      } else if (deleteTarget.kind === 'folder') {
        if (!activeBucket) return;
        const folder = deleteTarget.folder;
        await deleteFolderCascade({
          uid: user.uid,
          bucket: activeBucket,
          folder,
          allFolders: currentBucketFolders,
          allFiles: currentBucketFiles,
        });
        await loadBucketContents(activeBucket.id);
        if (activeFolderId === folder.id) {
          setActiveFolderId(folder.parentId);
        }
        pushToast('success', `Folder "${folder.name}" beserta isinya telah dihapus.`);
      } else if (deleteTarget.kind === 'bucket') {
        const bucket = deleteTarget.bucket;
        await deleteBucketCascade(user.uid, bucket);
        const remaining = buckets.filter((b) => b.id !== bucket.id);
        setBuckets(remaining);
        setFoldersByBucket((prev) => {
          const copy = { ...prev };
          delete copy[bucket.id];
          return copy;
        });
        setFilesByBucket((prev) => {
          const copy = { ...prev };
          delete copy[bucket.id];
          return copy;
        });
        if (activeBucketId === bucket.id) {
          setActiveBucketId(remaining[0]?.id || null);
          setActiveFolderId('root');
        }
        pushToast('success', `Bucket "${bucket.name}" dan seluruh datanya telah dihapus.`);
      }
      setDeleteTarget(null);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menghapus data.');
    } finally {
      setDeleting(false);
    }
  };

  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDraggingOver) setIsDraggingOver(true);
  };

  const onDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleUploadFiles(e.dataTransfer.files);
    }
  };

  const userInitials = (userProfile.displayName || userProfile.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  const ActiveBucketIcon = activeBucket ? getCategoryIcon(activeBucket.category) : FolderKanban;

  return (
    <div className="min-h-screen flex bg-[#F4F6FA] dark:bg-[#05070E] text-slate-900 dark:text-slate-100 relative">
      {/* Subtle deep space starfield in dark mode */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 dark:space-starfield opacity-70" />

      <div className="relative z-10 flex w-full min-h-screen">
        <Sidebar
          buckets={buckets}
          activeBucketId={activeBucketId}
          fileCountByBucket={fileCountByBucket}
          bytesByBucket={bytesByBucket}
          totalBytes={totalStats.totalBytes}
          missingDefaultCount={missingDefaultCount}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          onSelectBucket={handleSelectBucket}
          onOpenCreateBucket={() => setCreateBucketOpen(true)}
          onRequestDeleteBucket={(bucket) => setDeleteTarget({ kind: 'bucket', bucket })}
          onRestoreDefaults={handleRestoreDefaults}
          restoringDefaults={restoringDefaults}
          onOpenInfraModal={() => setInfraModalOpen(true)}
          onOpenSpaceModal={() => setSpaceModalOpen(true)}
          onOpenProfileModal={() => setProfileModalOpen(true)}
          userProfile={userProfile}
          onSignOut={onSignOut}
        />

        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Bar */}
          <header className="sticky top-0 z-30 h-16 px-3 sm:px-6 bg-white/85 dark:bg-[#070B14]/85 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-2 sm:gap-6">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                aria-label="Buka daftar bucket"
                className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>

              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setActiveFolderId('root')}
                  className="font-mono font-semibold text-slate-900 dark:text-cyan-300 hover:text-cyan-600 dark:hover:text-cyan-200 truncate max-w-[130px] sm:max-w-xs transition-colors"
                >
                  {activeBucket ? activeBucket.name : 'Pilih Bucket'}
                </button>
                {folderBreadcrumbs.map((folder) => (
                  <div key={folder.id} className="flex items-center gap-1.5 min-w-0">
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <button
                      type="button"
                      onClick={() => setActiveFolderId(folder.id)}
                      className="text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white truncate max-w-[140px] transition-colors"
                    >
                      {folder.name}
                    </button>
                  </div>
                ))}
              </nav>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setSpaceModalOpen(true)}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/35 bg-cyan-50/70 dark:bg-cyan-500/10 hover:bg-cyan-100 dark:hover:bg-cyan-500/20 rounded-lg transition-colors whitespace-nowrap"
              >
                <Rocket className="w-3.5 h-3.5 text-amber-500" />
                <span>Jelajah 3D</span>
              </button>

              <button
                type="button"
                onClick={() => setInfraModalOpen(true)}
                className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <Server className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                <span>Firebase & Vercel</span>
              </button>

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Ganti mode tampilan"
                className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>

              <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(true)}
                  title={`${userProfile.displayName} (${userProfile.email})`}
                  className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                >
                  <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 flex items-center justify-center text-xs font-semibold text-slate-800 dark:text-cyan-300">
                    {userInitials}
                  </span>
                  <span className="hidden md:block text-left leading-tight">
                    <span className="block text-xs font-semibold text-slate-900 dark:text-white max-w-[115px] truncate">
                      {userProfile.displayName}
                    </span>
                    <span className="block text-[11px] font-mono text-cyan-700 dark:text-cyan-400">
                      Ruang Pribadi
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  title="Keluar akun"
                  className="p-2 rounded-lg text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={!activeBucket || uploadingCount > 0}
                className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Unggah File</span>
              </button>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto space-y-6">
            {/* Live 3D Outer Space & Bucket Telemetry Hero Banner */}
            {activeBucket ? (
              <section className="relative overflow-hidden rounded-2xl border border-slate-800/90 bg-[#040711] text-white p-5 sm:p-8">
                <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                  <SpaceScene3D variant="banner" interactive={false} />
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#040711]/95 via-[#060B18]/72 to-[#040711]/60"
                />

                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="flex items-start gap-4 sm:gap-5 min-w-0">
                    <div className="w-14 h-14 rounded-2xl bg-cyan-500/12 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
                      <ActiveBucketIcon className="w-7 h-7" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-300 mb-1.5">
                        <span className="text-cyan-300">{activeBucket.region}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-300">{activeBucket.storageClass}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-slate-200">
                          <Lock className="w-3 h-3 text-amber-400" />
                          Privat Akun
                        </span>
                      </div>
                      <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white truncate">
                        {activeBucket.name}
                      </h1>
                      <p className="text-sm text-slate-300/90 mt-1.5 max-w-2xl leading-relaxed">
                        {activeBucket.description}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 sm:gap-7 shrink-0 border-t lg:border-t-0 lg:border-l border-slate-800 pt-4 lg:pt-0 lg:pl-7">
                    <div>
                      <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Terpakai</p>
                      <p className="font-mono text-lg sm:text-xl font-semibold text-cyan-300 mt-1 tabular-nums">
                        {formatBytes(totalStats.activeBytes)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Dokumen</p>
                      <p className="font-mono text-lg sm:text-xl font-semibold text-white mt-1 tabular-nums">
                        {totalStats.activeFileCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Folder</p>
                      <p className="font-mono text-lg sm:text-xl font-semibold text-amber-300 mt-1 tabular-nums">
                        {totalStats.currentFolderCount}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Storage Composition Bar & Actions */}
                <div className="relative z-10 mt-6 pt-5 border-t border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex-1 space-y-2">
                    <div className="h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden flex">
                      {totalStats.activeBytes > 0 ? (
                        <>
                          <div
                            style={{ width: `${(totalStats.byExt.pdf / totalStats.activeBytes) * 100}%` }}
                            className="h-full bg-rose-400"
                          />
                          <div
                            style={{ width: `${(totalStats.byExt.docx / totalStats.activeBytes) * 100}%` }}
                            className="h-full bg-cyan-400"
                          />
                          <div
                            style={{ width: `${(totalStats.byExt.xlsx / totalStats.activeBytes) * 100}%` }}
                            className="h-full bg-emerald-400"
                          />
                          <div
                            style={{ width: `${(totalStats.byExt.jpg / totalStats.activeBytes) * 100}%` }}
                            className="h-full bg-amber-400"
                          />
                        </>
                      ) : (
                        <div className="h-full w-full bg-slate-800" />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-300 font-mono tabular-nums">
                      <span>PDF {formatBytes(totalStats.byExt.pdf)}</span>
                      <span>DOCX {formatBytes(totalStats.byExt.docx)}</span>
                      <span>XLSX {formatBytes(totalStats.byExt.xlsx)}</span>
                      <span>JPG {formatBytes(totalStats.byExt.jpg)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSpaceModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-cyan-200 bg-[#0B1221] hover:bg-slate-800 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Rocket className="w-3.5 h-3.5 text-amber-400" />
                      Mode 3D Orbit
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateFolderOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-white/10 hover:bg-white/15 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <FolderPlus className="w-3.5 h-3.5 text-amber-400" />
                      Buat Folder
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingCount > 0}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Unggah Dokumen
                    </button>
                  </div>
                </div>
              </section>
            ) : (
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101D] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
                    Workspace Penyimpanan
                  </h1>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Pilih atau buat bucket baru untuk mulai mengelola arsip pribadi Anda.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCreateBucketOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-950 bg-cyan-400 rounded-lg"
                >
                  <Plus className="w-4 h-4" />
                  Buat Bucket
                </button>
              </section>
            )}

            {/* Quick Institutional Sector Switcher Strip */}
            {buckets.length > 0 && (
              <section aria-label="Akses Cepat Bucket" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {buckets.slice(0, 5).map((b) => {
                  const Icon = getCategoryIcon(b.category);
                  const selected = b.id === activeBucketId;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => handleSelectBucket(b.id)}
                      className={`text-left rounded-xl p-3.5 border transition-colors ${
                        selected
                          ? 'bg-white dark:bg-[#0F172A] border-cyan-500 dark:border-cyan-400/70'
                          : 'bg-white dark:bg-[#0B101D] border-slate-200 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <Icon
                          className={`w-4 h-4 ${
                            selected
                              ? 'text-cyan-600 dark:text-cyan-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        />
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {fileCountByBucket[b.id] ?? 0} file
                        </span>
                      </div>
                      <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {b.name}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {formatBytes(bytesByBucket[b.id] ?? 0)}
                      </p>
                    </button>
                  );
                })}
              </section>
            )}

            {/* Search, Type Filters & View Switcher */}
            <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari file berdasarkan nama..."
                    className="w-full pl-10 pr-9 py-2.5 text-sm bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Hapus pencarian"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="inline-flex items-center p-1 bg-slate-200/70 dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-xl self-start">
                  <button
                    type="button"
                    onClick={() => setSearchScope('current')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      searchScope === 'current'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-cyan-300'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Bucket Ini
                  </button>
                  <button
                    type="button"
                    onClick={() => setSearchScope('all')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      searchScope === 'all'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-cyan-300'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Semua Bucket
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex flex-wrap items-center p-1 bg-slate-200/70 dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-xl">
                  {(['all', 'pdf', 'docx', 'xlsx', 'jpg'] as TypeFilter[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setTypeFilter(fmt)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        typeFilter === fmt
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-cyan-300'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {fmt === 'all' ? 'Semua' : fmt.toUpperCase()}
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center p-1 bg-slate-200/70 dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    aria-label="Tampilan tabel"
                    className={`p-1.5 rounded-lg transition-colors ${
                      viewMode === 'table'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-cyan-300'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <LayoutList className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="Tampilan grid"
                    className={`p-1.5 rounded-lg transition-colors ${
                      viewMode === 'grid'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-cyan-300'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </section>

            {/* Orbital Drag-and-Drop Vault Zone */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.xlsx,.jpg,.jpeg,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,image/jpeg"
              onChange={(e) => {
                if (e.target.files) {
                  void handleUploadFiles(e.target.files);
                  e.target.value = '';
                }
              }}
              className="hidden"
            />

            <div
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onDrop={onDrop}
              className={`rounded-2xl border border-dashed transition-colors px-4 sm:px-6 py-4 sm:py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
                isDraggingOver
                  ? 'border-cyan-400 bg-cyan-50/70 dark:bg-cyan-500/10'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B101D] hover:border-cyan-500/60'
              }`}
            >
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0 w-full sm:w-auto">
                <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-cyan-500/10 border border-slate-200 dark:border-cyan-500/30 flex items-center justify-center text-cyan-600 dark:text-cyan-300 shrink-0">
                  {uploadingCount > 0 ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Upload className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {uploadingCount > 0
                      ? `Mengunggah ${uploadCurrentName} (${uploadPercent}%)...`
                      : `Seret dan lepas dokumen ke ${activeBucket?.name || 'bucket'}${activeFolderPath ? `/${activeFolderPath}` : ''}`}
                  </p>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                    PDF · DOCX · XLSX · JPG · Maksimal 50 MB · Firebase Storage
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={!activeBucket || uploadingCount > 0}
                className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0 text-center"
              >
                Pilih File dari Perangkat
              </button>
            </div>

            {/* Folders Grid */}
            {!loadingBuckets && !loadingContents && activeBucket && visibleFolders.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Folder ({visibleFolders.length})
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {visibleFolders.map((folder) => (
                    <div
                      key={folder.id}
                      className="group bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800/90 hover:border-cyan-500/60 rounded-xl p-4 flex items-center justify-between gap-3 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => setActiveFolderId(folder.id)}
                        className="flex items-center gap-3.5 min-w-0 text-left flex-1"
                      >
                        <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                          <Folder className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate group-hover:text-cyan-600 dark:group-hover:text-cyan-300 transition-colors">
                            {folder.name}
                          </p>
                          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                            {folderItemCounts[folder.id] ?? 0} item
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'folder', folder })}
                        aria-label={`Hapus folder ${folder.name}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Files Explorer Section */}
            <section className="bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden">
              {loadingBuckets || loadingContents ? (
                <div className="p-6 space-y-3">
                  {[1, 2, 3, 4].map((row) => (
                    <div
                      key={row}
                      className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse"
                    />
                  ))}
                </div>
              ) : !activeBucket ? (
                <div className="py-16 px-6 text-center">
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-2">
                    Belum Ada Bucket Aktif
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
                    Buat bucket baru atau pulihkan 5 bucket default dari panel samping.
                  </p>
                  <button
                    type="button"
                    onClick={() => setCreateBucketOpen(true)}
                    className="px-4 py-2 text-sm font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg"
                  >
                    Buat Bucket Baru
                  </button>
                </div>
              ) : visibleFiles.length === 0 ? (
                <div className="py-16 px-6 text-center">
                  <div className="w-12 h-12 mx-auto mb-4 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400">
                    <FolderOpen className="w-6 h-6" />
                  </div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-1.5">
                    {searchQuery
                      ? 'Tidak ada file yang cocok dengan kata kunci'
                      : visibleFolders.length > 0
                        ? 'Belum ada file di level folder ini'
                        : 'Direktori ini masih kosong'}
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-6">
                    {searchQuery
                      ? 'Coba ubah kata kunci pencarian atau alihkan ke cakupan Semua Bucket.'
                      : 'Unggah dokumen PDF, DOCX, XLSX, atau JPG ke area unggah di atas untuk menyimpannya di Firebase Storage.'}
                  </p>
                  {!searchQuery && (
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => setCreateFolderOpen(true)}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        Buat Folder
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Unggah Dokumen Pertama
                      </button>
                    </div>
                  )}
                </div>
              ) : viewMode === 'table' ? (
                <>
                  {/* Mobile stacked cards */}
                  <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/80">
                    {visibleFiles.map((file) => (
                      <div key={file.id} className="p-4 space-y-3">
                        <button
                          type="button"
                          onClick={() => setPreviewFile(file)}
                          className="flex items-start gap-3 text-left w-full min-w-0"
                        >
                          <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                            <FileTypeBadgeIcon ext={file.extension} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-slate-900 dark:text-white break-words">
                              {file.name}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                              {file.bucketName}
                              {file.folderPath ? `/${file.folderPath}` : ''}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {file.extension.toUpperCase()} · {formatBytes(file.sizeBytes)} · {formatDateId(file.createdAtMs)}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPreviewFile(file)}
                              title="Pratinjau"
                              aria-label={`Pratinjau ${file.name}`}
                              className="p-2 text-slate-500 hover:text-cyan-600 dark:hover:text-cyan-300 rounded-lg bg-slate-100/70 dark:bg-slate-800/70 transition-colors"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDownloadFile(file)}
                              title="Unduh"
                              aria-label={`Unduh ${file.name}`}
                              className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg bg-slate-100/70 dark:bg-slate-800/70 transition-colors"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ kind: 'file', file })}
                              title="Hapus"
                              aria-label={`Hapus ${file.name}`}
                              className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg bg-slate-100/70 dark:bg-slate-800/70 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/40 text-xs font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <th className="py-3.5 px-5">Nama Dokumen</th>
                          <th className="py-3.5 px-4">Jalur Bucket</th>
                          <th className="py-3.5 px-4 text-right">Ukuran</th>
                          <th className="py-3.5 px-4">Diunggah</th>
                          <th className="py-3.5 px-5 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                        {visibleFiles.map((file) => (
                          <tr
                            key={file.id}
                            className="hover:bg-slate-50/90 dark:hover:bg-slate-800/35 transition-colors"
                          >
                            <td className="py-3.5 px-5">
                              <button
                                type="button"
                                onClick={() => setPreviewFile(file)}
                                className="flex items-center gap-3.5 text-left min-w-0 group"
                              >
                                <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-[#05070E] border border-slate-200 dark:border-slate-800 flex items-center justify-center shrink-0">
                                  <FileTypeBadgeIcon ext={file.extension} />
                                </div>
                                <div className="min-w-0">
                                  <span className="font-medium text-slate-900 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-300 truncate block max-w-xs sm:max-w-md transition-colors">
                                    {file.name}
                                  </span>
                                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                    {file.extension.toUpperCase()} · Firebase Storage
                                  </span>
                                </div>
                              </button>
                            </td>
                            <td className="py-3.5 px-4 text-xs font-mono text-slate-500 dark:text-slate-400 max-w-[230px] truncate">
                              {file.bucketName}
                              {file.folderPath ? `/${file.folderPath}` : ''}
                            </td>
                            <td className="py-3.5 px-4 text-right text-xs font-mono text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                              {formatBytes(file.sizeBytes)}
                            </td>
                            <td className="py-3.5 px-4 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                              {formatDateId(file.createdAtMs)}
                            </td>
                            <td className="py-3.5 px-5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setPreviewFile(file)}
                                  title="Pratinjau"
                                  aria-label={`Pratinjau ${file.name}`}
                                  className="p-2 text-slate-500 hover:text-cyan-600 dark:hover:text-cyan-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDownloadFile(file)}
                                  title="Unduh"
                                  aria-label={`Unduh ${file.name}`}
                                  className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                >
                                  <Download className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget({ kind: 'file', file })}
                                  title="Hapus"
                                  aria-label={`Hapus ${file.name}`}
                                  className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {visibleFiles.map((file) => (
                    <div
                      key={file.id}
                      className="border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#070B14] rounded-xl p-4 flex flex-col justify-between gap-4 hover:border-cyan-500/60 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewFile(file)}
                        className="text-left space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="w-10 h-10 rounded-lg bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 flex items-center justify-center">
                            <FileTypeBadgeIcon ext={file.extension} size="lg" />
                          </div>
                          <span className="font-mono text-[11px] text-cyan-600 dark:text-cyan-400">
                            {file.extension.toUpperCase()}
                          </span>
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2 break-all">
                            {file.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate mt-1">
                            {file.bucketName} · {formatBytes(file.sizeBytes)}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800/80 text-xs">
                        <span className="font-mono text-slate-400 tabular-nums">
                          {formatDateId(file.createdAtMs)}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewFile(file)}
                            className="p-1.5 text-slate-500 hover:text-cyan-600 dark:hover:text-cyan-300 rounded-md"
                            aria-label={`Pratinjau ${file.name}`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownloadFile(file)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-md"
                            aria-label={`Unduh ${file.name}`}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ kind: 'file', file })}
                            className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md"
                            aria-label={`Hapus ${file.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </main>
        </div>
      </div>

      {/* Modals */}
      <CreateBucketModal
        open={createBucketOpen}
        onClose={() => setCreateBucketOpen(false)}
        onSubmit={handleCreateBucket}
      />

      <CreateFolderModal
        open={createFolderOpen}
        bucketName={activeBucket?.name || ''}
        parentPath={activeFolderPath}
        onClose={() => setCreateFolderOpen(false)}
        onSubmit={handleCreateFolder}
      />

      <FilePreviewModal
        file={previewFile}
        onClose={() => setPreviewFile(null)}
        onDownload={handleDownloadFile}
      />

      <InfraGuideModal
        open={infraModalOpen}
        onClose={() => setInfraModalOpen(false)}
      />

      <SpaceObservatoryModal
        open={spaceModalOpen}
        onClose={() => setSpaceModalOpen(false)}
      />

      <ProfileModal
        open={profileModalOpen}
        userProfile={userProfile}
        onClose={() => setProfileModalOpen(false)}
        onUpdated={(updated) => {
          onProfileUpdated(updated);
          pushToast('success', 'Nama akun berhasil diperbarui.');
        }}
      />

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === 'bucket'
            ? `Hapus Bucket "${deleteTarget.bucket.name}"?`
            : deleteTarget?.kind === 'folder'
              ? `Hapus Folder "${deleteTarget.folder.name}"?`
              : deleteTarget?.kind === 'file'
                ? `Hapus File "${deleteTarget.file.name}"?`
                : ''
        }
        description={
          deleteTarget?.kind === 'bucket'
            ? 'Semua folder dan file di dalam bucket ini akan dihapus secara permanen dari Firebase Storage dan Firestore.'
            : deleteTarget?.kind === 'folder'
              ? 'Seluruh sub-folder dan file di dalam folder ini akan dihapus secara permanen.'
              : 'File akan dihapus secara permanen dari Firebase Storage dan metadata Firestore.'
        }
        confirmLabel="Ya, Hapus Permanen"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 z-50 flex flex-col gap-2 sm:max-w-sm pointer-events-none">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto px-4 py-3 rounded-xl border text-sm flex items-center justify-between gap-3 ${
                toast.tone === 'error'
                  ? 'bg-red-50 dark:bg-red-950/95 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
                  : 'bg-white dark:bg-[#0B101D] border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
              }`}
            >
              <span className="leading-snug">{toast.text}</span>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                className="text-slate-400 hover:text-slate-600 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
