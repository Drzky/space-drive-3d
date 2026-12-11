export type BucketCategory = 'akademik' | 'dosen' | 'materi' | 'administrasi' | 'arsip' | 'kustom';
export type StorageClassType = 'STANDARD' | 'NEARLINE' | 'COLDLINE';
export type AllowedExtension = 'pdf' | 'docx' | 'xlsx' | 'jpg';

export type UserRole = 'admin' | 'pengguna';
export const BOOTSTRAP_ADMIN_EMAIL = 'drosadi768@gmail.com';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StorageBucket {
  id: string;
  name: string;
  description: string;
  category: BucketCategory;
  storageClass: StorageClassType;
  region: string;
  isDefault: boolean;
  ownerId: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StorageFolder {
  id: string;
  bucketId: string;
  parentId: string;
  name: string;
  path: string;
  ownerId: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StorageFile {
  id: string;
  bucketId: string;
  bucketName: string;
  folderId: string;
  folderPath: string;
  name: string;
  nameLower: string;
  extension: AllowedExtension;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
  storageBucket: string;
  storageProvider: 'firebase-storage' | 'firestore-vault';
  ownerId: string;
  uploaderName: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DefaultBucketTemplate {
  name: string;
  description: string;
  category: BucketCategory;
  storageClass: StorageClassType;
}

export const DEFAULT_INSTITUTION_BUCKETS: DefaultBucketTemplate[] = [
  {
    name: 'bucket-akademik',
    description: 'Dokumen akademik, kurikulum, jadwal kuliah, dan akreditasi program studi.',
    category: 'akademik',
    storageClass: 'STANDARD',
  },
  {
    name: 'bucket-dosen',
    description: 'Berkas pengajaran, data penelitian, dan dokumen kepegawaian dosen.',
    category: 'dosen',
    storageClass: 'STANDARD',
  },
  {
    name: 'bucket-materi',
    description: 'Modul pembelajaran, bahan ajar, dan panduan praktikum mahasiswa.',
    category: 'materi',
    storageClass: 'STANDARD',
  },
  {
    name: 'bucket-administrasi',
    description: 'Surat menyurat, SOP layanan kampus, dan laporan administrasi umum.',
    category: 'administrasi',
    storageClass: 'STANDARD',
  },
  {
    name: 'bucket-arsip',
    description: 'Arsip jangka panjang dokumen kelulusan dan rekaman resmi institusi.',
    category: 'arsip',
    storageClass: 'NEARLINE',
  },
];
