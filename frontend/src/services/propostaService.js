import { apiDelete, apiGet, apiPatch, apiPost } from './api';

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

function excluirProposta(id) {
  return apiDelete(`${recursos.propostas}/${encodeURIComponent(id)}`);
}

function enviarParaAvaliacao(id) {
  return apiPost(`${recursos.propostas}/${encodeURIComponent(id)}/enviar-avaliacao`);
}

function solicitarAjustes(id, dados) {
  return apiPost(`${recursos.propostas}/${encodeURIComponent(id)}/ajustes`, dados);
}

function aprovarProposta(id) {
  return apiPost(`${recursos.propostas}/${encodeURIComponent(id)}/aprovar`);
}

function reprovarProposta(id, dados) {
  return apiPost(`${recursos.propostas}/${encodeURIComponent(id)}/reprovar`, dados);
}

export {
  aprovarProposta,
  atualizarProposta,
  buscarPropostaPorId,
  criarProposta,
  excluirProposta,
  enviarParaAvaliacao,
  listarPropostas,
  reprovarProposta,
  solicitarAjustes,
};
