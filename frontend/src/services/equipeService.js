import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from './api';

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

function listarMembros(equipeId, parametros = {}) {
  return apiGet(
    `${recursos.equipes}/${encodeURIComponent(equipeId)}/membros`,
    parametros,
  );
}

function listarCandidatos(perfil, search = '') {
  return apiGet(`${recursos.equipes}/candidatos`, { perfil, search });
}

function atribuirOrientador(equipeId, orientadorId = null) {
  return apiPut(
    `${recursos.equipes}/${encodeURIComponent(equipeId)}/orientador`,
    { orientadorId },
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

function encerrarEquipe(equipeId) {
  return apiPost(`${recursos.equipes}/${encodeURIComponent(equipeId)}/encerrar`);
}

export {
  adicionarMembro,
  atribuirOrientador,
  atualizarEquipe,
  buscarEquipePorId,
  criarEquipe,
  encerrarEquipe,
  listarCandidatos,
  listarEquipes,
  listarMembros,
  removerMembro,
};
