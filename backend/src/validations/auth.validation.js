import { AuthError } from '../errors/authError.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PASSWORD_LENGTH = 1024;

export function validateLoginPayload(body) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';

  if (email.length > 320 || !EMAIL_PATTERN.test(email) ||
      password.length === 0 || password.length > MAX_PASSWORD_LENGTH) {
    throw new AuthError(
      400,
      'INVALID_LOGIN_INPUT',
      'Informe um e-mail válido e uma senha.',
    );
  }

  return { email, password };
}
