import {
  validateActivePayload,
  validateDomainId,
  validateSecretaryManagerPayload,
  validateSecretariaPayload,
  validateSecretariaQuery,
} from '../validations/domain.validation.js';

export function createSecretariasController(service) {
  return {
    list: async (request, response, next) => {
      try {
        response.status(200).json(await service.list(
          request.user,
          validateSecretariaQuery(request.query),
        ));
      } catch (error) {
        next(error);
      }
    },
    getById: async (request, response, next) => {
      try {
        const secretaria = await service.getById(request.user, validateDomainId(request.params.id));
        response.status(200).json({ secretaria });
      } catch (error) {
        next(error);
      }
    },
    listManagers: async (request, response, next) => {
      try {
        const secretaria = await service.getById(request.user, validateDomainId(request.params.id));
        response.status(200).json({ gestores: secretaria.gestores });
      } catch (error) {
        next(error);
      }
    },
    create: async (request, response, next) => {
      try {
        const secretaria = await service.create(
          request.user,
          validateSecretariaPayload(request.body),
        );
        response.status(201).json({ secretaria });
      } catch (error) {
        next(error);
      }
    },
    update: async (request, response, next) => {
      try {
        const secretaria = await service.update(
          request.user,
          validateDomainId(request.params.id),
          validateSecretariaPayload(request.body, { partial: true }),
        );
        response.status(200).json({ secretaria });
      } catch (error) {
        next(error);
      }
    },
    updateStatus: async (request, response, next) => {
      try {
        const { ativo } = validateActivePayload(request.body);
        const secretaria = await service.updateStatus(
          request.user,
          validateDomainId(request.params.id),
          ativo,
        );
        response.status(200).json({ secretaria });
      } catch (error) {
        next(error);
      }
    },
    addManager: async (request, response, next) => {
      try {
        const { usuarioId } = validateSecretaryManagerPayload(request.body);
        const secretaria = await service.addManager(
          request.user,
          validateDomainId(request.params.id),
          usuarioId,
        );
        response.status(201).json({ secretaria });
      } catch (error) {
        next(error);
      }
    },
    removeManager: async (request, response, next) => {
      try {
        const secretaria = await service.removeManager(
          request.user,
          validateDomainId(request.params.id),
          validateDomainId(request.params.usuarioId),
        );
        response.status(200).json({ secretaria });
      } catch (error) {
        next(error);
      }
    },
  };
}
