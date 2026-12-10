import { apiDelete, apiGet, apiPatch, apiPost } from './api';

const recurso = '/secretarias';

function listarSecretarias(parametros = {}) {
  return apiGet(recurso, parametros);
}

function buscarSecretariaPorId(id) {
  return apiGet(`${recurso}/${encodeURIComponent(id)}`);
}

function criarSecretaria(dados) {
  return apiPost(recurso, dados);
}

function atualizarSecretaria(id, dados) {
  return apiPatch(`${recurso}/${encodeURIComponent(id)}`, dados);
}

function atualizarStatusSecretaria(id, ativo) {
  return apiPatch(`${recurso}/${encodeURIComponent(id)}/status`, { ativo });
}

function listarGestoresSecretaria(id) {
  return apiGet(`${recurso}/${encodeURIComponent(id)}/gestores`);
}

function atribuirGestorSecretaria(id, usuarioId) {
  return apiPost(`${recurso}/${encodeURIComponent(id)}/gestores`, { usuarioId });
}

function removerGestorSecretaria(id, usuarioId) {
  return apiDelete(
    `${recurso}/${encodeURIComponent(id)}/gestores/${encodeURIComponent(usuarioId)}`,
  );
}

export {
  atribuirGestorSecretaria,
  atualizarSecretaria,
  atualizarStatusSecretaria,
  buscarSecretariaPorId,
  criarSecretaria,
  listarGestoresSecretaria,
  listarSecretarias,
  removerGestorSecretaria,
};
