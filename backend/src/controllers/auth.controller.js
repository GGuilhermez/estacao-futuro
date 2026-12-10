import { validateLoginPayload } from '../validations/auth.validation.js';

export function createAuthController(authService) {
  return {
    login: async (request, response, next) => {
      try {
        const credentials = validateLoginPayload(request.body);
        const result = await authService.login(credentials);
        response.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },

    me: (request, response) => {
      response.status(200).json({ user: request.user });
    },

    logout: (_request, response) => {
      response.status(204).end();
    },
  };
}
