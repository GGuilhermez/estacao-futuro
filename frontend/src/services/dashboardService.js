import { apiGet } from './api';

function consultarResumoDashboard() {
  return apiGet('/dashboard');
}

export { consultarResumoDashboard };
