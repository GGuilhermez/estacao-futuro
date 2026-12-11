import {
  validateAdvisorPayload,
  validateCandidateQuery,
  validateDomainId,
  validateTeamMemberPayload,
  validateTeamPayload,
  validateTeamQuery,
} from '../validations/domain.validation.js';

export function createEquipesController(service) {
  return {
    list: async (request, response, next) => {
      try {
        response.status(200).json(await service.list(
          request.user,
          validateTeamQuery(request.query),
        ));
      } catch (error) {
        next(error);
      }
    },
    candidates: async (request, response, next) => {
      try {
        const usuarios = await service.candidates(
          request.user,
          validateCandidateQuery(request.query),
        );
        response.status(200).json({ usuarios });
      } catch (error) {
        next(error);
      }
    },
    getById: async (request, response, next) => {
      try {
        const equipe = await service.getById(request.user, validateDomainId(request.params.id));
        response.status(200).json({ equipe });
      } catch (error) {
        next(error);
      }
    },
    create: async (request, response, next) => {
      try {
        const equipe = await service.create(request.user, validateTeamPayload(request.body));
        response.status(201).json({ equipe });
      } catch (error) {
        next(error);
      }
    },
    update: async (request, response, next) => {
      try {
        const equipe = await service.update(
          request.user,
          validateDomainId(request.params.id),
          validateTeamPayload(request.body, { partial: true }),
        );
        response.status(200).json({ equipe });
      } catch (error) {
        next(error);
      }
    },
    assignAdvisor: async (request, response, next) => {
      try {
        const { orientadorId } = validateAdvisorPayload(request.body);
        const equipe = await service.assignAdvisor(
          request.user,
          validateDomainId(request.params.id),
          orientadorId,
        );
        response.status(200).json({ equipe });
      } catch (error) {
        next(error);
      }
    },
    listMembers: async (request, response, next) => {
      try {
        const equipe = await service.getById(request.user, validateDomainId(request.params.id));
        response.status(200).json({ membros: equipe.membros });
      } catch (error) {
        next(error);
      }
    },
    addMember: async (request, response, next) => {
      try {
        const { usuarioId } = validateTeamMemberPayload(request.body);
        const equipe = await service.addMember(
          request.user,
          validateDomainId(request.params.id),
          usuarioId,
        );
        response.status(201).json({ equipe });
      } catch (error) {
        next(error);
      }
    },
    removeMember: async (request, response, next) => {
      try {
        const equipe = await service.removeMember(
          request.user,
          validateDomainId(request.params.id),
          validateDomainId(request.params.usuarioId),
        );
        response.status(200).json({ equipe });
      } catch (error) {
        next(error);
      }
    },
    close: async (request, response, next) => {
      try {
        const equipe = await service.close(request.user, validateDomainId(request.params.id));
        response.status(200).json({ equipe });
      } catch (error) { next(error); }
    },
  };
}
