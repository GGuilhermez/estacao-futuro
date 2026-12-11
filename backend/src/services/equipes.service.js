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
  desafioId: true,
  estado: true,
  projetoLegadoId: true,
  createdAt: true,
  orientador: { select: { id: true, nome: true, perfil: true } },
  desafio: { select: { id: true, titulo: true, status: true, dataAbertura: true, dataEncerramento: true } },
  membros: {
    select: {
      id: true,
      funcao: true,
      dataEntrada: true,
      dataSaida: true,
      usuario: { select: { id: true, nome: true, perfil: true } },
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
    return { orientadorId: actor.id };
  }
  return { membros: { some: { usuarioId: actor.id, dataSaida: null } } };
}

async function findVisibleTeam(prisma, actor, id) {
  return prisma.equipe.findFirst({
    where: { id, ...visibleWhere(actor) },
    select: TEAM_SELECT,
  });
}

function challengeIsAvailable(challenge, today = new Date().toISOString().slice(0, 10)) {
  if (challenge?.status !== 'ABERTO') return false;
  const opening = challenge.dataAbertura instanceof Date ? challenge.dataAbertura.toISOString().slice(0, 10) : null;
  const closing = challenge.dataEncerramento instanceof Date ? challenge.dataEncerramento.toISOString().slice(0, 10) : null;
  return (!opening || today >= opening) && (!closing || today <= closing);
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
    if (![PERFIL_ADMINISTRADOR, PERFIL_PROFESSOR].includes(actor?.perfil)) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente Administrador ou Professor pode cadastrar equipes.');
    }
    if (!payload?.desafioId) throw new DomainError(400, 'TEAM_CHALLENGE_REQUIRED', 'Vincule a equipe a um desafio público disponível.');
    const estudanteIds = payload.estudanteIds || [];
    if (!Array.isArray(estudanteIds) || estudanteIds.length > 5) throw new DomainError(400, 'TEAM_MEMBER_LIMIT', 'A equipe pode ter no máximo cinco estudantes.');
    if (new Set(estudanteIds).size !== estudanteIds.length) throw new DomainError(400, 'TEAM_MEMBER_DUPLICATE', 'Não repita estudantes na equipe.');
    if (actor.perfil === PERFIL_ADMINISTRADOR && !payload.orientadorId) throw new DomainError(400, 'TEAM_ADVISOR_REQUIRED', 'Selecione um Professor orientador.');
    if (actor.perfil === PERFIL_PROFESSOR && payload.orientadorId && payload.orientadorId !== actor.id) throw new DomainError(403, 'TEAM_ADVISOR_FORBIDDEN', 'Professor só pode cadastrar equipes sob sua própria orientação.');
    try {
      const prisma = await getPrisma();
      return await prisma.$transaction(async (tx) => {
        const desafio = await tx.desafio.findUnique({ where: { id: payload.desafioId }, select: { id: true, status: true, dataAbertura: true, dataEncerramento: true } });
        if (!challengeIsAvailable(desafio)) throw new DomainError(409, 'CHALLENGE_NOT_AVAILABLE', 'Selecione um desafio aberto e dentro do prazo de inscrição.');
        const orientadorId = actor.perfil === PERFIL_PROFESSOR ? actor.id : payload.orientadorId;
        const professor = await tx.usuario.findUnique({ where: { id: orientadorId }, select: { id: true, perfil: true, ativo: true } });
        if (!professor || professor.perfil !== 'PROFESSOR' || !professor.ativo) throw new DomainError(400, 'INVALID_ADVISOR', 'Cada equipe precisa de um Professor orientador ativo.');
        const estudantes = estudanteIds.length ? await tx.usuario.findMany({ where: { id: { in: estudanteIds }, perfil: PERFIL_ESTUDANTE, ativo: true }, select: { id: true } }) : [];
        if (estudantes.length !== estudanteIds.length) throw new DomainError(400, 'INVALID_TEAM_MEMBER', 'Selecione somente estudantes ativos.');
        if (estudanteIds.length) {
          const conflict = await tx.membroEquipe.findFirst({ where: { usuarioId: { in: estudanteIds }, dataSaida: null, equipe: { desafioId: payload.desafioId } }, select: { id: true } });
          if (conflict) throw new DomainError(409, 'STUDENT_CHALLENGE_TEAM_EXISTS', 'Um estudante já integra outra equipe neste desafio.');
        }
        const team = await tx.equipe.create({ data: {
          nome: payload.nome, descricao: payload.descricao, desafioId: payload.desafioId,
          orientadorId, criadoPor: actor.id, atualizadoPor: actor.id,
          membros: { create: estudanteIds.map((usuarioId) => ({ usuarioId, funcao: PERFIL_ESTUDANTE })) },
        }, select: TEAM_SELECT });
        await tx.equipeHistorico.create({ data: { equipeId: team.id, autorId: actor.id, acao: 'CRIADA', detalhes: { nome: team.nome, desafioId: team.desafioId, orientadorId, estudanteIds } } });
        return team;
      }, { isolationLevel: 'Serializable' });
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async function update(actor, id, payload) {
    if (![PERFIL_ADMINISTRADOR, PERFIL_PROFESSOR].includes(actor?.perfil)) throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Estudantes nÃ£o podem alterar equipes.');
    try {
      const prisma = await getPrisma();
      return await prisma.$transaction(async (tx) => {
        const team = await findVisibleTeam(tx, actor, id);
        if (!team) throw new DomainError(404, 'TEAM_NOT_FOUND', 'Equipe nÃ£o encontrada.');
        if (team.estado !== 'ATIVA') throw new DomainError(409, 'TEAM_CLOSED', 'Equipe encerrada nÃ£o pode ser editada.');
        if (actor.perfil === PERFIL_PROFESSOR && team.orientadorId !== actor.id) throw new DomainError(403, 'TEAM_FORBIDDEN', 'Professor sÃ³ pode editar equipes sob sua orientaÃ§Ã£o.');
        if (actor.perfil === PERFIL_PROFESSOR && (payload.orientadorId || payload.desafioId || payload.estudanteIds)) throw new DomainError(403, 'TEAM_RESTRICTED_FIELD', 'Professor nÃ£o pode alterar orientador, desafio ou composiÃ§Ã£o.');
        if (payload.orientadorId || payload.estudanteIds) throw new DomainError(400, 'USE_TEAM_OPERATION', 'Use a operaÃ§Ã£o especÃ­fica para alterar orientador ou integrantes.');
        if (payload.desafioId && payload.desafioId !== team.desafioId) {
          const challenge = await tx.desafio.findUnique({ where: { id: payload.desafioId }, select: { id: true, status: true, dataAbertura: true, dataEncerramento: true } });
          if (!challengeIsAvailable(challenge)) throw new DomainError(409, 'CHALLENGE_NOT_AVAILABLE', 'O novo desafio precisa estar aberto e no prazo de inscriÃ§Ã£o.');
          if (team._count.propostas) throw new DomainError(409, 'TEAM_HAS_PROPOSALS', 'NÃ£o Ã© possÃ­vel trocar o desafio apÃ³s a criaÃ§Ã£o de propostas.');
        }
        const { estudanteIds: _estudanteIds, orientadorId: _orientadorId, ...data } = payload;
        const updated = await tx.equipe.update({ where: { id }, data: { ...data, atualizadoPor: actor.id }, select: TEAM_SELECT });
        await tx.equipeHistorico.create({ data: { equipeId: id, autorId: actor.id, acao: 'DADOS_ATUALIZADOS', detalhes: { antes: { nome: team.nome, descricao: team.descricao, desafioId: team.desafioId }, depois: data } } });
        return updated;
      }, { isolationLevel: 'Serializable' });
    } catch (error) { throw mapDatabaseError(error); }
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
    if (actor?.perfil !== PERFIL_ADMINISTRADOR) throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente Administrador pode alterar orientadores.');
    if (!requestedAdvisorId) throw new DomainError(400, 'TEAM_ADVISOR_REQUIRED', 'Cada equipe deve manter um Professor orientador.');
    try {
      const prisma = await getPrisma();
      return await prisma.$transaction(async (tx) => {
        const team = await findVisibleTeam(tx, actor, id);
        if (!team) throw new DomainError(404, 'TEAM_NOT_FOUND', 'Equipe nÃ£o encontrada.');
        const professor = await tx.usuario.findUnique({ where: { id: requestedAdvisorId }, select: { perfil: true, ativo: true } });
        if (!professor || professor.perfil !== 'PROFESSOR' || !professor.ativo) throw new DomainError(400, 'INVALID_ADVISOR', 'Selecione um Professor ativo.');
        const updated = await tx.equipe.update({ where: { id }, data: { orientadorId: requestedAdvisorId, atualizadoPor: actor.id }, select: TEAM_SELECT });
        await tx.equipeHistorico.create({ data: { equipeId: id, autorId: actor.id, acao: 'ORIENTADOR_ALTERADO', detalhes: { anterior: team.orientadorId, novo: requestedAdvisorId } } });
        return updated;
      }, { isolationLevel: 'Serializable' });
    } catch (error) { throw mapDatabaseError(error); }
  }
  async function addMember(actor, id, usuarioId) {
    if (![PERFIL_ADMINISTRADOR, PERFIL_PROFESSOR].includes(actor?.perfil)) throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente Administrador ou Professor pode alterar integrantes.');
    try {
      const prisma = await getPrisma();
      const currentTeam = await findVisibleTeam(prisma, actor, id);
      if (!currentTeam) throw new DomainError(404, 'TEAM_NOT_FOUND', 'Team not found.');
      const submittedProposals = await prisma.proposta.findMany({ where: { equipeId: id, status: { in: ['ENVIADA', 'EM_AVALIACAO', 'APROVADA', 'REPROVADA'] } }, select: { id: true } });
      if (submittedProposals.length && actor.perfil !== PERFIL_ADMINISTRADOR) throw new DomainError(403, 'TEAM_COMPOSITION_ADMIN_REQUIRED', 'Only an administrator can alter a submitted team.');
      return await prisma.$transaction(async (tx) => {
        const team = await findVisibleTeam(tx, actor, id);
        if (!team) throw new DomainError(404, 'TEAM_NOT_FOUND', 'Equipe nÃ£o encontrada.');
        if (team.estado !== 'ATIVA') throw new DomainError(409, 'TEAM_CLOSED', 'Equipe encerrada nÃ£o pode ser alterada.');
        if (actor.perfil === PERFIL_PROFESSOR && team.orientadorId !== actor.id) throw new DomainError(403, 'TEAM_FORBIDDEN', 'Professor sÃ³ pode gerenciar as prÃ³prias equipes.');
        const submitted = await tx.proposta.findFirst({ where: { equipeId: id, status: { in: ['ENVIADA', 'EM_AVALIACAO', 'APROVADA', 'REPROVADA'] } }, select: { id: true } });
        if (submitted && actor.perfil !== PERFIL_ADMINISTRADOR) throw new DomainError(403, 'TEAM_COMPOSITION_ADMIN_REQUIRED', 'Somente Administrador pode alterar composiÃ§Ã£o apÃ³s o envio de proposta.');
        const current = team.membros.filter((member) => member.dataSaida === null);
        const existing = current.find((member) => member.usuario.id === usuarioId);
        if (existing) throw new DomainError(409, 'TEAM_MEMBER_EXISTS', 'Estudante jÃ¡ integra esta equipe.');
        if (current.length >= 5) throw new DomainError(409, 'TEAM_MEMBER_LIMIT', 'A equipe pode ter no mÃ¡ximo cinco estudantes.');
        const student = await tx.usuario.findUnique({ where: { id: usuarioId }, select: { id: true, perfil: true, ativo: true } });
        if (!student || student.perfil !== PERFIL_ESTUDANTE || !student.ativo) throw new DomainError(400, 'INVALID_TEAM_MEMBER', 'Selecione um Estudante ativo.');
        if (team.desafioId) {
          const conflict = await tx.membroEquipe.findFirst({ where: { usuarioId, dataSaida: null, equipeId: { not: id }, equipe: { desafioId: team.desafioId } }, select: { id: true } });
          if (conflict) throw new DomainError(409, 'STUDENT_CHALLENGE_TEAM_EXISTS', 'O estudante jÃ¡ integra outra equipe neste desafio.');
        }
        const prior = await tx.membroEquipe.findUnique({ where: { equipeId_usuarioId: { equipeId: id, usuarioId } }, select: { id: true } });
        if (prior) await tx.membroEquipe.update({ where: { id: prior.id }, data: { dataEntrada: new Date(), dataSaida: null, funcao: PERFIL_ESTUDANTE } });
        else await tx.membroEquipe.create({ data: { equipeId: id, usuarioId, funcao: PERFIL_ESTUDANTE } });
        await tx.equipe.update({ where: { id }, data: { atualizadoPor: actor.id } });
        await tx.equipeHistorico.create({ data: { equipeId: id, autorId: actor.id, acao: 'INTEGRANTE_ADICIONADO', detalhes: { usuarioId } } });
        return findVisibleTeam(tx, actor, id);
      }, { isolationLevel: 'Serializable' });
    } catch (error) { throw mapDatabaseError(error); }
  }
  async function removeMember(actor, id, usuarioId) {
    if (![PERFIL_ADMINISTRADOR, PERFIL_PROFESSOR].includes(actor?.perfil)) throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Estudantes nÃ£o podem alterar a composiÃ§Ã£o das equipes.');
    try {
      const prisma = await getPrisma();
      return await prisma.$transaction(async (tx) => {
        const team = await findVisibleTeam(tx, actor, id);
        if (!team) throw new DomainError(404, 'TEAM_NOT_FOUND', 'Equipe nÃ£o encontrada.');
        if (team.estado !== 'ATIVA') throw new DomainError(409, 'TEAM_CLOSED', 'Equipe encerrada nÃ£o pode ser alterada.');
        if (actor.perfil === PERFIL_PROFESSOR && team.orientadorId !== actor.id) throw new DomainError(403, 'TEAM_FORBIDDEN', 'Professor sÃ³ pode gerenciar as prÃ³prias equipes.');
        const hasSubmitted = await tx.proposta.findFirst({ where: { equipeId: id, status: { in: ['ENVIADA', 'EM_AVALIACAO', 'APROVADA', 'REPROVADA'] } }, select: { id: true } });
        if (hasSubmitted && actor.perfil !== PERFIL_ADMINISTRADOR) throw new DomainError(403, 'TEAM_COMPOSITION_ADMIN_REQUIRED', 'ApÃ³s o envio de proposta, somente o Administrador pode alterar a composiÃ§Ã£o.');
        const result = await tx.membroEquipe.updateMany({ where: { equipeId: id, usuarioId, dataSaida: null }, data: { dataSaida: new Date() } });
        if (result.count !== 1) throw new DomainError(404, 'TEAM_MEMBER_NOT_FOUND', 'Integrante ativo nÃ£o encontrado.');
        await tx.equipe.update({ where: { id }, data: { atualizadoPor: actor.id } });
        await tx.equipeHistorico.create({ data: { equipeId: id, autorId: actor.id, acao: 'INTEGRANTE_REMOVIDO', detalhes: { usuarioId } } });
        return findVisibleTeam(tx, actor, id);
      }, { isolationLevel: 'Serializable' });
    } catch (error) { throw mapDatabaseError(error); }
  }

  async function close(actor, id) {
    if (actor?.perfil !== PERFIL_ADMINISTRADOR) throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente Administrador pode encerrar equipes.');
    try {
      const prisma = await getPrisma();
      return await prisma.$transaction(async (tx) => {
        const team = await findVisibleTeam(tx, actor, id);
        if (!team) throw new DomainError(404, 'TEAM_NOT_FOUND', 'Equipe não encontrada.');
        if (team.estado === 'ENCERRADA') throw new DomainError(409, 'TEAM_CLOSED', 'A equipe já está encerrada.');
        const updated = await tx.equipe.update({ where: { id }, data: { estado: 'ENCERRADA', atualizadoPor: actor.id }, select: TEAM_SELECT });
        await tx.equipeHistorico.create({ data: { equipeId: id, autorId: actor.id, acao: 'ENCERRADA', detalhes: {} } });
        return updated;
      });
    } catch (error) { throw mapDatabaseError(error); }
  }
  return Object.freeze({
    addMember,
    assignAdvisor,
    candidates,
    close,
    create,
    getById,
    list,
    removeMember,
    update,
  });
}

export const equipesService = createEquipesService();
