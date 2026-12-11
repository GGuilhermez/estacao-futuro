import { DomainError } from '../errors/domainError.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CHALLENGE_STATUSES = new Set([
  'RASCUNHO',
  'EM_REVISAO',
  'ABERTO',
  'ENCERRADO',
  'CANCELADO',
  'ARQUIVADO',
]);
const PROPOSAL_STATUSES = new Set([
  'RASCUNHO',
  'ENVIADA',
  'EM_AVALIACAO',
  'APROVADA',
  'REPROVADA',
]);
const USER_PROFILES = new Set([
  'ADMINISTRADOR',
  'GESTOR',
  'PROFESSOR',
  'ESTUDANTE',
]);
const PROPOSAL_CONTENT_FIELDS = [
  'titulo',
  'problema',
  'solucao',
  'justificativa',
  'objetivos',
  'metodologia',
  'resultadosEsperados',
];

function invalid(message) {
  throw new DomainError(400, 'INVALID_INPUT', message);
}

function requireObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    invalid('O corpo da requisição deve ser um objeto JSON.');
  }
}

function rejectUnknownFields(value, allowed) {
  if (Object.keys(value).some((field) => !allowed.has(field))) {
    invalid('A requisição contém campos não permitidos.');
  }
}

function readText(value, label, { required = false, max = 5000 } = {}) {
  if (value === undefined) {
    if (required) invalid(`Informe ${label}.`);
    return undefined;
  }
  if (value === null && !required) return null;
  if (typeof value !== 'string') invalid(`Informe ${label} em texto.`);
  const text = value.trim();
  if (!text && required) invalid(`Informe ${label}.`);
  if (text.length > max) invalid(`${label} excede o limite de ${max} caracteres.`);
  return text || null;
}

function readDate(value, label) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    invalid(`${label} deve usar o formato AAAA-MM-DD.`);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    invalid(`${label} não é uma data válida.`);
  }
  return value;
}

function readId(value, label = 'identificador') {
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
    invalid(`O ${label} é inválido.`);
  }
  return value.toLowerCase();
}

function readInteger(value, defaultValue, min, max, label) {
  if (value === undefined) return defaultValue;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    invalid(`${label} deve ser um número inteiro válido.`);
  }
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < min || number > max) {
    invalid(`${label} está fora do intervalo permitido.`);
  }
  return number;
}

function readSearch(value, max = 150) {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.trim().length > max) {
    invalid(`A busca deve conter no máximo ${max} caracteres.`);
  }
  return value.trim();
}

function readPagination(query, allowedFields) {
  requireObject(query);
  rejectUnknownFields(query, allowedFields);
  return {
    page: readInteger(query.page, 1, 1, 100000, 'page'),
    pageSize: readInteger(query.pageSize, 20, 1, 100, 'pageSize'),
    search: readSearch(query.search),
  };
}

export function validateDomainId(value) {
  return readId(value);
}

export function validateSecretariaQuery(query = {}) {
  const { page, pageSize, search } = readPagination(
    query,
    new Set(['page', 'pageSize', 'search', 'ativo']),
  );
  let ativo;
  if (query.ativo !== undefined && query.ativo !== '') {
    if (query.ativo !== 'true' && query.ativo !== 'false') {
      invalid('O filtro ativo deve ser true ou false.');
    }
    ativo = query.ativo === 'true';
  }
  return { page, pageSize, search, ativo };
}

export function validateSecretariaPayload(body, { partial = false } = {}) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['nome', 'descricao']));
  const payload = {};
  if (!partial || Object.hasOwn(body, 'nome')) {
    payload.nome = readText(body.nome, 'o nome da secretaria', { required: true, max: 150 });
  }
  if (!partial || Object.hasOwn(body, 'descricao')) {
    payload.descricao = readText(body.descricao, 'a descriÃ§Ã£o', { max: 5000 }) ?? null;
  }
  if (partial && Object.keys(payload).length === 0) invalid('Informe ao menos um campo para atualizar.');
  return payload;
}
export function validateActivePayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['ativo']));
  if (typeof body.ativo !== 'boolean') invalid('ativo deve ser verdadeiro ou falso.');
  return { ativo: body.ativo };
}

export function validateChallengeQuery(query = {}) {
  const { page, pageSize, search } = readPagination(
    query,
    new Set(['page', 'pageSize', 'search', 'secretariaId', 'status']),
  );
  let secretariaId;
  if (query.secretariaId) secretariaId = readId(query.secretariaId, 'identificador da secretaria');
  let status;
  if (query.status) {
    if (typeof query.status !== 'string' || !CHALLENGE_STATUSES.has(query.status)) {
      invalid('A situação do desafio é inválida.');
    }
    status = query.status;
  }
  return { page, pageSize, search, secretariaId, status };
}

export function validateChallengePayload(body, { partial = false } = {}) {
  requireObject(body);
  const allowed = new Set([
    'titulo',
    'descricao',
    'problema',
    'objetivo',
    'secretariaId',
    'dataAbertura',
    'dataEncerramento',
  ]);
  rejectUnknownFields(body, allowed);
  const payload = {};
  const textFields = [
    ['titulo', 'o título do desafio', 200, true],
    ['descricao', 'a descrição', 10000, true],
    ['problema', 'a descrição do problema', 10000, true],
    ['objetivo', 'o objetivo', 5000, true],
  ];
  for (const [field, label, max, required] of textFields) {
    if (!partial || Object.hasOwn(body, field)) {
      payload[field] = readText(body[field], label, { required, max });
    }
  }
  if (!partial || Object.hasOwn(body, 'secretariaId')) {
    payload.secretariaId = readId(body.secretariaId, 'identificador da secretaria');
  }
  for (const field of ['dataAbertura', 'dataEncerramento']) {
    if (!partial || Object.hasOwn(body, field)) {
      payload[field] = readDate(body[field], field === 'dataAbertura' ? 'a data de abertura' : 'a data de encerramento');
    }
  }
  if (partial && Object.keys(payload).length === 0) {
    invalid('Informe ao menos um campo para atualizar.');
  }
  if (payload.dataAbertura && payload.dataEncerramento &&
      payload.dataAbertura > payload.dataEncerramento) {
    invalid('A data de encerramento deve ser igual ou posterior à data de abertura.');
  }
  return payload;
}

export function validateReviewReturnPayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['observacao']));
  return {
    observacao: readText(body.observacao, 'a observação da revisão', {
      required: true,
      max: 2000,
    }),
  };
}

export function validateChallengeCancellationPayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['justificativa']));
  return { justificativa: readText(body.justificativa, 'a justificativa do cancelamento', { required: true, max: 2000 }) };
}

export function validateChallengeDecisionRequestPayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['acao', 'justificativa']));
  if (!['ENCERRAR', 'CANCELAR'].includes(body.acao)) invalid('A solicitação deve ser para encerramento ou cancelamento.');
  const justificativa = readText(body.justificativa, 'a justificativa da solicitação', { required: body.acao === 'CANCELAR', max: 2000 }) ?? null;
  return {
    acao: body.acao,
    justificativa,
  };
}

export function validateTeamQuery(query = {}) {
  const { page, pageSize, search } = readPagination(
    query,
    new Set(['page', 'pageSize', 'search']),
  );
  return { page, pageSize, search };
}

export function validateTeamPayload(body, { partial = false } = {}) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['nome', 'descricao', 'desafioId', 'orientadorId', 'estudanteIds']));
  const payload = {};
  if (!partial || Object.hasOwn(body, 'nome')) {
    payload.nome = readText(body.nome, 'o nome da equipe', { required: true, max: 150 });
  }
  if (!partial || Object.hasOwn(body, 'descricao')) {
    payload.descricao = readText(body.descricao, 'a descriÃ§Ã£o', { max: 5000 }) ?? null;
  }
  if (!partial || Object.hasOwn(body, 'desafioId')) payload.desafioId = readId(body.desafioId, 'identificador do desafio');
  if (Object.hasOwn(body, 'orientadorId')) payload.orientadorId = readId(body.orientadorId, 'identificador do professor');
  if (Object.hasOwn(body, 'estudanteIds')) {
    if (!Array.isArray(body.estudanteIds) || body.estudanteIds.length > 5) invalid('A equipe pode ter no mÃ¡ximo cinco estudantes.');
    payload.estudanteIds = body.estudanteIds.map((id) => readId(id, 'identificador do estudante'));
    if (new Set(payload.estudanteIds).size !== payload.estudanteIds.length) invalid('NÃ£o repita estudantes na equipe.');
  }
  if (partial && Object.keys(payload).length === 0) invalid('Informe ao menos um campo para atualizar.');
  return payload;
}
export function validateCandidateQuery(query = {}) {
  requireObject(query);
  rejectUnknownFields(query, new Set(['perfil', 'search']));
  if (!['PROFESSOR', 'ESTUDANTE'].includes(query.perfil)) {
    invalid('O perfil solicitado não é permitido para esta consulta.');
  }
  return { perfil: query.perfil, search: readSearch(query.search) };
}

export function validateTeamMemberPayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['usuarioId']));
  return { usuarioId: readId(body.usuarioId, 'identificador do estudante') };
}

export function validateAdvisorPayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['orientadorId']));
  if (body.orientadorId === null) return { orientadorId: null };
  return { orientadorId: readId(body.orientadorId, 'identificador do professor') };
}

export function validateProposalQuery(query = {}) {
  const { page, pageSize, search } = readPagination(
    query,
    new Set(['page', 'pageSize', 'search', 'status', 'desafioId', 'equipeId']),
  );
  let status;
  if (query.status) {
    if (typeof query.status !== 'string' || !PROPOSAL_STATUSES.has(query.status)) {
      invalid('A situação da proposta é inválida.');
    }
    status = query.status;
  }
  return {
    page,
    pageSize,
    search,
    status,
    desafioId: query.desafioId ? readId(query.desafioId, 'identificador do desafio') : undefined,
    equipeId: query.equipeId ? readId(query.equipeId, 'identificador da equipe') : undefined,
  };
}

function readProposalTextFields(body, fields, { partial = false } = {}) {
  const payload = {};
  for (const field of fields) {
    if (partial && !Object.hasOwn(body, field)) continue;
    const required = PROPOSAL_CONTENT_FIELDS.indexOf(field) < 5;
    const label = {
      titulo: 'o título da proposta',
      problema: 'o problema',
      solucao: 'a solução',
      justificativa: 'a justificativa',
      objetivos: 'os objetivos',
      metodologia: 'a metodologia',
      resultadosEsperados: 'os resultados esperados',
    }[field];
    payload[field] = readText(body[field], label, {
      required,
      max: field === 'titulo' ? 200 : 10000,
    });
  }
  return payload;
}

export function validateProposalCreatePayload(body) {
  requireObject(body);
  const allowed = new Set(['desafioId', 'equipeId', ...PROPOSAL_CONTENT_FIELDS]);
  rejectUnknownFields(body, allowed);
  return {
    desafioId: readId(body.desafioId, 'identificador do desafio'),
    equipeId: readId(body.equipeId, 'identificador da equipe'),
    ...readProposalTextFields(body, PROPOSAL_CONTENT_FIELDS),
  };
}

export function validateProposalUpdatePayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(PROPOSAL_CONTENT_FIELDS));
  const payload = readProposalTextFields(body, PROPOSAL_CONTENT_FIELDS, { partial: true });
  if (Object.keys(payload).length === 0) invalid('Informe ao menos um campo para atualizar.');
  return payload;
}

export function validateProjectQuery(query = {}) {
  const { page, pageSize, search } = readPagination(
    query,
    new Set(['page', 'pageSize', 'search']),
  );
  return { page, pageSize, search };
}

export function validateProjectCreatePayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['propostaId']));
  return { propostaId: readId(body.propostaId, 'identificador da proposta') };
}

export function validateProjectStatusPayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['status']));
  if (!['EM_FORMACAO', 'EM_DESENVOLVIMENTO', 'EM_AVALIACAO', 'CONCLUIDO', 'ARQUIVADO'].includes(body.status)) {
    invalid('A situação do projeto é inválida.');
  }
  return { status: body.status };
}

export function validateEvaluationQuery(query = {}) {
  const { page, pageSize } = readPagination(query, new Set(['page', 'pageSize', 'status']));
  let resultado;
  if (query.status !== undefined && query.status !== '') {
    if (!['APROVADA', 'REPROVADA', 'NECESSITA_AJUSTES'].includes(query.status)) {
      invalid('O resultado da avaliação é inválido.');
    }
    resultado = query.status;
  }
  return { page, pageSize, resultado };
}

export function validateEvaluationAssignmentPayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['propostaId', 'avaliadorId', 'justificativaSubstituicao']));
  return {
    propostaId: readId(body.propostaId, 'identificador da proposta'),
    avaliadorId: readId(body.avaliadorId, 'identificador do avaliador'),
    justificativaSubstituicao: readText(body.justificativaSubstituicao, 'a justificativa da substituição', { max: 2000 }) ?? null,
  };
}

export function validateEvaluationReturnPayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['justificativa']));
  return { justificativa: readText(body.justificativa, 'a justificativa da devolução', { required: true, max: 2000 }) };
}

export function validateEvaluationCreatePayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['propostaId', 'resultado', 'observacoes', 'justificativaAjustes', 'prazoAjustes', 'notas']));
  if (!['APROVADA', 'REPROVADA', 'NECESSITA_AJUSTES'].includes(body.resultado)) {
    invalid('O resultado da avaliação é inválido.');
  }
  if (!Array.isArray(body.notas)) invalid('notas deve ser uma lista.');
  const seen = new Set();
  const notas = body.notas.map((item) => {
    requireObject(item);
    rejectUnknownFields(item, new Set(['criterioId', 'nota', 'comentario']));
    const criterioId = readId(item.criterioId, 'identificador do critério');
    if (seen.has(criterioId)) invalid('Cada critério pode receber somente uma nota por avaliação.');
    seen.add(criterioId);
    if (typeof item.nota !== 'number' || !Number.isFinite(item.nota)) {
      invalid('A nota deve ser um número finito.');
    }
    return {
      criterioId,
      nota: String(item.nota),
      comentario: readText(item.comentario, 'o comentário', { max: 2000 }) ?? null,
    };
  });
  return {
    propostaId: readId(body.propostaId, 'identificador da proposta'),
    resultado: body.resultado,
    observacoes: readText(body.observacoes, 'as observações', { max: 5000 }) ?? null,
    justificativaAjustes: readText(body.justificativaAjustes, 'a justificativa dos ajustes', { max: 5000 }) ?? null,
    prazoAjustes: readDate(body.prazoAjustes, 'o prazo para ajustes') ?? null,
    notas,
  };
}

export function validateStageCreatePayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['titulo', 'descricao', 'ordem', 'dataInicio', 'dataPrazo', 'responsavelId']));
  if (!Number.isSafeInteger(body.ordem) || body.ordem < 1) invalid('A ordem deve ser um número inteiro positivo.');
  return {
    titulo: readText(body.titulo, 'o título da etapa', { required: true, max: 200 }),
    descricao: readText(body.descricao, 'a descrição', { max: 5000 }) ?? null,
    ordem: body.ordem,
    dataInicio: readDate(body.dataInicio, 'a data de início') ?? null,
    dataPrazo: readDate(body.dataPrazo, 'a data de prazo') ?? null,
    responsavelId: body.responsavelId ? readId(body.responsavelId, 'identificador do responsável') : null,
  };
}

export function validateStageUpdatePayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['titulo', 'descricao', 'ordem', 'status', 'dataInicio', 'dataPrazo', 'dataConclusao', 'responsavelId']));
  const payload = {};
  for (const [field, label, max] of [['titulo', 'o título da etapa', 200], ['descricao', 'a descrição', 5000]]) {
    if (Object.hasOwn(body, field)) payload[field] = readText(body[field], label, { required: field === 'titulo', max });
  }
  if (Object.hasOwn(body, 'ordem')) {
    if (!Number.isSafeInteger(body.ordem) || body.ordem < 1) invalid('A ordem deve ser um número inteiro positivo.');
    payload.ordem = body.ordem;
  }
  if (Object.hasOwn(body, 'status')) {
    if (!['PENDENTE', 'EM_ANDAMENTO', 'CONCLUIDA', 'ATRASADA', 'CANCELADA'].includes(body.status)) invalid('A situação da etapa é inválida.');
    payload.status = body.status;
  }
  for (const field of ['dataInicio', 'dataPrazo', 'dataConclusao']) if (Object.hasOwn(body, field)) payload[field] = readDate(body[field], field) ?? null;
  if (Object.hasOwn(body, 'responsavelId')) payload.responsavelId = body.responsavelId ? readId(body.responsavelId, 'identificador do responsável') : null;
  if (!Object.keys(payload).length) invalid('Informe ao menos um campo para atualizar.');
  return payload;
}

export function validateDeliveryCreatePayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['titulo', 'descricao']));
  return {
    titulo: readText(body.titulo, 'o título da entrega', { required: true, max: 200 }),
    descricao: readText(body.descricao, 'a descrição da entrega', { max: 5000 }) ?? null,
  };
}

export function validateDeliveryUpdatePayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['status', 'observacoes']));
  const payload = {};
  if (Object.hasOwn(body, 'status')) {
    if (!['PENDENTE', 'ENVIADA', 'APROVADA', 'DEVOLVIDA'].includes(body.status)) invalid('A situação da entrega é inválida.');
    payload.status = body.status;
  }
  if (Object.hasOwn(body, 'observacoes')) payload.observacoes = readText(body.observacoes, 'as observações', { max: 5000 }) ?? null;
  if (!Object.keys(payload).length) invalid('Informe ao menos um campo para atualizar.');
  return payload;
}

function validateIndicatorFields(body, { partial = false } = {}) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['nome', 'descricao', 'unidadeMedida', 'meta', 'valorObtido']));
  const payload = {};
  for (const [field, label, max, required] of [['nome', 'o nome do indicador', 150, true], ['descricao', 'a descrição', 3000, false], ['unidadeMedida', 'a unidade de medida', 50, false]]) {
    if (!partial || Object.hasOwn(body, field)) payload[field] = readText(body[field], label, { required: required && !partial, max }) ?? (required ? undefined : null);
  }
  for (const field of ['meta', 'valorObtido']) {
    if (!partial || Object.hasOwn(body, field)) {
      const value = body[field];
      if (value === undefined || value === null || value === '') payload[field] = null;
      else if (typeof value !== 'number' || !Number.isFinite(value)) invalid(`${field} deve ser um número finito ou nulo.`);
      else payload[field] = String(value);
    }
  }
  if (partial && !Object.keys(payload).length) invalid('Informe ao menos um campo para atualizar.');
  return payload;
}

export const validateIndicatorCreatePayload = (body) => validateIndicatorFields(body);
export const validateIndicatorUpdatePayload = (body) => validateIndicatorFields(body, { partial: true });

export function validatePilotPayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['titulo', 'descricao', 'localAplicacao', 'responsavelId', 'status', 'dataInicio', 'dataFim', 'resultado']));
  if (body.status !== undefined && !['PLANEJADO', 'REGISTRADO', 'CONCLUIDO', 'CANCELADO'].includes(body.status)) invalid('A situação do projeto-piloto é inválida.');
  return {
    titulo: readText(body.titulo, 'o título do projeto-piloto', { required: true, max: 200 }),
    descricao: readText(body.descricao, 'a descrição', { max: 5000 }) ?? null,
    localAplicacao: readText(body.localAplicacao, 'o local de aplicação', { max: 200 }) ?? null,
    responsavelId: body.responsavelId ? readId(body.responsavelId, 'identificador do responsável') : null,
    status: body.status,
    dataInicio: readDate(body.dataInicio, 'a data de início') ?? null,
    dataFim: readDate(body.dataFim, 'a data de fim') ?? null,
    resultado: readText(body.resultado, 'o resultado', { max: 5000 }) ?? null,
  };
}

export function validateMemoryPayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['resumo', 'resultados', 'aprendizados', 'recomendacoes']));
  return {
    resumo: readText(body.resumo, 'o resumo', { required: true, max: 10000 }),
    resultados: readText(body.resultados, 'os resultados', { max: 10000 }) ?? null,
    aprendizados: readText(body.aprendizados, 'os aprendizados', { max: 10000 }) ?? null,
    recomendacoes: readText(body.recomendacoes, 'as recomendações', { max: 10000 }) ?? null,
  };
}

export function validateConsultationQuery(query = {}, { allowTodos = false } = {}) {
  requireObject(query);
  rejectUnknownFields(query, new Set(['tipo', 'page', 'pageSize', 'search', 'status', 'de', 'ate']));
  const tipos = new Set(['desafios', 'equipes', 'propostas', 'projetos', 'avaliacoes', 'etapas', 'entregas', 'todos']);
  const tipo = query.tipo || (allowTodos ? 'todos' : 'desafios');
  if (typeof tipo !== 'string' || !tipos.has(tipo)) invalid('O tipo de registro para consulta é inválido.');
  if (tipo === 'todos' && !allowTodos) invalid('Selecione um tipo de registro para consultar.');
  const page = readInteger(query.page, 1, 1, 100000, 'page');
  const pageSize = readInteger(query.pageSize, 20, 1, 100, 'pageSize');
  const search = readSearch(query.search);
  const status = query.status ? readSearch(query.status, 50) : undefined;
  if (status) {
    const statuses = {
      desafios: ['RASCUNHO', 'EM_REVISAO', 'ABERTO', 'ENCERRADO', 'CANCELADO', 'ARQUIVADO'],
      propostas: ['RASCUNHO', 'ENVIADA', 'EM_AVALIACAO', 'APROVADA', 'REPROVADA'],
      projetos: ['EM_FORMACAO', 'EM_DESENVOLVIMENTO', 'EM_AVALIACAO', 'CONCLUIDO', 'ARQUIVADO'],
      avaliacoes: ['APROVADA', 'REPROVADA', 'NECESSITA_AJUSTES'],
      etapas: ['PENDENTE', 'EM_ANDAMENTO', 'CONCLUIDA', 'ATRASADA', 'CANCELADA'],
      entregas: ['PENDENTE', 'ENVIADA', 'APROVADA', 'DEVOLVIDA'],
    };
    if (tipo === 'todos' || !statuses[tipo]?.includes(status)) {
      invalid('O filtro de situação não é válido para este tipo de registro.');
    }
  }
  const de = readDate(query.de, 'a data inicial');
  const ate = readDate(query.ate, 'a data final');
  if (de && ate && de > ate) invalid('A data final deve ser igual ou posterior à data inicial.');
  return { tipo, page, pageSize, search, status, de, ate };
}

export function validateUserCandidateProfile(value) {
  if (typeof value !== 'string' || !USER_PROFILES.has(value)) {
    invalid('O perfil solicitado é inválido.');
  }
  return value;
}
