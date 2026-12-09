import { apiDelete, apiGet, apiPatch, apiPost } from './api';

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

function atualizarProjeto(id, dados) {
  return apiPatch(`${recursos.projetos}/${encodeURIComponent(id)}`, dados);
}

function excluirProjeto(id) {
  return apiDelete(`${recursos.projetos}/${encodeURIComponent(id)}`);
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
  atualizarProjeto,
  buscarProjetoPorId,
  criarProjeto,
  excluirProjeto,
  listarEntregas,
  listarEtapas,
  listarProjetos,
};
