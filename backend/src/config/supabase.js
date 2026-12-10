import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';
import { AuthError } from '../errors/authError.js';

export function createSupabaseAuthClient() {
  if (!env.supabaseUrl || !env.supabaseAnonKey) {
    throw new AuthError(
      503,
      'SUPABASE_AUTH_NOT_CONFIGURED',
      'O serviço de autenticação não está configurado no servidor.',
    );
  }

  try {
    return createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    });
  } catch {
    throw new AuthError(
      503,
      'SUPABASE_AUTH_NOT_CONFIGURED',
      'O serviço de autenticação não está configurado no servidor.',
    );
  }
}
