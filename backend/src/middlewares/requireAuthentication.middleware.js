import { AuthError } from '../errors/authError.js';

export function requireAuthentication(authenticateAccessToken) {
  return async function authenticateRequest(request, _response, next) {
    const authorization = request.get('authorization') || '';
    const match = authorization.match(/^Bearer\s+([^\s]+)$/i);

    if (!match) {
      next(new AuthError(401, 'AUTH_TOKEN_REQUIRED', 'Autenticação obrigatória.'));
      return;
    }

    try {
      request.user = await authenticateAccessToken(match[1]);
      next();
    } catch (error) {
      next(error);
    }
  };
}
