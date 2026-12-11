import { validateConsultationQuery } from '../validations/domain.validation.js';

export function createConsultasController(service) {
  return {
    list: async (req, res, next) => {
      try { res.status(200).json(await service.list(req.user, validateConsultationQuery(req.query))); } catch (error) { next(error); }
    },
    exportCsv: (_req, res) => {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Rota não encontrada.' });
    },
  };
}
