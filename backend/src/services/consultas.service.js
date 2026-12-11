import { getPrismaClient } from '../database/prisma.js';
import { DomainError } from '../errors/domainError.js';

const TYPES = ['desafios', 'equipes', 'propostas', 'projetos', 'avaliacoes', 'etapas', 'entregas'];

function projectScope(actor) {
  if (actor.perfil === 'ADMINISTRADOR') return {};
  if (actor.perfil === 'GESTOR') return { proposta: { desafio: { criadoPor: actor.id } } };
  if (actor.perfil === 'PROFESSOR') return { OR: [{ orientadorId: actor.id }, { proposta: { equipe: { orientadorId: actor.id } } }] };
  return { proposta: { equipe: { membros: { some: { usuarioId: actor.id, dataSaida: null } } } } };
}

function baseScope(tipo, actor) {
  const project = projectScope(actor);
  if (tipo === 'desafios') {
    if (actor.perfil === 'ADMINISTRADOR') return {};
    if (actor.perfil === 'GESTOR') return { criadoPor: actor.id };
    return { status: 'ABERTO' };
  }
  if (tipo === 'equipes') {
    if (actor.perfil === 'ADMINISTRADOR') return {};
    if (actor.perfil === 'GESTOR') return { propostas: { some: { desafio: { criadoPor: actor.id } } } };
    return actor.perfil === 'PROFESSOR' ? { orientadorId: actor.id } : { membros: { some: { usuarioId: actor.id, dataSaida: null } } };
  }
  if (tipo === 'propostas') {
    if (actor.perfil === 'ADMINISTRADOR') return {};
    if (actor.perfil === 'GESTOR') return { desafio: { criadoPor: actor.id } };
    return actor.perfil === 'PROFESSOR' ? { equipe: { orientadorId: actor.id } } : { equipe: { membros: { some: { usuarioId: actor.id, dataSaida: null } } } };
  }
  if (tipo === 'projetos') return project;
  if (tipo === 'avaliacoes') {
    if (actor.perfil === 'ADMINISTRADOR') return {};
    if (actor.perfil === 'ESTUDANTE') return { proposta: { equipe: { membros: { some: { usuarioId: actor.id, dataSaida: null } } } } };
    return { avaliadorId: actor.id };
  }
  if (tipo === 'etapas') return { projeto: project };
  if (tipo === 'entregas') return { etapa: { projeto: project } };
  return { projeto: project };
}

const CONFIG = {
  desafios: { model: 'desafio', search: ['titulo', 'descricao'], date: 'createdAt', include: { secretaria: { select: { nome: true } } }, orderBy: { createdAt: 'desc' } },
  equipes: { model: 'equipe', search: ['nome', 'descricao'], date: 'createdAt', include: { orientador: { select: { nome: true } } }, orderBy: { createdAt: 'desc' } },
  propostas: { model: 'proposta', search: ['titulo', 'problema'], date: 'createdAt', include: { desafio: { select: { titulo: true } }, equipe: { select: { nome: true } } }, orderBy: { createdAt: 'desc' } },
  projetos: { model: 'projeto', search: ['titulo', 'descricao'], date: 'createdAt', include: { desafio: { select: { titulo: true } }, proposta: { select: { titulo: true, equipe: { select: { nome: true } } } } }, orderBy: { createdAt: 'desc' } },
  avaliacoes: { model: 'avaliacao', search: ['proposta.titulo', 'avaliador.nome'], date: 'dataAvaliacao', include: { proposta: { select: { titulo: true } }, avaliador: { select: { nome: true, perfil: true } } }, orderBy: { dataAvaliacao: 'desc' }, statusField: 'resultado' },
  etapas: { model: 'etapaProjeto', search: ['titulo', 'descricao'], date: 'createdAt', include: { projeto: { select: { titulo: true } }, responsavel: { select: { nome: true } } }, orderBy: { createdAt: 'desc' }, statusField: 'status' },
  entregas: { model: 'entregaProjeto', search: ['titulo', 'descricao'], date: 'createdAt', include: { etapa: { select: { titulo: true, projeto: { select: { titulo: true } } } }, remetente: { select: { nome: true } } }, orderBy: { createdAt: 'desc' }, statusField: 'status' },
};

function buildWhere(tipo, actor, filters) {
  const config = CONFIG[tipo];
  const and = [baseScope(tipo, actor)];
  if (filters.search) and.push({ OR: config.search.map((field) => {
    const parts = field.split('.');
    if (parts.length === 1) return { [field]: { contains: filters.search, mode: 'insensitive' } };
    return { [parts[0]]: { [parts[1]]: { contains: filters.search, mode: 'insensitive' } } };
  }) });
  if (filters.status && config.statusField) and.push({ [config.statusField]: filters.status });
  if (filters.de || filters.ate) {
    and.push({ [config.date]: { ...(filters.de ? { gte: new Date(`${filters.de}T00:00:00.000Z`) } : {}), ...(filters.ate ? { lte: new Date(`${filters.ate}T23:59:59.999Z`) } : {}) } });
  }
  return { AND: and };
}

function toRow(tipo, item) {
  const common = { tipo, id: item.id, status: item.status || item.resultado || '', criadoEm: item.createdAt || item.dataAvaliacao || '' };
  if (tipo === 'desafios') return { ...common, titulo: item.titulo, relacionado: item.secretaria?.nome || '' };
  if (tipo === 'equipes') return { ...common, titulo: item.nome, relacionado: item.orientador?.nome || '' };
  if (tipo === 'propostas') return { ...common, titulo: item.titulo, relacionado: `${item.desafio?.titulo || ''} · ${item.equipe?.nome || ''}` };
  if (tipo === 'projetos') return { ...common, titulo: item.titulo, relacionado: `${item.desafio?.titulo || ''} · ${item.proposta?.equipe?.nome || ''}` };
  if (tipo === 'avaliacoes') return { ...common, titulo: item.proposta?.titulo, relacionado: item.avaliador?.nome || '' };
  if (tipo === 'etapas') return { ...common, titulo: item.titulo, relacionado: item.projeto?.titulo || '', prazo: item.dataPrazo || '' };
  if (tipo === 'entregas') return { ...common, titulo: item.titulo, relacionado: `${item.etapa?.projeto?.titulo || ''} · ${item.etapa?.titulo || ''}`, prazo: item.dataEnvio || '' };
  if (tipo === 'indicadores') return { ...common, titulo: item.nome, relacionado: item.projeto?.titulo || '', meta: item.meta ?? '', valorObtido: item.valorObtido ?? '' };
  if (tipo === 'pilotos') return { ...common, titulo: item.titulo, relacionado: item.projeto?.titulo || '' };
  return common;
}

function csvField(value) {
  let text = value instanceof Date ? value.toISOString() : String(value ?? '');
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function createConsultasService({ getPrisma = getPrismaClient } = {}) {
  function assertActor(actor) {
    if (!actor?.id || !['ADMINISTRADOR', 'GESTOR', 'PROFESSOR', 'ESTUDANTE'].includes(actor.perfil)) throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Seu perfil não pode consultar estes registros.');
  }
  async function queryType(prisma, tipo, actor, filters, paginate = true) {
    const config = CONFIG[tipo];
    const where = buildWhere(tipo, actor, filters);
    const [items, total] = await Promise.all([
      prisma[config.model].findMany({ where, include: config.include, orderBy: config.orderBy, ...(paginate ? { skip: (filters.page - 1) * filters.pageSize, take: filters.pageSize } : {}) }),
      paginate ? prisma[config.model].count({ where }) : Promise.resolve(undefined),
    ]);
    return { rows: items.map((item) => toRow(tipo, item)), total };
  }
  async function list(actor, filters) {
    assertActor(actor);
    try {
      const prisma = await getPrisma();
      const result = await queryType(prisma, filters.tipo, actor, filters);
      return { registros: result.rows, pagination: { page: filters.page, pageSize: filters.pageSize, total: result.total, totalPages: Math.ceil(result.total / filters.pageSize) } };
    } catch (error) {
      if (error instanceof DomainError) throw error;
      throw new DomainError(503, 'CONSULTATION_UNAVAILABLE', 'Não foi possível consultar os registros.');
    }
  }
  async function exportCsv(actor, filters) {
    assertActor(actor);
    try {
      const prisma = await getPrisma();
      const types = filters.tipo === 'todos' ? TYPES : [filters.tipo];
      const pages = await Promise.all(types.map(async (tipo) => {
        const rows = [];
        let page = 0;
        while (true) {
          const batch = await queryType(prisma, tipo, actor, { ...filters, page: page + 1, pageSize: 100 }, true);
          rows.push(...batch.rows);
          page += 1;
          if (batch.rows.length < 100) break;
        }
        return rows;
      }));
      const rows = pages.flat();
      const headers = ['tipo', 'id', 'titulo', 'status', 'relacionado', 'criadoEm', 'prazo', 'meta', 'valorObtido'];
      const csv = [headers, ...rows.map((row) => headers.map((header) => row[header] ?? ''))]
        .map((row) => row.map(csvField).join(';')).join('\r\n');
      return `\uFEFF${csv}`;
    } catch (error) {
      if (error instanceof DomainError) throw error;
      throw new DomainError(503, 'EXPORT_UNAVAILABLE', 'Não foi possível exportar os registros.');
    }
  }
  return Object.freeze({ exportCsv, list });
}

export const consultasService = createConsultasService();
