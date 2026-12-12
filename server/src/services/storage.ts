import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env';
import { badRequest } from '../lib/http';

export const UPLOAD_ROOT = process.env.VERCEL ? '/tmp/uploads' : path.resolve(process.cwd(), 'uploads');
const PUBLIC_DIR = path.join(UPLOAD_ROOT, 'public');
const PRIVATE_DIR = path.join(UPLOAD_ROOT, 'private'); // never served statically

const useCloudinary = env.STORAGE_DRIVER === 'cloudinary';
if (useCloudinary) {
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    throw new Error('STORAGE_DRIVER=cloudinary requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET');
  }
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const DOC_MAX_BYTES = 5 * 1024 * 1024;

/** Multer keeps files in memory; we validate magic bytes before persisting anywhere. */
export const imageUpload = (maxFiles: number) =>
  multer({ storage: multer.memoryStorage(), limits: { fileSize: IMAGE_MAX_BYTES, files: maxFiles } });
export const docUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: DOC_MAX_BYTES, files: 1 } });

type Kind = 'jpg' | 'png' | 'webp' | 'pdf';

export function sniff(buf: Buffer): Kind | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') return 'pdf';
  return null;
}

const MIME: Record<Kind, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' };

export function assertImage(file: Express.Multer.File): Kind {
  const kind = sniff(file.buffer);
  if (!kind || kind === 'pdf') throw badRequest('Only JPG, PNG or WebP images are allowed.');
  return kind;
}

export function assertDocument(file: Express.Multer.File): Kind {
  const kind = sniff(file.buffer);
  if (!kind) throw badRequest('Only JPG, PNG, WebP or PDF files are allowed.');
  return kind;
}

const newKey = (folder: string, kind: Kind) => `${folder}/${Date.now()}-${crypto.randomBytes(12).toString('hex')}.${kind}`;

/** Stores a publicly viewable image (profile photos, property photos). */
export async function savePublicImage(file: Express.Multer.File, folder: string): Promise<{ url: string; key: string }> {
  const kind = assertImage(file);
  if (useCloudinary) {
    const result = await new Promise<{ secure_url: string; public_id: string }>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          {
            folder: `rentora/${folder}`,
            resource_type: 'image',
            transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto', fetch_format: 'auto' }],
          },
          (err, res) => (err || !res ? reject(err) : resolve(res as any)),
        )
        .end(file.buffer);
    });
    return { url: result.secure_url, key: `cloudinary:${result.public_id}` };
  }
  const key = newKey(folder, kind);
  const dest = path.join(PUBLIC_DIR, key);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.writeFile(dest, file.buffer);
  return { url: `${env.apiPublicUrl}/uploads/${key}`, key: `local:${key}` };
}

/** Stores a private document (verification uploads). Only an authorised admin endpoint can read it. */
export async function savePrivateDocument(file: Express.Multer.File): Promise<{ key: string; mime: string }> {
  const kind = assertDocument(file);
  if (useCloudinary) {
    const result = await new Promise<{ public_id: string; format: string }>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream({ folder: 'rentora/verification', type: 'private', resource_type: 'image' }, (err, res) =>
          err || !res ? reject(err) : resolve(res as any),
        )
        .end(file.buffer);
    });
    return { key: `cloudinary:${result.public_id}.${result.format}`, mime: MIME[kind] };
  }
  const key = newKey('verification', kind);
  const dest = path.join(PRIVATE_DIR, key);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.writeFile(dest, file.buffer, { mode: 0o600 });
  return { key: `local:${key}`, mime: MIME[kind] };
}

/** For a private document: either a local file path to stream, or a short-lived signed URL. */
export function resolvePrivateDocument(key: string): { filePath?: string; signedUrl?: string } {
  if (key.startsWith('cloudinary:')) {
    const rest = key.slice('cloudinary:'.length);
    const dot = rest.lastIndexOf('.');
    const publicId = rest.slice(0, dot);
    const format = rest.slice(dot + 1);
    const signedUrl = cloudinary.utils.private_download_url(publicId, format, {
      type: 'private',
      resource_type: 'image',
      expires_at: Math.floor(Date.now() / 1000) + 300,
    });
    return { signedUrl };
  }
  const rel = key.replace(/^local:/, '');
  const filePath = path.resolve(PRIVATE_DIR, rel);
  if (!filePath.startsWith(PRIVATE_DIR + path.sep)) throw badRequest('Invalid document key');
  return { filePath };
}

export async function deleteStored(key?: string | null) {
  if (!key) return;
  try {
    if (key.startsWith('cloudinary:')) {
      const id = key.slice('cloudinary:'.length);
      await cloudinary.uploader.destroy(id.replace(/\.(jpg|png|webp|pdf)$/, ''), { invalidate: true });
    } else {
      const rel = key.replace(/^local:/, '');
      const base = rel.startsWith('verification/') ? PRIVATE_DIR : PUBLIC_DIR;
      const p = path.resolve(base, rel);
      if (p.startsWith(base + path.sep)) await fs.unlink(p);
    }
  } catch {
    /* already gone */
  }
}

export const PUBLIC_UPLOAD_DIR = PUBLIC_DIR;
