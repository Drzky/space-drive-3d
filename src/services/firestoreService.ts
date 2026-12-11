import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  DEFAULT_INSTITUTION_BUCKETS,
  type AllowedExtension,
  type BucketCategory,
  type StorageBucket,
  type StorageClassType,
  type StorageFile,
  type StorageFolder,
  type UserProfile,
  type UserRole,
} from '../types/storage';
import {
  base64ChunksToBlob,
  deleteStorageObject,
  deleteStoragePrefix,
  fetchFirebaseStorageBlob,
  fileToBase64Chunks,
  FIRESTORE_VAULT_MAX_BYTES,
  sanitizeSegment,
  tryUploadToFirebaseStorage,
  validateUploadFile,
} from './storageApi';

function toMillis(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

export function isBootstrapAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
}

export function buildBucketDocId(slug: string): string {
  return slug.replace(/[^a-z0-9-]/g, '-').slice(0, 63);
}

function mapUserProfileDoc(id: string, data: Record<string, unknown>): UserProfile {
  const email = String(data.email || '');
  const rawRole = data.role === 'admin' || data.role === 'pengguna' ? data.role : 'pengguna';
  const effectiveRole: UserRole = isBootstrapAdminEmail(email) ? 'admin' : rawRole;
  return {
    uid: String(data.uid || id),
    email,
    displayName: String(data.displayName || email.split('@')[0] || 'Pengguna'),
    role: effectiveRole,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function mapBucketDoc(id: string, data: Record<string, unknown>): StorageBucket {
  return {
    id,
    name: String(data.name),
    description: String(data.description || ''),
    category: (data.category as BucketCategory) || 'kustom',
    storageClass: (data.storageClass as StorageClassType) || 'STANDARD',
    region: String(data.region || 'asia-southeast2'),
    isDefault: Boolean(data.isDefault),
    ownerId: String(data.ownerId || ''),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function sortBuckets(items: StorageBucket[]): StorageBucket[] {
  const defaultOrder = new Map(DEFAULT_INSTITUTION_BUCKETS.map((b, idx) => [b.name, idx]));
  return [...items].sort((a, b) => {
    const oa = defaultOrder.get(a.name);
    const ob = defaultOrder.get(b.name);
    if (oa !== undefined && ob !== undefined) return oa - ob;
    if (oa !== undefined) return -1;
    if (ob !== undefined) return 1;
    return a.name.localeCompare(b.name);
  });
}

function mapFolderDoc(id: string, data: Record<string, unknown>): StorageFolder {
  return {
    id,
    bucketId: String(data.bucketId),
    parentId: String(data.parentId),
    name: String(data.name),
    path: String(data.path),
    ownerId: String(data.ownerId || ''),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function mapFileDoc(id: string, data: Record<string, unknown>): StorageFile {
  const provider: 'firebase-storage' | 'firestore-vault' =
    data.storageProvider === 'firestore-vault' ? 'firestore-vault' : 'firebase-storage';
  return {
    id,
    bucketId: String(data.bucketId),
    bucketName: String(data.bucketName),
    folderId: String(data.folderId),
    folderPath: String(data.folderPath || ''),
    name: String(data.name),
    nameLower: String(data.nameLower),
    extension: data.extension as AllowedExtension,
    mimeType: String(data.mimeType),
    sizeBytes: Number(data.sizeBytes || 0),
    storagePath: String(data.storagePath || data.gcsObjectKey || ''),
    storageBucket: String(data.storageBucket || data.gcsBucket || ''),
    storageProvider: provider,
    ownerId: String(data.ownerId || ''),
    uploaderName: String(data.uploaderName || 'Admin'),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export async function ensureUserWorkspace(user: User): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  const cleanEmail = (user.email || `${user.uid}@firebase.local`).trim().slice(0, 160);
  const cleanName = (user.displayName || cleanEmail.split('@')[0] || 'Pengguna').trim().slice(0, 120);
  const bootstrapAdmin = isBootstrapAdminEmail(cleanEmail);

  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    const data = snap.exists() ? (snap.data() as Record<string, unknown>) : null;

    let resolvedRole: UserRole = 'pengguna';
    if (bootstrapAdmin) {
      resolvedRole = 'admin';
    } else if (data?.role === 'admin' || data?.role === 'pengguna') {
      resolvedRole = data.role;
    } else {
      const markerSnap = await getDoc(doc(db, 'admins', user.uid));
      if (markerSnap.exists()) {
        resolvedRole = 'admin';
      }
    }

    const hasLegacyFields = Boolean(
      data &&
        ('seededDefaultBuckets' in data ||
          'status' in data ||
          'department' in data ||
          'identityNumber' in data)
    );
    const needsRoleFix = !data || data.role !== resolvedRole || !data.email;

    if (!snap.exists() || hasLegacyFields || needsRoleFix) {
      await setDoc(userRef, {
        uid: user.uid,
        email: String(data?.email || cleanEmail),
        displayName: String(data?.displayName || cleanName),
        role: resolvedRole,
        createdAt: data?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (bootstrapAdmin) {
      const markerRef = doc(db, 'admins', user.uid);
      const markerSnap = await getDoc(markerRef);
      if (!markerSnap.exists()) {
        await setDoc(markerRef, {
          uid: user.uid,
          email: cleanEmail,
          assignedBy: user.uid,
          createdAt: serverTimestamp(),
        });
      }
    }

    if (resolvedRole === 'admin') {
      const existingBucketsSnap = await getDocs(query(collection(db, 'buckets'), limit(1)));
      if (existingBucketsSnap.empty) {
        const batch = writeBatch(db);
        for (const tmpl of DEFAULT_INSTITUTION_BUCKETS) {
          const bucketId = buildBucketDocId(tmpl.name);
          batch.set(doc(db, 'buckets', bucketId), {
            name: tmpl.name,
            description: tmpl.description,
            category: tmpl.category,
            storageClass: tmpl.storageClass,
            region: 'asia-southeast2',
            isDefault: true,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    }

    return {
      uid: user.uid,
      email: String(data?.email || cleanEmail),
      displayName: String(data?.displayName || cleanName),
      role: resolvedRole,
      createdAtMs: data ? toMillis(data.createdAt) : Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function subscribeUserProfile(
  uid: string,
  onChange: (profile: UserProfile | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      onChange(mapUserProfileDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    (err) => {
      console.error('subscribeUserProfile error:', err);
      onError?.(err);
    }
  );
}

export function subscribeAllUsers(
  onChange: (users: UserProfile[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'users'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapUserProfileDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => {
          if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
          return a.displayName.localeCompare(b.displayName);
        });
      onChange(list);
    },
    (err) => {
      console.error('subscribeAllUsers error:', err);
      onError?.(err);
    }
  );
}

export async function adminSetUserRole(params: {
  adminUid: string;
  targetUser: UserProfile;
  role: UserRole;
}): Promise<void> {
  if (params.targetUser.uid === params.adminUid) {
    throw new Error('Anda tidak dapat mengubah peran akun Anda sendiri.');
  }
  if (isBootstrapAdminEmail(params.targetUser.email) && params.role !== 'admin') {
    throw new Error('Akun Administrator Utama tidak dapat diturunkan ke Pengguna.');
  }

  const userPath = `users/${params.targetUser.uid}`;
  try {
    const userRef = doc(db, 'users', params.targetUser.uid);
    const snap = await getDoc(userRef);
    const data = snap.exists() ? (snap.data() as Record<string, unknown>) : {};

    await setDoc(userRef, {
      uid: params.targetUser.uid,
      email: String(data.email || params.targetUser.email),
      displayName: String(data.displayName || params.targetUser.displayName),
      role: params.role,
      createdAt: data.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const markerRef = doc(db, 'admins', params.targetUser.uid);
    if (params.role === 'admin') {
      const markerSnap = await getDoc(markerRef);
      if (!markerSnap.exists()) {
        await setDoc(markerRef, {
          uid: params.targetUser.uid,
          email: String(data.email || params.targetUser.email),
          assignedBy: params.adminUid,
          createdAt: serverTimestamp(),
        });
      }
    } else {
      const markerSnap = await getDoc(markerRef);
      if (markerSnap.exists()) {
        await deleteDoc(markerRef);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function updateOwnDisplayName(params: {
  uid: string;
  displayName: string;
}): Promise<void> {
  const userPath = `users/${params.uid}`;
  try {
    await updateDoc(doc(db, 'users', params.uid), {
      displayName: params.displayName.trim().slice(0, 120) || 'Pengguna',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export function subscribeAllBuckets(
  onChange: (buckets: StorageBucket[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'buckets'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => mapBucketDoc(d.id, d.data() as Record<string, unknown>));
      onChange(sortBuckets(items));
    },
    (err) => {
      console.error('subscribeAllBuckets error:', err);
      onError?.(err);
    }
  );
}

export function subscribeBucketContents(
  bucketId: string,
  onFolders: (folders: StorageFolder[]) => void,
  onFiles: (files: StorageFile[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const foldersQ = query(collection(db, 'buckets', bucketId, 'folders'), limit(500));
  const filesQ = query(collection(db, 'buckets', bucketId, 'files'), limit(500));

  const unsubFolders = onSnapshot(
    foldersQ,
    (snap) => {
      const folders = snap.docs
        .map((d) => mapFolderDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => a.name.localeCompare(b.name));
      onFolders(folders);
    },
    (err) => {
      console.error(`subscribeBucketContents(folders:${bucketId}) error:`, err);
      onError?.(err);
    }
  );

  const unsubFiles = onSnapshot(
    filesQ,
    (snap) => {
      const files = snap.docs
        .map((d) => mapFileDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onFiles(files);
    },
    (err) => {
      console.error(`subscribeBucketContents(files:${bucketId}) error:`, err);
      onError?.(err);
    }
  );

  return () => {
    unsubFolders();
    unsubFiles();
  };
}

export async function restoreMissingDefaultBuckets(
  uid: string,
  existingBuckets: StorageBucket[]
): Promise<number> {
  const existingNames = new Set(existingBuckets.map((b) => b.name));
  const missing = DEFAULT_INSTITUTION_BUCKETS.filter((t) => !existingNames.has(t.name));
  if (missing.length === 0) return 0;

  try {
    const batch = writeBatch(db);
    for (const tmpl of missing) {
      const bucketId = buildBucketDocId(tmpl.name);
      batch.set(doc(db, 'buckets', bucketId), {
        name: tmpl.name,
        description: tmpl.description,
        category: tmpl.category,
        storageClass: tmpl.storageClass,
        region: 'asia-southeast2',
        isDefault: true,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return missing.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'buckets');
  }
}

export async function listAllBuckets(): Promise<StorageBucket[]> {
  try {
    const q = query(collection(db, 'buckets'), limit(100));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => mapBucketDoc(d.id, d.data() as Record<string, unknown>));
    return sortBuckets(items);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'buckets');
  }
}

export async function createBucket(params: {
  uid: string;
  name: string;
  description: string;
  category: BucketCategory;
  storageClass: StorageClassType;
  region: string;
}): Promise<StorageBucket> {
  const bucketId = buildBucketDocId(params.name);
  const path = `buckets/${bucketId}`;
  try {
    const ref = doc(db, 'buckets', bucketId);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      throw new Error(`Bucket "${params.name}" sudah tersedia.`);
    }

    await setDoc(ref, {
      name: params.name,
      description: params.description.slice(0, 300),
      category: params.category,
      storageClass: params.storageClass,
      region: params.region.slice(0, 40),
      isDefault: false,
      ownerId: params.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: bucketId,
      name: params.name,
      description: params.description.slice(0, 300),
      category: params.category,
      storageClass: params.storageClass,
      region: params.region.slice(0, 40),
      isDefault: false,
      ownerId: params.uid,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('sudah tersedia')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listBucketFolders(bucketId: string): Promise<StorageFolder[]> {
  const path = `buckets/${bucketId}/folders`;
  try {
    const q = query(collection(db, 'buckets', bucketId, 'folders'), limit(500));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapFolderDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listBucketFiles(bucketId: string): Promise<StorageFile[]> {
  const path = `buckets/${bucketId}/files`;
  try {
    const q = query(collection(db, 'buckets', bucketId, 'files'), limit(500));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapFileDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createFolder(params: {
  uid: string;
  bucketId: string;
  parentId: string;
  parentPath: string;
  name: string;
}): Promise<StorageFolder> {
  const folderId = crypto.randomUUID().replace(/-/g, '').slice(0, 20);
  const fullPath = params.parentPath ? `${params.parentPath}/${params.name}` : params.name;
  const docPath = `buckets/${params.bucketId}/folders/${folderId}`;

  try {
    await setDoc(doc(db, 'buckets', params.bucketId, 'folders', folderId), {
      bucketId: params.bucketId,
      parentId: params.parentId,
      name: params.name.slice(0, 100),
      path: fullPath.slice(0, 500),
      ownerId: params.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: folderId,
      bucketId: params.bucketId,
      parentId: params.parentId,
      name: params.name.slice(0, 100),
      path: fullPath.slice(0, 500),
      ownerId: params.uid,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function renameFile(params: {
  bucketId: string;
  fileId: string;
  newName: string;
}): Promise<void> {
  const trimmed = params.newName.trim().slice(0, 200);
  if (!trimmed) throw new Error('Nama file tidak boleh kosong.');
  const docPath = `buckets/${params.bucketId}/files/${params.fileId}`;
  try {
    await updateDoc(doc(db, 'buckets', params.bucketId, 'files', params.fileId), {
      name: trimmed,
      nameLower: trimmed.toLowerCase(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function uploadAndSaveFile(params: {
  uid: string;
  uploaderName: string;
  bucketId: string;
  bucketName: string;
  folderId: string;
  folderPath: string;
  file: File;
  onProgress?: (percent: number) => void;
}): Promise<StorageFile> {
  const validated = await validateUploadFile(params.file);
  const fileId = crypto.randomUUID().replace(/-/g, '').slice(0, 20);
  const docPath = `buckets/${params.bucketId}/files/${fileId}`;

  let storagePath = '';
  let storageBucket = '';
  let storageProvider: 'firebase-storage' | 'firestore-vault' = 'firebase-storage';

  try {
    const uploaded = await tryUploadToFirebaseStorage({
      file: params.file,
      validated,
      bucketName: params.bucketName,
      folderPath: params.folderPath || 'root',
      onProgress: params.onProgress,
    });
    storagePath = uploaded.storagePath;
    storageBucket = uploaded.storageBucket;
    storageProvider = 'firebase-storage';
  } catch (storageErr) {
    if (validated.sizeBytes > FIRESTORE_VAULT_MAX_BYTES) {
      throw new Error(
        `Firebase Storage belum diaktifkan di Console (maksimal Firestore Vault 8 MB). Aktifkan Storage di Firebase Console untuk file hingga 50 MB. (${storageErr instanceof Error ? storageErr.message : 'Storage unavailable'})`
      );
    }

    const safeName = sanitizeSegment(validated.name) || `dokumen.${validated.extension}`;
    storagePath = `firestore-vault/${params.uid}/${params.bucketName}/${fileId}-${safeName}`;
    storageBucket = 'firestore-vault';
    storageProvider = 'firestore-vault';

    const chunks = await fileToBase64Chunks(params.file);
    try {
      await setDoc(doc(db, 'buckets', params.bucketId, 'files', fileId), {
        bucketId: params.bucketId,
        bucketName: params.bucketName,
        folderId: params.folderId,
        folderPath: params.folderPath.slice(0, 500),
        name: validated.name,
        nameLower: validated.name.toLowerCase().slice(0, 200),
        extension: validated.extension,
        mimeType: validated.mimeType,
        sizeBytes: validated.sizeBytes,
        storagePath: storagePath.slice(0, 600),
        storageBucket,
        storageProvider,
        ownerId: params.uid,
        uploaderName: params.uploaderName.slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (let i = 0; i < chunks.length; i++) {
        await setDoc(doc(db, 'buckets', params.bucketId, 'files', fileId, 'chunks', `c${i}`), {
          bucketId: params.bucketId,
          fileId,
          chunkIndex: i,
          chunkData: chunks[i],
          ownerId: params.uid,
          createdAt: serverTimestamp(),
        });
        if (params.onProgress) {
          params.onProgress(Math.round(((i + 1) / chunks.length) * 100));
        }
      }

      return {
        id: fileId,
        bucketId: params.bucketId,
        bucketName: params.bucketName,
        folderId: params.folderId,
        folderPath: params.folderPath.slice(0, 500),
        name: validated.name,
        nameLower: validated.name.toLowerCase().slice(0, 200),
        extension: validated.extension,
        mimeType: validated.mimeType,
        sizeBytes: validated.sizeBytes,
        storagePath: storagePath.slice(0, 600),
        storageBucket,
        storageProvider,
        ownerId: params.uid,
        uploaderName: params.uploaderName.slice(0, 120),
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }

  try {
    await setDoc(doc(db, 'buckets', params.bucketId, 'files', fileId), {
      bucketId: params.bucketId,
      bucketName: params.bucketName,
      folderId: params.folderId,
      folderPath: params.folderPath.slice(0, 500),
      name: validated.name,
      nameLower: validated.name.toLowerCase().slice(0, 200),
      extension: validated.extension,
      mimeType: validated.mimeType,
      sizeBytes: validated.sizeBytes,
      storagePath: storagePath.slice(0, 600),
      storageBucket: storageBucket.slice(0, 128),
      storageProvider,
      ownerId: params.uid,
      uploaderName: params.uploaderName.slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: fileId,
      bucketId: params.bucketId,
      bucketName: params.bucketName,
      folderId: params.folderId,
      folderPath: params.folderPath.slice(0, 500),
      name: validated.name,
      nameLower: validated.name.toLowerCase().slice(0, 200),
      extension: validated.extension,
      mimeType: validated.mimeType,
      sizeBytes: validated.sizeBytes,
      storagePath: storagePath.slice(0, 600),
      storageBucket: storageBucket.slice(0, 128),
      storageProvider,
      ownerId: params.uid,
      uploaderName: params.uploaderName.slice(0, 120),
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function fetchFileContentBlob(file: StorageFile): Promise<Blob> {
  if (file.storageProvider === 'firestore-vault' || file.storagePath.startsWith('firestore-vault/')) {
    const chunksPath = `buckets/${file.bucketId}/files/${file.id}/chunks`;
    try {
      const q = query(
        collection(db, 'buckets', file.bucketId, 'files', file.id, 'chunks'),
        limit(50)
      );
      const snap = await getDocs(q);
      const ordered = snap.docs
        .map((d) => ({
          idx: Number(d.data().chunkIndex || 0),
          data: String(d.data().chunkData || ''),
        }))
        .sort((a, b) => a.idx - b.idx);

      if (ordered.length === 0) {
        throw new Error('Konten dokumen tidak ditemukan di Firestore Vault.');
      }
      return base64ChunksToBlob(
        ordered.map((c) => c.data),
        file.mimeType
      );
    } catch (error) {
      if (error instanceof Error && error.message.includes('Konten dokumen')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.LIST, chunksPath);
    }
  }

  return await fetchFirebaseStorageBlob(file.storagePath);
}

async function deleteFileChunks(bucketId: string, fileId: string): Promise<void> {
  const q = query(collection(db, 'buckets', bucketId, 'files', fileId, 'chunks'), limit(50));
  const snap = await getDocs(q);
  if (snap.empty) return;
  const batch = writeBatch(db);
  for (const d of snap.docs) {
    batch.delete(d.ref);
  }
  await batch.commit();
}

export async function deleteSingleFile(file: StorageFile): Promise<void> {
  if (file.storageProvider === 'firestore-vault' || file.storagePath.startsWith('firestore-vault/')) {
    await deleteFileChunks(file.bucketId, file.id);
  } else {
    await deleteStorageObject(file.storagePath);
  }

  const docPath = `buckets/${file.bucketId}/files/${file.id}`;
  try {
    await deleteDoc(doc(db, 'buckets', file.bucketId, 'files', file.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function deleteFolderCascade(params: {
  uid: string;
  bucket: StorageBucket;
  folder: StorageFolder;
  allFolders: StorageFolder[];
  allFiles: StorageFile[];
}): Promise<void> {
  const targetFolderIds = new Set<string>([params.folder.id]);
  let added = true;
  while (added) {
    added = false;
    for (const f of params.allFolders) {
      if (!targetFolderIds.has(f.id) && targetFolderIds.has(f.parentId)) {
        targetFolderIds.add(f.id);
        added = true;
      }
    }
  }

  const filesToDelete = params.allFiles.filter((file) => targetFolderIds.has(file.folderId));
  for (const file of filesToDelete) {
    if (file.storageProvider === 'firestore-vault' || file.storagePath.startsWith('firestore-vault/')) {
      await deleteFileChunks(params.bucket.id, file.id);
    } else {
      await deleteStorageObject(file.storagePath);
    }
  }

  await deleteStoragePrefix(`vault/${params.uid}/${params.bucket.name}/${params.folder.path}`);

  try {
    const batch = writeBatch(db);
    for (const file of filesToDelete) {
      batch.delete(doc(db, 'buckets', params.bucket.id, 'files', file.id));
    }
    for (const fid of targetFolderIds) {
      batch.delete(doc(db, 'buckets', params.bucket.id, 'folders', fid));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `buckets/${params.bucket.id}/folders/${params.folder.id}`);
  }
}

export async function deleteBucketCascade(uid: string, bucket: StorageBucket): Promise<void> {
  const folders = await listBucketFolders(bucket.id);
  const files = await listBucketFiles(bucket.id);

  for (const file of files) {
    if (file.storageProvider === 'firestore-vault' || file.storagePath.startsWith('firestore-vault/')) {
      await deleteFileChunks(bucket.id, file.id);
    } else {
      await deleteStorageObject(file.storagePath);
    }
  }

  await deleteStoragePrefix(`vault/${uid}/${bucket.name}`);

  try {
    const allRefs = [
      ...files.map((f) => doc(db, 'buckets', bucket.id, 'files', f.id)),
      ...folders.map((fld) => doc(db, 'buckets', bucket.id, 'folders', fld.id)),
    ];

    for (let i = 0; i < allRefs.length; i += 400) {
      const chunk = allRefs.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const ref of chunk) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    await deleteDoc(doc(db, 'buckets', bucket.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `buckets/${bucket.id}`);
  }
}
