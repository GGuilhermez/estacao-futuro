import {
  validateDeliveryCreatePayload,
  validateDeliveryUpdatePayload,
  validateDomainId,
  validateIndicatorCreatePayload,
  validateIndicatorUpdatePayload,
  validateMemoryPayload,
  validatePilotPayload,
  validateStageCreatePayload,
  validateStageUpdatePayload,
} from '../validations/domain.validation.js';

function action(method, input, options = {}) {
  return async (req, res, next) => {
    try {
      const result = await method(...input(req));
      res.status(options.status || 200).json(options.wrap ? { [options.wrap]: result } : result);
    } catch (error) { next(error); }
  };
}

export function createProjectWorkflowsController(service) {
  return {
    listStages: action(service.listStages, (r) => [r.user, validateDomainId(r.params.projetoId)], { wrap: 'etapas' }),
    createStage: action(service.createStage, (r) => [r.user, validateDomainId(r.params.projetoId), validateStageCreatePayload(r.body)], { status: 201, wrap: 'etapa' }),
    updateStage: action(service.updateStage, (r) => [r.user, validateDomainId(r.params.etapaId), validateStageUpdatePayload(r.body)], { wrap: 'etapa' }),
    listDeliveries: action(service.listDeliveries, (r) => [r.user, validateDomainId(r.params.projetoId)], { wrap: 'entregas' }),
    createDelivery: action(service.createDelivery, (r) => [r.user, validateDomainId(r.params.etapaId), validateDeliveryCreatePayload(r.body)], { status: 201, wrap: 'entrega' }),
    updateDelivery: action(service.updateDelivery, (r) => [r.user, validateDomainId(r.params.entregaId), validateDeliveryUpdatePayload(r.body)], { wrap: 'entrega' }),
    listIndicators: action(service.listIndicators, (r) => [r.user, validateDomainId(r.params.projetoId)], { wrap: 'indicadores' }),
    createIndicator: action(service.createIndicator, (r) => [r.user, validateDomainId(r.params.projetoId), validateIndicatorCreatePayload(r.body)], { status: 201, wrap: 'indicador' }),
    updateIndicator: action(service.updateIndicator, (r) => [r.user, validateDomainId(r.params.indicadorId), validateIndicatorUpdatePayload(r.body)], { wrap: 'indicador' }),
    getPilot: action(service.getPilot, (r) => [r.user, validateDomainId(r.params.projetoId)], { wrap: 'piloto' }),
    savePilot: action(service.savePilot, (r) => [r.user, validateDomainId(r.params.projetoId), validatePilotPayload(r.body)], { wrap: 'piloto' }),
    getMemory: action(service.getMemory, (r) => [r.user, validateDomainId(r.params.projetoId)], { wrap: 'memoria' }),
    saveMemory: action(service.saveMemory, (r) => [r.user, validateDomainId(r.params.projetoId), validateMemoryPayload(r.body)], { wrap: 'memoria' }),
  };
}
