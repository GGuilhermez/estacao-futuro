import { createClient } from '@supabase/supabase-js';

let client;

function erroDeConfiguracao() {
  const error = new Error(
    'Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para habilitar a autenticação.',
  );
  error.code = 'SUPABASE_CLIENT_NOT_CONFIGURED';
  return error;
}

export function getSupabaseClient() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    throw erroDeConfiguracao();
  }

  if (!client) {
    client = createClient(url, anonKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true,
      },
    });
  }

  return client;
}

export async function obterAccessToken() {
  const { data, error } = await getSupabaseClient().auth.getSession();
  if (error) {
    const sessionError = new Error('Não foi possível recuperar a sessão.');
    sessionError.code = 'AUTH_SESSION_UNAVAILABLE';
    throw sessionError;
  }

  return data.session?.access_token ?? null;
}
