import { validateDomainId, validateProjectCreatePayload, validateProjectQuery, validateProjectStatusPayload } from '../validations/domain.validation.js';

export function createProjetosController(service) {
  return {
    list: async (req, res, next) => {
      try { res.status(200).json(await service.list(req.user, validateProjectQuery(req.query))); } catch (error) { next(error); }
    },
    getById: async (req, res, next) => {
      try { res.status(200).json({ projeto: await service.getById(req.user, validateDomainId(req.params.id)) }); } catch (error) { next(error); }
    },
    create: async (req, res, next) => {
      try { res.status(201).json({ projeto: await service.create(req.user, validateProjectCreatePayload(req.body)) }); } catch (error) { next(error); }
    },
    updateStatus: async (req, res, next) => {
      try {
        const { status } = validateProjectStatusPayload(req.body);
        res.status(200).json({ projeto: await service.updateStatus(req.user, validateDomainId(req.params.id), status) });
      } catch (error) { next(error); }
    },
  };
}
