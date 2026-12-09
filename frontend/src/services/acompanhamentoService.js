import { apiGet, apiPatch, apiPost } from './api';

const recursos = Object.freeze({
  projetos: '/projetos',
  indicadores: '/indicadores-impacto',
});

function listarEtapas(projetoId, parametros = {}) {
  return apiGet(
    `${recursos.projetos}/${encodeURIComponent(projetoId)}/etapas`,
    parametros,
  );
}

function atualizarEtapa(projetoId, etapaId, dados) {
  return apiPatch(
    `${recursos.projetos}/${encodeURIComponent(projetoId)}/etapas/${encodeURIComponent(etapaId)}`,
    dados,
  );
}

function listarEntregas(projetoId, parametros = {}) {
  return apiGet(
    `${recursos.projetos}/${encodeURIComponent(projetoId)}/entregas`,
    parametros,
  );
}

function registrarEntrega(projetoId, dados) {
  return apiPost(
    `${recursos.projetos}/${encodeURIComponent(projetoId)}/entregas`,
    dados,
  );
}

function listarIndicadores(parametros = {}) {
  return apiGet(recursos.indicadores, parametros);
}

export {
  atualizarEtapa,
  listarEntregas,
  listarEtapas,
  listarIndicadores,
  registrarEntrega,
};
