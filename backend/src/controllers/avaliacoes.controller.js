import {
  validateEvaluationAssignmentPayload,
  validateEvaluationCreatePayload,
  validateEvaluationQuery,
  validateEvaluationReturnPayload,
  validateDomainId,
} from '../validations/domain.validation.js';

export function createAvaliacoesController(service) {
  return {
    list: async (req, res, next) => {
      try { res.status(200).json(await service.list(req.user, validateEvaluationQuery(req.query))); } catch (error) { next(error); }
    },
    listCriteria: async (req, res, next) => {
      try { res.status(200).json({ criterios: await service.listCriteria(req.user) }); } catch (error) { next(error); }
    },
    listAssignments: async (req, res, next) => {
      try { res.status(200).json(await service.listAssignments(req.user, validateEvaluationQuery(req.query))); } catch (error) { next(error); }
    },
    assign: async (req, res, next) => {
      try { res.status(201).json({ designacao: await service.assign(req.user, validateEvaluationAssignmentPayload(req.body)) }); } catch (error) { next(error); }
    },
    evaluate: async (req, res, next) => {
      try { res.status(201).json({ avaliacao: await service.evaluate(req.user, validateEvaluationCreatePayload(req.body)) }); } catch (error) { next(error); }
    },
    publish: async (req, res, next) => {
      try { res.status(200).json({ avaliacao: await service.publish(req.user, validateDomainId(req.params.id)) }); } catch (error) { next(error); }
    },
    returnForCorrection: async (req, res, next) => {
      try {
        const { justificativa } = validateEvaluationReturnPayload(req.body);
        res.status(200).json({ avaliacao: await service.returnForCorrection(req.user, validateDomainId(req.params.id), justificativa) });
      } catch (error) { next(error); }
    },
  };
}
