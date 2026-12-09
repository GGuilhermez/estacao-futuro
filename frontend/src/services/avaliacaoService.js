import { apiDelete, apiGet, apiPatch, apiPost } from './api';

const recursos = Object.freeze({
  avaliacoes: '/avaliacoes',
});

function listarAvaliacoes(parametros = {}) {
  return apiGet(recursos.avaliacoes, parametros);
}

function buscarAvaliacaoPorId(id) {
  return apiGet(`${recursos.avaliacoes}/${encodeURIComponent(id)}`);
}

function criarAvaliacao(dados) {
  return apiPost(recursos.avaliacoes, dados);
}

function atualizarAvaliacao(id, dados) {
  return apiPatch(`${recursos.avaliacoes}/${encodeURIComponent(id)}`, dados);
}

function excluirAvaliacao(id) {
  return apiDelete(`${recursos.avaliacoes}/${encodeURIComponent(id)}`);
}

function concluirAvaliacao(id, dados) {
  return apiPost(
    `${recursos.avaliacoes}/${encodeURIComponent(id)}/concluir`,
    dados,
  );
}

export {
  atualizarAvaliacao,
  buscarAvaliacaoPorId,
  concluirAvaliacao,
  criarAvaliacao,
  excluirAvaliacao,
  listarAvaliacoes,
};
