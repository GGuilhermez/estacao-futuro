import { apiDownload, apiGet } from './api';

function listarConsultas(parametros) {
  return apiGet('/consultas', parametros);
}

function exportarConsultasCsv(parametros) {
  return apiDownload('/consultas/exportar', parametros);
}

export { exportarConsultasCsv, listarConsultas };
