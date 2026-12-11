import { apiGet, apiPatch, apiPost, apiPut } from './api';

const projetos = '/projetos';
const etapas = '/etapas';
const entregas = '/entregas';
const indicadores = '/indicadores';

function listarEtapas(projetoId) {
  return apiGet(`${projetos}/${encodeURIComponent(projetoId)}/etapas`);
}
function criarEtapa(projetoId, dados) {
  return apiPost(`${projetos}/${encodeURIComponent(projetoId)}/etapas`, dados);
}
function atualizarEtapa(_projetoId, etapaId, dados) {
  return apiPatch(`${etapas}/${encodeURIComponent(etapaId)}`, dados);
}
function listarEntregas(projetoId) {
  return apiGet(`${projetos}/${encodeURIComponent(projetoId)}/entregas`);
}
function registrarEntrega(etapaId, dados) {
  return apiPost(`${etapas}/${encodeURIComponent(etapaId)}/entregas`, dados);
}
function atualizarEntrega(entregaId, dados) {
  return apiPatch(`${entregas}/${encodeURIComponent(entregaId)}`, dados);
}
function listarIndicadores(projetoId) {
  return apiGet(`${projetos}/${encodeURIComponent(projetoId)}/indicadores`);
}
function criarIndicador(projetoId, dados) {
  return apiPost(`${projetos}/${encodeURIComponent(projetoId)}/indicadores`, dados);
}
function atualizarIndicador(indicadorId, dados) {
  return apiPatch(`${indicadores}/${encodeURIComponent(indicadorId)}`, dados);
}
function consultarPiloto(projetoId) {
  return apiGet(`${projetos}/${encodeURIComponent(projetoId)}/piloto`);
}
function salvarPiloto(projetoId, dados) {
  return apiPut(`${projetos}/${encodeURIComponent(projetoId)}/piloto`, dados);
}
function consultarMemoria(projetoId) {
  return apiGet(`${projetos}/${encodeURIComponent(projetoId)}/memoria`);
}
function salvarMemoria(projetoId, dados) {
  return apiPut(`${projetos}/${encodeURIComponent(projetoId)}/memoria`, dados);
}

export {
  atualizarEntrega,
  atualizarEtapa,
  atualizarIndicador,
  consultarMemoria,
  consultarPiloto,
  criarEtapa,
  criarIndicador,
  listarEntregas,
  listarEtapas,
  listarIndicadores,
  registrarEntrega,
  salvarMemoria,
  salvarPiloto,
};
