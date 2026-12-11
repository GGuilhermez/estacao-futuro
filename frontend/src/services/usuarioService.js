import { apiGet, apiPatch, apiPost } from './api';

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

export {
  atualizarUsuario,
  atualizarStatusUsuario,
  buscarUsuarioPorId,
  criarUsuario,
  listarUsuarios,
};
