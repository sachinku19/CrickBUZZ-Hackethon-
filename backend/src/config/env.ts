import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('mysql://root:password@localhost:3306/krikbuzz_live'),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  JWT_SECRET: z
    .string()
    .min(16, 'JWT_SECRET must be at least 16 characters')
    .default('dev-test-jwt-secret-placeholder-32'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  DEMO_MATCH_ID: z.string().min(1).default('demo'),
  SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(500).max(30000).default(2500),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  CLOUDINARY_FOLDER: z.string().default('krikbuzz-live'),
  REDIS_URL: z.string().optional().default(''),
  LLM_PROVIDER: z.enum(['gemini', 'groq', 'openrouter', 'mock']).default('mock'),
  LLM_API_KEY: z.string().optional().default(''),
  LLM_MODEL: z.string().optional().default(''),
  CRICKET_DATA_API_KEY: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const cloudinaryEnabled = Boolean(
  parsed.data.CLOUDINARY_CLOUD_NAME &&
    parsed.data.CLOUDINARY_API_KEY &&
    parsed.data.CLOUDINARY_API_SECRET
);

export const env = Object.freeze({
  ...parsed.data,
  allowedOrigins: parsed.data.CLIENT_ORIGIN.split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean),
  cloudinaryEnabled,
  isProduction: parsed.data.NODE_ENV === 'production',
  isTest: parsed.data.NODE_ENV === 'test',
});

export type AppEnv = typeof env;
