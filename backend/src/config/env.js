import dotenv from 'dotenv';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
dotenv.config({ path: resolve(backendRoot, '.env'), quiet: true });

const nodeEnv = process.env.NODE_ENV || 'development';
if (!['development', 'test', 'production'].includes(nodeEnv)) {
  throw new Error('NODE_ENV deve ser development, test ou production.');
}

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT deve ser um número inteiro entre 1 e 65535.');
}

const frontendOriginValue = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
let frontendOrigin;
try {
  const parsedOrigin = new URL(frontendOriginValue);
  if (!['http:', 'https:'].includes(parsedOrigin.protocol) ||
      parsedOrigin.origin !== frontendOriginValue.replace(/\/$/, '')) {
    throw new Error();
  }
  frontendOrigin = parsedOrigin.origin;
} catch {
  throw new Error('FRONTEND_ORIGIN deve conter uma origem HTTP ou HTTPS válida, sem caminho.');
}

export const env = Object.freeze({
  frontendOrigin,
  nodeEnv,
  port,
  supabaseUrl: process.env.SUPABASE_URL?.trim() || null,
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY?.trim() || null,
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null,
});
