import { apiGet, apiPost } from './api';

const recursos = Object.freeze({
  sessao: '/auth/sessao',
  login: '/auth/login',
  logout: '/auth/logout',
  refresh: '/auth/refresh',
});

function entrar(dados) {
  return apiPost(recursos.login, dados);
}

function sair() {
  return apiPost(recursos.logout);
}

function obterSessao() {
  return apiGet(recursos.sessao);
}

function renovarSessao(dados) {
  return apiPost(recursos.refresh, dados);
}

export {
  entrar,
  obterSessao,
  renovarSessao,
  sair,
};
