import { createClient } from '@supabase/supabase-js';
import { UserManagementError } from '../errors/userManagementError.js';
import { env } from './env.js';

let client;

export function createSupabaseAdminClient() {
  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
    throw new UserManagementError(
      503,
      'USER_MANAGEMENT_NOT_CONFIGURED',
      'A administração de usuários não está configurada no servidor.',
    );
  }

  if (!client) {
    try {
      client = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
        auth: {
          autoRefreshToken: false,
          detectSessionInUrl: false,
          persistSession: false,
        },
      });
    } catch {
      throw new UserManagementError(
        503,
        'USER_MANAGEMENT_NOT_CONFIGURED',
        'A administração de usuários não está configurada no servidor.',
      );
    }
  }

  return client;
}
