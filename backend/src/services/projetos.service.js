import { getPrismaClient } from '../database/prisma.js';
import { DomainError } from '../errors/domainError.js';

const PROFILES = new Set(['ADMINISTRADOR', 'GESTOR', 'PROFESSOR', 'ESTUDANTE']);
const SELECT = {
  id: true,
  titulo: true,
  descricao: true,
  desafioId: true,
  propostaId: true,
  orientadorId: true,
  status: true,
  dataInicio: true,
  dataConclusao: true,
  createdAt: true,
  updatedAt: true,
  proposta: { select: { id: true, titulo: true, status: true, equipe: { select: { id: true, nome: true } } } },
  desafio: { select: { id: true, titulo: true } },
  orientador: { select: { id: true, nome: true } },
};

function mapError(error) {
  if (error instanceof DomainError) return error;
  if (error?.code === 'P2002') return new DomainError(409, 'PROJECT_EXISTS', 'Esta proposta aprovada já possui um projeto.');
  if (error?.code === 'P2025') return new DomainError(404, 'PROJECT_NOT_FOUND', 'Projeto não encontrado.');
  if (error?.code === 'P2034') return new DomainError(409, 'PROJECT_STATE_CONFLICT', 'O projeto foi alterado em paralelo. Atualize e tente novamente.');
  return new DomainError(503, 'PROJECT_UNAVAILABLE', 'Não foi possível acessar os projetos.');
}

function assertActor(actor) {
  if (!actor?.id || !PROFILES.has(actor.perfil)) {
    throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Seu perfil não pode acessar projetos.');
  }
}

function visibleScope(actor) {
  if (actor.perfil === 'GESTOR') {
    return { proposta: { desafio: { criadoPor: actor.id } } };
  }
  if (actor.perfil === 'PROFESSOR') {
    return { OR: [{ orientadorId: actor.id }, { proposta: { equipe: { orientadorId: actor.id } } }] };
  }
  if (actor.perfil === 'ESTUDANTE') {
    return { proposta: { equipe: { membros: { some: { usuarioId: actor.id, dataSaida: null } } } } };
  }
  return {};
}

export function createProjetosService({ getPrisma = getPrismaClient } = {}) {
  async function list(actor, filters) {
    assertActor(actor);
    const search = filters.search;
    const where = { AND: [visibleScope(actor), ...(search ? [{ OR: [
      { titulo: { contains: search, mode: 'insensitive' } },
      { desafio: { titulo: { contains: search, mode: 'insensitive' } } },
    ] }] : [])] };
    try {
      const prisma = await getPrisma();
      const [projetos, total] = await Promise.all([
        prisma.projeto.findMany({ where, select: SELECT, orderBy: { updatedAt: 'desc' }, skip: (filters.page - 1) * filters.pageSize, take: filters.pageSize }),
        prisma.projeto.count({ where }),
      ]);
      return { projetos, pagination: { page: filters.page, pageSize: filters.pageSize, total, totalPages: Math.ceil(total / filters.pageSize) } };
    } catch (error) { throw mapError(error); }
  }

  async function getById(actor, id) {
    assertActor(actor);
    try {
      const prisma = await getPrisma();
      const projeto = await prisma.projeto.findFirst({ where: { AND: [{ id }, visibleScope(actor)] }, select: SELECT });
      if (!projeto) throw new DomainError(404, 'PROJECT_NOT_FOUND', 'Projeto não encontrado.');
      return projeto;
    } catch (error) { throw mapError(error); }
  }

  async function create(actor, { propostaId }) {
    if (!actor?.id || !['ADMINISTRADOR', 'GESTOR'].includes(actor.perfil)) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente Administrador ou Gestor pode criar projetos.');
    }
    try {
      const prisma = await getPrisma();
      return await prisma.$transaction(async (tx) => {
        const proposta = await tx.proposta.findUnique({
          where: { id: propostaId },
          select: {
            id: true,
            titulo: true,
            solucao: true,
            problema: true,
            status: true,
            desafioId: true,
            equipe: { select: { orientadorId: true } },
            ...(actor.perfil === 'GESTOR' ? { desafio: { select: { criadoPor: true } } } : {}),
          },
        });
        if (!proposta) throw new DomainError(404, 'PROPOSAL_NOT_FOUND', 'Proposta não encontrada.');
        if (actor.perfil === 'GESTOR' && proposta.desafio?.criadoPor !== actor.id) {
          throw new DomainError(404, 'PROPOSAL_NOT_FOUND', 'Proposta não encontrada.');
        }
        if (proposta.status !== 'APROVADA') {
          throw new DomainError(409, 'PROPOSAL_NOT_APPROVED', 'Projetos só podem ser criados a partir de propostas aprovadas.');
        }
        const decisaoPublicada = await tx.avaliacao.findFirst({
          where: { propostaId: proposta.id },
          orderBy: [{ ciclo: 'desc' }, { revisao: 'desc' }],
          select: { resultado: true, statusRevisao: true },
        });
        if (decisaoPublicada?.resultado !== 'APROVADA' || decisaoPublicada.statusRevisao !== 'PUBLICADA') {
          throw new DomainError(409, 'PROPOSAL_NOT_APPROVED', 'Somente uma proposta com aprovação publicada pelo Administrador pode originar um projeto.');
        }
        return tx.projeto.create({ data: {
          titulo: proposta.titulo,
          descricao: `${proposta.problema}\n\n${proposta.solucao}`,
          desafioId: proposta.desafioId,
          propostaId: proposta.id,
          orientadorId: proposta.equipe.orientadorId,
        }, select: SELECT });
      }, { isolationLevel: 'Serializable' });
    } catch (error) { throw mapError(error); }
  }

  async function updateStatus(actor, id, status) {
    if (!actor?.id || !['ADMINISTRADOR', 'PROFESSOR'].includes(actor.perfil)) {
      throw new DomainError(403, 'PROFILE_FORBIDDEN', 'Somente Administrador ou Professor pode atualizar a situação do projeto.');
    }
    try {
      const prisma = await getPrisma();
      return await prisma.$transaction(async (tx) => {
        const current = await tx.projeto.findFirst({
          where: { AND: [{ id }, visibleScope(actor)] },
          select: { id: true, status: true, orientadorId: true, proposta: { select: { equipe: { select: { orientadorId: true } } } } },
        });
        if (!current) throw new DomainError(404, 'PROJECT_NOT_FOUND', 'Projeto não encontrado.');
        if (actor.perfil === 'PROFESSOR' && current.orientadorId !== actor.id && current.proposta?.equipe?.orientadorId !== actor.id) {
          throw new DomainError(403, 'PROJECT_FORBIDDEN', 'O Professor só pode atualizar projetos sob sua orientação.');
        }
        const result = await tx.projeto.updateMany({
          where: { id, status: current.status },
          data: { status, updatedAt: new Date() },
        });
        if (result.count !== 1) throw new DomainError(409, 'PROJECT_STATE_CONFLICT', 'O projeto foi alterado em paralelo. Atualize e tente novamente.');
        return tx.projeto.findUnique({ where: { id }, select: SELECT });
      }, { isolationLevel: 'Serializable' });
    } catch (error) { throw mapError(error); }
  }

  return Object.freeze({ create, getById, list, updateStatus });
}

export const projetosService = createProjetosService();
