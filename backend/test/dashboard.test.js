import assert from 'node:assert/strict';
import test from 'node:test';
import { createDashboardService } from '../src/services/dashboard.service.js';

test('dashboard returns real aggregate counts with profile scopes', async () => {
  const queries = {};
  const prisma = Object.fromEntries(['desafio', 'equipe', 'proposta', 'projeto', 'avaliacao'].map((model, index) => [model, {
    count: async ({ where }) => { queries[model] = where; return index + 2; },
  }]));
  const service = createDashboardService({ getPrisma: async () => prisma });
  const data = await service.getSummary({ id: '33333333-3333-4333-8333-333333333333', perfil: 'PROFESSOR' });
  assert.deepEqual(data.quantitativos, { desafios: 2, equipes: 3, propostas: 4, projetos: 5, avaliacoes: 6 });
  assert.deepEqual(queries.equipe, { orientadorId: '33333333-3333-4333-8333-333333333333' });
  assert.deepEqual(queries.avaliacao, { avaliadorId: '33333333-3333-4333-8333-333333333333' });
  assert.deepEqual(queries.desafio, { status: 'ABERTO' });
});

test('internal alerts are derived from assigned deadlines, pending deliveries and pending evaluations', async () => {
  const yesterday = new Date();
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const queries = {};
  const prisma = {
    etapaProjeto: { findMany: async ({ where }) => { queries.stages = where; return [{ titulo: 'Validação', status: 'ATRASADA', dataPrazo: yesterday, projeto: { titulo: 'Projeto X' } }]; } },
    desafio: { findMany: async ({ where }) => { queries.challenges = where; return []; } },
    entregaProjeto: { findMany: async ({ where }) => { queries.deliveries = where; return [{ titulo: 'Relatório', etapa: { titulo: 'Conclusão', projeto: { titulo: 'Projeto X' } } }]; } },
    avaliacao: { findMany: async ({ where }) => { queries.evaluations = where; return [{ proposta: { titulo: 'Proposta X' }, avaliador: { nome: 'Professor' } }]; } },
  };
  const service = createDashboardService({ getPrisma: async () => prisma });
  const admin = { id: '11111111-1111-4111-8111-111111111111', perfil: 'ADMINISTRADOR' };
  const { alertas } = await service.getAlerts(admin);
  assert.equal(queries.stages.responsavelId, admin.id);
  assert.equal(queries.deliveries.status, 'ENVIADA');
  assert.equal(queries.evaluations.statusRevisao, 'PENDENTE');
  assert.ok(alertas.some(({ tipo }) => tipo === 'PRAZO_VENCIDO'));
  assert.ok(alertas.some(({ tipo }) => tipo === 'ENTREGA_PENDENTE'));
  assert.ok(alertas.some(({ tipo }) => tipo === 'AVALIACAO_PENDENTE'));
});
