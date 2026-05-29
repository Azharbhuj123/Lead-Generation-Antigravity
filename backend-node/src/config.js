import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendEnv = path.resolve(__dirname, '../../backend/.env');
dotenv.config({ path: backendEnv });
dotenv.config();

export const APP_VERSION = process.env.APP_VERSION || '3.0.0';
export const API_HOST = process.env.API_HOST || '0.0.0.0';
export const NODE_API_PORT = Number(process.env.NODE_API_PORT || '8002');
export const JWT_SECRET = process.env.JWT_SECRET || 'change-me-in-production-use-long-random-string';
export const JWT_ALGORITHM = 'HS256';
export const JWT_EXPIRE_HOURS = Number(process.env.JWT_EXPIRE_HOURS || '168');
export const CORS_ORIGINS = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
export const SCRAPE_UI_MAX_KEYWORDS = Number(process.env.SCRAPE_UI_MAX_KEYWORDS || '5');
export const PYTHON_BIN =
  process.env.PYTHON_BIN ||
  path.resolve(__dirname, '../../backend/venv/Scripts/python.exe');

export const KEYWORDS = [
  'AI automation', 'workflow automation', 'ERP development', 'CRM automation',
  'chatbot development', 'Shopify AI', 'OpenAI integration', 'Claude integration',
  'AI agents', 'dashboard development', 'healthcare software', 'EMR systems',
  'automation specialist', 'Zapier', 'Make.com', 'n8n', 'API integration',
  'SaaS development', 'custom software',
];

export function validateDatabaseUrl(url = process.env.DATABASE_URL) {
  const value = (url || '').trim();
  if (!value) {
    throw new Error(
      'DATABASE_URL is not set in backend/.env. Copy your Neon PostgreSQL URI into backend/.env'
    );
  }
  const lower = value.toLowerCase();
  const placeholders = ['@host/', '@host:', 'user:password@host', 'password@localhost', '://user:password@'];
  if (placeholders.some((m) => lower.includes(m))) {
    throw new Error('DATABASE_URL is still a placeholder. Use your real Neon connection string.');
  }
  if (!lower.startsWith('postgresql://') && !lower.startsWith('postgres://')) {
    throw new Error('DATABASE_URL must start with postgresql:// or postgres://');
  }
  return value;
}
