import { z } from 'zod';

// Load .env in development (Node >= 20.12 supports process.loadEnvFile).
try {
  if (!process.env.DATABASE_URL && typeof (process as any).loadEnvFile === 'function') {
    (process as any).loadEnvFile('.env');
  }
} catch {
  /* no .env file — rely on real environment variables */
}

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  // Comma-separated list of allowed browser origins (the Vercel URL in production).
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  // Public URL of the frontend, used in email links.
  APP_URL: z.string().default('http://localhost:5173'),
  // Public URL of this API, used to build local upload URLs.
  API_PUBLIC_URL: z.string().optional(),
  STORAGE_DRIVER: z.enum(['local', 'cloudinary']).default('local'),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  // Development convenience only: return reset/verification links in API responses
  // when no email service is configured. Ignored in production.
  EXPOSE_DEV_LINKS: z.string().optional(),
  // Optional JSON override of the matching weights, e.g. {"budget":30,"location":25,...}
  MATCH_WEIGHTS: z.string().optional(),
  // Set to "false" to auto-approve listings (moderation on by default).
  LISTING_MODERATION: z.string().default('true'),
  TRUST_PROXY: z.string().optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const e = parsed.data;

export const env = {
  ...e,
  isProd: e.NODE_ENV === 'production',
  isTest: e.NODE_ENV === 'test',
  allowedOrigins: e.CLIENT_ORIGIN.split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
  emailConfigured: Boolean(e.SMTP_HOST && e.SMTP_FROM),
  exposeDevLinks: e.NODE_ENV !== 'production' && e.EXPOSE_DEV_LINKS === 'true',
  moderationEnabled: e.LISTING_MODERATION !== 'false',
  apiPublicUrl: (e.API_PUBLIC_URL || `http://localhost:${e.PORT}`).replace(/\/$/, ''),
};

if (env.isProd && env.STORAGE_DRIVER === 'local') {
  console.warn(
    '[rentora] STORAGE_DRIVER=local in production: uploads are written to local disk, which is ephemeral on most hosts. Configure Cloudinary.',
  );
}
