import { apiDelete, apiGet, apiPatch, apiPost } from './api';

const recursos = Object.freeze({
  equipes: '/equipes',
});

function listarEquipes(parametros = {}) {
  return apiGet(recursos.equipes, parametros);
}

function buscarEquipePorId(id) {
  return apiGet(`${recursos.equipes}/${encodeURIComponent(id)}`);
}

function criarEquipe(dados) {
  return apiPost(recursos.equipes, dados);
}

function atualizarEquipe(id, dados) {
  return apiPatch(`${recursos.equipes}/${encodeURIComponent(id)}`, dados);
}

function excluirEquipe(id) {
  return apiDelete(`${recursos.equipes}/${encodeURIComponent(id)}`);
}

function listarMembros(equipeId, parametros = {}) {
  return apiGet(
    `${recursos.equipes}/${encodeURIComponent(equipeId)}/membros`,
    parametros,
  );
}

function adicionarMembro(equipeId, dados) {
  return apiPost(
    `${recursos.equipes}/${encodeURIComponent(equipeId)}/membros`,
    dados,
  );
}

function removerMembro(equipeId, usuarioId) {
  return apiDelete(
    `${recursos.equipes}/${encodeURIComponent(equipeId)}/membros/${encodeURIComponent(usuarioId)}`,
  );
}

export {
  adicionarMembro,
  atualizarEquipe,
  buscarEquipePorId,
  criarEquipe,
  excluirEquipe,
  listarEquipes,
  listarMembros,
  removerMembro,
};
