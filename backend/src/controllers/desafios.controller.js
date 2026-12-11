import {
  validateChallengePayload,
  validateChallengeCancellationPayload,
  validateChallengeDecisionRequestPayload,
  validateChallengeQuery,
  validateDomainId,
  validateReviewReturnPayload,
} from '../validations/domain.validation.js';

export function createDesafiosController(service) {
  return {
    list: async (request, response, next) => {
      try {
        response.status(200).json(await service.list(
          request.user,
          validateChallengeQuery(request.query),
        ));
      } catch (error) {
        next(error);
      }
    },
    getById: async (request, response, next) => {
      try {
        const desafio = await service.getById(request.user, validateDomainId(request.params.id));
        response.status(200).json({ desafio });
      } catch (error) {
        next(error);
      }
    },
    create: async (request, response, next) => {
      try {
        const desafio = await service.create(
          request.user,
          validateChallengePayload(request.body),
        );
        response.status(201).json({ desafio });
      } catch (error) {
        next(error);
      }
    },
    update: async (request, response, next) => {
      try {
        const desafio = await service.update(
          request.user,
          validateDomainId(request.params.id),
          validateChallengePayload(request.body, { partial: true }),
        );
        response.status(200).json({ desafio });
      } catch (error) {
        next(error);
      }
    },
    submitForReview: async (request, response, next) => {
      try {
        const desafio = await service.submitForReview(
          request.user,
          validateDomainId(request.params.id),
        );
        response.status(200).json({ desafio });
      } catch (error) {
        next(error);
      }
    },
    publish: async (request, response, next) => {
      try {
        const desafio = await service.publish(
          request.user,
          validateDomainId(request.params.id),
        );
        response.status(200).json({ desafio });
      } catch (error) {
        next(error);
      }
    },
    returnForChanges: async (request, response, next) => {
      try {
        const { observacao } = validateReviewReturnPayload(request.body);
        const desafio = await service.returnForChanges(
          request.user,
          validateDomainId(request.params.id),
          observacao,
        );
        response.status(200).json({ desafio });
      } catch (error) {
        next(error);
      }
    },
    close: async (request, response, next) => {
      try {
        const desafio = await service.close(
          request.user,
          validateDomainId(request.params.id),
        );
        response.status(200).json({ desafio });
      } catch (error) {
        next(error);
      }
    },
    cancel: async (request, response, next) => {
      try {
        const desafio = await service.cancel(
          request.user,
          validateDomainId(request.params.id),
          validateChallengeCancellationPayload(request.body).justificativa,
        );
        response.status(200).json({ desafio });
      } catch (error) {
        next(error);
      }
    },
    requestDecision: async (request, response, next) => {
      try {
        const desafio = await service.requestDecision(
          request.user,
          validateDomainId(request.params.id),
          validateChallengeDecisionRequestPayload(request.body),
        );
        response.status(200).json({ desafio });
      } catch (error) {
        next(error);
      }
    },
  };
}
