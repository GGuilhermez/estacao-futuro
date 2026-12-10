import {
  validateCreateUsuarioPayload,
  validateListUsuariosQuery,
  validateUpdateUsuarioPayload,
  validateUsuarioId,
  validateUsuarioStatusPayload,
} from '../validations/user.validation.js';

export function createUsersController(usersService) {
  return {
    list: async (request, response, next) => {
      try {
        const query = validateListUsuariosQuery(request.query);
        response.status(200).json(await usersService.list(query));
      } catch (error) {
        next(error);
      }
    },

    getById: async (request, response, next) => {
      try {
        const id = validateUsuarioId(request.params.id);
        response.status(200).json({ usuario: await usersService.getById(id) });
      } catch (error) {
        next(error);
      }
    },

    create: async (request, response, next) => {
      try {
        const payload = validateCreateUsuarioPayload(request.body);
        response.status(201).json({ usuario: await usersService.create(payload) });
      } catch (error) {
        next(error);
      }
    },

    update: async (request, response, next) => {
      try {
        const id = validateUsuarioId(request.params.id);
        const payload = validateUpdateUsuarioPayload(request.body);
        response.status(200).json({ usuario: await usersService.update(id, payload) });
      } catch (error) {
        next(error);
      }
    },

    updateStatus: async (request, response, next) => {
      try {
        const id = validateUsuarioId(request.params.id);
        const { ativo } = validateUsuarioStatusPayload(request.body);
        response.status(200).json({ usuario: await usersService.updateStatus(id, ativo) });
      } catch (error) {
        next(error);
      }
    },
  };
}
