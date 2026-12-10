import { apiDelete, apiGet, apiPatch, apiPost } from './api';

const recursos = Object.freeze({
  usuarios: '/usuarios',
});

function listarUsuarios(parametros = {}) {
  return apiGet(recursos.usuarios, parametros);
}

function criarUsuario(dados) {
  return apiPost(recursos.usuarios, dados);
}

function buscarUsuarioPorId(id) {
  return apiGet(`${recursos.usuarios}/${encodeURIComponent(id)}`);
}

function atualizarUsuario(id, dados) {
  return apiPatch(`${recursos.usuarios}/${encodeURIComponent(id)}`, dados);
}

function atualizarStatusUsuario(id, ativo) {
  return apiPatch(`${recursos.usuarios}/${encodeURIComponent(id)}/status`, { ativo });
}

function excluirUsuario(id) {
  return apiDelete(`${recursos.usuarios}/${encodeURIComponent(id)}`);
}

export {
  atualizarUsuario,
  atualizarStatusUsuario,
  buscarUsuarioPorId,
  criarUsuario,
  excluirUsuario,
  listarUsuarios,
};
