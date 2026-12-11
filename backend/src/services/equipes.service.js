import { getPrismaClient } from '../database/prisma.js';
import { DomainError } from '../errors/domainError.js';

const PERFIL_ADMINISTRADOR = 'ADMINISTRADOR';
const PERFIL_PROFESSOR = 'PROFESSOR';
const PERFIL_ESTUDANTE = 'ESTUDANTE';
const TEAM_SELECT = {
  id: true,
  nome: true,
  descricao: true,
  orientadorId: true,
  projetoLegadoId: true,
  createdAt: true,
  orientador: { select: { id: true, nome: true, perfil: true } },
  membros: {
    select: {
      id: true,
      funcao: true,
      dataEntrada: true,
      dataSaida: true,
      usuario: { select: { id: true, nome: true, perfil: true, ativo: true } },
    },
    orderBy: { dataEntrada: 'asc' },
  },
  _count: { select: { propostas: true } },
};

function mapDatabaseError(error) {
  if (error instanceof DomainError) return error;
  if (error?.code === 'P2002') {
    return new DomainError(409, 'TEAM_MEMBERSHIP_CONFLICT', 'O vínculo já existe para esta equipe.');
  }
  if (error?.code === 'P2025') {
    return new DomainError(404, 'TEAM_NOT_FOUND', 'Equipe não encontrada.');
  }
  if (error?.code === 'P2034') {
    return new DomainError(409, 'TEAM_STATE_CONFLICT', 'A equipe foi alterada em paralelo. Atualize e tente novamente.');
  }
  return new DomainError(503, 'TEAM_UNAVAILABLE', 'Não foi possível acessar as equipes.');
}

function assertCanUseTeams(actor) {
  if (!actor?.id || ![PERFIL_ADMINISTRADOR, PERFIL_PROFESSOR, PERFIL_ESTUDANTE].includes(actor.perfil)) {
    throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Seu perfil não pode gerenciar equipes.');
  }
}

function visibleWhere(actor) {
  if (actor.perfil === PERFIL_ADMINISTRADOR) return {};
  if (actor.perfil === PERFIL_PROFESSOR) {
    return { OR: [{ orientadorId: actor.id }, { orientadorId: null }] };
  }
  return { membros: { some: { usuarioId: actor.id, dataSaida: null } } };
}

async function findVisibleTeam(prisma, actor, id) {
  return prisma.equipe.findFirst({
    where: { id, ...visibleWhere(actor) },
    select: TEAM_SELECT,
  });
}

function isActiveMember(team, userId) {
  return team.membros.some((member) => member.usuario.id === userId && member.dataSaida === null);
}

export function createEquipesService({ getPrisma = getPrismaClient } = {}) {
  async function list(actor, { page, pageSize, search }) {
    assertCanUseTeams(actor);
    const where = {
      ...visibleWhere(actor),
      ...(search ? { nome: { contains: search, mode: 'insensitive' } } : {}),
    };
    try {
      const prisma = await getPrisma();
      const [equipes, total] = await Promise.all([
        prisma.equipe.findMany({
          where,
          select: TEAM_SELECT,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.equipe.count({ where }),
      ]);
      return {
        equipes,
        pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
      };
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function getById(actor, id) {
    assertCanUseTeams(actor);
    try {
      const prisma = await getPrisma();
      const team = await findVisibleTeam(prisma, actor, id);
      if (!team) throw new DomainError(404, 'TEAM_NOT_FOUND', 'Equipe não encontrada.');
      return team;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function create(actor, payload) {
    assertCanUseTeams(actor);
    try {
      const prisma = await getPrisma();
      const team = await prisma.equipe.create({
        data: {
          ...payload,
          orientadorId: actor.perfil === PERFIL_PROFESSOR ? actor.id : null,
          ...(actor.perfil === PERFIL_ESTUDANTE
            ? {
              membros: {
                create: {
                  usuarioId: actor.id,
                  funcao: PERFIL_ESTUDANTE,
                },
              },
            }
            : {}),
        },
        select: TEAM_SELECT,
      });
      return team;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function update(actor, id, payload) {
    assertCanUseTeams(actor);
    try {
      const prisma = await getPrisma();
      const team = await findVisibleTeam(prisma, actor, id);
      if (!team) throw new DomainError(404, 'TEAM_NOT_FOUND', 'Equipe não encontrada.');
      if (actor.perfil === PERFIL_PROFESSOR && team.orientadorId !== actor.id) {
        throw new DomainError(403, 'TEAM_FORBIDDEN', 'O Professor só pode editar equipes que orienta.');
      }
      if (actor.perfil === PERFIL_ESTUDANTE && !isActiveMember(team, actor.id)) {
        throw new DomainError(403, 'TEAM_FORBIDDEN', 'Somente integrantes ativos podem editar a equipe.');
      }
      return await prisma.equipe.update({
        where: { id },
        data: payload,
        select: TEAM_SELECT,
      });
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function candidates(actor, { perfil, search }) {
    if (![PERFIL_ADMINISTRADOR, PERFIL_PROFESSOR].includes(actor?.perfil)) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente Administrador ou Professor pode consultar candidatos.');
    }
    try {
      const prisma = await getPrisma();
      return prisma.usuario.findMany({
        where: {
          perfil,
          ativo: true,
          ...(search ? { nome: { contains: search, mode: 'insensitive' } } : {}),
        },
        select: { id: true, nome: true, perfil: true },
        orderBy: { nome: 'asc' },
        take: 50,
      });
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function assignAdvisor(actor, id, requestedAdvisorId) {
    if (![PERFIL_ADMINISTRADOR, PERFIL_PROFESSOR].includes(actor?.perfil)) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente Administrador ou Professor pode vincular orientadores.');
    }
    if (actor.perfil === PERFIL_ADMINISTRADOR && !requestedAdvisorId) {
      throw new DomainError(400, 'TEAM_ADVISOR_REQUIRED', 'Cada equipe deve manter um Professor orientador.');
    }
    try {
      const prisma = await getPrisma();
      const team = await findVisibleTeam(prisma, actor, id);
      if (!team) throw new DomainError(404, 'TEAM_NOT_FOUND', 'Equipe não encontrada.');

      const orientadorId = actor.perfil === PERFIL_PROFESSOR ? actor.id : requestedAdvisorId;
      if (actor.perfil === PERFIL_PROFESSOR && team.orientadorId && team.orientadorId !== actor.id) {
        throw new DomainError(403, 'TEAM_ADVISOR_CONFLICT', 'A equipe já possui outro orientador.');
      }
      if (orientadorId) {
        const professor = await prisma.usuario.findUnique({
          where: { id: orientadorId },
          select: { perfil: true, ativo: true },
        });
        if (!professor || professor.perfil !== PERFIL_PROFESSOR || !professor.ativo) {
          throw new DomainError(400, 'INVALID_ADVISOR', 'Selecione um Professor ativo.');
        }
      }
      if (actor.perfil === PERFIL_PROFESSOR) {
        const result = await prisma.equipe.updateMany({
          where: { id, OR: [{ orientadorId: null }, { orientadorId: actor.id }] },
          data: { orientadorId },
        });
        if (result.count !== 1) {
          throw new DomainError(409, 'TEAM_ADVISOR_CONFLICT', 'Outro Professor vinculou-se à equipe simultaneamente.');
        }
        return getById(actor, id);
      }
      return await prisma.equipe.update({
        where: { id },
        data: { orientadorId },
        select: TEAM_SELECT,
      });
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function addMember(actor, id, usuarioId) {
    if (![PERFIL_ADMINISTRADOR, PERFIL_PROFESSOR].includes(actor?.perfil)) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente Administrador ou Professor pode vincular estudantes à equipe.');
    }
    try {
      const prisma = await getPrisma();
      const team = await findVisibleTeam(prisma, actor, id);
      if (!team) throw new DomainError(404, 'TEAM_NOT_FOUND', 'Equipe não encontrada.');
      if (actor.perfil === PERFIL_PROFESSOR && team.orientadorId !== actor.id) {
        throw new DomainError(403, 'TEAM_FORBIDDEN', 'O Professor só pode gerenciar membros de equipes que orienta.');
      }

      const student = await prisma.usuario.findUnique({
        where: { id: usuarioId },
        select: { id: true, perfil: true, ativo: true },
      });
      if (!student || student.perfil !== PERFIL_ESTUDANTE || !student.ativo) {
        throw new DomainError(400, 'INVALID_TEAM_MEMBER', 'Selecione um Estudante ativo.');
      }

      const submittedProposals = await prisma.proposta.findMany({
        where: { equipeId: id, status: { in: ['ENVIADA', 'EM_AVALIACAO', 'APROVADA', 'REPROVADA'] } },
        select: { desafioId: true },
      });
      if (submittedProposals.length && actor.perfil !== PERFIL_ADMINISTRADOR) {
        throw new DomainError(403, 'TEAM_COMPOSITION_ADMIN_REQUIRED', 'Após o envio de proposta, somente o Administrador pode alterar a composição da equipe.');
      }
      if (submittedProposals.length) {
        const competingProposal = await prisma.proposta.findFirst({
          where: {
            equipeId: { not: id },
            desafioId: { in: [...new Set(submittedProposals.map(({ desafioId }) => desafioId))] },
            status: { in: ['ENVIADA', 'EM_AVALIACAO'] },
            equipe: { membros: { some: { usuarioId, dataSaida: null } } },
          },
          select: { id: true },
        });
        if (competingProposal) {
          throw new DomainError(409, 'STUDENT_COMPETING_TEAM', 'O Estudante já integra outra equipe com proposta submetida para o mesmo desafio.');
        }
      }

      const existing = await prisma.membroEquipe.findUnique({
        where: { equipeId_usuarioId: { equipeId: id, usuarioId } },
        select: { id: true, dataSaida: true },
      });
      if (existing?.dataSaida === null) {
        throw new DomainError(409, 'TEAM_MEMBER_EXISTS', 'O Estudante já integra esta equipe.');
      }
      if (existing) {
        await prisma.membroEquipe.update({
          where: { id: existing.id },
          data: { dataEntrada: new Date(), dataSaida: null, funcao: PERFIL_ESTUDANTE },
        });
      } else {
        await prisma.membroEquipe.create({
          data: { equipeId: id, usuarioId, funcao: PERFIL_ESTUDANTE },
        });
      }
      return getById(actor, id);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function removeMember(actor, id, usuarioId) {
    assertCanUseTeams(actor);
    try {
      const prisma = await getPrisma();
      const team = await findVisibleTeam(prisma, actor, id);
      if (!team) throw new DomainError(404, 'TEAM_NOT_FOUND', 'Equipe não encontrada.');
      const canManageTeam = actor.perfil === PERFIL_ADMINISTRADOR ||
        (actor.perfil === PERFIL_PROFESSOR && team.orientadorId === actor.id);
      const canLeaveOwnTeam = actor.perfil === PERFIL_ESTUDANTE && usuarioId === actor.id;
      if (!canManageTeam && !canLeaveOwnTeam) {
        throw new DomainError(403, 'TEAM_FORBIDDEN', 'Você não pode remover este integrante.');
      }
      const hasSubmittedProposal = await prisma.proposta.findFirst({
        where: { equipeId: id, status: { in: ['ENVIADA', 'EM_AVALIACAO', 'APROVADA', 'REPROVADA'] } },
        select: { id: true },
      });
      if (hasSubmittedProposal && actor.perfil !== PERFIL_ADMINISTRADOR) {
        throw new DomainError(403, 'TEAM_COMPOSITION_ADMIN_REQUIRED', 'Após o envio de proposta, somente o Administrador pode alterar a composição da equipe.');
      }
      const result = await prisma.membroEquipe.updateMany({
        where: { equipeId: id, usuarioId, dataSaida: null },
        data: { dataSaida: new Date() },
      });
      if (result.count !== 1) throw new DomainError(404, 'TEAM_MEMBER_NOT_FOUND', 'Integrante ativo não encontrado.');
      return getById(actor, id);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  return Object.freeze({
    addMember,
    assignAdvisor,
    candidates,
    create,
    getById,
    list,
    removeMember,
    update,
  });
}

export const equipesService = createEquipesService();
