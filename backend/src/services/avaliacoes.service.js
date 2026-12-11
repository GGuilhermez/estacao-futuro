import { getPrismaClient } from '../database/prisma.js';
import { DomainError } from '../errors/domainError.js';
import { logPrismaQueryFailure } from '../middlewares/requestContext.middleware.js';

const PERFIS = new Set(['ADMINISTRADOR', 'GESTOR', 'PROFESSOR', 'ESTUDANTE']);
const AVALIACAO_SELECT = {
  id: true,
  resultado: true,
  observacoes: true,
  justificativaAjustes: true,
  prazoAjustes: true,
  designacaoId: true,
  ciclo: true,
  revisao: true,
  statusRevisao: true,
  revisadaPor: true,
  dataRevisao: true,
  justificativaDevolucao: true,
  dataAvaliacao: true,
  proposta: { select: { id: true, titulo: true, status: true, equipe: { select: { id: true, nome: true } }, desafio: { select: { id: true, titulo: true } } } },
  avaliador: { select: { id: true, nome: true, perfil: true } },
  revisor: { select: { id: true, nome: true } },
  notas: { select: { id: true, nota: true, comentario: true, criterio: { select: { id: true, nome: true, peso: true } } } },
};

function mapError(error) {
  if (error instanceof DomainError) return error;
  if (error?.code === 'P2002') return new DomainError(409, 'EVALUATION_CONFLICT', 'A avaliação ou designação já existe neste ciclo.');
  if (error?.code === 'P2025') return new DomainError(404, 'EVALUATION_NOT_FOUND', 'Registro relacionado não encontrado.');
  if (error?.code === 'P2034') return new DomainError(409, 'EVALUATION_STATE_CONFLICT', 'O ciclo foi alterado em paralelo. Atualize e tente novamente.');
  return new DomainError(503, 'EVALUATION_UNAVAILABLE', 'Não foi possível consultar as avaliações.');
}

function assertProfile(actor) {
  if (!actor?.id || !PERFIS.has(actor.perfil)) throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Seu perfil não pode consultar avaliações.');
}

function scope(actor) {
  if (actor.perfil === 'GESTOR' || actor.perfil === 'PROFESSOR') return { avaliadorId: actor.id };
  if (actor.perfil === 'ESTUDANTE') {
    return {
      statusRevisao: 'PUBLICADA',
      proposta: { equipe: { membros: { some: { usuarioId: actor.id, dataSaida: null } } } },
    };
  }
  return {};
}

function latestFirst() {
  return [{ ciclo: 'desc' }, { revisao: 'desc' }];
}

export function createAvaliacoesService({ getPrisma = getPrismaClient } = {}) {
  async function list(actor, filters) {
    assertProfile(actor);
    const where = { AND: [scope(actor), ...(filters.resultado ? [{ resultado: filters.resultado }] : [])] };
    try {
      const prisma = await getPrisma();
      const [avaliacoes, total] = await Promise.all([
        prisma.avaliacao.findMany({ where, select: AVALIACAO_SELECT, orderBy: [{ ciclo: 'desc' }, { revisao: 'desc' }, { dataAvaliacao: 'desc' }], skip: (filters.page - 1) * filters.pageSize, take: filters.pageSize }),
        prisma.avaliacao.count({ where }),
      ]);
      return { avaliacoes, pagination: { page: filters.page, pageSize: filters.pageSize, total, totalPages: Math.ceil(total / filters.pageSize) } };
    } catch (error) { logPrismaQueryFailure(error, { model: 'Avaliacao', operation: 'findMany/count' }); throw mapError(error); }
  }

  async function listCriteria(actor) {
    assertProfile(actor);
    try {
      const prisma = await getPrisma();
      return prisma.criterioAvaliacao.findMany({ where: { ativo: true }, select: { id: true, nome: true, descricao: true, peso: true }, orderBy: { nome: 'asc' } });
    } catch (error) { logPrismaQueryFailure(error, { model: 'CriterioAvaliacao', operation: 'findMany' }); throw mapError(error); }
  }

  async function listAssignments(actor, filters) {
    assertProfile(actor);
    if (actor.perfil === 'ESTUDANTE') throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Estudantes não consultam designações de avaliação.');
    const where = actor.perfil === 'ADMINISTRADOR' ? {} : { avaliadorId: actor.id, ativa: true };
    try {
      const prisma = await getPrisma();
      const [designacoes, total] = await Promise.all([
        prisma.designacaoAvaliacao.findMany({
          where,
          include: {
            proposta: {
              select: {
                id: true, titulo: true, problema: true, solucao: true, justificativa: true, objetivos: true, status: true,
                equipe: { select: { id: true, nome: true, orientadorId: true, membros: { where: { dataSaida: null }, select: { usuarioId: true } } } },
                desafio: { select: { titulo: true } },
                avaliacoes: {
                  select: {
                    id: true, designacaoId: true, ciclo: true, revisao: true, resultado: true, statusRevisao: true,
                    justificativaDevolucao: true, dataAvaliacao: true,
                    notas: { select: { id: true, nota: true, comentario: true, criterio: { select: { id: true, nome: true, peso: true } } } },
                    avaliador: { select: { id: true, nome: true } },
                    revisor: { select: { id: true, nome: true } },
                  },
                },
              },
            },
            avaliador: { select: { id: true, nome: true, perfil: true } },
            autor: { select: { id: true, nome: true } },
          },
          orderBy: [{ ciclo: 'desc' }, { createdAt: 'desc' }],
          skip: (filters.page - 1) * filters.pageSize,
          take: filters.pageSize,
        }),
        prisma.designacaoAvaliacao.count({ where }),
      ]);
      return {
        designacoes: designacoes.map((item) => {
          const avaliacoes = item.proposta.avaliacoes.filter((registro) => registro.designacaoId === item.id).sort((a, b) => b.revisao - a.revisao);
          const avaliacao = avaliacoes[0] || null;
          const { avaliacoes: _historicoNaProposta, ...proposta } = item.proposta;
          return { ...item, proposta, avaliacao, historico: avaliacoes, concluida: Boolean(avaliacao && avaliacao.statusRevisao !== 'DEVOLVIDA') };
        }),
        pagination: { page: filters.page, pageSize: filters.pageSize, total, totalPages: Math.ceil(total / filters.pageSize) },
      };
    } catch (error) { logPrismaQueryFailure(error, { model: 'DesignacaoAvaliacao', operation: 'findMany/count' }); throw mapError(error); }
  }

  async function assign(actor, { propostaId, avaliadorId, justificativaSubstituicao }) {
    if (actor?.perfil !== 'ADMINISTRADOR') throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente Administrador Institucional pode designar avaliadores.');
    try {
      const prisma = await getPrisma();
      return await prisma.$transaction(async (tx) => {
        const [proposta, avaliador, ativa] = await Promise.all([
          tx.proposta.findUnique({ where: { id: propostaId }, select: { id: true, status: true, desafio: { select: { criadoPor: true } }, equipe: { select: { orientadorId: true, membros: { where: { dataSaida: null }, select: { usuarioId: true } } } } } }),
          tx.usuario.findUnique({ where: { id: avaliadorId }, select: { id: true, perfil: true, ativo: true } }),
          tx.designacaoAvaliacao.findFirst({ where: { propostaId, ativa: true }, orderBy: { ciclo: 'desc' } }),
        ]);
        if (!proposta) throw new DomainError(404, 'PROPOSAL_NOT_FOUND', 'Proposta não encontrada.');
        if (!avaliador?.ativo || !['PROFESSOR', 'GESTOR'].includes(avaliador.perfil)) throw new DomainError(400, 'INVALID_EVALUATOR', 'O avaliador deve ser um Professor ou Representante Público ativo.');
        if (!['ENVIADA', 'EM_AVALIACAO'].includes(proposta.status)) throw new DomainError(409, 'PROPOSAL_NOT_READY', 'Somente propostas enviadas podem ser designadas para avaliação.');
        if (avaliador.perfil === 'PROFESSOR' && (proposta.equipe.orientadorId === avaliador.id || proposta.equipe.membros.some((membro) => membro.usuarioId === avaliador.id))) {
          throw new DomainError(409, 'EVALUATOR_CONFLICT', 'O Professor não pode avaliar uma proposta da própria equipe.');
        }
        if (avaliador.perfil === 'GESTOR' && (proposta.equipe.orientadorId === avaliador.id || proposta.equipe.membros.some((membro) => membro.usuarioId === avaliador.id))) {
          throw new DomainError(409, 'EVALUATOR_CONFLICT', 'A representative connected to the team cannot evaluate its proposal.');
        }
        if (avaliador.perfil === 'GESTOR' && proposta.desafio?.criadoPor === avaliador.id) {
          throw new DomainError(409, 'EVALUATOR_CONFLICT', 'O Representante Público não pode avaliar um desafio que criou.');
        }

        let ciclo;
        if (ativa) {
          if (!justificativaSubstituicao) throw new DomainError(409, 'ACTIVE_DESIGNATION_EXISTS', 'Já existe avaliador ativo. Informe a justificativa para substituí-lo.');
          const avaliacaoExistente = await tx.avaliacao.findFirst({ where: { designacaoId: ativa.id }, select: { id: true } });
          if (avaliacaoExistente) throw new DomainError(409, 'EVALUATION_ALREADY_SUBMITTED', 'Uma avaliação já foi enviada; revise-a antes de substituir o avaliador.');
          if (ativa.avaliadorId === avaliador.id) throw new DomainError(409, 'SAME_EVALUATOR', 'Selecione outro avaliador para substituir a designação.');
          ciclo = ativa.ciclo;
          await tx.designacaoAvaliacao.update({ where: { id: ativa.id }, data: { ativa: false, justificativaSubstituicao } });
        } else {
          const ultimaAvaliacao = await tx.avaliacao.findFirst({
            where: { propostaId },
            orderBy: latestFirst(),
            select: { resultado: true, statusRevisao: true },
          });
          if (ultimaAvaliacao && (ultimaAvaliacao.statusRevisao !== 'PUBLICADA' || ultimaAvaliacao.resultado !== 'NECESSITA_AJUSTES')) {
            throw new DomainError(409, 'EVALUATION_CYCLE_NOT_READY', 'Um novo ciclo só pode começar após a publicação de Necessita ajustes.');
          }
          const ultima = await tx.designacaoAvaliacao.findFirst({ where: { propostaId }, orderBy: { ciclo: 'desc' }, select: { ciclo: true } });
          ciclo = (ultima?.ciclo || 0) + 1;
        }
        const designacao = await tx.designacaoAvaliacao.create({
          data: { propostaId, avaliadorId, designadoPor: actor.id, ciclo, ativa: true },
          include: { proposta: { select: { id: true, titulo: true } }, avaliador: { select: { id: true, nome: true, perfil: true } }, autor: { select: { id: true, nome: true } } },
        });
        if (proposta.status === 'ENVIADA') await tx.proposta.update({ where: { id: propostaId }, data: { status: 'EM_AVALIACAO' } });
        return designacao;
      }, { isolationLevel: 'Serializable' });
    } catch (error) { throw mapError(error); }
  }

  async function evaluate(actor, payload) {
    if (!actor?.id || !['PROFESSOR', 'GESTOR'].includes(actor.perfil)) throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente Professor ou Representante Público designado pode avaliar propostas.');
    try {
      const prisma = await getPrisma();
      return await prisma.$transaction(async (tx) => {
        const designacao = await tx.designacaoAvaliacao.findFirst({
          where: { propostaId: payload.propostaId, avaliadorId: actor.id, ativa: true },
          include: {
            proposta: {
              select: {
                status: true,
                desafio: { select: { criadoPor: true } },
                equipe: {
                  select: {
                    orientadorId: true,
                    membros: { where: { dataSaida: null }, select: { usuarioId: true } },
                  },
                },
              },
            },
          },
        });
        if (!designacao) throw new DomainError(403, 'EVALUATION_NOT_ASSIGNED', 'Não existe uma designação válida para esta proposta.');
        if (designacao.proposta.status !== 'EM_AVALIACAO') throw new DomainError(409, 'PROPOSAL_STATE_CONFLICT', 'A proposta não está em avaliação.');
        if (actor.perfil === 'PROFESSOR' && (designacao.proposta.equipe.orientadorId === actor.id || designacao.proposta.equipe.membros.some((membro) => membro.usuarioId === actor.id))) {
          throw new DomainError(409, 'EVALUATOR_CONFLICT', 'O Professor não pode avaliar uma proposta da própria equipe.');
        }
        if (actor.perfil === 'GESTOR' && (designacao.proposta.equipe.orientadorId === actor.id || designacao.proposta.equipe.membros.some((membro) => membro.usuarioId === actor.id))) {
          throw new DomainError(409, 'EVALUATOR_CONFLICT', 'A representative connected to the team cannot evaluate its proposal.');
        }
        if (actor.perfil === 'GESTOR' && designacao.proposta.desafio?.criadoPor === actor.id) {
          throw new DomainError(409, 'EVALUATOR_CONFLICT', 'O Representante Público não pode avaliar um desafio que criou.');
        }
        const anterior = await tx.avaliacao.findFirst({ where: { designacaoId: designacao.id }, orderBy: { revisao: 'desc' }, select: { revisao: true, statusRevisao: true } });
        if (anterior && anterior.statusRevisao !== 'DEVOLVIDA') throw new DomainError(409, 'EVALUATION_ALREADY_SUBMITTED', 'A avaliação já foi enviada e aguarda revisão ou foi publicada.');
        const criteriosAtivos = await tx.criterioAvaliacao.findMany({ where: { id: { in: payload.notas.map((nota) => nota.criterioId) }, ativo: true }, select: { id: true } });
        if (criteriosAtivos.length !== payload.notas.length) throw new DomainError(400, 'INVALID_CRITERIA', 'Todas as notas devem referenciar critérios ativos e distintos.');
        return tx.avaliacao.create({
          data: {
            propostaId: payload.propostaId,
            avaliadorId: actor.id,
            designacaoId: designacao.id,
            ciclo: designacao.ciclo,
            revisao: (anterior?.revisao || 0) + 1,
            resultado: payload.resultado,
            observacoes: payload.observacoes,
            justificativaAjustes: payload.justificativaAjustes,
            prazoAjustes: payload.prazoAjustes ? new Date(`${payload.prazoAjustes}T00:00:00.000Z`) : null,
            notas: { create: payload.notas.map((nota) => ({ ...nota, nota: nota.nota })) },
          },
          select: AVALIACAO_SELECT,
        });
      }, { isolationLevel: 'Serializable' });
    } catch (error) { throw mapError(error); }
  }

  async function publish(actor, avaliacaoId) {
    if (actor?.perfil !== 'ADMINISTRADOR') throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente Administrador Institucional pode publicar resultados.');
    try {
      const prisma = await getPrisma();
      return await prisma.$transaction(async (tx) => {
        const avaliacao = await tx.avaliacao.findUnique({ where: { id: avaliacaoId }, select: { id: true, propostaId: true, resultado: true, ciclo: true, revisao: true, statusRevisao: true } });
        if (!avaliacao) throw new DomainError(404, 'EVALUATION_NOT_FOUND', 'Avaliação não encontrada.');
        if (avaliacao.statusRevisao !== 'PENDENTE') throw new DomainError(409, 'EVALUATION_STATE_CONFLICT', 'Somente avaliações pendentes podem ser publicadas.');
        const latest = await tx.avaliacao.findFirst({ where: { propostaId: avaliacao.propostaId }, orderBy: latestFirst(), select: { id: true } });
        if (latest?.id !== avaliacao.id) throw new DomainError(409, 'EVALUATION_STATE_CONFLICT', 'Somente a revisão mais recente pode ser publicada.');
        const status = avaliacao.resultado === 'NECESSITA_AJUSTES' ? 'RASCUNHO' : avaliacao.resultado;
        const proposta = await tx.proposta.findUnique({ where: { id: avaliacao.propostaId }, select: { status: true } });
        if (!proposta || !['EM_AVALIACAO', 'APROVADA', 'REPROVADA'].includes(proposta.status)) throw new DomainError(409, 'PROPOSAL_STATE_CONFLICT', 'A situação atual da proposta não permite publicar esta decisão.');
        if (proposta.status === 'APROVADA' && status !== 'APROVADA') {
          const projetoVinculado = await tx.projeto.findUnique({ where: { propostaId: avaliacao.propostaId }, select: { id: true } });
          if (projetoVinculado) throw new DomainError(409, 'PROPOSAL_ALREADY_PROJECT', 'A proposta já originou um projeto e não pode deixar de estar aprovada.');
        }
        const claim = await tx.avaliacao.updateMany({
          where: { id: avaliacao.id, statusRevisao: 'PENDENTE' },
          data: { statusRevisao: 'PUBLICADA', revisadaPor: actor.id, dataRevisao: new Date() },
        });
        if (claim.count !== 1) throw new DomainError(409, 'EVALUATION_STATE_CONFLICT', 'A avaliação já foi revisada por outro administrador.');
        await tx.proposta.update({ where: { id: avaliacao.propostaId }, data: { status } });
        await tx.designacaoAvaliacao.updateMany({ where: { propostaId: avaliacao.propostaId, ciclo: avaliacao.ciclo, ativa: true }, data: { ativa: false } });
        return tx.avaliacao.findUnique({ where: { id: avaliacao.id }, select: AVALIACAO_SELECT });
      }, { isolationLevel: 'Serializable' });
    } catch (error) { throw mapError(error); }
  }

  async function returnForCorrection(actor, avaliacaoId, justificativa) {
    if (actor?.perfil !== 'ADMINISTRADOR') throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente Administrador Institucional pode devolver avaliações.');
    try {
      const prisma = await getPrisma();
      return await prisma.$transaction(async (tx) => {
        const avaliacao = await tx.avaliacao.findUnique({ where: { id: avaliacaoId }, select: { id: true, propostaId: true, designacaoId: true, ciclo: true, revisao: true, statusRevisao: true } });
        if (!avaliacao) throw new DomainError(404, 'EVALUATION_NOT_FOUND', 'Avaliação não encontrada.');
        if (avaliacao.statusRevisao !== 'PENDENTE') throw new DomainError(409, 'EVALUATION_STATE_CONFLICT', 'Somente avaliações pendentes podem ser devolvidas.');
        if (!avaliacao.designacaoId) throw new DomainError(409, 'EVALUATION_DESIGNATION_MISSING', 'Esta avaliação histórica não tem designação correspondente e não pode ser devolvida ao avaliador.');
        const latest = await tx.avaliacao.findFirst({ where: { propostaId: avaliacao.propostaId }, orderBy: latestFirst(), select: { id: true } });
        if (latest?.id !== avaliacao.id) throw new DomainError(409, 'EVALUATION_STATE_CONFLICT', 'Somente a revisão mais recente pode ser devolvida.');
        const claim = await tx.avaliacao.updateMany({
          where: { id: avaliacao.id, statusRevisao: 'PENDENTE' },
          data: { statusRevisao: 'DEVOLVIDA', revisadaPor: actor.id, dataRevisao: new Date(), justificativaDevolucao: justificativa },
        });
        if (claim.count !== 1) throw new DomainError(409, 'EVALUATION_STATE_CONFLICT', 'A avaliação já foi revisada por outro administrador.');
        await tx.designacaoAvaliacao.update({ where: { id: avaliacao.designacaoId }, data: { ativa: true } });
        return tx.avaliacao.findUnique({ where: { id: avaliacao.id }, select: AVALIACAO_SELECT });
      }, { isolationLevel: 'Serializable' });
    } catch (error) { throw mapError(error); }
  }

  return Object.freeze({ assign, evaluate, list, listAssignments, listCriteria, publish, returnForCorrection });
}

export const avaliacoesService = createAvaliacoesService();
