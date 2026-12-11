import { apiGet } from './api';

function listarAlertasInternos() {
  return apiGet('/dashboard/alertas');
}

export { listarAlertasInternos };
