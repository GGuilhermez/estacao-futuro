import { apiGet, apiPatch, apiPost } from './api';

const recursos = Object.freeze({
  projetos: '/projetos',
});

function listarProjetos(parametros = {}) {
  return apiGet(recursos.projetos, parametros);
}

function buscarProjetoPorId(id) {
  return apiGet(`${recursos.projetos}/${encodeURIComponent(id)}`);
}

function criarProjeto(dados) {
  return apiPost(recursos.projetos, dados);
}

function atualizarSituacaoProjeto(id, status) {
  return apiPatch(`${recursos.projetos}/${encodeURIComponent(id)}/status`, { status });
}

function listarEtapas(projetoId, parametros = {}) {
  return apiGet(
    `${recursos.projetos}/${encodeURIComponent(projetoId)}/etapas`,
    parametros,
  );
}

function listarEntregas(projetoId, parametros = {}) {
  return apiGet(
    `${recursos.projetos}/${encodeURIComponent(projetoId)}/entregas`,
    parametros,
  );
}

export {
  buscarProjetoPorId,
  criarProjeto,
  atualizarSituacaoProjeto,
  listarEntregas,
  listarEtapas,
  listarProjetos,
};
