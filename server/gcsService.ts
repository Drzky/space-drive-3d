import { Storage } from '@google-cloud/storage';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Readable } from 'node:stream';

export type StorageProviderMode = 'gcs' | 'local-fallback';

export interface StorageConfigSummary {
  projectId: string;
  defaultGcsBucket: string;
  gcsConfigured: boolean;
  gcsReady: boolean;
  dedicatedBucketsMode: boolean;
  lastError: string | null;
}

export interface UploadObjectParams {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  ownerId: string;
  bucketSlug: string;
  folderPath: string;
  region?: string;
  storageClass?: string;
}

export interface UploadObjectResult {
  gcsObjectKey: string;
  gcsBucket: string;
  storageProvider: StorageProviderMode;
  sizeBytes: number;
}

const LOCAL_VAULT_ROOT =
  process.env.VERCEL === '1'
    ? path.resolve(os.tmpdir(), 'storage-vault')
    : path.resolve(process.cwd(), 'storage-vault');

function loadFirebaseAppletConfig(): { projectId?: string; storageBucket?: string } {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
        projectId?: string;
        storageBucket?: string;
      };
    }
  } catch {
    // Ignore parse failures
  }
  return {};
}

function createStorageClient(): { client: Storage | null; projectId: string; defaultBucket: string } {
  const fbConfig = loadFirebaseAppletConfig();
  const projectId =
    process.env.GCP_PROJECT_ID ||
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    fbConfig.projectId ||
    '';
  const defaultBucket =
    process.env.GCS_BUCKET_NAME ||
    process.env.VITE_FIREBASE_STORAGE_BUCKET ||
    fbConfig.storageBucket ||
    '';

  try {
    const rawCreds = process.env.GCS_CREDENTIALS_JSON;
    if (rawCreds && rawCreds.trim()) {
      const credentials = JSON.parse(rawCreds) as Record<string, unknown>;
      return {
        client: new Storage({ projectId: projectId || undefined, credentials }),
        projectId,
        defaultBucket,
      };
    }

    return {
      client: new Storage({ projectId: projectId || undefined }),
      projectId,
      defaultBucket,
    };
  } catch {
    return {
      client: null,
      projectId,
      defaultBucket,
    };
  }
}

const { client: storageClient, projectId: resolvedProjectId, defaultBucket: resolvedDefaultBucket } =
  createStorageClient();

let cachedGcsReady: boolean | null = null;
let cachedGcsError: string | null = null;

function sanitizeSegment(input: string): string {
  return input
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '_')
    .replace(/^_+/, '')
    .slice(0, 120) || 'item';
}

function sanitizeFolderPath(folderPath: string): string {
  if (!folderPath || folderPath === 'root') return '';
  return folderPath
    .split('/')
    .map((part) => part.trim())
    .filter((part) => part && part !== '.' && part !== '..')
    .map((part) => part.replace(/[^a-zA-Z0-9 _\-().]/g, '_'))
    .join('/');
}

function resolveLocalVaultPath(objectKey: string): string {
  fs.mkdirSync(LOCAL_VAULT_ROOT, { recursive: true });
  const normalizedKey = objectKey.replace(/^\/+/, '');
  const resolved = path.resolve(LOCAL_VAULT_ROOT, normalizedKey);
  if (!resolved.startsWith(LOCAL_VAULT_ROOT + path.sep)) {
    throw new Error('Akses jalur penyimpanan ditolak.');
  }
  return resolved;
}

function resolvePhysicalBucketName(bucketSlug: string): string {
  const dedicated = process.env.GCS_DEDICATED_BUCKETS === 'true';
  if (dedicated && resolvedProjectId) {
    const cleanSlug = bucketSlug.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 40);
    return `${resolvedProjectId}-${cleanSlug}`.slice(0, 63);
  }
  return resolvedDefaultBucket || `${resolvedProjectId || 'institutional'}-cloud-bucket-storage`;
}

export async function probeGcsStatus(): Promise<StorageConfigSummary> {
  const dedicatedBucketsMode = process.env.GCS_DEDICATED_BUCKETS === 'true';
  if (!storageClient || !resolvedDefaultBucket) {
    return {
      projectId: resolvedProjectId,
      defaultGcsBucket: resolvedDefaultBucket,
      gcsConfigured: Boolean(resolvedDefaultBucket),
      gcsReady: false,
      dedicatedBucketsMode,
      lastError: !resolvedDefaultBucket
        ? 'GCS_BUCKET_NAME belum dikonfigurasi.'
        : 'Klien Google Cloud Storage tidak dapat diinisialisasi.',
    };
  }

  if (cachedGcsReady !== null) {
    return {
      projectId: resolvedProjectId,
      defaultGcsBucket: resolvedDefaultBucket,
      gcsConfigured: true,
      gcsReady: cachedGcsReady,
      dedicatedBucketsMode,
      lastError: cachedGcsError,
    };
  }

  try {
    const [exists] = await storageClient.bucket(resolvedDefaultBucket).exists();
    cachedGcsReady = exists;
    cachedGcsError = exists ? null : `Bucket GCS "${resolvedDefaultBucket}" tidak ditemukan atau belum dapat diakses.`;
  } catch (err) {
    cachedGcsReady = false;
    cachedGcsError = err instanceof Error ? err.message : 'Kredensial Google Cloud Storage belum aktif di lingkungan preview.';
  }

  return {
    projectId: resolvedProjectId,
    defaultGcsBucket: resolvedDefaultBucket,
    gcsConfigured: true,
    gcsReady: Boolean(cachedGcsReady),
    dedicatedBucketsMode,
    lastError: cachedGcsError,
  };
}

export async function uploadObject(params: UploadObjectParams): Promise<UploadObjectResult> {
  const safeFile = sanitizeSegment(path.basename(params.originalName));
  const safeBucket = sanitizeSegment(params.bucketSlug.toLowerCase());
  const safeFolder = sanitizeFolderPath(params.folderPath);
  const uniquePrefix = crypto.randomUUID().slice(0, 8);

  const keyParts = [params.ownerId, safeBucket];
  if (safeFolder) {
    keyParts.push(safeFolder);
  }
  keyParts.push(`${uniquePrefix}-${safeFile}`);
  const objectKey = keyParts.join('/');
  const physicalBucket = resolvePhysicalBucketName(safeBucket);

  if (storageClient && physicalBucket) {
    try {
      const bucketRef = storageClient.bucket(physicalBucket);
      if (process.env.GCS_DEDICATED_BUCKETS === 'true') {
        const [exists] = await bucketRef.exists();
        if (!exists) {
          await storageClient.createBucket(physicalBucket, {
            location: params.region || 'ASIA-SOUTHEAST2',
            storageClass: params.storageClass || 'STANDARD',
            iamConfiguration: {
              uniformBucketLevelAccess: { enabled: true },
            },
          });
        }
      }

      const fileRef = bucketRef.file(objectKey);
      await fileRef.save(params.buffer, {
        resumable: false,
        contentType: params.mimeType,
        metadata: {
          metadata: {
            originalName: params.originalName,
            ownerId: params.ownerId,
            logicalBucket: safeBucket,
            folderPath: safeFolder || 'root',
          },
        },
      });

      cachedGcsReady = true;
      cachedGcsError = null;

      return {
        gcsObjectKey: objectKey,
        gcsBucket: physicalBucket,
        storageProvider: 'gcs',
        sizeBytes: params.buffer.byteLength,
      };
    } catch (err) {
      cachedGcsReady = false;
      cachedGcsError = err instanceof Error ? err.message : 'GCS upload gagal.';
      if (process.env.ALLOW_LOCAL_FALLBACK === 'false') {
        throw err;
      }
    }
  }

  // Fallback persistent server storage when running in sandbox without GCP Service Account IAM
  const localPath = resolveLocalVaultPath(objectKey);
  fs.mkdirSync(path.dirname(localPath), { recursive: true });
  fs.writeFileSync(localPath, params.buffer);

  return {
    gcsObjectKey: objectKey,
    gcsBucket: physicalBucket,
    storageProvider: 'local-fallback',
    sizeBytes: params.buffer.byteLength,
  };
}

export async function openObjectReadStream(params: {
  gcsObjectKey: string;
  gcsBucket: string;
  storageProvider: StorageProviderMode;
}): Promise<{ stream: Readable; size?: number }> {
  if (params.storageProvider === 'gcs' && storageClient) {
    const fileRef = storageClient.bucket(params.gcsBucket).file(params.gcsObjectKey);
    const [exists] = await fileRef.exists();
    if (!exists) {
      throw new Error('Objek tidak ditemukan di Google Cloud Storage.');
    }
    const [meta] = await fileRef.getMetadata();
    const size = meta.size ? Number(meta.size) : undefined;
    return { stream: fileRef.createReadStream(), size };
  }

  const localPath = resolveLocalVaultPath(params.gcsObjectKey);
  if (!fs.existsSync(localPath)) {
    throw new Error('File tidak ditemukan di server storage.');
  }
  const stats = fs.statSync(localPath);
  return { stream: fs.createReadStream(localPath), size: stats.size };
}

export async function deleteObject(params: {
  gcsObjectKey: string;
  gcsBucket: string;
  storageProvider: StorageProviderMode;
}): Promise<void> {
  if (params.storageProvider === 'gcs' && storageClient) {
    const fileRef = storageClient.bucket(params.gcsBucket).file(params.gcsObjectKey);
    await fileRef.delete({ ignoreNotFound: true });
    return;
  }

  const localPath = resolveLocalVaultPath(params.gcsObjectKey);
  if (fs.existsSync(localPath)) {
    fs.unlinkSync(localPath);
  }
}

export async function deletePrefix(params: {
  prefix: string;
  gcsBucket: string;
  storageProvider: StorageProviderMode;
}): Promise<void> {
  if (params.storageProvider === 'gcs' && storageClient) {
    try {
      await storageClient.bucket(params.gcsBucket).deleteFiles({
        prefix: params.prefix,
        force: true,
      });
    } catch {
      // Ignore if bucket/prefix doesn't exist in GCS
    }
  }

  const localPrefixPath = resolveLocalVaultPath(params.prefix);
  if (fs.existsSync(localPrefixPath)) {
    fs.rmSync(localPrefixPath, { recursive: true, force: true });
  }
}
