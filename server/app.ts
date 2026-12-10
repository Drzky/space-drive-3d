import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'node:path';
import { requireFirebaseAuth, type AuthenticatedRequest } from './authMiddleware.ts';
import {
  deleteObject,
  deletePrefix,
  openObjectReadStream,
  probeGcsStatus,
  uploadObject,
  type StorageProviderMode,
} from './gcsService.ts';

const ALLOWED_EXTENSIONS = new Set(['pdf', 'docx', 'xlsx', 'jpg']);
const ALLOWED_MIME_MAP: Record<string, string[]> = {
  pdf: ['application/pdf'],
  docx: [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/octet-stream',
  ],
  xlsx: [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/octet-stream',
  ],
  jpg: ['image/jpeg', 'image/pjpeg'],
};

const CANONICAL_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  jpg: 'image/jpeg',
};

function detectExtension(filename: string): string {
  const rawExt = path.extname(filename).toLowerCase().replace(/^\./, '');
  if (rawExt === 'jpeg') return 'jpg';
  return rawExt;
}

function verifyFileMagicBytes(ext: string, buffer: Buffer): boolean {
  if (buffer.length < 4) return false;
  if (ext === 'pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (ext === 'docx' || ext === 'xlsx') {
    return buffer[0] === 0x50 && buffer[1] === 0x4b;
  }
  if (ext === 'jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  return false;
}

function assertObjectOwnership(
  objectKey: string,
  user: NonNullable<AuthenticatedRequest['user']>
): boolean {
  if (!objectKey || objectKey.includes('..') || objectKey.startsWith('/')) {
    return false;
  }
  return objectKey.startsWith(`${user.uid}/`);
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024,
    files: 10,
  },
});

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req, res) => {
    const gcs = await probeGcsStatus();
    res.json({
      status: 'ok',
      service: 'cloud-bucket-storage',
      timestamp: new Date().toISOString(),
      gcs,
    });
  });

  app.post(
    '/api/files/upload',
    requireFirebaseAuth,
    upload.single('file'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const user = req.user;
        if (!user) {
          res.status(401).json({ error: 'Pengguna tidak terotentikasi.' });
          return;
        }

        const file = req.file;
        if (!file) {
          res.status(400).json({ error: 'File wajib dilampirkan.' });
          return;
        }

        const bucketSlug = typeof req.body.bucketName === 'string' ? req.body.bucketName.trim() : '';
        const folderPath = typeof req.body.folderPath === 'string' ? req.body.folderPath.trim() : '';
        const region = typeof req.body.region === 'string' ? req.body.region.trim() : 'ASIA-SOUTHEAST2';
        const storageClass =
          typeof req.body.storageClass === 'string' ? req.body.storageClass.trim() : 'STANDARD';

        if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucketSlug)) {
          res.status(400).json({ error: 'Nama bucket tidak valid.' });
          return;
        }

        const originalName = path.basename(file.originalname).trim();
        const ext = detectExtension(originalName);
        if (!ALLOWED_EXTENSIONS.has(ext)) {
          res.status(400).json({
            error: 'Format file tidak didukung. Hanya PDF, DOCX, XLSX, dan JPG yang diizinkan.',
          });
          return;
        }

        const allowedMimes = ALLOWED_MIME_MAP[ext] || [];
        if (file.mimetype && !allowedMimes.includes(file.mimetype)) {
          res.status(400).json({
            error: `Tipe MIME "${file.mimetype}" tidak sesuai dengan ekstensi .${ext}.`,
          });
          return;
        }

        if (!verifyFileMagicBytes(ext, file.buffer)) {
          res.status(400).json({
            error: `Konten biner file tidak valid untuk format .${ext.toUpperCase()}.`,
          });
          return;
        }

        const canonicalMime = CANONICAL_MIME[ext];
        const uploaded = await uploadObject({
          buffer: file.buffer,
          originalName,
          mimeType: canonicalMime,
          ownerId: user.uid,
          bucketSlug,
          folderPath,
          region,
          storageClass,
        });

        res.status(201).json({
          name: originalName,
          extension: ext,
          mimeType: canonicalMime,
          sizeBytes: uploaded.sizeBytes,
          gcsObjectKey: uploaded.gcsObjectKey,
          gcsBucket: uploaded.gcsBucket,
          storageProvider: uploaded.storageProvider,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Gagal mengunggah file ke penyimpanan cloud.';
        res.status(500).json({ error: message });
      }
    }
  );

  app.get('/api/files/content', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user;
      if (!user) {
        res.status(401).json({ error: 'Pengguna tidak terotentikasi.' });
        return;
      }

      const objectKey = typeof req.query.key === 'string' ? req.query.key : '';
      const gcsBucket = typeof req.query.bucket === 'string' ? req.query.bucket : '';
      const provider =
        req.query.provider === 'gcs' || req.query.provider === 'local-fallback'
          ? (req.query.provider as StorageProviderMode)
          : 'local-fallback';
      const mimeType =
        typeof req.query.mime === 'string' ? req.query.mime : 'application/octet-stream';
      const filename =
        typeof req.query.name === 'string' ? path.basename(req.query.name) : 'dokumen';
      const forceDownload = req.query.download === '1';

      if (!assertObjectOwnership(objectKey, user)) {
        res.status(403).json({ error: 'Anda tidak memiliki akses ke objek penyimpanan ini.' });
        return;
      }

      const { stream, size } = await openObjectReadStream({
        gcsObjectKey: objectKey,
        gcsBucket,
        storageProvider: provider,
      });

      const safeFilename = filename.replace(/["\r\n]/g, '_');
      res.setHeader('Content-Type', mimeType);
      res.setHeader(
        'Content-Disposition',
        `${forceDownload ? 'attachment' : 'inline'}; filename="${safeFilename}"`
      );
      if (size !== undefined) {
        res.setHeader('Content-Length', String(size));
      }

      stream.on('error', () => {
        if (!res.headersSent) {
          res.status(404).json({ error: 'File tidak ditemukan.' });
        }
      });

      stream.pipe(res);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal mengambil file.';
      res.status(404).json({ error: message });
    }
  });

  app.delete('/api/files/object', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user;
      if (!user) {
        res.status(401).json({ error: 'Pengguna tidak terotentikasi.' });
        return;
      }

      const objectKey = typeof req.body?.gcsObjectKey === 'string' ? req.body.gcsObjectKey : '';
      const gcsBucket = typeof req.body?.gcsBucket === 'string' ? req.body.gcsBucket : '';
      const provider =
        req.body?.storageProvider === 'gcs' || req.body?.storageProvider === 'local-fallback'
          ? (req.body.storageProvider as StorageProviderMode)
          : 'local-fallback';

      if (!assertObjectOwnership(objectKey, user)) {
        res.status(403).json({ error: 'Anda tidak memiliki akses untuk menghapus objek ini.' });
        return;
      }

      await deleteObject({
        gcsObjectKey: objectKey,
        gcsBucket,
        storageProvider: provider,
      });

      res.json({ deleted: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal menghapus file.';
      res.status(500).json({ error: message });
    }
  });

  app.post(
    '/api/files/delete-prefix',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const user = req.user;
        if (!user) {
          res.status(401).json({ error: 'Pengguna tidak terotentikasi.' });
          return;
        }

        const bucketSlug =
          typeof req.body?.bucketName === 'string' ? req.body.bucketName.trim() : '';
        const folderPath =
          typeof req.body?.folderPath === 'string' ? req.body.folderPath.trim() : '';
        const gcsBucket = typeof req.body?.gcsBucket === 'string' ? req.body.gcsBucket : '';
        const provider =
          req.body?.storageProvider === 'gcs' || req.body?.storageProvider === 'local-fallback'
            ? (req.body.storageProvider as StorageProviderMode)
            : 'local-fallback';

        if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucketSlug)) {
          res.status(400).json({ error: 'Nama bucket tidak valid.' });
          return;
        }

        const prefixParts = [user.uid, bucketSlug];
        if (folderPath && folderPath !== 'root') {
          const cleanFolder = folderPath
            .split('/')
            .map((p: string) => p.trim())
            .filter((p: string) => p && p !== '.' && p !== '..')
            .join('/');
          if (cleanFolder) prefixParts.push(cleanFolder);
        }
        const prefix = `${prefixParts.join('/')}/`;

        await deletePrefix({
          prefix,
          gcsBucket,
          storageProvider: provider,
        });

        res.json({ deleted: true, prefix });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Gagal membersihkan objek penyimpanan.';
        res.status(500).json({ error: message });
      }
    }
  );

  app.use(
    (err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({ error: 'Ukuran file melebihi batas maksimal 50 MB.' });
          return;
        }
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  );

  return app;
}
