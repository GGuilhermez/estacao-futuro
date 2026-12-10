import { createSupabaseAuthClient } from '../config/supabase.js';
import { AuthError } from '../errors/authError.js';
import { getPrismaClient } from '../database/prisma.js';

const PERFIS_PERMITIDOS = new Set([
  'ADMINISTRADOR',
  'GESTOR',
  'PROFESSOR',
  'ESTUDANTE',
]);

function erroDoProvedor(error, invalidCredentials = false) {
  const status = Number(error?.status);
  const code = String(error?.code || '').toLowerCase();

  if (status === 429) {
    return new AuthError(
      429,
      'AUTH_RATE_LIMITED',
      'Muitas tentativas de autenticação. Aguarde e tente novamente.',
    );
  }

  if (invalidCredentials &&
      ([400, 401].includes(status) || ['invalid_credentials', 'invalid_grant'].includes(code))) {
    return new AuthError(401, 'INVALID_CREDENTIALS', 'E-mail ou senha inválidos.');
  }

  if (!invalidCredentials && [400, 401, 403].includes(status)) {
    return new AuthError(401, 'INVALID_AUTH_TOKEN', 'A sessão é inválida ou expirou.');
  }

  return new AuthError(
    503,
    'AUTH_PROVIDER_UNAVAILABLE',
    'O serviço de autenticação está indisponível.',
  );
}

function resumirSessao(session) {
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at,
    expires_in: session.expires_in,
    token_type: session.token_type,
  };
}

async function descartarSessao(supabase, session) {
  try {
    const { error: setSessionError } = await supabase.auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });
    if (setSessionError) return false;

    const { error } = await supabase.auth.signOut({ scope: 'local' });
    return !error;
  } catch {
    return false;
  }
}

export function createAuthService({
  createSupabaseClient = createSupabaseAuthClient,
  getPrisma = getPrismaClient,
} = {}) {
  async function buscarUsuarioAtivo(id) {
    let usuario;
    try {
      const prisma = await getPrisma();
      usuario = await prisma.usuario.findUnique({
        where: { id },
        select: {
          id: true,
          nome: true,
          perfil: true,
          ativo: true,
        },
      });
    } catch {
      throw new AuthError(
        503,
        'USER_DIRECTORY_UNAVAILABLE',
        'Não foi possível consultar o cadastro do usuário.',
      );
    }

    if (!usuario) {
      throw new AuthError(
        403,
        'USER_PROFILE_NOT_FOUND',
        'O usuário autenticado não possui cadastro no sistema.',
      );
    }

    if (!usuario.ativo) {
      throw new AuthError(403, 'USER_INACTIVE', 'A conta está inativa.');
    }

    if (!PERFIS_PERMITIDOS.has(usuario.perfil)) {
      throw new AuthError(403, 'USER_PROFILE_INVALID', 'O perfil da conta não é válido.');
    }

    return {
      id: usuario.id,
      nome: usuario.nome,
      perfil: usuario.perfil,
    };
  }

  async function login({ email, password }) {
    const supabase = createSupabaseClient();
    let result;
    try {
      result = await supabase.auth.signInWithPassword({ email, password });
    } catch (error) {
      throw erroDoProvedor(error, true);
    }

    if (result.error) {
      throw erroDoProvedor(result.error, true);
    }

    const session = result.data?.session;
    const authUserId = result.data?.user?.id || session?.user?.id;
    if (!session?.access_token || !session?.refresh_token || !authUserId) {
      throw new AuthError(401, 'INVALID_CREDENTIALS', 'E-mail ou senha inválidos.');
    }

    let user;
    try {
      user = await buscarUsuarioAtivo(authUserId);
    } catch (error) {
      if (error.statusCode === 403) {
        if (!await descartarSessao(supabase, session)) {
          throw new AuthError(
            503,
            'AUTH_SESSION_CLEANUP_FAILED',
            'Não foi possível concluir a autenticação.',
          );
        }
      }
      throw error;
    }

    return {
      session: resumirSessao(session),
      user,
    };
  }

  async function authenticateAccessToken(accessToken) {
    const supabase = createSupabaseClient();
    let result;
    try {
      result = await supabase.auth.getUser(accessToken);
    } catch (error) {
      throw erroDoProvedor(error);
    }

    if (result.error) {
      throw erroDoProvedor(result.error);
    }

    const userId = result.data?.user?.id;
    if (!userId) {
      throw new AuthError(401, 'INVALID_AUTH_TOKEN', 'A sessão é inválida ou expirou.');
    }

    return buscarUsuarioAtivo(userId);
  }

  return Object.freeze({ authenticateAccessToken, login });
}

export const authService = createAuthService();
