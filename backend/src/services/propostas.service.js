import { getPrismaClient } from '../database/prisma.js';
import { DomainError } from '../errors/domainError.js';
import { challengeAcceptsProposals } from './desafios.service.js';
import { logPrismaQueryFailure } from '../middlewares/requestContext.middleware.js';

const PERFIL_ADMINISTRADOR = 'ADMINISTRADOR';
const PERFIL_GESTOR = 'GESTOR';
const PERFIL_PROFESSOR = 'PROFESSOR';
const PERFIL_ESTUDANTE = 'ESTUDANTE';
const PROPOSAL_FIELDS = [
  'titulo',
  'problema',
  'solucao',
  'justificativa',
  'objetivos',
  'metodologia',
  'resultadosEsperados',
];
const PROPOSAL_SELECT = {
  id: true,
  desafioId: true,
  equipeId: true,
  titulo: true,
  problema: true,
  solucao: true,
  justificativa: true,
  objetivos: true,
  metodologia: true,
  resultadosEsperados: true,
  versao: true,
  status: true,
  criadoPor: true,
  createdAt: true,
  updatedAt: true,
  desafio: { select: { id: true, titulo: true, status: true, secretaria: { select: { id: true, nome: true } } } },
  equipe: { select: { id: true, nome: true, orientador: { select: { id: true, nome: true } } } },
  criador: { select: { id: true, nome: true } },
  avaliacoes: {
    orderBy: [{ ciclo: 'desc' }, { revisao: 'desc' }],
    take: 1,
    select: { resultado: true, statusRevisao: true, justificativaAjustes: true, prazoAjustes: true, ciclo: true },
  },
};

function mapDatabaseError(error) {
  if (error instanceof DomainError) return error;
  if (error?.code === 'P2002') {
    return new DomainError(409, 'PROPOSAL_CONFLICT', 'A alteração conflita com outra versão da proposta.');
  }
  if (error?.code === 'P2025') {
    return new DomainError(404, 'PROPOSAL_NOT_FOUND', 'Proposta não encontrada.');
  }
  if (error?.code === 'P2034') {
    return new DomainError(409, 'PROPOSAL_STATE_CONFLICT', 'A proposta foi alterada em paralelo. Atualize e tente novamente.');
  }
  return new DomainError(503, 'PROPOSAL_UNAVAILABLE', 'Não foi possível acessar as propostas.');
}

function assertProfile(actor) {
  if (!actor?.id || ![PERFIL_ADMINISTRADOR, PERFIL_GESTOR, PERFIL_PROFESSOR, PERFIL_ESTUDANTE].includes(actor.perfil)) {
    throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Seu perfil não pode acessar propostas.');
  }
}

function scopeConditions(actor) {
  if (actor.perfil === PERFIL_GESTOR) {
    return [{ desafio: { criadoPor: actor.id } }];
  }
  if (actor.perfil === PERFIL_PROFESSOR) {
    return [{ equipe: { orientadorId: actor.id } }];
  }
  if (actor.perfil === PERFIL_ESTUDANTE) {
    return [{ equipe: { membros: { some: { usuarioId: actor.id, dataSaida: null } } } }];
  }
  return [];
}

function canSubmitOnDate(challenge) {
  return challengeAcceptsProposals(challenge);
}

function canEditAfterPublication(proposal) {
  const decision = proposal.avaliacoes?.[0];
  if (decision?.statusRevisao !== 'PUBLICADA' || decision.resultado !== 'NECESSITA_AJUSTES') return null;
  if (!decision.prazoAjustes) return false;
  const deadline = new Date(decision.prazoAjustes).toISOString().slice(0, 10);
  return new Date().toISOString().slice(0, 10) <= deadline;
}

async function assertTeamProposalLimits(transaction, { equipeId, desafioId, propostaId = null, enforceLimit = true }) {
  const duplicateForChallenge = await transaction.proposta.findFirst({
    where: { equipeId, desafioId, ...(propostaId ? { id: { not: propostaId } } : {}) },
    select: { id: true },
  });
  if (duplicateForChallenge) {
    throw new DomainError(409, 'TEAM_CHALLENGE_PROPOSAL_EXISTS', 'Esta equipe já possui uma proposta para este desafio.');
  }

  if (!enforceLimit) return;
  const activeCount = await transaction.proposta.count({
    where: { equipeId, status: { in: ['ENVIADA', 'EM_AVALIACAO'] }, ...(propostaId ? { id: { not: propostaId } } : {}) },
  });
  if (activeCount >= 2) {
    throw new DomainError(409, 'TEAM_ACTIVE_PROPOSAL_LIMIT', 'A equipe já possui duas propostas submetidas.');
  }
}

function snapshotData(proposal, actorId) {
  return {
    propostaId: proposal.id,
    numero: proposal.versao,
    titulo: proposal.titulo,
    problema: proposal.problema,
    solucao: proposal.solucao,
    justificativa: proposal.justificativa,
    objetivos: proposal.objetivos,
    metodologia: proposal.metodologia,
    resultadosEsperados: proposal.resultadosEsperados,
    status: proposal.status,
    alteradoPor: actorId,
  };
}

async function assertActiveTeamMembership(prisma, teamId, userId) {
  const membership = await prisma.membroEquipe.findFirst({
    where: { equipeId: teamId, usuarioId: userId, dataSaida: null },
    select: { id: true },
  });
  if (!membership) {
    throw new DomainError(403, 'TEAM_MEMBERSHIP_REQUIRED', 'A proposta deve pertencer a uma equipe da qual você é integrante ativo.');
  }
}

async function findVisibleProposal(prisma, actor, id) {
  const conditions = [{ id }, ...scopeConditions(actor)];
  return prisma.proposta.findFirst({
    where: { AND: conditions },
    select: PROPOSAL_SELECT,
  });
}

export function createPropostasService({ getPrisma = getPrismaClient } = {}) {
  async function list(actor, filters) {
    assertProfile(actor);
    const conditions = [
      ...scopeConditions(actor),
      ...(filters.status ? [{ status: filters.status }] : []),
      ...(filters.desafioId ? [{ desafioId: filters.desafioId }] : []),
      ...(filters.equipeId ? [{ equipeId: filters.equipeId }] : []),
      ...(filters.search
        ? [{ OR: [
          { titulo: { contains: filters.search, mode: 'insensitive' } },
          { problema: { contains: filters.search, mode: 'insensitive' } },
        ] }]
        : []),
    ];
    const where = { AND: conditions };
    try {
      const prisma = await getPrisma();
      const [propostas, total] = await Promise.all([
        prisma.proposta.findMany({
          where,
          select: PROPOSAL_SELECT,
          orderBy: { updatedAt: 'desc' },
          skip: (filters.page - 1) * filters.pageSize,
          take: filters.pageSize,
        }),
        prisma.proposta.count({ where }),
      ]);
      return {
        propostas,
        pagination: { page: filters.page, pageSize: filters.pageSize, total, totalPages: Math.ceil(total / filters.pageSize) },
      };
    } catch (error) {
      logPrismaQueryFailure(error, { model: 'Proposta', operation: 'findMany/count' });
      throw mapDatabaseError(error);
    }
  }

  async function getById(actor, id) {
    assertProfile(actor);
    try {
      const prisma = await getPrisma();
      const proposal = await findVisibleProposal(prisma, actor, id);
      if (!proposal) throw new DomainError(404, 'PROPOSAL_NOT_FOUND', 'Proposta não encontrada.');
      return proposal;
    } catch (error) {
      logPrismaQueryFailure(error, { model: 'Proposta', operation: 'findFirst' });
      throw mapDatabaseError(error);
    }
  }

  async function create(actor, payload) {
    if (actor?.perfil !== PERFIL_ESTUDANTE) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente Estudantes podem criar propostas acadêmicas.');
    }
    try {
      const prisma = await getPrisma();
      return await prisma.$transaction(async (transaction) => {
        const [challenge, team] = await Promise.all([
          transaction.desafio.findUnique({
            where: { id: payload.desafioId },
            select: { id: true, status: true, dataAbertura: true, dataEncerramento: true },
          }),
          transaction.equipe.findUnique({
            where: { id: payload.equipeId },
            select: { id: true, orientadorId: true, desafioId: true, estado: true },
          }),
        ]);
        if (!challenge) throw new DomainError(404, 'CHALLENGE_NOT_FOUND', 'Desafio não encontrado.');
        if (!team) throw new DomainError(404, 'TEAM_NOT_FOUND', 'Equipe não encontrada.');
        if (team.estado === 'ENCERRADA') throw new DomainError(409, 'TEAM_CLOSED', 'Equipes encerradas nÃ£o podem apresentar propostas.');
        if (team.desafioId && team.desafioId !== challenge.id) throw new DomainError(409, 'TEAM_CHALLENGE_MISMATCH', 'A proposta deve estar vinculada ao desafio da equipe.');
        if (!team.orientadorId) throw new DomainError(409, 'TEAM_ADVISOR_REQUIRED', 'A equipe precisa de um Professor orientador antes de criar uma proposta.');
        if (!canSubmitOnDate(challenge)) {
          throw new DomainError(409, 'CHALLENGE_NOT_OPEN', 'O desafio não está recebendo propostas nesta data.');
        }
        await assertActiveTeamMembership(transaction, team.id, actor.id);
        await assertTeamProposalLimits(transaction, { equipeId: team.id, desafioId: challenge.id, enforceLimit: false });

        const proposal = await transaction.proposta.create({
          data: {
            ...Object.fromEntries(PROPOSAL_FIELDS.map((field) => [field, payload[field] ?? null])),
            desafioId: payload.desafioId,
            equipeId: payload.equipeId,
            criadoPor: actor.id,
            versao: 1,
            status: 'RASCUNHO',
          },
          select: PROPOSAL_SELECT,
        });
        await transaction.propostaVersao.create({
          data: snapshotData(proposal, actor.id),
        });
        return proposal;
      }, { isolationLevel: 'Serializable' });
    } catch (error) {
      logPrismaQueryFailure(error, { model: 'Proposta/PropostaVersao', operation: '$transaction(create + initial version)' });
      throw mapDatabaseError(error);
    }
  }

  async function update(actor, id, payload) {
    if (actor?.perfil !== PERFIL_ESTUDANTE) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente estudantes podem editar propostas das equipes em que participam.');
    }
    try {
      const prisma = await getPrisma();
      return await prisma.$transaction(async (transaction) => {
        const proposal = await transaction.proposta.findUnique({
          where: { id },
          select: { ...PROPOSAL_SELECT },
        });
        if (!proposal) throw new DomainError(404, 'PROPOSAL_NOT_FOUND', 'Proposta não encontrada.');
        await assertActiveTeamMembership(transaction, proposal.equipeId, actor.id);
        if (proposal.status !== 'RASCUNHO') {
          throw new DomainError(409, 'PROPOSAL_SUBMITTED', 'Uma proposta enviada não pode ser editada.');
        }
        const adjustmentWindow = canEditAfterPublication(proposal);
        if (adjustmentWindow === false) {
          throw new DomainError(409, 'ADJUSTMENT_DEADLINE_EXPIRED', 'O prazo específico para ajustes expirou ou não foi definido.');
        }
        if (adjustmentWindow === null && !canSubmitOnDate(proposal.desafio)) {
          throw new DomainError(409, 'CHALLENGE_NOT_OPEN', 'O desafio não está recebendo alterações nesta data.');
        }
        const updated = await transaction.proposta.update({
          where: { id },
          data: { ...payload, versao: { increment: 1 }, updatedAt: new Date() },
          select: PROPOSAL_SELECT,
        });
        await transaction.propostaVersao.create({
          data: snapshotData(updated, actor.id),
        });
        return updated;
      }, { isolationLevel: 'Serializable' });
    } catch (error) {
      logPrismaQueryFailure(error, { model: 'Proposta/PropostaVersao', operation: '$transaction(update + version)' });
      throw mapDatabaseError(error);
    }
  }

  async function submit(actor, id) {
    if (actor?.perfil !== PERFIL_ESTUDANTE) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente Estudantes podem enviar propostas.');
    }
    try {
      const prisma = await getPrisma();
      return await prisma.$transaction(async (transaction) => {
        const proposal = await transaction.proposta.findUnique({
          where: { id },
          select: { ...PROPOSAL_SELECT },
        });
        if (!proposal) throw new DomainError(404, 'PROPOSAL_NOT_FOUND', 'Proposta não encontrada.');
        await assertActiveTeamMembership(transaction, proposal.equipeId, actor.id);
        if (proposal.status !== 'RASCUNHO') {
          throw new DomainError(409, 'PROPOSAL_STATE_CONFLICT', 'Somente rascunhos podem ser enviados.');
        }
        const adjustmentWindow = canEditAfterPublication(proposal);
        if (adjustmentWindow === false) {
          throw new DomainError(409, 'ADJUSTMENT_DEADLINE_EXPIRED', 'O prazo específico para ajustes expirou ou não foi definido.');
        }
        if (adjustmentWindow === null && !canSubmitOnDate(proposal.desafio)) {
          throw new DomainError(409, 'CHALLENGE_NOT_OPEN', 'O desafio não está recebendo propostas nesta data.');
        }
        await assertTeamProposalLimits(transaction, { equipeId: proposal.equipeId, desafioId: proposal.desafioId, propostaId: proposal.id });
        const competingTeamProposal = await transaction.proposta.findFirst({
          where: {
            desafioId: proposal.desafioId,
            equipeId: { not: proposal.equipeId },
            status: { in: ['ENVIADA', 'EM_AVALIACAO'] },
            equipe: { membros: { some: { usuarioId: actor.id, dataSaida: null } } },
          },
          select: { id: true },
        });
        if (competingTeamProposal) {
          throw new DomainError(409, 'STUDENT_COMPETING_TEAM', 'O Estudante já participa de outra equipe com proposta submetida para este desafio.');
        }
        const updated = await transaction.proposta.update({
          where: { id },
          data: { status: 'ENVIADA', versao: { increment: 1 }, updatedAt: new Date() },
          select: PROPOSAL_SELECT,
        });
        await transaction.propostaVersao.create({
          data: snapshotData(updated, actor.id),
        });
        return updated;
      }, { isolationLevel: 'Serializable' });
    } catch (error) {
      logPrismaQueryFailure(error, { model: 'Proposta/PropostaVersao', operation: '$transaction(submit + version)' });
      throw mapDatabaseError(error);
    }
  }

  async function listVersions(actor, id) {
    assertProfile(actor);
    try {
      const prisma = await getPrisma();
      const proposal = await findVisibleProposal(prisma, actor, id);
      if (!proposal) throw new DomainError(404, 'PROPOSAL_NOT_FOUND', 'Proposta não encontrada.');
      return prisma.propostaVersao.findMany({
        where: { propostaId: id },
        select: {
          id: true,
          numero: true,
          titulo: true,
          problema: true,
          solucao: true,
          justificativa: true,
          objetivos: true,
          metodologia: true,
          resultadosEsperados: true,
          status: true,
          alteradoPor: true,
          createdAt: true,
          autor: { select: { id: true, nome: true } },
        },
        orderBy: { numero: 'desc' },
      });
    } catch (error) {
      logPrismaQueryFailure(error, { model: 'PropostaVersao', operation: 'findMany' });
      throw mapDatabaseError(error);
    }
  }

  return Object.freeze({ create, getById, list, listVersions, submit, update });
}

export const propostasService = createPropostasService();
