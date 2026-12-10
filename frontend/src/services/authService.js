import { getSupabaseClient } from '../auth/supabaseClient';
import { apiGet, apiPost } from './api';

const recursos = Object.freeze({
  login: '/auth/login',
  logout: '/auth/logout',
  sessao: '/auth/me',
});

function criarErro(code, message) {
  return { data: null, error: { code, message }, status: null };
}

function erroDeConfiguracao(error) {
  return criarErro(
    error?.code || 'AUTH_PROVIDER_UNAVAILABLE',
    error?.message || 'Não foi possível acessar o serviço de autenticação.',
  );
}

async function entrar(credentials) {
  const result = await apiPost(recursos.login, credentials, { auth: false });
  if (result.error) return result;

  const session = result.data?.session;
  if (typeof session?.access_token !== 'string' ||
      typeof session?.refresh_token !== 'string' ||
      !result.data?.user) {
    return criarErro(
      'INVALID_AUTH_RESPONSE',
      'A API retornou uma resposta de autenticação inválida.',
    );
  }

  try {
    const { error } = await getSupabaseClient().auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });

    if (error) {
      return criarErro(
        'AUTH_SESSION_PERSISTENCE_FAILED',
        'Não foi possível salvar a sessão de autenticação.',
      );
    }

    return {
      data: { user: result.data.user },
      error: null,
      status: result.status,
    };
  } catch (error) {
    return erroDeConfiguracao(error);
  }
}

function obterSessao() {
  return apiGet(recursos.sessao);
}

async function sair() {
  try {
    const supabase = getSupabaseClient();
    const { data: sessionData } = await supabase.auth.getSession();
    let logoutResult = null;
    if (sessionData.session) {
      logoutResult = await apiPost(recursos.logout, undefined, {
        auth: false,
        headers: {
          Authorization: `Bearer ${sessionData.session.access_token}`,
        },
      });
    }

    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) {
      return criarErro('AUTH_LOGOUT_FAILED', 'Não foi possível encerrar a sessão.');
    }

    if (logoutResult?.error && logoutResult.status !== 401) {
      return criarErro(
        'AUTH_LOGOUT_API_UNAVAILABLE',
        'A sessão foi encerrada no Supabase, mas a API não confirmou a operação.',
      );
    }

    return { data: null, error: null, status: 204 };
  } catch (error) {
    return erroDeConfiguracao(error);
  }
}

async function solicitarRecuperacaoSenha(email) {
  try {
    const redirectTo = new URL('/login?flow=recovery', window.location.origin).toString();
    const { error } = await getSupabaseClient().auth.resetPasswordForEmail(email, { redirectTo });
    if (error) {
      return criarErro(
        'PASSWORD_RECOVERY_FAILED',
        'Não foi possível solicitar a recuperação de senha.',
      );
    }
    return { data: null, error: null, status: 204 };
  } catch (error) {
    return erroDeConfiguracao(error);
  }
}

async function atualizarSenha(password) {
  try {
    const { error } = await getSupabaseClient().auth.updateUser({ password });
    if (error) {
      return criarErro('PASSWORD_UPDATE_FAILED', 'Não foi possível atualizar a senha.');
    }
    return { data: null, error: null, status: 200 };
  } catch (error) {
    return erroDeConfiguracao(error);
  }
}

export {
  atualizarSenha,
  entrar,
  obterSessao,
  solicitarRecuperacaoSenha,
  sair,
};
