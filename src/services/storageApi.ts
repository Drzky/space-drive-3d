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

export interface UploadedStorageResult {
  name: string;
  extension: AllowedExtension;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
  storageBucket: string;
  storageProvider: 'firebase-storage';
}

const CANONICAL_MIME: Record<AllowedExtension, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  jpg: 'image/jpeg',
};

function sanitizeSegment(segment: string): string {
  return segment
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .slice(0, 120);
}

async function validateMagicBytes(file: File, ext: AllowedExtension): Promise<void> {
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
}

function mapStorageError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: string }).code) : '';
  switch (code) {
    case 'storage/unauthorized':
      return 'Akses Firebase Storage ditolak. Pastikan fitur Firebase Storage sudah diaktifkan dan Rules mengizinkan jalur /vault/{userId}/.';
    case 'storage/bucket-not-found':
      return 'Bucket Firebase Storage belum aktif. Buka Firebase Console → Storage → Get Started.';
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

export async function uploadFileToFirebaseStorage(params: {
  file: File;
  bucketName: string;
  folderPath: string;
  onProgress?: (percent: number) => void;
}): Promise<UploadedStorageResult> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Silakan masuk terlebih dahulu untuk mengunggah dokumen.');
  }

  const ext = detectAllowedExtension(params.file.name);
  if (!ext) {
    throw new Error('Format file harus PDF, DOCX, XLSX, atau JPG.');
  }
  if (params.file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Ukuran file melebihi batas maksimal 50 MB.');
  }

  await validateMagicBytes(params.file, ext);

  const safeFolder = params.folderPath
    .split('/')
    .filter(Boolean)
    .map(sanitizeSegment)
    .join('/') || 'root';

  const safeName = sanitizeSegment(params.file.name) || `dokumen.${ext}`;
  const storagePath = `vault/${user.uid}/${params.bucketName}/${safeFolder}/${Date.now()}-${safeName}`;
  const mimeType = CANONICAL_MIME[ext];

  const storageRef = ref(storage, storagePath);

  try {
    await new Promise<void>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, params.file, {
        contentType: mimeType,
        customMetadata: {
          ownerId: user.uid,
          bucketName: params.bucketName,
        },
      });

      task.on(
        'state_changed',
        (snap) => {
          if (params.onProgress && snap.totalBytes > 0) {
            params.onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
          }
        },
        (error) => reject(error),
        () => resolve()
      );
    });
  } catch (err) {
    throw new Error(mapStorageError(err));
  }

  return {
    name: params.file.name.slice(0, 200),
    extension: ext,
    mimeType,
    sizeBytes: params.file.size,
    storagePath,
    storageBucket: firebaseConfig.storageBucket || storage.app.options.storageBucket || 'firebase-storage',
    storageProvider: 'firebase-storage',
  };
}

export async function fetchStorageFileBlob(storagePath: string): Promise<Blob> {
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
  if (!storagePath) return;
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
  if (!prefixPath) return;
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
