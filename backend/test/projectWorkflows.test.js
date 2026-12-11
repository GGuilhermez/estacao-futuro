import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { createProjectWorkflowsService } from '../src/services/project-workflows.service.js';
import { validateDeliveryUpdatePayload, validateIndicatorCreatePayload, validateStageCreatePayload } from '../src/validations/domain.validation.js';

const ids = {
  project: '99999999-9999-4999-8999-999999999999',
  stage: '88888888-8888-4888-8888-888888888888',
  student: '44444444-4444-4444-8444-444444444444',
  professor: '33333333-3333-4333-8333-333333333333',
};

test('Professor can add a stage to an oriented project', async () => {
  let created;
  const project = { id: ids.project, orientadorId: ids.professor, proposta: { equipe: { orientadorId: ids.professor, membros: [] } } };
  const prisma = {
    projeto: { findFirst: async () => project },
    etapaProjeto: { create: async ({ data }) => (created = data) },
  };
  const service = createProjectWorkflowsService({ getPrisma: async () => prisma });
  await service.createStage({ id: ids.professor, perfil: 'PROFESSOR' }, ids.project, { titulo: 'Planejamento', descricao: null, ordem: 1, dataInicio: null, dataPrazo: null, responsavelId: null });
  assert.equal(created.projetoId, ids.project);
  assert.equal(created.ordem, 1);
});

test('delivery submission requires active project team membership', async () => {
  const project = { id: ids.project, orientadorId: ids.professor, proposta: { equipe: { orientadorId: ids.professor, membros: [] } } };
  const prisma = {
    etapaProjeto: { findUnique: async () => ({ id: ids.stage, projetoId: ids.project }) },
    projeto: { findFirst: async () => project },
  };
  const service = createProjectWorkflowsService({ getPrisma: async () => prisma });
  await assert.rejects(service.createDelivery({ id: ids.student, perfil: 'ESTUDANTE' }, ids.stage, { titulo: 'Entrega', descricao: null }), (error) => error.code === 'TEAM_MEMBERSHIP_REQUIRED');
});

test('delivery feedback history preserves prior text with author and timestamp', async () => {
  const original = { id: 'delivery', status: 'ENVIADA', observacoes: 'Anotação anterior', etapa: { projetoId: ids.project } };
  let saved;
  let reads = 0;
  const prisma = {
    entregaProjeto: {
      findUnique: async () => (++reads === 1 ? original : saved),
      updateMany: async ({ data }) => { saved = data; return { count: 1 }; },
    },
    usuario: { findMany: async () => [{ id: ids.professor, nome: 'Professora Exemplo', perfil: 'PROFESSOR' }] },
    projeto: { findFirst: async () => ({ id: ids.project, orientadorId: ids.professor, proposta: { equipe: { orientadorId: ids.professor, membros: [] } } }) },
  };
  const service = createProjectWorkflowsService({ getPrisma: async () => prisma });
  await service.updateDelivery({ id: ids.professor, perfil: 'PROFESSOR' }, 'delivery', { status: 'DEVOLVIDA', observacoes: 'Falta detalhar o resultado.' });
  assert.equal(saved.status, 'DEVOLVIDA');
  assert.match(saved.observacoes, /Anotação anterior/);
  assert.match(saved.observacoes, /Falta detalhar o resultado/);
  assert.match(saved.observacoes, new RegExp(ids.professor));
  assert.match(saved.observacoes, /\[\d{4}-\d{2}-\d{2}T/);
});

test('delivery history resolves author names and profile labels without returning author UUIDs', async () => {
  const authors = [
    { id: '11111111-1111-4111-8111-111111111111', nome: 'Ana Administradora', perfil: 'ADMINISTRADOR' },
    { id: '22222222-2222-4222-8222-222222222222', nome: 'Bruno Representante', perfil: 'GESTOR' },
    { id: ids.professor, nome: 'Carla Professora', perfil: 'PROFESSOR' },
    { id: ids.student, nome: 'Daniel Estudante', perfil: 'ESTUDANTE' },
  ];
  const observacoes = authors.map((user, index) =>
    `[2026-12-11T12:0${index}:00.000Z] Feedback registrado — usuário ${user.id}\nComentário ${index + 1}`,
  ).join('\n\n');
  const prisma = {
    projeto: { findFirst: async () => ({ id: ids.project, orientadorId: ids.professor, proposta: { equipe: { orientadorId: ids.professor, membros: [] } } }) },
    entregaProjeto: {
      findMany: async () => [{ id: 'delivery-id', titulo: 'Entrega', observacoes, etapa: { id: 'stage-id', titulo: 'Etapa', projetoId: ids.project }, remetente: { id: ids.student, nome: 'Daniel Estudante' } }],
    },
    usuario: { findMany: async ({ where, select }) => { assert.ok(where.id.in.length === 4); assert.deepEqual(select, { id: true, nome: true, perfil: true }); return authors; } },
  };
  const service = createProjectWorkflowsService({ getPrisma: async () => prisma });

  const expectedResponsaveis = [
    { nome: 'Ana Administradora', perfil: 'Administrador Institucional' },
    { nome: 'Bruno Representante', perfil: 'Representante Público' },
    { nome: 'Carla Professora', perfil: 'Professor' },
    { nome: 'Daniel Estudante', perfil: 'Estudante' },
  ];
  const viewers = [
    { id: authors[0].id, perfil: 'ADMINISTRADOR' },
    { id: authors[1].id, perfil: 'GESTOR' },
    { id: ids.professor, perfil: 'PROFESSOR' },
    { id: ids.student, perfil: 'ESTUDANTE' },
  ];

  for (const viewer of viewers) {
    const [delivery] = await service.listDeliveries(viewer, ids.project);
    assert.equal(Object.hasOwn(delivery, 'observacoes'), false);
    assert.deepEqual(delivery.historicoFeedback.map(({ responsavel }) => responsavel), expectedResponsaveis);
    assert.equal(delivery.historicoFeedback[0].dataHora, '2026-12-11T12:00:00.000Z');
    assert.equal(delivery.historicoFeedback[0].feedback, 'Comentário 1');
    assert.doesNotMatch(JSON.stringify(delivery.historicoFeedback), /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  }
});

test('legacy delivery notes remain visible without exposing UUID text', async () => {
  const legacyText = `Nota preservada\n\nResponsável ${ids.professor}`;
  const prisma = {
    projeto: { findFirst: async () => ({ id: ids.project, orientadorId: ids.professor, proposta: { equipe: { orientadorId: ids.professor, membros: [] } } }) },
    entregaProjeto: { findMany: async () => [{ id: 'delivery-id', observacoes: legacyText, etapa: null, remetente: null }] },
  };
  const service = createProjectWorkflowsService({ getPrisma: async () => prisma });

  const [delivery] = await service.listDeliveries({ id: ids.professor, perfil: 'PROFESSOR' }, ids.project);

  assert.equal(delivery.historicoFeedback[0].feedback, 'Nota preservada\n\nResponsável [identificador omitido]');
  assert.equal(delivery.historicoFeedback[0].responsavel, null);
});

test('stage and delivery validation rejects invalid workflow values', () => {
  assert.throws(() => validateStageCreatePayload({ titulo: 'Etapa', ordem: 0 }), /ordem deve ser um n[uú]mero inteiro positivo/i);
  assert.throws(() => validateDeliveryUpdatePayload({ status: 'APROVADA', professorId: ids.professor }), /campos n[aã]o permitidos/i);
});

test('indicator creation keeps optional numeric targets nullable', () => {
  assert.deepEqual(validateIndicatorCreatePayload({ nome: 'Participantes beneficiados' }), {
    nome: 'Participantes beneficiados', descricao: null, unidadeMedida: null, meta: null, valorObtido: null,
  });
});

test('workflow API keeps stage management and delivery submission permissions separate', async () => {
  const users = {
    'student-token': { id: ids.student, perfil: 'ESTUDANTE' },
    'professor-token': { id: ids.professor, perfil: 'PROFESSOR' },
  };
  const projectWorkflowsService = {
    listStages: async () => [],
    createStage: async (_actor, _projectId, payload) => payload,
    createDelivery: async (_actor, _stageId, payload) => payload,
  };
  const server = createApp({ authService: { authenticateAccessToken: async (token) => users[token] }, projectWorkflowsService }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const studentStage = await fetch(`${base}/projetos/${ids.project}/etapas`, { method: 'POST', headers: { Authorization: 'Bearer student-token', 'Content-Type': 'application/json' }, body: JSON.stringify({ titulo: 'Etapa', ordem: 1 }) });
    assert.equal(studentStage.status, 403);
    const submission = await fetch(`${base}/etapas/${ids.stage}/entregas`, { method: 'POST', headers: { Authorization: 'Bearer student-token', 'Content-Type': 'application/json' }, body: JSON.stringify({ titulo: 'Entrega' }) });
    assert.equal(submission.status, 201);
    const excluded = await fetch(`${base}/projetos/${ids.project}/piloto`, { headers: { Authorization: 'Bearer student-token' } });
    assert.equal(excluded.status, 404);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
