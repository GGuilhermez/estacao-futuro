import { getPrismaClient } from '../database/prisma.js';
import { DomainError } from '../errors/domainError.js';
import { logPrismaQueryFailure } from '../middlewares/requestContext.middleware.js';

const PERFIL_ADMINISTRADOR = 'ADMINISTRADOR';
const PERFIL_GESTOR = 'GESTOR';
const PERFIS_PUBLICOS = new Set(['PROFESSOR', 'ESTUDANTE']);
const CHALLENGE_SELECT = {
  id: true,
  titulo: true,
  descricao: true,
  problema: true,
  objetivo: true,
  secretariaId: true,
  criadoPor: true,
  status: true,
  dataAbertura: true,
  dataEncerramento: true,
  observacaoRevisao: true,
  createdAt: true,
  updatedAt: true,
  secretaria: {
    select: { id: true, nome: true, ativo: true },
  },
  criador: {
    select: { id: true, nome: true, perfil: true },
  },
  _count: { select: { propostas: true } },
};
const FINAL_STATUSES = new Set(['ENCERRADO', 'CANCELADO', 'ARQUIVADO']);

function mapDatabaseError(error) {
  if (error instanceof DomainError) return error;
  if (error?.code === 'P2002') {
    return new DomainError(409, 'CHALLENGE_CONFLICT', 'O desafio conflita com um registro existente.');
  }
  if (error?.code === 'P2025') {
    return new DomainError(404, 'CHALLENGE_NOT_FOUND', 'Desafio não encontrado.');
  }
  if (error?.code === 'P2034') {
    return new DomainError(409, 'CHALLENGE_STATE_CONFLICT', 'O desafio foi alterado em paralelo. Atualize e tente novamente.');
  }
  return new DomainError(503, 'CHALLENGE_UNAVAILABLE', 'Não foi possível acessar os desafios.');
}

function ensureCanRead(actor) {
  if (!actor?.id || ![PERFIL_ADMINISTRADOR, PERFIL_GESTOR, ...PERFIS_PUBLICOS].includes(actor.perfil)) {
    throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Seu perfil não pode consultar desafios.');
  }
}

function canManageChallenges(actor) {
  return actor.perfil === PERFIL_ADMINISTRADOR || actor.perfil === PERFIL_GESTOR;
}

function scopeFor(actor) {
  if (actor.perfil === PERFIL_GESTOR) {
    return { criadoPor: actor.id };
  }
  if (PERFIS_PUBLICOS.has(actor.perfil)) return { status: 'ABERTO' };
  return {};
}

function toPrismaDates(payload) {
  const result = { ...payload };
  for (const field of ['dataAbertura', 'dataEncerramento']) {
    if (typeof result[field] === 'string') {
      result[field] = new Date(`${result[field]}T00:00:00.000Z`);
    }
  }
  return result;
}

function dateOnly(value) {
  return value instanceof Date ? value.toISOString().slice(0, 10) : null;
}

function appendChallengeEvent(history, actorId, event, detail = null) {
  const timestamp = new Date().toISOString();
  const entry = `[${timestamp}] ${event} — usuário ${actorId}${detail ? `: ${detail}` : ''}`;
  return history ? `${history}\n\n${entry}` : entry;
}

function assertDatesAreOrdered(challenge) {
  const start = dateOnly(challenge.dataAbertura);
  const end = dateOnly(challenge.dataEncerramento);
  if (start && end && start > end) {
    throw new DomainError(400, 'INVALID_CHALLENGE_DATES', 'A data de encerramento deve ser igual ou posterior à abertura.');
  }
}

export function challengeAcceptsProposals(challenge, today = new Date().toISOString().slice(0, 10)) {
  if (!challenge || challenge.status !== 'ABERTO') return false;
  const start = dateOnly(challenge.dataAbertura);
  const end = dateOnly(challenge.dataEncerramento);
  return (!start || today >= start) && (!end || today <= end);
}

export function createDesafiosService({ getPrisma = getPrismaClient } = {}) {
  async function list(actor, filters) {
    ensureCanRead(actor);
    const visibility = scopeFor(actor);
    if (PERFIS_PUBLICOS.has(actor.perfil) && filters.status && filters.status !== 'ABERTO') {
      return {
        desafios: [],
        pagination: { page: filters.page, pageSize: filters.pageSize, total: 0, totalPages: 0 },
      };
    }
    const where = {
      ...visibility,
      ...(filters.secretariaId ? { secretariaId: filters.secretariaId } : {}),
      ...(filters.status && !PERFIS_PUBLICOS.has(actor.perfil) ? { status: filters.status } : {}),
      ...(filters.search
        ? { OR: [
          { titulo: { contains: filters.search, mode: 'insensitive' } },
          { descricao: { contains: filters.search, mode: 'insensitive' } },
          { problema: { contains: filters.search, mode: 'insensitive' } },
        ] }
        : {}),
    };
    try {
      const prisma = await getPrisma();
      const [desafios, total] = await Promise.all([
        prisma.desafio.findMany({
          where,
          select: CHALLENGE_SELECT,
          orderBy: { updatedAt: 'desc' },
          skip: (filters.page - 1) * filters.pageSize,
          take: filters.pageSize,
        }),
        prisma.desafio.count({ where }),
      ]);
      return {
        desafios,
        pagination: {
          page: filters.page,
          pageSize: filters.pageSize,
          total,
          totalPages: Math.ceil(total / filters.pageSize),
        },
      };
    } catch (error) {
      logPrismaQueryFailure(error, { model: 'Desafio', operation: 'findMany/count' });
      throw mapDatabaseError(error);
    }
  }

  async function getById(actor, id) {
    ensureCanRead(actor);
    const where = { id, ...scopeFor(actor) };
    try {
      const prisma = await getPrisma();
      const challenge = await prisma.desafio.findFirst({
        where,
        select: CHALLENGE_SELECT,
      });
      if (!challenge) throw new DomainError(404, 'CHALLENGE_NOT_FOUND', 'Desafio não encontrado.');
      return challenge;
    } catch (error) {
      logPrismaQueryFailure(error, { model: 'Desafio', operation: 'findFirst' });
      throw mapDatabaseError(error);
    }
  }

  async function assertSecretaryAccess(prisma, actor, secretariaId, { requireActive = false } = {}) {
    const where = {
      id: secretariaId,
      ...(requireActive ? { ativo: true } : {}),
      ...(actor.perfil === PERFIL_GESTOR
        ? { desafios: { some: { criadoPor: actor.id } } }
        : {}),
    };
    const secretaria = await prisma.secretaria.findFirst({
      where,
      select: { id: true },
    });
    if (!secretaria) {
      throw new DomainError(403, 'SECRETARIA_FORBIDDEN', 'A secretaria não está autorizada para este perfil.');
    }
  }

  async function create(actor, payload) {
    if (!canManageChallenges(actor)) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente Administrador ou Gestor pode cadastrar desafios.');
    }
    assertDatesAreOrdered({
      dataAbertura: payload.dataAbertura ? new Date(`${payload.dataAbertura}T00:00:00.000Z`) : null,
      dataEncerramento: payload.dataEncerramento ? new Date(`${payload.dataEncerramento}T00:00:00.000Z`) : null,
    });
    try {
      const prisma = await getPrisma();
      await assertSecretaryAccess(prisma, actor, payload.secretariaId, { requireActive: true });
      return await prisma.desafio.create({
        data: {
          ...toPrismaDates(payload),
          criadoPor: actor.id,
          status: 'RASCUNHO',
        },
        select: CHALLENGE_SELECT,
      });
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function update(actor, id, payload) {
    if (!canManageChallenges(actor)) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente Administrador ou Gestor pode alterar desafios.');
    }
    try {
      const prisma = await getPrisma();
      const current = await prisma.desafio.findFirst({
        where: { id, ...scopeFor(actor) },
        select: CHALLENGE_SELECT,
      });
      if (!current) throw new DomainError(404, 'CHALLENGE_NOT_FOUND', 'Desafio não encontrado.');
      if (FINAL_STATUSES.has(current.status)) {
        throw new DomainError(409, 'CHALLENGE_FINAL', 'Um desafio encerrado, cancelado ou arquivado não pode ser editado.');
      }
      if (actor.perfil === PERFIL_GESTOR && current.status !== 'RASCUNHO') {
        throw new DomainError(403, 'CHALLENGE_REVIEW_LOCKED', 'O Gestor só pode editar rascunhos da sua secretaria.');
      }
      if (payload.secretariaId) {
        await assertSecretaryAccess(prisma, actor, payload.secretariaId, { requireActive: true });
      }
      const next = {
        ...current,
        ...payload,
        dataAbertura: payload.dataAbertura === undefined
          ? current.dataAbertura
          : payload.dataAbertura ? new Date(`${payload.dataAbertura}T00:00:00.000Z`) : null,
        dataEncerramento: payload.dataEncerramento === undefined
          ? current.dataEncerramento
          : payload.dataEncerramento ? new Date(`${payload.dataEncerramento}T00:00:00.000Z`) : null,
      };
      assertDatesAreOrdered(next);
      return await prisma.desafio.update({
        where: { id },
        data: { ...toPrismaDates(payload), updatedAt: new Date() },
        select: CHALLENGE_SELECT,
      });
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function submitForReview(actor, id) {
    if (actor?.perfil !== PERFIL_GESTOR) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente o Gestor pode submeter um desafio para revisão.');
    }
    try {
      const prisma = await getPrisma();
      const challenge = await prisma.desafio.findFirst({
        where: { id, ...scopeFor(actor) },
        select: { id: true, status: true, secretariaId: true, observacaoRevisao: true, updatedAt: true },
      });
      if (!challenge) throw new DomainError(404, 'CHALLENGE_NOT_FOUND', 'Desafio não encontrado.');
      if (challenge.status !== 'RASCUNHO') {
        throw new DomainError(409, 'CHALLENGE_STATE_CONFLICT', 'Somente rascunhos podem ser submetidos para revisão.');
      }
      const result = await prisma.desafio.updateMany({
        where: { id, status: 'RASCUNHO', updatedAt: challenge.updatedAt },
        data: { status: 'EM_REVISAO', observacaoRevisao: appendChallengeEvent(challenge.observacaoRevisao, actor.id, 'Desafio submetido para revisão'), updatedAt: new Date() },
      });
      if (result.count !== 1) throw new DomainError(409, 'CHALLENGE_STATE_CONFLICT', 'O desafio foi alterado em paralelo.');
      return getById(actor, id);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function publish(actor, id) {
    if (actor?.perfil !== PERFIL_ADMINISTRADOR) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente o Administrador pode publicar desafios.');
    }
    try {
      const prisma = await getPrisma();
      const challenge = await prisma.desafio.findUnique({
        where: { id },
        select: { id: true, status: true, dataAbertura: true, dataEncerramento: true, observacaoRevisao: true, updatedAt: true },
      });
      if (!challenge) throw new DomainError(404, 'CHALLENGE_NOT_FOUND', 'Desafio não encontrado.');
      if (!['RASCUNHO', 'EM_REVISAO'].includes(challenge.status)) {
        throw new DomainError(409, 'CHALLENGE_STATE_CONFLICT', 'Somente rascunhos ou desafios em revisão podem ser publicados.');
      }
      assertDatesAreOrdered(challenge);
      const result = await prisma.desafio.updateMany({
        where: { id, status: { in: ['RASCUNHO', 'EM_REVISAO'] }, updatedAt: challenge.updatedAt },
        data: { status: 'ABERTO', observacaoRevisao: appendChallengeEvent(challenge.observacaoRevisao, actor.id, 'Desafio publicado'), updatedAt: new Date() },
      });
      if (result.count !== 1) throw new DomainError(409, 'CHALLENGE_STATE_CONFLICT', 'O desafio foi alterado em paralelo.');
      return getById(actor, id);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function returnForChanges(actor, id, observacao) {
    if (actor?.perfil !== PERFIL_ADMINISTRADOR) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente o Administrador pode devolver um desafio para ajustes.');
    }
    try {
      const prisma = await getPrisma();
      const challenge = await prisma.desafio.findUnique({ where: { id }, select: { observacaoRevisao: true, updatedAt: true } });
      if (!challenge) throw new DomainError(404, 'CHALLENGE_NOT_FOUND', 'Desafio não encontrado.');
      const result = await prisma.desafio.updateMany({
        where: { id, status: 'EM_REVISAO', updatedAt: challenge.updatedAt },
        data: { status: 'RASCUNHO', observacaoRevisao: appendChallengeEvent(challenge.observacaoRevisao, actor.id, 'Devolvido para ajustes', observacao), updatedAt: new Date() },
      });
      if (result.count !== 1) {
        const exists = await prisma.desafio.findUnique({ where: { id }, select: { id: true } });
        if (!exists) throw new DomainError(404, 'CHALLENGE_NOT_FOUND', 'Desafio não encontrado.');
        throw new DomainError(409, 'CHALLENGE_STATE_CONFLICT', 'Somente desafios em revisão podem voltar para ajustes.');
      }
      return getById(actor, id);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function close(actor, id) {
    if (actor?.perfil !== PERFIL_ADMINISTRADOR) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente o Administrador pode decidir o encerramento de desafios.');
    }
    try {
      const prisma = await getPrisma();
      const challenge = await prisma.desafio.findFirst({
        where: { id, ...scopeFor(actor) },
        select: { id: true, status: true, observacaoRevisao: true, updatedAt: true },
      });
      if (!challenge) throw new DomainError(404, 'CHALLENGE_NOT_FOUND', 'Desafio não encontrado.');
      if (challenge.status !== 'ABERTO') {
        throw new DomainError(409, 'CHALLENGE_STATE_CONFLICT', 'Somente desafios abertos podem ser encerrados.');
      }
      const result = await prisma.desafio.updateMany({
        where: { id, status: 'ABERTO', updatedAt: challenge.updatedAt },
        data: { status: 'ENCERRADO', observacaoRevisao: appendChallengeEvent(challenge.observacaoRevisao, actor.id, 'Desafio encerrado'), updatedAt: new Date() },
      });
      if (result.count !== 1) throw new DomainError(409, 'CHALLENGE_STATE_CONFLICT', 'O desafio foi alterado em paralelo.');
      return getById(actor, id);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function requestDecision(actor, id, { acao, justificativa }) {
    if (actor?.perfil !== PERFIL_GESTOR) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente o Representante Público pode solicitar o encerramento ou cancelamento.');
    }
    try {
      const prisma = await getPrisma();
      const challenge = await prisma.desafio.findFirst({
        where: { id, ...scopeFor(actor) },
        select: { id: true, status: true, observacaoRevisao: true, updatedAt: true },
      });
      if (!challenge) throw new DomainError(404, 'CHALLENGE_NOT_FOUND', 'Desafio não encontrado.');
      if (FINAL_STATUSES.has(challenge.status)) {
        throw new DomainError(409, 'CHALLENGE_STATE_CONFLICT', 'Desafios encerrados, cancelados ou arquivados não aceitam solicitações.');
      }
      if (acao === 'ENCERRAR' && challenge.status !== 'ABERTO') throw new DomainError(409, 'CHALLENGE_STATE_CONFLICT', 'Somente desafios abertos podem ter encerramento solicitado.');
      const event = acao === 'CANCELAR' ? 'Solicitação de cancelamento encaminhada ao Administrador' : 'Solicitação de encerramento encaminhada ao Administrador';
      const result = await prisma.desafio.updateMany({
        where: { id, status: challenge.status, updatedAt: challenge.updatedAt },
        data: { observacaoRevisao: appendChallengeEvent(challenge.observacaoRevisao, actor.id, event, justificativa), updatedAt: new Date() },
      });
      if (result.count !== 1) throw new DomainError(409, 'CHALLENGE_STATE_CONFLICT', 'O desafio foi alterado em paralelo.');
      return getById(actor, id);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function cancel(actor, id, justificativa) {
    if (actor?.perfil !== PERFIL_ADMINISTRADOR) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente o Administrador pode decidir o cancelamento de desafios.');
    }
    try {
      const prisma = await getPrisma();
      const challenge = await prisma.desafio.findUnique({
        where: { id },
        select: { id: true, status: true, observacaoRevisao: true, updatedAt: true },
      });
      if (!challenge) throw new DomainError(404, 'CHALLENGE_NOT_FOUND', 'Desafio não encontrado.');
      if (FINAL_STATUSES.has(challenge.status)) throw new DomainError(409, 'CHALLENGE_STATE_CONFLICT', 'O desafio já está em uma situação final.');
      const result = await prisma.desafio.updateMany({
        where: { id, status: challenge.status, updatedAt: challenge.updatedAt },
        data: { status: 'CANCELADO', observacaoRevisao: appendChallengeEvent(challenge.observacaoRevisao, actor.id, 'Desafio cancelado por decisão administrativa', justificativa), updatedAt: new Date() },
      });
      if (result.count !== 1) throw new DomainError(409, 'CHALLENGE_STATE_CONFLICT', 'O desafio foi alterado em paralelo.');
      return getById(actor, id);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  return Object.freeze({
    cancel,
    close,
    create,
    getById,
    list,
    publish,
    requestDecision,
    returnForChanges,
    submitForReview,
    update,
  });
}

export const desafiosService = createDesafiosService();
