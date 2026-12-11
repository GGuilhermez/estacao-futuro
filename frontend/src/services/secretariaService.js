import { apiGet, apiPatch, apiPost } from './api';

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

export {
  atualizarSecretaria,
  atualizarStatusSecretaria,
  buscarSecretariaPorId,
  criarSecretaria,
  listarSecretarias,
};
