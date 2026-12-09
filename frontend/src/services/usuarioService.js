import { apiDelete, apiGet, apiPatch } from './api';

const recursos = Object.freeze({
  usuarios: '/usuarios',
});

function listarUsuarios(parametros = {}) {
  return apiGet(recursos.usuarios, parametros);
}

function buscarUsuarioPorId(id) {
  return apiGet(`${recursos.usuarios}/${encodeURIComponent(id)}`);
}

function atualizarUsuario(id, dados) {
  return apiPatch(`${recursos.usuarios}/${encodeURIComponent(id)}`, dados);
}

function excluirUsuario(id) {
  return apiDelete(`${recursos.usuarios}/${encodeURIComponent(id)}`);
}

export {
  atualizarUsuario,
  buscarUsuarioPorId,
  excluirUsuario,
  listarUsuarios,
};
