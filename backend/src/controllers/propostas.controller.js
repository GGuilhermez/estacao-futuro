import {
  validateDomainId,
  validateProposalCreatePayload,
  validateProposalQuery,
  validateProposalUpdatePayload,
} from '../validations/domain.validation.js';

export function createPropostasController(service) {
  return {
    list: async (request, response, next) => {
      try {
        response.status(200).json(await service.list(
          request.user,
          validateProposalQuery(request.query),
        ));
      } catch (error) {
        next(error);
      }
    },
    getById: async (request, response, next) => {
      try {
        const proposta = await service.getById(request.user, validateDomainId(request.params.id));
        response.status(200).json({ proposta });
      } catch (error) {
        next(error);
      }
    },
    create: async (request, response, next) => {
      try {
        const proposta = await service.create(
          request.user,
          validateProposalCreatePayload(request.body),
        );
        response.status(201).json({ proposta });
      } catch (error) {
        next(error);
      }
    },
    update: async (request, response, next) => {
      try {
        const proposta = await service.update(
          request.user,
          validateDomainId(request.params.id),
          validateProposalUpdatePayload(request.body),
        );
        response.status(200).json({ proposta });
      } catch (error) {
        next(error);
      }
    },
    submit: async (request, response, next) => {
      try {
        const proposta = await service.submit(
          request.user,
          validateDomainId(request.params.id),
        );
        response.status(200).json({ proposta });
      } catch (error) {
        next(error);
      }
    },
    listVersions: async (request, response, next) => {
      try {
        const versoes = await service.listVersions(
          request.user,
          validateDomainId(request.params.id),
        );
        response.status(200).json({ versoes });
      } catch (error) {
        next(error);
      }
    },
  };
}
