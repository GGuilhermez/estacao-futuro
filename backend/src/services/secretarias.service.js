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
  gestores: {
    select: {
      gestor: { select: { id: true, nome: true, perfil: true } },
    },
  },
  _count: { select: { desafios: true, gestores: true } },
};

function mapDatabaseError(error) {
  if (error instanceof DomainError) return error;
  if (error?.code === 'P2002') {
    return new DomainError(409, 'SECRETARIA_CONFLICT', 'Já existe uma secretaria com esses dados.');
  }
  if (error?.code === 'P2025') {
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

function mapSecretaria(row, actor) {
  const gestores = row.gestores
    .map(({ gestor }) => gestor)
    .filter((gestor) => actor.perfil === PERFIL_ADMINISTRADOR || gestor.id === actor.id);
  return { ...row, gestores };
}

export function createSecretariasService({ getPrisma = getPrismaClient } = {}) {
  async function list(actor, { page, pageSize, search, ativo }) {
    ensureActor(actor);
    const where = {
      ...(actor.perfil === PERFIL_GESTOR
        ? { gestores: { some: { gestorId: actor.id } } }
        : {}),
      ...(search ? { nome: { contains: search, mode: 'insensitive' } } : {}),
      ...(typeof ativo === 'boolean' ? { ativo } : {}),
    };

    try {
      const prisma = await getPrisma();
      const [rows, total] = await Promise.all([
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
        secretarias: rows.map((row) => mapSecretaria(row, actor)),
        pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
      };
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function getById(actor, id) {
    ensureActor(actor);
    const where = {
      id,
      ...(actor.perfil === PERFIL_GESTOR
        ? { gestores: { some: { gestorId: actor.id } } }
        : {}),
    };
    try {
      const prisma = await getPrisma();
      const row = await prisma.secretaria.findFirst({ where, select: SECRETARIA_SELECT });
      if (!row) throw new DomainError(404, 'SECRETARIA_NOT_FOUND', 'Secretaria não encontrada.');
      return mapSecretaria(row, actor);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function create(actor, payload) {
    assertAdministrator(actor);
    try {
      const prisma = await getPrisma();
      const row = await prisma.secretaria.create({
        data: payload,
        select: SECRETARIA_SELECT,
      });
      return mapSecretaria(row, actor);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function update(actor, id, payload) {
    assertAdministrator(actor);
    try {
      const prisma = await getPrisma();
      const row = await prisma.secretaria.update({
        where: { id },
        data: payload,
        select: SECRETARIA_SELECT,
      });
      return mapSecretaria(row, actor);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function updateStatus(actor, id, ativo) {
    assertAdministrator(actor);
    return update(actor, id, { ativo });
  }

  async function addManager(actor, secretariaId, gestorId) {
    assertAdministrator(actor);
    try {
      const prisma = await getPrisma();
      const gestor = await prisma.usuario.findUnique({
        where: { id: gestorId },
        select: { id: true, perfil: true, ativo: true },
      });
      if (!gestor || gestor.perfil !== PERFIL_GESTOR || !gestor.ativo) {
        throw new DomainError(400, 'INVALID_SECRETARIA_MANAGER', 'Selecione um gestor ativo do sistema.');
      }

      await prisma.secretariaGestor.create({
        data: { secretariaId, gestorId },
      });
      return getById(actor, secretariaId);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function removeManager(actor, secretariaId, gestorId) {
    assertAdministrator(actor);
    try {
      const prisma = await getPrisma();
      await prisma.secretariaGestor.delete({
        where: { secretariaId_gestorId: { secretariaId, gestorId } },
      });
      return getById(actor, secretariaId);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  return Object.freeze({ addManager, create, getById, list, removeManager, update, updateStatus });
}

export const secretariasService = createSecretariasService();
