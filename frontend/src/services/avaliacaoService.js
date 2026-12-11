import { apiGet, apiPost } from './api';

const recursos = Object.freeze({
  avaliacoes: '/avaliacoes',
});

function listarAvaliacoes(parametros = {}) {
  return apiGet(recursos.avaliacoes, parametros);
}

function listarCriteriosAvaliacao() {
  return apiGet(`${recursos.avaliacoes}/criterios`);
}

function listarDesignacoes(parametros = {}) {
  return apiGet(`${recursos.avaliacoes}/designacoes`, parametros);
}

function designarAvaliador(dados) {
  return apiPost(`${recursos.avaliacoes}/designacoes`, dados);
}

function registrarAvaliacao(dados) {
  return apiPost(recursos.avaliacoes, dados);
}

function publicarResultado(avaliacaoId) {
  return apiPost(`${recursos.avaliacoes}/${avaliacaoId}/publicar`, {});
}

function devolverAvaliacao(avaliacaoId, dados) {
  return apiPost(`${recursos.avaliacoes}/${avaliacaoId}/devolver`, dados);
}

export {
  listarCriteriosAvaliacao,
  listarDesignacoes,
  listarAvaliacoes,
  designarAvaliador,
  registrarAvaliacao,
  publicarResultado,
  devolverAvaliacao,
};
