import { getPrismaClient } from '../database/prisma.js';
import { DomainError } from '../errors/domainError.js';

const PERFIL_ADMINISTRADOR = 'ADMINISTRADOR';
const PERFIL_GESTOR = 'GESTOR';
const SECRETARIA_SELECT = {
  id: true,
  nome: true,
  descricao: true,
  ativo: true,
  createdAt: true,
  _count: { select: { desafios: true } },
};

function mapDatabaseError(error) {
  if (error instanceof DomainError) return error;
  if (error?.code === 'P2002') {
    return new DomainError(409, 'SECRETARIA_CONFLICT', 'Já existe uma secretaria com esses dados.');
  }
  if (error?.code === 'P2003' || error?.code === 'P2025') {
    return new DomainError(404, 'SECRETARIA_NOT_FOUND', 'Secretaria não encontrada.');
  }
  return new DomainError(503, 'SECRETARIA_UNAVAILABLE', 'Não foi possível acessar as secretarias.');
}

function assertAdministrator(actor) {
  if (actor?.perfil !== PERFIL_ADMINISTRADOR) {
    throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente o Administrador Institucional pode alterar secretarias.');
  }
}

function ensureActor(actor) {
  if (!actor?.id || ![PERFIL_ADMINISTRADOR, PERFIL_GESTOR].includes(actor.perfil)) {
    throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Seu perfil não pode consultar secretarias.');
  }
}

function secretaryScope() {
  // Gestores precisam escolher uma secretaria ao cadastrar o primeiro desafio.
  // Restringir a lista às secretarias com desafios já criados por eles impedia
  // esse primeiro cadastro e deixava o seletor vazio.
  return {};
}

export function createSecretariasService({ getPrisma = getPrismaClient } = {}) {
  async function list(actor, { page, pageSize, search, ativo }) {
    ensureActor(actor);
    const where = {
      ...secretaryScope(actor),
      ...(search ? { nome: { contains: search, mode: 'insensitive' } } : {}),
      ...(typeof ativo === 'boolean' ? { ativo } : {}),
    };

    try {
      const prisma = await getPrisma();
      const [secretarias, total] = await Promise.all([
        prisma.secretaria.findMany({
          where,
          select: SECRETARIA_SELECT,
          orderBy: { nome: 'asc' },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.secretaria.count({ where }),
      ]);
      return {
        secretarias,
        pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
      };
    } catch (error) {
      console.error('[secretarias.list] Falha ao consultar secretarias no Prisma.', error);
      throw mapDatabaseError(error);
    }
  }

  async function getById(actor, id) {
    ensureActor(actor);
    try {
      const prisma = await getPrisma();
      const secretaria = await prisma.secretaria.findFirst({
        where: { id, ...secretaryScope(actor) },
        select: SECRETARIA_SELECT,
      });
      if (!secretaria) throw new DomainError(404, 'SECRETARIA_NOT_FOUND', 'Secretaria não encontrada.');
      return secretaria;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function create(actor, payload) {
    assertAdministrator(actor);
    try {
      const prisma = await getPrisma();
      return await prisma.secretaria.create({ data: payload, select: SECRETARIA_SELECT });
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function update(actor, id, payload) {
    assertAdministrator(actor);
    try {
      const prisma = await getPrisma();
      return await prisma.secretaria.update({ where: { id }, data: payload, select: SECRETARIA_SELECT });
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function updateStatus(actor, id, ativo) {
    assertAdministrator(actor);
    return update(actor, id, { ativo });
  }

  return Object.freeze({ create, getById, list, update, updateStatus });
}

export const secretariasService = createSecretariasService();
