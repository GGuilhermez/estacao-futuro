import { apiGet, apiPatch, apiPost } from './api';

const recursos = Object.freeze({
  propostas: '/propostas',
});

function listarPropostas(parametros = {}) {
  return apiGet(recursos.propostas, parametros);
}

function buscarPropostaPorId(id) {
  return apiGet(`${recursos.propostas}/${encodeURIComponent(id)}`);
}

function criarProposta(dados) {
  return apiPost(recursos.propostas, dados);
}

function atualizarProposta(id, dados) {
  return apiPatch(`${recursos.propostas}/${encodeURIComponent(id)}`, dados);
}

function enviarProposta(id) {
  return apiPost(`${recursos.propostas}/${encodeURIComponent(id)}/enviar`);
}

function listarVersoesProposta(id) {
  return apiGet(`${recursos.propostas}/${encodeURIComponent(id)}/versoes`);
}

export {
  atualizarProposta,
  buscarPropostaPorId,
  criarProposta,
  enviarProposta,
  listarPropostas,
  listarVersoesProposta,
};
