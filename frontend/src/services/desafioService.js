import { apiGet, apiPatch, apiPost } from './api';

const recursos = Object.freeze({
  desafios: '/desafios',
});

function listarDesafios(parametros = {}) {
  return apiGet(recursos.desafios, parametros);
}

function buscarDesafioPorId(id) {
  return apiGet(`${recursos.desafios}/${encodeURIComponent(id)}`);
}

function criarDesafio(dados) {
  return apiPost(recursos.desafios, dados);
}

function atualizarDesafio(id, dados) {
  return apiPatch(`${recursos.desafios}/${encodeURIComponent(id)}`, dados);
}

function publicarDesafio(id) {
  return apiPost(`${recursos.desafios}/${encodeURIComponent(id)}/publicar`);
}

function submeterDesafioParaRevisao(id) {
  return apiPost(`${recursos.desafios}/${encodeURIComponent(id)}/submeter-revisao`);
}

function devolverDesafioParaAjustes(id, observacao) {
  return apiPost(`${recursos.desafios}/${encodeURIComponent(id)}/devolver`, { observacao });
}

function encerrarDesafio(id) {
  return apiPost(`${recursos.desafios}/${encodeURIComponent(id)}/encerrar`);
}

function cancelarDesafio(id, justificativa) {
  return apiPost(`${recursos.desafios}/${encodeURIComponent(id)}/cancelar`, { justificativa });
}

function solicitarDecisaoDesafio(id, acao, justificativa = null) {
  return apiPost(`${recursos.desafios}/${encodeURIComponent(id)}/solicitar-decisao`, { acao, justificativa });
}

export {
  atualizarDesafio,
  buscarDesafioPorId,
  cancelarDesafio,
  criarDesafio,
  devolverDesafioParaAjustes,
  encerrarDesafio,
  listarDesafios,
  publicarDesafio,
  submeterDesafioParaRevisao,
  solicitarDecisaoDesafio,
};
