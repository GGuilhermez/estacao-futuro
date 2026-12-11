import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { createAvaliacoesService } from '../src/services/avaliacoes.service.js';
import { validateEvaluationQuery, validateEvaluationReturnPayload } from '../src/validations/domain.validation.js';

const admin = { id: '11111111-1111-4111-8111-111111111111', perfil: 'ADMINISTRADOR' };
const professor = { id: '33333333-3333-4333-8333-333333333333', perfil: 'PROFESSOR' };
const gestor = { id: '55555555-5555-4555-8555-555555555555', perfil: 'GESTOR' };
const propostaId = '88888888-8888-4888-8888-888888888888';
const avaliacaoId = '99999999-9999-4999-8999-999999999999';
const criterioId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

test('evaluation queries are scoped to the authenticated professor', async () => {
  let query;
  const service = createAvaliacoesService({ getPrisma: async () => ({
    avaliacao: { findMany: async (args) => { query = args; return []; }, count: async () => 0 },
  }) });
  await service.list(professor, { page: 1, pageSize: 20 });
  assert.deepEqual(query.where.AND[0], { avaliadorId: professor.id });
});

test('students see published results only', async () => {
  let query;
  const student = { id: '44444444-4444-4444-8444-444444444444', perfil: 'ESTUDANTE' };
  const service = createAvaliacoesService({ getPrisma: async () => ({
    avaliacao: { findMany: async (args) => { query = args; return []; }, count: async () => 0 },
  }) });
  await service.list(student, { page: 1, pageSize: 20 });
  assert.equal(query.where.AND[0].statusRevisao, 'PUBLICADA');
});

test('only active evaluation criteria are returned', async () => {
  let query;
  const service = createAvaliacoesService({ getPrisma: async () => ({ criterioAvaliacao: { findMany: async (args) => { query = args; return []; } } }) });
  await service.listCriteria(professor);
  assert.deepEqual(query.where, { ativo: true });
});

test('evaluation and return validations accept only defined values and require a reason', () => {
  assert.deepEqual(validateEvaluationQuery({ status: 'APROVADA', pageSize: '10' }), { page: 1, pageSize: 10, resultado: 'APROVADA' });
  assert.throws(() => validateEvaluationQuery({ status: 'PENDENTE' }), /resultado da avaliação é inválido/i);
  assert.throws(() => validateEvaluationReturnPayload({ justificativa: ' ' }), /Informe a justificativa/i);
  assert.deepEqual(validateEvaluationReturnPayload({ justificativa: 'Corrigir inconsistência' }), { justificativa: 'Corrigir inconsistência' });
});

test('only administrators can assign or publish through the API', async () => {
  const users = {
    'admin-token': admin,
    'professor-token': professor,
    'gestor-token': gestor,
    'student-token': { id: '44444444-4444-4444-8444-444444444444', perfil: 'ESTUDANTE' },
  };
  const service = {
    list: async () => ({ avaliacoes: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } }),
    listCriteria: async () => [],
    listAssignments: async () => ({ designacoes: [] }),
    assign: async (_actor, data) => data,
    evaluate: async (_actor, data) => data,
    publish: async (_actor, id) => ({ id }),
    returnForCorrection: async (_actor, id, justificativa) => ({ id, justificativa }),
  };
  const server = createApp({ authService: { authenticateAccessToken: async (token) => users[token] }, avaliacoesService: service }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const base = `http://127.0.0.1:${server.address().port}/api/avaliacoes`;
    assert.equal((await fetch(base)).status, 401);
    const assignedByProfessor = await fetch(`${base}/designacoes`, { method: 'POST', headers: { Authorization: 'Bearer professor-token', 'Content-Type': 'application/json' }, body: JSON.stringify({ propostaId, avaliadorId: professor.id }) });
    assert.equal(assignedByProfessor.status, 403);
    const publishByGestor = await fetch(`${base}/${avaliacaoId}/publicar`, { method: 'POST', headers: { Authorization: 'Bearer gestor-token', 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(publishByGestor.status, 403);
    const publishByEvaluator = await fetch(`${base}/${avaliacaoId}/publicar`, { method: 'POST', headers: { Authorization: 'Bearer professor-token', 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(publishByEvaluator.status, 403);
    const returnByStudent = await fetch(`${base}/${avaliacaoId}/devolver`, { method: 'POST', headers: { Authorization: 'Bearer student-token', 'Content-Type': 'application/json' }, body: JSON.stringify({ justificativa: 'x' }) });
    assert.equal(returnByStudent.status, 403);
    const published = await fetch(`${base}/${avaliacaoId}/publicar`, { method: 'POST', headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(published.status, 200);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('administrator receives not found when attempting to publish a nonexistent evaluation', async () => {
  const service = createAvaliacoesService({ getPrisma: async () => ({
    $transaction: (callback) => callback({ avaliacao: { findUnique: async () => null } }),
  }) });
  await assert.rejects(service.publish(admin, avaliacaoId), (error) => error.statusCode === 404 && error.code === 'EVALUATION_NOT_FOUND');
});

test('administrator designation rejects a professor from the proposal team or advisor role', async () => {
  for (const equipe of [{ orientadorId: professor.id, membros: [] }, { orientadorId: null, membros: [{ usuarioId: professor.id }] }]) {
    const tx = {
      proposta: { findUnique: async () => ({ id: propostaId, status: 'ENVIADA', equipe }) },
      usuario: { findUnique: async () => ({ ...professor, ativo: true }) },
      designacaoAvaliacao: { findFirst: async () => null },
    };
    const service = createAvaliacoesService({ getPrisma: async () => ({ $transaction: (callback) => callback(tx) }) });
    await assert.rejects(service.assign(admin, { propostaId, avaliadorId: professor.id }), (error) => error.code === 'EVALUATOR_CONFLICT');
  }
});

test('administrator designation rejects a Representative who created the challenge', async () => {
  const tx = {
    proposta: { findUnique: async () => ({ id: propostaId, status: 'ENVIADA', desafio: { criadoPor: gestor.id }, equipe: { orientadorId: null, membros: [] } }) },
    usuario: { findUnique: async () => ({ ...gestor, ativo: true }) },
    designacaoAvaliacao: { findFirst: async () => null },
  };
  const service = createAvaliacoesService({ getPrisma: async () => ({ $transaction: (callback) => callback(tx) }) });
  await assert.rejects(service.assign(admin, { propostaId, avaliadorId: gestor.id }), (error) => error.code === 'EVALUATOR_CONFLICT');
});

test('one active assignment can be replaced only with a reason and prior designation is retained', async () => {
  const old = { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', propostaId, avaliadorId: professor.id, ciclo: 3, ativa: true };
  let deactivated;
  let created;
  const tx = {
    proposta: { findUnique: async () => ({ id: propostaId, status: 'EM_AVALIACAO', equipe: { orientadorId: null, membros: [] } }) },
    usuario: { findUnique: async () => ({ ...gestor, ativo: true }) },
    designacaoAvaliacao: {
      findFirst: async ({ where }) => where.ativa ? old : null,
      update: async (args) => { deactivated = args; },
      create: async ({ data }) => (created = data),
    },
    avaliacao: { findFirst: async () => null },
  };
  const service = createAvaliacoesService({ getPrisma: async () => ({ $transaction: (callback) => callback(tx) }) });
  await assert.rejects(service.assign(admin, { propostaId, avaliadorId: gestor.id }), (error) => error.code === 'ACTIVE_DESIGNATION_EXISTS');
  await service.assign(admin, { propostaId, avaliadorId: gestor.id, justificativaSubstituicao: 'Impedimento informado' });
  assert.deepEqual(deactivated.data, { ativa: false, justificativaSubstituicao: 'Impedimento informado' });
  assert.equal(created.ciclo, 3);
  assert.equal(created.ativa, true);
});

test('only the assigned independent evaluator can submit once and submission awaits administrative review', async () => {
  let created;
  let previous = null;
  const tx = {
    designacaoAvaliacao: { findFirst: async ({ where }) => where.avaliadorId === professor.id ? ({ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', ciclo: 2, proposta: { status: 'EM_AVALIACAO', equipe: { orientadorId: null, membros: [] } } }) : null },
    avaliacao: {
      findFirst: async () => previous,
      create: async ({ data }) => {
        created = data;
        previous = { id: avaliacaoId, ...data, statusRevisao: 'PENDENTE' };
        return previous;
      },
    },
    criterioAvaliacao: { findMany: async () => [{ id: criterioId }] },
  };
  const service = createAvaliacoesService({ getPrisma: async () => ({ $transaction: (callback) => callback(tx) }) });
  const payload = { propostaId, resultado: 'APROVADA', notas: [{ criterioId, nota: '8' }] };
  const result = await service.evaluate(professor, payload);
  assert.equal(created.avaliadorId, professor.id);
  assert.equal(created.ciclo, 2);
  assert.equal(created.revisao, 1);
  assert.equal(created.designacaoId, 'cccccccc-cccc-4ccc-8ccc-cccccccccccc');
  assert.equal(result.statusRevisao, 'PENDENTE');
  await assert.rejects(service.evaluate(professor, payload), (error) => error.code === 'EVALUATION_ALREADY_SUBMITTED');
  await assert.rejects(service.evaluate(gestor, payload), (error) => error.code === 'EVALUATION_NOT_ASSIGNED');
});

test('returned review can be corrected as a new revision without overwriting history', async () => {
  const designacaoId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const history = [{ id: avaliacaoId, propostaId, designacaoId, ciclo: 1, revisao: 1, statusRevisao: 'PENDENTE', resultado: 'APROVADA' }];
  let reactivated = false;
  const tx = {
    avaliacao: {
      findUnique: async () => history[0],
      findFirst: async () => history.at(-1),
      updateMany: async ({ where, data }) => {
        if (history[0].id !== where.id || history[0].statusRevisao !== where.statusRevisao) return { count: 0 };
        Object.assign(history[0], data);
        return { count: 1 };
      },
      create: async ({ data }) => { const record = { id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', ...data, statusRevisao: 'PENDENTE' }; history.push(record); return record; },
    },
    designacaoAvaliacao: {
      findFirst: async () => ({ id: designacaoId, ciclo: 1, proposta: { status: 'EM_AVALIACAO', equipe: { orientadorId: null, membros: [] } } }),
      update: async ({ data }) => { reactivated = data.ativa; },
    },
    criterioAvaliacao: { findMany: async () => [{ id: criterioId }] },
  };
  const service = createAvaliacoesService({ getPrisma: async () => ({ $transaction: (callback) => callback(tx) }) });
  const returned = await service.returnForCorrection(admin, avaliacaoId, 'Rever justificativa');
  assert.equal(returned.statusRevisao, 'DEVOLVIDA');
  assert.equal(returned.justificativaDevolucao, 'Rever justificativa');
  assert.equal(reactivated, true);
  const corrected = await service.evaluate(professor, { propostaId, resultado: 'REPROVADA', notas: [{ criterioId, nota: '5' }] });
  assert.equal(corrected.revisao, 2);
  assert.equal(history.length, 2);
  assert.equal(history[0].statusRevisao, 'DEVOLVIDA');
});

test('a published adjustments result opens a new cycle only after the team resubmits', async () => {
  let createdAssignment;
  const tx = {
    proposta: { findUnique: async () => ({ id: propostaId, status: 'ENVIADA', equipe: { orientadorId: null, membros: [] } }), update: async () => {} },
    usuario: { findUnique: async () => ({ ...professor, ativo: true }) },
    avaliacao: {
      findFirst: async () => ({ ciclo: 1, revisao: 1, resultado: 'NECESSITA_AJUSTES', statusRevisao: 'PUBLICADA' }),
    },
    designacaoAvaliacao: {
      findFirst: async ({ where }) => where.ativa ? null : ({ ciclo: 1 }),
      create: async ({ data }) => (createdAssignment = data),
    },
  };
  const service = createAvaliacoesService({ getPrisma: async () => ({ $transaction: (callback) => callback(tx) }) });
  await service.assign(admin, { propostaId, avaliadorId: professor.id });
  assert.equal(createdAssignment.ciclo, 2);
  assert.equal(createdAssignment.ativa, true);

  tx.avaliacao.findFirst = async () => ({ ciclo: 1, revisao: 1, resultado: 'APROVADA', statusRevisao: 'PENDENTE' });
  await assert.rejects(service.assign(admin, { propostaId, avaliadorId: professor.id }), (error) => error.code === 'EVALUATION_CYCLE_NOT_READY');
});

test('only administrators publish pending latest evaluations and proposal status follows the published result', async () => {
  for (const [resultado, expectedStatus] of [['APROVADA', 'APROVADA'], ['REPROVADA', 'REPROVADA'], ['NECESSITA_AJUSTES', 'RASCUNHO']]) {
    let review = 'PENDENTE';
    let proposalStatus = 'EM_AVALIACAO';
    let finalUpdate;
    const evaluation = { id: avaliacaoId, propostaId, resultado, ciclo: 1, revisao: 1, statusRevisao: review };
    const tx = {
      avaliacao: {
        findUnique: async () => ({ ...evaluation, statusRevisao: review }),
        findFirst: async () => ({ id: avaliacaoId }),
        updateMany: async ({ where, data }) => {
          if (where.id !== avaliacaoId || where.statusRevisao !== review || review !== 'PENDENTE') return { count: 0 };
          finalUpdate = data;
          review = data.statusRevisao;
          return { count: 1 };
        },
      },
      proposta: {
        findUnique: async () => ({ status: proposalStatus }),
        update: async ({ data }) => { proposalStatus = data.status; },
      },
      designacaoAvaliacao: { updateMany: async () => ({ count: 1 }) },
    };
    const service = createAvaliacoesService({ getPrisma: async () => ({ $transaction: (callback) => callback(tx) }) });
    const published = await service.publish(admin, avaliacaoId);
    assert.equal(published.statusRevisao, 'PUBLICADA');
    assert.equal(finalUpdate.revisadaPor, admin.id);
    assert.equal(proposalStatus, expectedStatus);
    await assert.rejects(service.publish(admin, avaliacaoId), (error) => error.code === 'EVALUATION_STATE_CONFLICT');
  }
});

test('publication failure does not mark the evaluation published', async () => {
  const state = { review: 'PENDENTE' };
  const tx = {
    avaliacao: {
      findUnique: async () => ({ id: avaliacaoId, propostaId, resultado: 'APROVADA', ciclo: 1, revisao: 1, statusRevisao: state.review }),
      findFirst: async () => ({ id: avaliacaoId }),
      updateMany: async () => { state.review = 'PUBLICADA'; return { count: 1 }; },
    },
    proposta: { findUnique: async () => ({ status: 'EM_AVALIACAO' }), update: async () => { throw new Error('trigger rejected proposal transition'); } },
    designacaoAvaliacao: { updateMany: async () => ({ count: 1 }) },
  };
  const service = createAvaliacoesService({ getPrisma: async () => ({
    $transaction: async (callback) => {
      const before = state.review;
      try { return await callback(tx); }
      catch (error) { state.review = before; throw error; }
    },
  }) });
  await assert.rejects(service.publish(admin, avaliacaoId), /Não foi possível consultar as avaliações/);
  assert.equal(state.review, 'PENDENTE');
});

test('two administrators cannot both publish the same pending evaluation', async () => {
  const state = { review: 'PENDENTE', proposal: 'EM_AVALIACAO' };
  let readers = 0;
  let releaseReaders;
  const readBarrier = new Promise((resolve) => { releaseReaders = resolve; });
  const prisma = {
    $transaction: (callback) => callback({
      avaliacao: {
        findUnique: async () => {
          readers += 1;
          if (readers === 2) releaseReaders();
          await readBarrier;
          return { id: avaliacaoId, propostaId, resultado: 'APROVADA', ciclo: 1, revisao: 1, statusRevisao: state.review };
        },
        findFirst: async () => ({ id: avaliacaoId }),
        updateMany: async ({ where, data }) => {
          if (state.review !== where.statusRevisao) return { count: 0 };
          state.review = data.statusRevisao;
          return { count: 1 };
        },
      },
      proposta: {
        findUnique: async () => ({ status: state.proposal }),
        update: async ({ data }) => { state.proposal = data.status; },
      },
      designacaoAvaliacao: { updateMany: async () => ({ count: 1 }) },
    }),
  };
  const service = createAvaliacoesService({ getPrisma: async () => prisma });
  const outcomes = await Promise.allSettled([service.publish(admin, avaliacaoId), service.publish({ ...admin, id: gestor.id }, avaliacaoId)]);
  assert.equal(outcomes.filter((item) => item.status === 'fulfilled').length, 1);
  assert.equal(outcomes.filter((item) => item.status === 'rejected').length, 1);
  assert.equal(state.review, 'PUBLICADA');
  assert.equal(state.proposal, 'APROVADA');
});

test('returning an unmatched historical evaluation is rejected without changing it', async () => {
  let claimCalled = false;
  const tx = {
    avaliacao: {
      findUnique: async () => ({ id: avaliacaoId, propostaId, designacaoId: null, ciclo: 1, revisao: 1, statusRevisao: 'PENDENTE' }),
      updateMany: async () => { claimCalled = true; return { count: 1 }; },
    },
  };
  const service = createAvaliacoesService({ getPrisma: async () => ({ $transaction: (callback) => callback(tx) }) });
  await assert.rejects(service.returnForCorrection(admin, avaliacaoId, 'Revisar'), (error) => error.code === 'EVALUATION_DESIGNATION_MISSING');
  assert.equal(claimCalled, false);
});

test('the existing project trigger condition is checked before publishing a disapproval', async () => {
  let claimCalled = false;
  const tx = {
    avaliacao: {
      findUnique: async () => ({ id: avaliacaoId, propostaId, resultado: 'NECESSITA_AJUSTES', ciclo: 1, revisao: 1, statusRevisao: 'PENDENTE' }),
      findFirst: async () => ({ id: avaliacaoId }),
      updateMany: async () => { claimCalled = true; return { count: 1 }; },
    },
    proposta: { findUnique: async () => ({ status: 'APROVADA' }) },
    projeto: { findUnique: async () => ({ id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' }) },
  };
  const service = createAvaliacoesService({ getPrisma: async () => ({ $transaction: (callback) => callback(tx) }) });
  await assert.rejects(service.publish(admin, avaliacaoId), (error) => error.code === 'PROPOSAL_ALREADY_PROJECT');
  assert.equal(claimCalled, false);
});
