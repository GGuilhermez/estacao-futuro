import { UserManagementError } from '../errors/userManagementError.js';

const PERFIS_OFICIAIS = new Set([
  'ADMINISTRADOR',
  'GESTOR',
  'PROFESSOR',
  'ESTUDANTE',
]);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function invalidInput(message) {
  throw new UserManagementError(400, 'INVALID_USER_INPUT', message);
}

function requireObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    invalidInput('O corpo da requisição deve ser um objeto JSON.');
  }
}

function rejectUnknownFields(value, allowedFields) {
  const unknownField = Object.keys(value).find((field) => !allowedFields.has(field));
  if (unknownField) {
    invalidInput('A requisição contém campos não permitidos.');
  }
}

function readName(value) {
  if (typeof value !== 'string') {
    invalidInput('Informe um nome válido.');
  }

  const nome = value.trim();
  if (!nome || nome.length > 150) {
    invalidInput('O nome deve conter entre 1 e 150 caracteres.');
  }
  return nome;
}

function readProfile(value) {
  if (typeof value !== 'string' || !PERFIS_OFICIAIS.has(value)) {
    invalidInput('Selecione um dos quatro perfis oficiais.');
  }
  return value;
}

function readBoolean(value, fieldName) {
  if (typeof value !== 'boolean') {
    invalidInput(`${fieldName} deve ser verdadeiro ou falso.`);
  }
  return value;
}

function readInteger(value, defaultValue, min, max, fieldName) {
  if (value === undefined) return defaultValue;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    invalidInput(`${fieldName} deve ser um número inteiro válido.`);
  }

  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < min || number > max) {
    invalidInput(`${fieldName} está fora do intervalo permitido.`);
  }
  return number;
}

export function validateUsuarioId(value) {
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
    throw new UserManagementError(400, 'INVALID_USER_ID', 'O identificador do usuário é inválido.');
  }
  return value.toLowerCase();
}

export function validateListUsuariosQuery(query = {}) {
  requireObject(query);
  rejectUnknownFields(query, new Set(['page', 'pageSize', 'search', 'perfil', 'ativo']));

  const page = readInteger(query.page, 1, 1, 100000, 'page');
  const pageSize = readInteger(query.pageSize, 20, 1, 100, 'pageSize');
  const search = query.search === undefined ? '' : query.search;
  if (typeof search !== 'string' || search.trim().length > 150) {
    invalidInput('A busca deve conter no máximo 150 caracteres.');
  }

  let perfil;
  if (query.perfil !== undefined && query.perfil !== '') {
    perfil = readProfile(query.perfil);
  }

  let ativo;
  if (query.ativo !== undefined && query.ativo !== '') {
    if (query.ativo !== 'true' && query.ativo !== 'false') {
      invalidInput('O filtro ativo deve ser true ou false.');
    }
    ativo = query.ativo === 'true';
  }

  return { page, pageSize, search: search.trim(), perfil, ativo };
}

export function validateCreateUsuarioPayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['nome', 'email', 'password', 'perfil']));

  const nome = readName(body.nome);
  if (typeof body.email !== 'string') {
    invalidInput('Informe um e-mail válido.');
  }
  const email = body.email.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    invalidInput('Informe um e-mail válido.');
  }
  if (typeof body.password !== 'string' ||
      body.password.length < 8 ||
      body.password.length > 128) {
    invalidInput('A senha inicial deve conter entre 8 e 128 caracteres.');
  }

  return {
    nome,
    email,
    password: body.password,
    perfil: readProfile(body.perfil),
  };
}

export function validateUpdateUsuarioPayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['nome', 'perfil', 'ativo']));

  const payload = {};
  if (Object.hasOwn(body, 'nome')) payload.nome = readName(body.nome);
  if (Object.hasOwn(body, 'perfil')) payload.perfil = readProfile(body.perfil);
  if (Object.hasOwn(body, 'ativo')) payload.ativo = readBoolean(body.ativo, 'ativo');
  if (Object.keys(payload).length === 0) {
    invalidInput('Informe ao menos um campo para atualizar.');
  }
  return payload;
}

export function validateUsuarioStatusPayload(body) {
  requireObject(body);
  rejectUnknownFields(body, new Set(['ativo']));
  return { ativo: readBoolean(body.ativo, 'ativo') };
}
