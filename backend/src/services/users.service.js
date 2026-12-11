import { createSupabaseAdminClient } from '../config/supabaseAdmin.js';
import { getPrismaClient } from '../database/prisma.js';
import { UserManagementError } from '../errors/userManagementError.js';

const PERFIL_ADMINISTRADOR = 'ADMINISTRADOR';
const PERFIS_OFICIAIS = new Set([
  PERFIL_ADMINISTRADOR,
  'GESTOR',
  'PROFESSOR',
  'ESTUDANTE',
]);
const SELECT_USUARIO = {
  id: true,
  nome: true,
  perfil: true,
  ativo: true,
  createdAt: true,
};
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizeDatabaseError(error) {
  if (error instanceof UserManagementError) return error;
  if (error?.code === 'P2002') {
    return new UserManagementError(409, 'USER_CONFLICT', 'Já existe um cadastro com estes dados.');
  }
  if (error?.code === 'P2025') {
    return new UserManagementError(404, 'USER_NOT_FOUND', 'Usuário não encontrado.');
  }
  if (error?.code === 'P2034') {
    return new UserManagementError(
      409,
      'ADMIN_STATE_CONFLICT',
      'O estado dos administradores foi alterado em paralelo. Atualize a lista e tente novamente.',
    );
  }
  return new UserManagementError(
    503,
    'USER_DIRECTORY_UNAVAILABLE',
    'Não foi possível consultar ou atualizar o cadastro de usuários.',
  );
}

function getAdminClient(getSupabaseAdmin) {
  try {
    return getSupabaseAdmin();
  } catch (error) {
    if (error instanceof UserManagementError) throw error;
    throw new UserManagementError(
      503,
      'USER_MANAGEMENT_NOT_CONFIGURED',
      'A administração de usuários não está configurada no servidor.',
    );
  }
}

function mapCreateAuthError(error) {
  const code = String(error?.code || '').toLowerCase();
  const message = String(error?.message || '').toLowerCase();
  if (['email_exists', 'user_already_exists'].includes(code) ||
      /already registered|already exists|email.*exists/.test(message)) {
    return new UserManagementError(
      409,
      'EMAIL_ALREADY_REGISTERED',
      'Já existe uma conta de autenticação com este e-mail.',
    );
  }
  if (Number(error?.status) === 400 || Number(error?.status) === 422) {
    return new UserManagementError(
      400,
      'AUTH_USER_REJECTED',
      'O provedor de autenticação rejeitou os dados do novo usuário.',
    );
  }
  return new UserManagementError(
    503,
    'SUPABASE_AUTH_UNAVAILABLE',
    'Não foi possível acessar o serviço de autenticação.',
  );
}

async function getAuthIdentity(supabase, id) {
  let result;
  try {
    result = await supabase.auth.admin.getUserById(id);
  } catch {
    throw new UserManagementError(
      503,
      'SUPABASE_AUTH_UNAVAILABLE',
      'Não foi possível consultar a identidade do usuário.',
    );
  }

  if (result.error || !result.data?.user || result.data.user.id?.toLowerCase() !== id) {
    throw new UserManagementError(
      503,
      'SUPABASE_IDENTITY_NOT_FOUND',
      'A identidade do usuário não pôde ser confirmada no Supabase Auth.',
    );
  }
  return result.data.user;
}

function toPublicUsuario(usuario, email) {
  return {
    id: usuario.id,
    nome: usuario.nome,
    email,
    perfil: usuario.perfil,
    ativo: usuario.ativo,
    createdAt: usuario.createdAt,
  };
}

async function compensateAuthCreation(supabase, id) {
  try {
    const result = await supabase.auth.admin.deleteUser(id);
    return !result.error;
  } catch {
    return false;
  }
}

export function createUsersService({
  getPrisma = getPrismaClient,
  getSupabaseAdminClient: getSupabaseAdmin = createSupabaseAdminClient,
} = {}) {
  async function list({ page, pageSize, search, perfil, ativo }) {
    const supabase = getAdminClient(getSupabaseAdmin);
    const where = {};
    if (search) where.nome = { contains: search, mode: 'insensitive' };
    if (perfil) where.perfil = perfil;
    if (typeof ativo === 'boolean') where.ativo = ativo;

    let prisma;
    let rows;
    let total;
    try {
      prisma = await getPrisma();
      [rows, total] = await Promise.all([
        prisma.usuario.findMany({
          where,
          select: SELECT_USUARIO,
          orderBy: { nome: 'asc' },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.usuario.count({ where }),
      ]);
    } catch (error) {
      throw normalizeDatabaseError(error);
    }

    const usuarios = await Promise.all(rows.map(async (usuario) => {
      const identity = await getAuthIdentity(supabase, usuario.id);
      return toPublicUsuario(usuario, identity.email || null);
    }));

    return {
      usuarios,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async function getById(id) {
    const supabase = getAdminClient(getSupabaseAdmin);
    let usuario;
    try {
      const prisma = await getPrisma();
      usuario = await prisma.usuario.findUnique({
        where: { id },
        select: SELECT_USUARIO,
      });
    } catch (error) {
      throw normalizeDatabaseError(error);
    }
    if (!usuario) {
      throw new UserManagementError(404, 'USER_NOT_FOUND', 'Usuário não encontrado.');
    }

    const identity = await getAuthIdentity(supabase, id);
    return toPublicUsuario(usuario, identity.email || null);
  }

  async function create({ nome, email, password, perfil }) {
    if (!PERFIS_OFICIAIS.has(perfil)) {
      throw new UserManagementError(400, 'INVALID_USER_INPUT', 'Selecione um dos quatro perfis oficiais.');
    }
    if (perfil === PERFIL_ADMINISTRADOR) {
      throw new UserManagementError(
        403,
        'ADMIN_PROMOTION_REQUIRES_APPROVAL',
        'A criação de outro administrador exige uma regra de aprovação institucional ainda não configurada.',
      );
    }

    const supabase = getAdminClient(getSupabaseAdmin);
    const normalizedEmail = email.trim().toLowerCase();
    let authResult;
    try {
      authResult = await supabase.auth.admin.createUser({
        email: normalizedEmail,
        password,
        email_confirm: true,
      });
    } catch {
      throw new UserManagementError(
        503,
        'SUPABASE_AUTH_UNAVAILABLE',
        'Não foi possível criar a identidade no Supabase Auth.',
      );
    }
    if (authResult.error) throw mapCreateAuthError(authResult.error);

    const authUser = authResult.data?.user;
    if (!authUser?.id || !UUID_PATTERN.test(authUser.id)) {
      if (authUser?.id && !await compensateAuthCreation(supabase, authUser.id)) {
        throw new UserManagementError(
          503,
          'USER_CREATE_COMPENSATION_FAILED',
          'A identidade criada não pôde ser compensada. Revise Supabase Auth antes de tentar novamente.',
        );
      }
      throw new UserManagementError(
        503,
        'INVALID_AUTH_USER_RESPONSE',
        'O provedor de autenticação retornou uma identidade inválida.',
      );
    }

    try {
      const prisma = await getPrisma();
      const usuario = await prisma.usuario.create({
        data: {
          id: authUser.id,
          nome,
          perfil,
          ativo: true,
        },
        select: SELECT_USUARIO,
      });
      return toPublicUsuario(usuario, authUser.email || normalizedEmail);
    } catch (error) {
      if (!await compensateAuthCreation(supabase, authUser.id)) {
        throw new UserManagementError(
          503,
          'USER_CREATE_COMPENSATION_FAILED',
          'O cadastro não foi concluído e a identidade criada não pôde ser compensada. Revise Supabase Auth antes de tentar novamente.',
        );
      }
      throw normalizeDatabaseError(error);
    }
  }

  async function update(id, payload) {
    const supabase = getAdminClient(getSupabaseAdmin);
    let prisma;
    let existingBeforeAuth;
    try {
      prisma = await getPrisma();
      existingBeforeAuth = await prisma.usuario.findUnique({
        where: { id },
        select: { id: true },
      });
    } catch (error) {
      throw normalizeDatabaseError(error);
    }
    if (!existingBeforeAuth) {
      throw new UserManagementError(404, 'USER_NOT_FOUND', 'Usuário não encontrado.');
    }

    const identity = await getAuthIdentity(supabase, id);

    try {
      const usuario = await prisma.$transaction(async (transaction) => {
        const existing = await transaction.usuario.findUnique({
          where: { id },
          select: SELECT_USUARIO,
        });
        if (!existing) {
          throw new UserManagementError(404, 'USER_NOT_FOUND', 'Usuário não encontrado.');
        }

        const nextProfile = payload.perfil || existing.perfil;
        const nextActive = typeof payload.ativo === 'boolean' ? payload.ativo : existing.ativo;
        if (nextProfile === PERFIL_ADMINISTRADOR &&
            existing.perfil !== PERFIL_ADMINISTRADOR) {
          throw new UserManagementError(
            403,
            'ADMIN_PROMOTION_REQUIRES_APPROVAL',
            'A promoção para administrador exige uma regra de aprovação institucional ainda não configurada.',
          );
        }

        const removesActiveAdministrator =
          existing.ativo &&
          existing.perfil === PERFIL_ADMINISTRADOR &&
          (!nextActive || nextProfile !== PERFIL_ADMINISTRADOR);
        if (removesActiveAdministrator) {
          const activeAdministrators = await transaction.usuario.count({
            where: { perfil: PERFIL_ADMINISTRADOR, ativo: true },
          });
          if (activeAdministrators <= 1) {
            throw new UserManagementError(
              409,
              'LAST_ACTIVE_ADMIN',
              'Não é possível desativar ou rebaixar o último administrador ativo.',
            );
          }
        }

        return transaction.usuario.update({
          where: { id },
          data: payload,
          select: SELECT_USUARIO,
        });
      }, { isolationLevel: 'Serializable' });

      return toPublicUsuario(usuario, identity.email || null);
    } catch (error) {
      throw normalizeDatabaseError(error);
    }
  }

  async function updateStatus(id, ativo) {
    return update(id, { ativo });
  }

  return Object.freeze({ create, getById, list, update, updateStatus });
}

export const usersService = createUsersService();
