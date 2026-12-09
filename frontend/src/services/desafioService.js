import { apiDelete, apiGet, apiPatch, apiPost } from './api';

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

function excluirDesafio(id) {
  return apiDelete(`${recursos.desafios}/${encodeURIComponent(id)}`);
}

function publicarDesafio(id) {
  return apiPost(`${recursos.desafios}/${encodeURIComponent(id)}/publicar`);
}

export {
  atualizarDesafio,
  buscarDesafioPorId,
  criarDesafio,
  excluirDesafio,
  listarDesafios,
  publicarDesafio,
};
