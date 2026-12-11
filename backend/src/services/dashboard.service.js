import { getPrismaClient } from '../database/prisma.js';
import { DomainError } from '../errors/domainError.js';

function scopeFor(model, actor) {
  if (actor.perfil === 'ADMINISTRADOR') return {};
  if (actor.perfil === 'GESTOR') {
    const secretary = { proposta: { desafio: { criadoPor: actor.id } } };
    if (model === 'desafio') return { criadoPor: actor.id };
    if (model === 'equipe') return {
      propostas: {
        some: {
          desafio: { criadoPor: actor.id },
        },
      },
    };
    if (model === 'projeto') return secretary;
    if (model === 'proposta') return { desafio: { criadoPor: actor.id } };
    return { avaliadorId: actor.id };
  }
  if (actor.perfil === 'PROFESSOR') {
    if (model === 'desafio') return { status: 'ABERTO' };
    if (model === 'equipe') return { orientadorId: actor.id };
    if (model === 'proposta') return { equipe: { orientadorId: actor.id } };
    if (model === 'projeto') return { OR: [{ orientadorId: actor.id }, { proposta: { equipe: { orientadorId: actor.id } } }] };
    return { avaliadorId: actor.id };
  }
  if (model === 'desafio') return { status: 'ABERTO' };
  if (model === 'equipe') return { membros: { some: { usuarioId: actor.id, dataSaida: null } } };
  if (model === 'proposta') return { equipe: { membros: { some: { usuarioId: actor.id, dataSaida: null } } } };
  if (model === 'projeto') return { proposta: { equipe: { membros: { some: { usuarioId: actor.id, dataSaida: null } } } } };
  return { proposta: { equipe: { membros: { some: { usuarioId: actor.id, dataSaida: null } } } } };
}

export function createDashboardService({ getPrisma = getPrismaClient } = {}) {
  function assertActor(actor) {
    if (!actor?.id || !['ADMINISTRADOR', 'GESTOR', 'PROFESSOR', 'ESTUDANTE'].includes(actor.perfil)) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Seu perfil não pode consultar o painel.');
    }
  }

  async function getSummary(actor) {
    assertActor(actor);
    try {
      const prisma = await getPrisma();
      const [desafios, equipes, propostas, projetos, avaliacoes] = await Promise.all([
        prisma.desafio.count({ where: scopeFor('desafio', actor) }),
        prisma.equipe.count({ where: scopeFor('equipe', actor) }),
        prisma.proposta.count({ where: scopeFor('proposta', actor) }),
        prisma.projeto.count({ where: scopeFor('projeto', actor) }),
        prisma.avaliacao.count({ where: scopeFor('avaliacao', actor) }),
      ]);
      return { quantitativos: { desafios, equipes, propostas, projetos, avaliacoes } };
    } catch (error) {
      if (error instanceof DomainError) throw error;
      throw new DomainError(503, 'DASHBOARD_UNAVAILABLE', 'Não foi possível consultar os dados do painel.');
    }
  }

  async function getAlerts(actor) {
    assertActor(actor);
    try {
      const prisma = await getPrisma();
      const now = new Date();
      const today = now.toISOString().slice(0, 10);
      const deadlineWindow = new Date(`${today}T00:00:00.000Z`);
      deadlineWindow.setUTCDate(deadlineWindow.getUTCDate() + 7);
      const dueThrough = new Date(`${deadlineWindow.toISOString().slice(0, 10)}T23:59:59.999Z`);
      const alerts = [];
      const addDueAlert = (record, { modulo, prefixo, status, prazo }) => {
        if (!prazo) return;
        const date = new Date(prazo).toISOString().slice(0, 10);
        const vencido = date < today;
        alerts.push({
          tipo: vencido ? 'PRAZO_VENCIDO' : 'PRAZO_PROXIMO',
          titulo: `${prefixo}: ${record.titulo}`,
          detalhe: `${record.relacionado || ''}${status ? ` · Situação: ${status}` : ''}`.trim(),
          prazo: date,
          modulo,
        });
      };

      const etapas = await prisma.etapaProjeto.findMany({
        where: { responsavelId: actor.id, status: { notIn: ['CONCLUIDA', 'CANCELADA'] }, dataPrazo: { lte: dueThrough } },
        select: { titulo: true, status: true, dataPrazo: true, projeto: { select: { titulo: true } } },
        orderBy: { dataPrazo: 'asc' },
        take: 30,
      });
      for (const etapa of etapas) addDueAlert({ titulo: etapa.titulo, relacionado: etapa.projeto.titulo }, { modulo: 'etapas', prefixo: 'Etapa', status: etapa.status, prazo: etapa.dataPrazo });

      if (actor.perfil === 'GESTOR' || actor.perfil === 'ADMINISTRADOR') {
        const desafios = await prisma.desafio.findMany({
          where: { ...scopeFor('desafio', actor), status: 'ABERTO', dataEncerramento: { lte: dueThrough } },
          select: { titulo: true, status: true, dataEncerramento: true, secretaria: { select: { nome: true } } },
          orderBy: { dataEncerramento: 'asc' },
          take: 30,
        });
        for (const desafio of desafios) addDueAlert({ titulo: desafio.titulo, relacionado: desafio.secretaria.nome }, { modulo: 'desafios', prefixo: 'Encerramento do desafio', status: desafio.status, prazo: desafio.dataEncerramento });
      }

      if (['ADMINISTRADOR', 'PROFESSOR'].includes(actor.perfil)) {
        const entregas = await prisma.entregaProjeto.findMany({
          where: { status: 'ENVIADA', etapa: { projeto: scopeFor('projeto', actor) } },
          select: { titulo: true, etapa: { select: { titulo: true, projeto: { select: { titulo: true } } } } },
          orderBy: { createdAt: 'asc' },
          take: 30,
        });
        for (const entrega of entregas) alerts.push({ tipo: 'ENTREGA_PENDENTE', titulo: `Entrega para revisar: ${entrega.titulo}`, detalhe: `${entrega.etapa.projeto.titulo} · ${entrega.etapa.titulo}`, modulo: 'entregas' });
      } else if (actor.perfil === 'ESTUDANTE') {
        const entregas = await prisma.entregaProjeto.findMany({
          where: { enviadoPor: actor.id, status: 'ENVIADA' },
          select: { titulo: true, etapa: { select: { titulo: true, projeto: { select: { titulo: true } } } } },
          orderBy: { createdAt: 'asc' },
          take: 30,
        });
        for (const entrega of entregas) alerts.push({ tipo: 'ENTREGA_PENDENTE', titulo: `Entrega aguardando retorno: ${entrega.titulo}`, detalhe: `${entrega.etapa.projeto.titulo} · ${entrega.etapa.titulo}`, modulo: 'entregas' });
      }

      if (['PROFESSOR', 'GESTOR'].includes(actor.perfil)) {
        const designacoes = await prisma.designacaoAvaliacao.findMany({
          where: { avaliadorId: actor.id, ativa: true },
          select: { proposta: { select: { titulo: true, avaliacoes: { orderBy: { revisao: 'desc' }, take: 1, select: { statusRevisao: true } } } } },
          orderBy: { createdAt: 'asc' },
          take: 50,
        });
        for (const item of designacoes) {
          const ultima = item.proposta.avaliacoes[0];
          if (!ultima || ultima.statusRevisao === 'DEVOLVIDA') alerts.push({ tipo: 'AVALIACAO_PENDENTE', titulo: `Avaliação pendente: ${item.proposta.titulo}`, detalhe: ultima ? 'A avaliação foi devolvida para correção.' : 'Há uma designação ativa sem avaliação enviada.', modulo: 'avaliacoes' });
        }
      }

      if (actor.perfil === 'ADMINISTRADOR') {
        const avaliacoes = await prisma.avaliacao.findMany({
          where: { statusRevisao: 'PENDENTE' },
          select: { proposta: { select: { titulo: true } }, avaliador: { select: { nome: true } } },
          orderBy: { dataAvaliacao: 'asc' },
          take: 50,
        });
        for (const avaliacao of avaliacoes) alerts.push({ tipo: 'AVALIACAO_PENDENTE', titulo: `Avaliação para decisão: ${avaliacao.proposta.titulo}`, detalhe: `Aguardando revisão administrativa · ${avaliacao.avaliador.nome}`, modulo: 'avaliacoes' });
      }

      if (actor.perfil === 'ESTUDANTE') {
        const ajustes = await prisma.avaliacao.findMany({
          where: {
            resultado: 'NECESSITA_AJUSTES', statusRevisao: 'PUBLICADA', prazoAjustes: { lte: dueThrough },
            proposta: { status: 'RASCUNHO', equipe: { membros: { some: { usuarioId: actor.id, dataSaida: null } } } },
          },
          select: { prazoAjustes: true, proposta: { select: { titulo: true } } },
          orderBy: { prazoAjustes: 'asc' },
          take: 30,
        });
        for (const avaliacao of ajustes) addDueAlert({ titulo: avaliacao.proposta.titulo }, { modulo: 'propostas', prefixo: 'Prazo de ajustes', prazo: avaliacao.prazoAjustes });
      }

      alerts.sort((a, b) => (a.prazo || '9999-12-31').localeCompare(b.prazo || '9999-12-31'));
      return { alertas: alerts.slice(0, 50) };
    } catch (error) {
      if (error instanceof DomainError) throw error;
      throw new DomainError(503, 'ALERTS_UNAVAILABLE', 'Não foi possível consultar os alertas internos.');
    }
  }
  return Object.freeze({ getAlerts, getSummary });
}

export const dashboardService = createDashboardService();
