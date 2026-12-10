import {
  deleteObject,
  getBlob,
  getDownloadURL,
  listAll,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { auth, firebaseConfig, storage } from '../lib/firebase';
import { detectAllowedExtension, MAX_UPLOAD_BYTES } from '../lib/formatters';
import type { AllowedExtension } from '../types/storage';

export interface ValidatedUploadFile {
  name: string;
  extension: AllowedExtension;
  mimeType: string;
  sizeBytes: number;
}

export interface UploadedStorageResult extends ValidatedUploadFile {
  storagePath: string;
  storageBucket: string;
  storageProvider: 'firebase-storage' | 'firestore-vault';
}

export const FIRESTORE_VAULT_MAX_BYTES = 8 * 1024 * 1024; // 8 MB max via Firestore chunks (16 x 512KB binary)
const CHUNK_BINARY_BYTES = 480 * 1024; // ~640 KB base64 per doc (well below 1 MiB Firestore limit)

const CANONICAL_MIME: Record<AllowedExtension, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  jpg: 'image/jpeg',
};

export function sanitizeSegment(segment: string): string {
  return segment
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .slice(0, 120);
}

export async function validateUploadFile(file: File): Promise<ValidatedUploadFile> {
  const ext = detectAllowedExtension(file.name);
  if (!ext) {
    throw new Error('Format file harus PDF, DOCX, XLSX, atau JPG.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Ukuran file melebihi batas maksimal 50 MB.');
  }

  const headerSlice = await file.slice(0, 8).arrayBuffer();
  const bytes = new Uint8Array(headerSlice);
  if (bytes.length < 3) {
    throw new Error(`File "${file.name}" kosong atau rusak.`);
  }

  if (ext === 'pdf') {
    const isPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
    if (!isPdf) {
      throw new Error(`File "${file.name}" bukan dokumen PDF yang valid.`);
    }
  } else if (ext === 'docx' || ext === 'xlsx') {
    const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05);
    if (!isZip) {
      throw new Error(`File "${file.name}" bukan arsip .${ext.toUpperCase()} yang valid.`);
    }
  } else if (ext === 'jpg') {
    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (!isJpeg) {
      throw new Error(`File "${file.name}" bukan gambar JPG/JPEG yang valid.`);
    }
  }

  return {
    name: file.name.slice(0, 200),
    extension: ext,
    mimeType: CANONICAL_MIME[ext],
    sizeBytes: file.size,
  };
}

function mapStorageError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: string }).code) : '';
  switch (code) {
    case 'storage/unauthorized':
      return 'Akses Firebase Storage ditolak. Aktifkan Firebase Storage dan pasang storage.rules.';
    case 'storage/bucket-not-found':
      return 'Bucket Firebase Storage belum aktif di Firebase Console.';
    case 'storage/quota-exceeded':
      return 'Kuota Firebase Storage penuh.';
    case 'storage/unauthenticated':
      return 'Sesi akun berakhir. Silakan masuk kembali.';
    case 'storage/canceled':
      return 'Proses unggahan dibatalkan.';
    default:
      return err instanceof Error ? err.message : 'Gagal mengakses Firebase Storage.';
  }
}

export async function fileToBase64Chunks(file: File): Promise<string[]> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const chunks: string[] = [];

  for (let offset = 0; offset < bytes.length; offset += CHUNK_BINARY_BYTES) {
    const slice = bytes.subarray(offset, offset + CHUNK_BINARY_BYTES);
    let binary = '';
    const subStep = 0x8000;
    for (let i = 0; i < slice.length; i += subStep) {
      binary += String.fromCharCode(...slice.subarray(i, i + subStep));
    }
    chunks.push(btoa(binary));
  }

  return chunks;
}

export function base64ChunksToBlob(base64Chunks: string[], mimeType: string): Blob {
  const byteArrays = base64Chunks.map((b64) => {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  });
  return new Blob(byteArrays, { type: mimeType });
}

export async function tryUploadToFirebaseStorage(params: {
  file: File;
  validated: ValidatedUploadFile;
  bucketName: string;
  folderPath: string;
  onProgress?: (percent: number) => void;
}): Promise<UploadedStorageResult> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Silakan masuk terlebih dahulu untuk mengunggah dokumen.');
  }

  const safeFolder =
    params.folderPath
      .split('/')
      .filter(Boolean)
      .map(sanitizeSegment)
      .join('/') || 'root';

  const safeName = sanitizeSegment(params.file.name) || `dokumen.${params.validated.extension}`;
  const storagePath = `vault/${user.uid}/${params.bucketName}/${safeFolder}/${Date.now()}-${safeName}`;
  const storageRef = ref(storage, storagePath);

  await new Promise<void>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, params.file, {
      contentType: params.validated.mimeType,
      customMetadata: {
        ownerId: user.uid,
        bucketName: params.bucketName,
      },
    });

    const timeout = window.setTimeout(() => {
      task.cancel();
      reject(new Error('storage/timeout'));
    }, 6500);

    task.on(
      'state_changed',
      (snap) => {
        if (params.onProgress && snap.totalBytes > 0) {
          params.onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (error) => {
        window.clearTimeout(timeout);
        reject(error);
      },
      () => {
        window.clearTimeout(timeout);
        resolve();
      }
    );
  });

  return {
    ...params.validated,
    storagePath,
    storageBucket: firebaseConfig.storageBucket || storage.app.options.storageBucket || 'firebase-storage',
    storageProvider: 'firebase-storage',
  };
}

export async function fetchFirebaseStorageBlob(storagePath: string): Promise<Blob> {
  const storageRef = ref(storage, storagePath);
  try {
    return await getBlob(storageRef);
  } catch (err) {
    try {
      const url = await getDownloadURL(storageRef);
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error('Gagal mengunduh file dari Firebase Storage.');
      }
      return await res.blob();
    } catch {
      throw new Error(mapStorageError(err));
    }
  }
}

export async function getStorageFileUrl(storagePath: string): Promise<string> {
  try {
    return await getDownloadURL(ref(storage, storagePath));
  } catch (err) {
    throw new Error(mapStorageError(err));
  }
}

export async function deleteStorageObject(storagePath: string): Promise<void> {
  if (!storagePath || storagePath.startsWith('firestore-vault/')) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: string }).code) : '';
    if (code === 'storage/object-not-found') {
      return;
    }
    throw new Error(mapStorageError(err));
  }
}

export async function deleteStoragePrefix(prefixPath: string): Promise<void> {
  if (!prefixPath || prefixPath.startsWith('firestore-vault/')) return;
  try {
    const folderRef = ref(storage, prefixPath);
    const listed = await listAll(folderRef);
    await Promise.all([
      ...listed.items.map((item) => deleteObject(item)),
      ...listed.prefixes.map((sub) => deleteStoragePrefix(sub.fullPath)),
    ]);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: string }).code) : '';
    if (code === 'storage/object-not-found') {
      return;
    }
  }
}
