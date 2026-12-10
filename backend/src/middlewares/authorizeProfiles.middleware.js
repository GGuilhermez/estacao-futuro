import { AuthError } from '../errors/authError.js';

const PERFIS_PERMITIDOS = new Set([
  'ADMINISTRADOR',
  'GESTOR',
  'PROFESSOR',
  'ESTUDANTE',
]);

export function authorizeProfiles(...profiles) {
  if (profiles.length === 0 || profiles.some((profile) => !PERFIS_PERMITIDOS.has(profile))) {
    throw new TypeError('authorizeProfiles requer perfis oficiais do sistema.');
  }

  const allowedProfiles = new Set(profiles);

  return function authorizeRequest(request, _response, next) {
    if (!request.user) {
      next(new AuthError(401, 'AUTH_TOKEN_REQUIRED', 'Autenticação obrigatória.'));
      return;
    }

    if (!allowedProfiles.has(request.user.perfil)) {
      next(new AuthError(403, 'PROFILE_FORBIDDEN', 'Seu perfil não permite esta operação.'));
      return;
    }

    next();
  };
}
