import type { NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import fs from 'node:fs';
import path from 'node:path';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  isAdmin: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'drosadi768@gmail.com').toLowerCase();
const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

function resolveProjectId(): string {
  if (process.env.GCP_PROJECT_ID) {
    return process.env.GCP_PROJECT_ID;
  }
  if (process.env.FIREBASE_PROJECT_ID) {
    return process.env.FIREBASE_PROJECT_ID;
  }
  if (process.env.VITE_FIREBASE_PROJECT_ID) {
    return process.env.VITE_FIREBASE_PROJECT_ID;
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
      if (parsed.projectId) return parsed.projectId;
    }
  } catch {
    // Fallback handled below
  }
  return '';
}

export async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Token otentikasi tidak ditemukan.' });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'Token otentikasi tidak valid.' });
      return;
    }

    const projectId = resolveProjectId();
    if (!projectId) {
      res.status(500).json({ error: 'Konfigurasi project ID Firebase tidak tersedia.' });
      return;
    }

    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });

    const uid = typeof payload.sub === 'string' ? payload.sub : '';
    const email = typeof payload.email === 'string' ? payload.email : '';
    const emailVerified = payload.email_verified === true;
    const name = typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : email || 'Pengguna Institusi';

    if (!uid || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) {
      res.status(401).json({ error: 'Identitas pengguna tidak valid.' });
      return;
    }

    if (!emailVerified) {
      res.status(403).json({ error: 'Email akun Google harus terverifikasi.' });
      return;
    }

    req.user = {
      uid,
      email,
      emailVerified,
      name,
      isAdmin: email.toLowerCase() === ADMIN_EMAIL,
    };

    next();
  } catch {
    res.status(401).json({ error: 'Sesi otentikasi tidak valid atau telah kedaluwarsa. Silakan masuk kembali.' });
  }
}
