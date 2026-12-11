import { getPrismaClient } from '../database/prisma.js';
import { DomainError } from '../errors/domainError.js';

const PROFILES = new Set(['ADMINISTRADOR', 'GESTOR', 'PROFESSOR', 'ESTUDANTE']);
const PROJECT_SELECT = {
  id: true,
  orientadorId: true,
  proposta: { select: { equipe: { select: { orientadorId: true, membros: { where: { dataSaida: null }, select: { usuarioId: true } } } } } },
};

function mapError(error) {
  if (error instanceof DomainError) return error;
  if (error?.code === 'P2002') return new DomainError(409, 'WORKFLOW_CONFLICT', 'O registro conflita com outro item do projeto.');
  if (error?.code === 'P2025') return new DomainError(404, 'WORKFLOW_NOT_FOUND', 'Registro não encontrado.');
  return new DomainError(503, 'WORKFLOW_UNAVAILABLE', 'Não foi possível acessar os dados do projeto.');
}

function projectScope(actor) {
  if (actor.perfil === 'GESTOR') return { proposta: { desafio: { criadoPor: actor.id } } };
  if (actor.perfil === 'PROFESSOR') return { OR: [{ orientadorId: actor.id }, { proposta: { equipe: { orientadorId: actor.id } } }] };
  if (actor.perfil === 'ESTUDANTE') return { proposta: { equipe: { membros: { some: { usuarioId: actor.id, dataSaida: null } } } } };
  return {};
}

function assertActor(actor) {
  if (!actor?.id || !PROFILES.has(actor.perfil)) throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Seu perfil não pode acessar este projeto.');
}

function asDate(value) {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

function appendDeliveryHistory(history, actor, previousStatus, nextStatus, feedback) {
  const changed = previousStatus !== nextStatus;
  const action = changed ? `Situação alterada de ${previousStatus} para ${nextStatus}` : 'Feedback registrado';
  const entry = `[${new Date().toISOString()}] ${action} — usuário ${actor.id}${feedback ? `\n${feedback}` : ''}`;
  return history ? `${history}\n\n${entry}` : entry;
}

const DELIVERY_HISTORY_HEADER = /^\[(?<dataHora>\d{4}-\d{2}-\d{2}T[^\]\r\n]+)\]\s+(?<acao>.*?)\s+—\s+usuário\s+(?<usuarioId>[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*$/gimu;
const PROFILE_LABELS = Object.freeze({
  ADMINISTRADOR: 'Administrador Institucional',
  GESTOR: 'Representante Público',
  PROFESSOR: 'Professor',
  ESTUDANTE: 'Estudante',
});
const UUID_PATTERN = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/giu;

function parseDeliveryHistory(history) {
  if (!history) return [];
  const headers = [...history.matchAll(DELIVERY_HISTORY_HEADER)];
  if (!headers.length) {
    return [{ dataHora: null, acao: 'Registro anterior', feedback: history.replace(UUID_PATTERN, '[identificador omitido]'), usuarioId: null }];
  }

  const entries = [];
  const prefix = history.slice(0, headers[0].index).trim();
  if (prefix) {
    entries.push({ dataHora: null, acao: 'Registro anterior', feedback: prefix.replace(UUID_PATTERN, '[identificador omitido]'), usuarioId: null });
  }

  headers.forEach((header, index) => {
    let start = header.index + header[0].length;
    if (history[start] === '\n') start += 1;
    const end = headers[index + 1]?.index ?? history.length;
    const feedback = history.slice(start, end).replace(/\n{2}$/, '');
    entries.push({
      dataHora: header.groups.dataHora,
      acao: header.groups.acao,
      feedback: feedback.replace(UUID_PATTERN, '[identificador omitido]'),
      usuarioId: header.groups.usuarioId,
    });
  });

  return entries;
}

async function presentDeliveryHistory(prisma, deliveries) {
  const parsed = deliveries.map((delivery) => parseDeliveryHistory(delivery.observacoes));
  const userIds = [...new Set(parsed.flat().map((entry) => entry.usuarioId).filter(Boolean))];
  const users = userIds.length
    ? await prisma.usuario.findMany({
      where: { id: { in: userIds } },
      select: { id: true, nome: true, perfil: true },
    })
    : [];
  const usersById = new Map(users.map((user) => [user.id.toLowerCase(), user]));

  return deliveries.map((delivery, index) => {
    const { observacoes: _observacoes, ...publicDelivery } = delivery;
    return {
      ...publicDelivery,
      historicoFeedback: parsed[index].map(({ usuarioId, ...entry }) => {
        const user = usuarioId ? usersById.get(usuarioId.toLowerCase()) : null;
        return {
          ...entry,
          responsavel: user
            ? { nome: user.nome, perfil: PROFILE_LABELS[user.perfil] || 'Perfil não informado' }
            : null,
        };
      }),
    };
  });
}

export function createProjectWorkflowsService({ getPrisma = getPrismaClient } = {}) {
  async function findProject(prisma, actor, projectId) {
    assertActor(actor);
    const project = await prisma.projeto.findFirst({ where: { AND: [{ id: projectId }, projectScope(actor)] }, select: PROJECT_SELECT });
    if (!project) throw new DomainError(404, 'PROJECT_NOT_FOUND', 'Projeto não encontrado.');
    return project;
  }

  async function findStage(prisma, actor, stageId) {
    const stage = await prisma.etapaProjeto.findUnique({ where: { id: stageId }, select: { id: true, projetoId: true } });
    if (!stage) throw new DomainError(404, 'STAGE_NOT_FOUND', 'Etapa não encontrada.');
    await findProject(prisma, actor, stage.projetoId);
    return stage;
  }

  function isProjectMember(project, userId) {
    return project.orientadorId === userId ||
      project.proposta?.equipe.orientadorId === userId ||
      project.proposta?.equipe.membros.some((member) => member.usuarioId === userId);
  }

  async function assertEditor(prisma, actor, projectId, profiles = ['ADMINISTRADOR', 'GESTOR', 'PROFESSOR']) {
    if (!profiles.includes(actor.perfil)) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Seu perfil não pode gerenciar este projeto.');
    }
    return findProject(prisma, actor, projectId);
  }

  async function assertResponsible(prisma, project, responsibleId, profiles = ['PROFESSOR', 'ESTUDANTE']) {
    if (!responsibleId) return;
    const user = await prisma.usuario.findUnique({ where: { id: responsibleId }, select: { id: true, ativo: true, perfil: true } });
    if (!user?.ativo || !profiles.includes(user.perfil) || !isProjectMember(project, user.id)) {
      throw new DomainError(400, 'INVALID_PROJECT_RESPONSIBLE', 'O responsável deve ser um Professor ou Estudante ativo vinculado ao projeto.');
    }
  }

  async function listStages(actor, projectId) {
    try {
      const prisma = await getPrisma();
      await findProject(prisma, actor, projectId);
      return prisma.etapaProjeto.findMany({ where: { projetoId: projectId }, include: { responsavel: { select: { id: true, nome: true } }, entregas: { select: { id: true, titulo: true, status: true, dataEnvio: true, updatedAt: true } } }, orderBy: { ordem: 'asc' } });
    } catch (error) { throw mapError(error); }
  }

  async function createStage(actor, projectId, payload) {
    try {
      const prisma = await getPrisma();
      const project = await assertEditor(prisma, actor, projectId, ['ADMINISTRADOR', 'PROFESSOR']);
      await assertResponsible(prisma, project, payload.responsavelId);
      return await prisma.etapaProjeto.create({ data: {
        projetoId: projectId,
        titulo: payload.titulo,
        descricao: payload.descricao,
        ordem: payload.ordem,
        dataInicio: asDate(payload.dataInicio),
        dataPrazo: asDate(payload.dataPrazo),
        responsavelId: payload.responsavelId,
      }, include: { responsavel: { select: { id: true, nome: true } } } });
    } catch (error) { throw mapError(error); }
  }

  async function updateStage(actor, stageId, payload) {
    try {
      const prisma = await getPrisma();
      const stage = await prisma.etapaProjeto.findUnique({ where: { id: stageId }, select: { id: true, projetoId: true } });
      if (!stage) throw new DomainError(404, 'STAGE_NOT_FOUND', 'Etapa não encontrada.');
      const project = await assertEditor(prisma, actor, stage.projetoId, ['ADMINISTRADOR', 'PROFESSOR']);
      if (Object.hasOwn(payload, 'responsavelId')) await assertResponsible(prisma, project, payload.responsavelId);
      const data = { ...payload };
      for (const field of ['dataInicio', 'dataPrazo', 'dataConclusao']) if (Object.hasOwn(data, field)) data[field] = asDate(data[field]);
      return prisma.etapaProjeto.update({ where: { id: stageId }, data, include: { responsavel: { select: { id: true, nome: true } } } });
    } catch (error) { throw mapError(error); }
  }

  async function listDeliveries(actor, projectId) {
    try {
      const prisma = await getPrisma();
      await findProject(prisma, actor, projectId);
      const deliveries = await prisma.entregaProjeto.findMany({ where: { etapa: { projetoId: projectId } }, include: { etapa: { select: { id: true, titulo: true, projetoId: true } }, remetente: { select: { id: true, nome: true } } }, orderBy: { createdAt: 'desc' } });
      return presentDeliveryHistory(prisma, deliveries);
    } catch (error) { throw mapError(error); }
  }

  async function createDelivery(actor, stageId, payload) {
    if (actor?.perfil !== 'ESTUDANTE') throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente integrantes Estudantes podem registrar entregas.');
    try {
      const prisma = await getPrisma();
      const stage = await findStage(prisma, actor, stageId);
      const project = await findProject(prisma, actor, stage.projetoId);
      if (!project.proposta?.equipe.membros.some((member) => member.usuarioId === actor.id)) {
        throw new DomainError(403, 'TEAM_MEMBERSHIP_REQUIRED', 'Você deve ser integrante ativo da equipe do projeto para enviar uma entrega.');
      }
      const delivery = await prisma.entregaProjeto.create({ data: { etapaId: stageId, titulo: payload.titulo, descricao: payload.descricao, status: 'ENVIADA', enviadoPor: actor.id, dataEnvio: new Date() }, include: { etapa: { select: { id: true, titulo: true } }, remetente: { select: { id: true, nome: true } } } });
      return (await presentDeliveryHistory(prisma, [delivery]))[0];
    } catch (error) { throw mapError(error); }
  }

  async function updateDelivery(actor, deliveryId, payload) {
    try {
      const prisma = await getPrisma();
      const delivery = await prisma.entregaProjeto.findUnique({ where: { id: deliveryId }, select: { id: true, status: true, observacoes: true, updatedAt: true, etapa: { select: { projetoId: true } } } });
      if (!delivery) throw new DomainError(404, 'DELIVERY_NOT_FOUND', 'Entrega não encontrada.');
      await assertEditor(prisma, actor, delivery.etapa.projetoId, ['ADMINISTRADOR', 'PROFESSOR']);
      const nextStatus = payload.status ?? delivery.status;
      const feedback = payload.observacoes?.trim() || null;
      if (nextStatus === delivery.status && !feedback) {
        throw new DomainError(400, 'DELIVERY_FEEDBACK_REQUIRED', 'Informe um feedback ou altere a situação da entrega.');
      }
      const saved = await prisma.entregaProjeto.updateMany({
        where: { id: deliveryId, status: delivery.status, updatedAt: delivery.updatedAt },
        data: {
          status: nextStatus,
          observacoes: appendDeliveryHistory(delivery.observacoes, actor, delivery.status, nextStatus, feedback),
          updatedAt: new Date(),
        },
      });
      if (saved.count !== 1) throw new DomainError(409, 'WORKFLOW_CONFLICT', 'A entrega foi atualizada em paralelo. Recarregue o histórico antes de registrar outro feedback.');
      const updatedDelivery = await prisma.entregaProjeto.findUnique({ where: { id: deliveryId }, include: { etapa: { select: { id: true, titulo: true } }, remetente: { select: { id: true, nome: true } } } });
      return (await presentDeliveryHistory(prisma, [updatedDelivery]))[0];
    } catch (error) { throw mapError(error); }
  }

  async function listIndicators(actor, projectId) {
    try {
      const prisma = await getPrisma();
      await findProject(prisma, actor, projectId);
      return prisma.indicadorImpacto.findMany({ where: { projetoId: projectId }, orderBy: { nome: 'asc' } });
    } catch (error) { throw mapError(error); }
  }

  async function createIndicator(actor, projectId, payload) {
    try {
      const prisma = await getPrisma();
      await assertEditor(prisma, actor, projectId);
      return prisma.indicadorImpacto.create({ data: { ...payload, projetoId: projectId } });
    } catch (error) { throw mapError(error); }
  }

  async function updateIndicator(actor, indicatorId, payload) {
    try {
      const prisma = await getPrisma();
      const item = await prisma.indicadorImpacto.findUnique({ where: { id: indicatorId }, select: { id: true, projetoId: true } });
      if (!item) throw new DomainError(404, 'INDICATOR_NOT_FOUND', 'Indicador não encontrado.');
      await assertEditor(prisma, actor, item.projetoId);
      return prisma.indicadorImpacto.update({ where: { id: indicatorId }, data: payload });
    } catch (error) { throw mapError(error); }
  }

  async function getPilot(actor, projectId) {
    try {
      const prisma = await getPrisma();
      await findProject(prisma, actor, projectId);
      return prisma.projetoPiloto.findUnique({ where: { projetoId: projectId }, include: { responsavel: { select: { id: true, nome: true } } } });
    } catch (error) { throw mapError(error); }
  }

  async function savePilot(actor, projectId, payload) {
    try {
      const prisma = await getPrisma();
      const project = await assertEditor(prisma, actor, projectId);
      await assertResponsible(prisma, project, payload.responsavelId, ['ADMINISTRADOR', 'GESTOR', 'PROFESSOR']);
      const data = { ...payload };
      for (const field of ['dataInicio', 'dataFim']) if (Object.hasOwn(data, field)) data[field] = asDate(data[field]);
      return prisma.projetoPiloto.upsert({ where: { projetoId: projectId }, create: { ...data, projetoId: projectId }, update: data, include: { responsavel: { select: { id: true, nome: true } } } });
    } catch (error) { throw mapError(error); }
  }

  async function getMemory(actor, projectId) {
    try {
      const prisma = await getPrisma();
      await findProject(prisma, actor, projectId);
      return prisma.memoriaInstitucional.findUnique({ where: { projetoId: projectId }, include: { registrador: { select: { id: true, nome: true } } } });
    } catch (error) { throw mapError(error); }
  }

  async function saveMemory(actor, projectId, payload) {
    try {
      const prisma = await getPrisma();
      await assertEditor(prisma, actor, projectId);
      return prisma.memoriaInstitucional.upsert({ where: { projetoId: projectId }, create: { ...payload, projetoId: projectId, registradoPor: actor.id }, update: { ...payload, registradoPor: actor.id }, include: { registrador: { select: { id: true, nome: true } } } });
    } catch (error) { throw mapError(error); }
  }

  return Object.freeze({ createDelivery, createIndicator, createStage, getMemory, getPilot, listDeliveries, listIndicators, listStages, saveMemory, savePilot, updateDelivery, updateIndicator, updateStage });
}

export const projectWorkflowsService = createProjectWorkflowsService();
