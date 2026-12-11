import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { DomainError } from '../src/errors/domainError.js';
import { createDesafiosService, challengeAcceptsProposals } from '../src/services/desafios.service.js';
import { createEquipesService } from '../src/services/equipes.service.js';
import { createPropostasService } from '../src/services/propostas.service.js';
import { createSecretariasService } from '../src/services/secretarias.service.js';
import {
  validateChallengePayload,
  validateProposalCreatePayload,
  validateSecretariaPayload,
  validateTeamPayload,
} from '../src/validations/domain.validation.js';

const ids = {
  admin: '11111111-1111-4111-8111-111111111111',
  manager: '22222222-2222-4222-8222-222222222222',
  professor: '33333333-3333-4333-8333-333333333333',
  student: '44444444-4444-4444-8444-444444444444',
  secretary: '55555555-5555-4555-8555-555555555555',
  challenge: '66666666-6666-4666-8666-666666666666',
  team: '77777777-7777-4777-8777-777777777777',
  proposal: '88888888-8888-4888-8888-888888888888',
};

const profiles = {
  admin: { id: ids.admin, nome: 'Admin', perfil: 'ADMINISTRADOR' },
  manager: { id: ids.manager, nome: 'Gestor', perfil: 'GESTOR' },
  professor: { id: ids.professor, nome: 'Professora', perfil: 'PROFESSOR' },
  student: { id: ids.student, nome: 'Estudante', perfil: 'ESTUDANTE' },
};

async function withServer(services, run) {
  const authService = {
    authenticateAccessToken: async (token) => {
      const user = Object.entries(profiles).find(([key]) => `${key}-token` === token)?.[1];
      if (!user) {
        throw Object.assign(new Error('Invalid token'), {
          statusCode: 401,
          code: 'INVALID_AUTH_TOKEN',
          expose: true,
        });
      }
      return user;
    },
  };
  const server = createApp({ authService, ...services }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

function auth(token) {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

test('secretariat API is authenticated and representatives only see their challenge scope', async () => {
  const actors = [];
  const secretariasService = {
    list: async (actor) => {
      actors.push(actor);
      return { secretarias: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } };
    },
  };

  await withServer({ secretariasService }, async (baseUrl) => {
    const missing = await fetch(`${baseUrl}/api/secretarias`);
    const student = await fetch(`${baseUrl}/api/secretarias`, { headers: auth('student-token') });
    const manager = await fetch(`${baseUrl}/api/secretarias`, { headers: auth('manager-token') });
    assert.equal(missing.status, 401);
    assert.equal(student.status, 403);
    assert.equal(manager.status, 200);
    assert.equal(actors[0].id, ids.manager);
  });
});

test('secretariat list logs real Prisma failures and keeps the generic 503 response', async () => {
  const originalError = Object.assign(new Error('Prisma diagnostic detail'), { code: 'P2021' });
  const logs = [];
  const originalConsoleError = console.error;
  console.error = (...args) => logs.push(args);
  const service = createSecretariasService({
    getPrisma: async () => ({
      secretaria: {
        findMany: async () => { throw originalError; },
        count: async () => 0,
      },
    }),
  });

  try {
    await withServer({ secretariasService: service }, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/secretarias`, { headers: auth('admin-token') });
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), {
        code: 'SECRETARIA_UNAVAILABLE',
        message: 'Não foi possível acessar as secretarias.',
      });
    });
    assert.equal(logs.length, 1);
    assert.match(logs[0][0], /secretarias no Prisma/);
    assert.equal(logs[0][1], originalError);
  } finally {
    console.error = originalConsoleError;
  }
});

test('secretariat reads do not request the absent secretary-manager relation', async () => {
  let query;
  const service = createSecretariasService({
    getPrisma: async () => ({ secretaria: {
      findMany: async (args) => { query = args; return []; },
      count: async () => 0,
    } }),
  });
  const result = await service.list(profiles.admin, { page: 1, pageSize: 20, search: '', ativo: undefined });
  assert.deepEqual(result.secretarias, []);
  assert.deepEqual(query.select, {
    id: true, nome: true, descricao: true, ativo: true, createdAt: true,
    _count: { select: { desafios: true } },
  });
  assert.doesNotMatch(JSON.stringify(query), /gestores|secretaria_gestores/);
});

test('four official profiles can read only the domain routes allowed to them', async () => {
  const emptyList = async () => ({
    desafios: [], propostas: [], equipes: [],
    pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
  });
  await withServer({
    desafiosService: { list: emptyList },
    propostasService: { list: emptyList },
    equipesService: { list: emptyList },
  }, async (baseUrl) => {
    for (const token of ['admin-token', 'manager-token', 'professor-token', 'student-token']) {
      const response = await fetch(`${baseUrl}/api/desafios`, { headers: auth(token) });
      assert.equal(response.status, 200, token);
      const proposals = await fetch(`${baseUrl}/api/propostas`, { headers: auth(token) });
      assert.equal(proposals.status, 200, token);
    }

    for (const token of ['admin-token', 'professor-token', 'student-token']) {
      const response = await fetch(`${baseUrl}/api/equipes`, { headers: auth(token) });
      assert.equal(response.status, 200, token);
    }
    const gestorTeams = await fetch(`${baseUrl}/api/equipes`, { headers: auth('manager-token') });
    assert.equal(gestorTeams.status, 403);
  });
});

test('proposal creation endpoint is restricted to Estudante profile', async () => {
  let createdBy;
  await withServer({
    propostasService: {
      create: async (actor, payload) => {
        createdBy = actor.id;
        return { id: ids.proposal, ...payload };
      },
    },
  }, async (baseUrl) => {
    const payload = {
      desafioId: ids.challenge,
      equipeId: ids.team,
      titulo: 'Proposta de teste',
      problema: 'Problema',
      solucao: 'Solução',
      justificativa: 'Justificativa',
      objetivos: 'Objetivos',
    };
    const adminResponse = await fetch(`${baseUrl}/api/propostas`, {
      method: 'POST',
      headers: { ...auth('admin-token'), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const studentResponse = await fetch(`${baseUrl}/api/propostas`, {
      method: 'POST',
      headers: { ...auth('student-token'), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    assert.equal(adminResponse.status, 403);
    assert.equal(studentResponse.status, 201);
    assert.equal(createdBy, ids.student);
  });
});

test('secretariat list lets a Gestor choose a secretaria for a first challenge', async () => {
  let receivedWhere;
  const prisma = {
    secretaria: {
      findMany: async ({ where }) => {
        receivedWhere = where;
        return [];
      },
      count: async () => 0,
    },
  };
  const service = createSecretariasService({ getPrisma: async () => prisma });
  const result = await service.list(profiles.manager, {
    page: 1,
    pageSize: 20,
    search: '',
    ativo: undefined,
  });
  assert.deepEqual(receivedWhere, {});
  assert.deepEqual(result.secretarias, []);
});

test('public challenge reads only return open challenges', async () => {
  let receivedWhere;
  const prisma = {
    desafio: {
      findMany: async ({ where }) => {
        receivedWhere = where;
        return [];
      },
      count: async () => 0,
    },
  };
  const service = createDesafiosService({ getPrisma: async () => prisma });
  await service.list(profiles.student, {
    page: 1,
    pageSize: 20,
    search: '',
    status: undefined,
  });
  assert.equal(receivedWhere.status, 'ABERTO');
  assert.equal(challengeAcceptsProposals({ status: 'RASCUNHO' }), false);
  assert.equal(challengeAcceptsProposals({ status: 'ABERTO' }), true);
});

test('professor creates a team under own advising and links its challenge and students', async () => {
  let created;
  const tx = {
    desafio: { findUnique: async () => ({ id: ids.challenge, status: 'ABERTO', dataAbertura: null, dataEncerramento: null }) },
    usuario: {
      findUnique: async ({ where }) => ({ id: where.id, perfil: 'PROFESSOR', ativo: true }),
      findMany: async ({ where }) => where.id.in.map((id) => ({ id })),
    },
    membroEquipe: { findFirst: async () => null },
    equipe: { create: async ({ data }) => { created = data; return { id: ids.team, ...data, desafio: { titulo: 'Desafio' }, orientador: { nome: 'Professora' }, membros: [], _count: { propostas: 0 } }; } },
    equipeHistorico: { create: async () => ({}) },
  };
  const service = createEquipesService({ getPrisma: async () => ({ $transaction: (callback) => callback(tx) }) });
  await service.create(profiles.professor, { nome: 'Equipe', descricao: null, desafioId: ids.challenge, estudanteIds: [ids.student] });
  assert.equal(created.orientadorId, ids.professor);
  assert.deepEqual(created.membros.create, [{ usuarioId: ids.student, funcao: 'ESTUDANTE' }]);
  assert.equal(created.desafioId, ids.challenge);
});

test('students cannot add or remove team members and professors cannot reassign advisors', async () => {
  const service = createEquipesService({ getPrisma: async () => ({}) });
  await assert.rejects(service.addMember(profiles.student, ids.team, ids.student), (error) => error.code === 'PROFILE_FORBIDDEN');
  await assert.rejects(service.removeMember(profiles.student, ids.team, ids.student), (error) => error.code === 'PROFILE_FORBIDDEN');
  await assert.rejects(service.assignAdvisor(profiles.professor, ids.team, ids.professor), (error) => error.code === 'PROFILE_FORBIDDEN');
});
test('team payload rejects a sixth student and repeated student IDs', () => {
  const idsSix = [ids.student, ...Array.from({ length: 5 }, (_, index) => `99999999-9999-4999-8999-${String(index + 1).padStart(12, '0')}`)];
  assert.throws(() => validateTeamPayload({ nome: 'Equipe', descricao: null, desafioId: ids.challenge, estudanteIds: idsSix }), /cinco estudantes/);
  assert.throws(() => validateTeamPayload({ nome: 'Equipe', descricao: null, desafioId: ids.challenge, estudanteIds: [ids.student, ids.student] }), /repita estudantes/);
});
test('student cannot create or modify a team', async () => {
  const service = createEquipesService({ getPrisma: async () => ({}) });
  await assert.rejects(service.create(profiles.student, { nome: 'Equipe', desafioId: ids.challenge }), (error) => error.code === 'PROFILE_FORBIDDEN');
  await assert.rejects(service.update(profiles.student, ids.team, { nome: 'Alterada' }), (error) => error.code === 'PROFILE_FORBIDDEN');
});
function proposalTransaction(challengeStatus, calls) {
  const challenge = {
    id: ids.challenge,
    status: challengeStatus,
    dataAbertura: null,
    dataEncerramento: null,
  };
  const proposal = {
    id: ids.proposal,
    desafioId: ids.challenge,
    equipeId: ids.team,
    titulo: 'Proposta de teste',
    problema: 'Problema',
    solucao: 'Solução',
    justificativa: 'Justificativa',
    objetivos: 'Objetivos',
    metodologia: null,
    resultadosEsperados: null,
    versao: 1,
    status: 'RASCUNHO',
    criadoPor: ids.student,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    desafio: { ...challenge, secretaria: { id: ids.secretary, nome: 'Secretaria de teste' } },
    equipe: { id: ids.team, nome: 'Equipe de teste', orientador: null },
    criador: { id: ids.student, nome: 'Estudante' },
  };
  const transaction = {
    desafio: { findUnique: async () => challenge },
    equipe: { findUnique: async () => ({ id: ids.team, orientadorId: ids.professor }) },
    membroEquipe: { findFirst: async () => ({ id: 'membership' }) },
    proposta: {
      findUnique: async () => proposal,
      findFirst: async () => null,
      count: async () => 0,
      create: async ({ data }) => {
        calls.proposal = data;
        return { ...proposal, ...data };
      },
    },
    propostaVersao: {
      create: async ({ data }) => {
        calls.version = data;
        return { id: 'version', ...data };
      },
    },
  };
  return transaction;
}

test('proposal is stored as a draft with an initial immutable version', async () => {
  const calls = {};
  const prisma = {
    $transaction: async (callback) => callback(proposalTransaction('ABERTO', calls)),
  };
  const service = createPropostasService({ getPrisma: async () => prisma });
  const proposal = await service.create(profiles.student, {
    desafioId: ids.challenge,
    equipeId: ids.team,
    titulo: 'Proposta de teste',
    problema: 'Problema',
    solucao: 'Solução',
    justificativa: 'Justificativa',
    objetivos: 'Objetivos',
    metodologia: null,
    resultadosEsperados: null,
  });
  assert.equal(proposal.status, 'RASCUNHO');
  assert.equal(calls.proposal.criadoPor, ids.student);
  assert.equal(calls.proposal.versao, 1);
  assert.equal(calls.version.propostaId, ids.proposal);
  assert.equal(calls.version.numero, 1);
  assert.equal(calls.version.alteradoPor, ids.student);
});

test('an active student teammate can edit a draft created by another teammate', async () => {
  const teammate = { ...profiles.student, id: '99999999-9999-4999-8999-999999999999' };
  const calls = {};
  const transaction = proposalTransaction('ABERTO', calls);
  transaction.proposta.update = async ({ data }) => {
    calls.updated = data;
    return { ...(await transaction.proposta.findUnique()), ...data, versao: 2 };
  };
  const service = createPropostasService({ getPrisma: async () => ({ $transaction: (callback) => callback(transaction) }) });

  await service.update(teammate, ids.proposal, { titulo: 'Título revisado pela equipe' });

  assert.equal(calls.updated.titulo, 'Título revisado pela equipe');
  assert.equal(calls.version.alteradoPor, teammate.id);
});

test('a former student teammate cannot edit a draft after leaving the team', async () => {
  const teammate = { ...profiles.student, id: '99999999-9999-4999-8999-999999999999' };
  const transaction = proposalTransaction('ABERTO', {});
  transaction.membroEquipe.findFirst = async () => null;
  const service = createPropostasService({ getPrisma: async () => ({ $transaction: (callback) => callback(transaction) }) });

  await assert.rejects(
    service.update(teammate, ids.proposal, { titulo: 'Tentativa sem vínculo ativo' }),
    (error) => error instanceof DomainError && error.statusCode === 403 && error.code === 'TEAM_MEMBERSHIP_REQUIRED',
  );
});

test('proposal creation requires a professor advisor on its team', async () => {
  const transaction = proposalTransaction('ABERTO', {});
  transaction.equipe.findUnique = async () => ({ id: ids.team, orientadorId: null });
  const service = createPropostasService({ getPrisma: async () => ({ $transaction: (callback) => callback(transaction) }) });
  await assert.rejects(
    service.create(profiles.student, {
      desafioId: ids.challenge, equipeId: ids.team, titulo: 'Proposta', problema: 'Problema',
      solucao: 'Solução', justificativa: 'Justificativa', objetivos: 'Objetivos',
    }),
    (error) => error instanceof DomainError && error.statusCode === 409 && error.code === 'TEAM_ADVISOR_REQUIRED',
  );
});

test('proposal creation is rejected while challenge is not open', async () => {
  const prisma = {
    $transaction: async (callback) => callback(proposalTransaction('RASCUNHO', {})),
  };
  const service = createPropostasService({ getPrisma: async () => prisma });
  await assert.rejects(
    service.create(profiles.student, {
      desafioId: ids.challenge,
      equipeId: ids.team,
      titulo: 'Proposta de teste',
      problema: 'Problema',
      solucao: 'Solução',
      justificativa: 'Justificativa',
      objetivos: 'Objetivos',
    }),
    (error) => error instanceof DomainError &&
      error.statusCode === 409 &&
      error.code === 'CHALLENGE_NOT_OPEN',
  );
});

test('team cannot create a second proposal for the same challenge', async () => {
  const transaction = proposalTransaction('ABERTO', {});
  transaction.proposta.findFirst = async () => ({ id: 'existing-proposal' });
  const service = createPropostasService({ getPrisma: async () => ({ $transaction: async (callback) => callback(transaction) }) });
  await assert.rejects(
    service.create(profiles.student, { desafioId: ids.challenge, equipeId: ids.team, titulo: 'Outra proposta', problema: 'P', solucao: 'S', justificativa: 'J', objetivos: 'O' }),
    (error) => error instanceof DomainError && error.code === 'TEAM_CHALLENGE_PROPOSAL_EXISTS',
  );
});

test('team cannot submit a third non-draft proposal', async () => {
  const transaction = proposalTransaction('ABERTO', {});
  transaction.proposta.count = async () => 2;
  const service = createPropostasService({ getPrisma: async () => ({ $transaction: async (callback) => callback(transaction) }) });
  await assert.rejects(
    service.submit(profiles.student, ids.proposal),
    (error) => error instanceof DomainError && error.code === 'TEAM_ACTIVE_PROPOSAL_LIMIT',
  );
});

test('post-submission team composition changes require institutional administrator authorization', async () => {
  const team = { id: ids.team, nome: 'Equipe', orientadorId: ids.professor, membros: [], createdAt: new Date(), _count: { propostas: 1 } };
  const prisma = {
    equipe: { findFirst: async () => team },
    proposta: { findMany: async () => [{ desafioId: ids.challenge }] },
    usuario: { findUnique: async () => ({ id: ids.student, perfil: 'ESTUDANTE', ativo: true }) },
  };
  const service = createEquipesService({ getPrisma: async () => prisma });
  await assert.rejects(service.addMember(profiles.professor, ids.team, ids.student), (error) => error.code === 'TEAM_COMPOSITION_ADMIN_REQUIRED');
});

test('student cannot submit a proposal for a challenge contested by another active team', async () => {
  const proposal = { id: ids.proposal, desafioId: ids.challenge, equipeId: ids.team, status: 'RASCUNHO', criadoPor: ids.student, versao: 1, desafio: { id: ids.challenge, status: 'ABERTO', dataAbertura: null, dataEncerramento: null }, avaliacoes: [] };
  let findFirstCalls = 0;
  const tx = {
    proposta: {
      findUnique: async () => proposal,
      findFirst: async () => (++findFirstCalls === 1 ? null : { id: 'competing-proposal' }),
      count: async () => 0,
    },
    membroEquipe: { findFirst: async () => ({ id: 'membership' }) },
  };
  const service = createPropostasService({ getPrisma: async () => ({ $transaction: (callback) => callback(tx) }) });
  await assert.rejects(service.submit(profiles.student, ids.proposal), (error) => error.code === 'STUDENT_COMPETING_TEAM');
});

test('adjustment deadline overrides the challenge submission window for correction and resubmission', async () => {
  const futureDate = new Date('2099-12-31T00:00:00.000Z');
  let current = {
    id: ids.proposal, desafioId: ids.challenge, equipeId: ids.team, versao: 1,
    status: 'RASCUNHO', criadoPor: ids.student, titulo: 'Proposta', problema: 'P', solucao: 'S', justificativa: 'J', objetivos: 'O',
    metodologia: null, resultadosEsperados: null,
    desafio: { id: ids.challenge, status: 'ENCERRADO', dataAbertura: null, dataEncerramento: new Date('2020-01-01T00:00:00Z') },
    avaliacoes: [{ resultado: 'NECESSITA_AJUSTES', statusRevisao: 'PUBLICADA', prazoAjustes: futureDate }],
  };
  const versions = [];
  const tx = {
    membroEquipe: { findFirst: async () => ({ id: 'membership' }) },
    proposta: {
      findUnique: async () => current,
      findFirst: async () => null,
      count: async () => 0,
      update: async ({ data }) => { current = { ...current, ...data, versao: current.versao + 1 }; return current; },
    },
    propostaVersao: { create: async ({ data }) => { versions.push(data); return data; } },
  };
  const service = createPropostasService({ getPrisma: async () => ({ $transaction: async (callback) => callback(tx) }) });
  await service.update(profiles.student, ids.proposal, { titulo: 'Corrigida' });
  const submitted = await service.submit(profiles.student, ids.proposal);
  assert.equal(submitted.status, 'ENVIADA');
  assert.equal(versions.length, 2);
});

test('adjustment resubmission is rejected after its specific deadline', async () => {
  const pastDate = new Date('2000-01-01T00:00:00.000Z');
  const current = {
    id: ids.proposal, desafioId: ids.challenge, equipeId: ids.team, versao: 1, status: 'RASCUNHO', criadoPor: ids.student,
    desafio: { id: ids.challenge, status: 'ABERTO', dataAbertura: null, dataEncerramento: null },
    avaliacoes: [{ resultado: 'NECESSITA_AJUSTES', statusRevisao: 'PUBLICADA', prazoAjustes: pastDate }],
  };
  const tx = {
    membroEquipe: { findFirst: async () => ({ id: 'membership' }) },
    proposta: { findUnique: async () => current },
  };
  const service = createPropostasService({ getPrisma: async () => ({ $transaction: async (callback) => callback(tx) }) });
  await assert.rejects(service.submit(profiles.student, ids.proposal), (error) => error.code === 'ADJUSTMENT_DEADLINE_EXPIRED');
});

test('domain validations reject client-supplied workflow state and malformed dates', () => {
  assert.throws(
    () => validateSecretariaPayload({ nome: 'Secretaria', ativo: false }),
    (error) => error.statusCode === 400,
  );
  assert.throws(
    () => validateChallengePayload({
      titulo: 'Desafio',
      descricao: 'Descrição',
      problema: 'Problema',
      objetivo: 'Objetivo',
      secretariaId: ids.secretary,
      status: 'ABERTO',
    }),
    (error) => error.statusCode === 400,
  );
  assert.throws(
    () => validateChallengePayload({
      titulo: 'Desafio',
      descricao: 'Descrição',
      problema: 'Problema',
      objetivo: 'Objetivo',
      secretariaId: ids.secretary,
      dataAbertura: '2026-02-31',
    }),
    (error) => error.statusCode === 400,
  );
  assert.throws(
    () => validateProposalCreatePayload({
      desafioId: ids.challenge,
      equipeId: ids.team,
      titulo: 'Proposta',
      problema: 'Problema',
      solucao: 'Solução',
      justificativa: 'Justificativa',
      objetivos: 'Objetivos',
      criadoPor: ids.admin,
    }),
    (error) => error.statusCode === 400,
  );
});

test('challenge review workflow updates updatedAt and restricts Gestor edits outside draft', async () => {
  let current = {
    id: ids.challenge,
    titulo: 'Desafio inicial',
    descricao: 'Descrição',
    problema: 'Problema',
    objetivo: 'Objetivo',
    secretariaId: ids.secretary,
    criadoPor: ids.manager,
    status: 'EM_REVISAO',
    dataAbertura: null,
    dataEncerramento: null,
    observacaoRevisao: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    secretaria: { id: ids.secretary, nome: 'Secretaria', ativo: true },
    criador: { id: ids.manager, nome: 'Gestor', perfil: 'GESTOR' },
    _count: { propostas: 0 },
  };
  const updateCalls = [];
  const prisma = {
    desafio: {
      findFirst: async () => current,
      findUnique: async () => current,
      updateMany: async ({ data }) => {
        updateCalls.push(data);
        current = { ...current, ...data };
        return { count: 1 };
      },
    },
  };
  const service = createDesafiosService({ getPrisma: async () => prisma });

  await assert.rejects(
    service.update(profiles.manager, ids.challenge, { titulo: 'Alterado em revisão' }),
    (error) => error instanceof DomainError && error.statusCode === 403 && error.code === 'CHALLENGE_REVIEW_LOCKED',
  );

  const returned = await service.returnForChanges(profiles.admin, ids.challenge, 'Ajustar objetivo');
  assert.equal(returned.status, 'RASCUNHO');
  assert.match(returned.observacaoRevisao, /Devolvido para ajustes/);
  assert.match(returned.observacaoRevisao, /Ajustar objetivo/);
  assert.ok(updateCalls[0].updatedAt instanceof Date);

  const submitted = await service.submitForReview(profiles.manager, ids.challenge);
  assert.equal(submitted.status, 'EM_REVISAO');
  assert.match(submitted.observacaoRevisao, /Desafio submetido para revisão/);

  const published = await service.publish(profiles.admin, ids.challenge);
  assert.equal(published.status, 'ABERTO');
  assert.match(published.observacaoRevisao, /Desafio publicado/);
});

test('challenge cancellation requests are forwarded and only administrators decide with a recorded justification', async () => {
  let current = { id: ids.challenge, status: 'ABERTO', observacaoRevisao: null, secretariaId: ids.secretary };
  const prisma = {
    desafio: {
      findFirst: async () => ({ ...current, criadoPor: ids.manager }),
      findUnique: async () => current,
      updateMany: async ({ where, data }) => {
        if (where.status !== current.status) return { count: 0 };
        current = { ...current, ...data };
        return { count: 1 };
      },
    },
  };
  const service = createDesafiosService({ getPrisma: async () => prisma });
  const requested = await service.requestDecision(profiles.manager, ids.challenge, { acao: 'CANCELAR', justificativa: 'Mudança de prioridade pública' });
  assert.equal(requested.status, 'ABERTO');
  assert.match(requested.observacaoRevisao, /Solicitação de cancelamento encaminhada ao Administrador/);
  assert.match(requested.observacaoRevisao, /Mudança de prioridade pública/);
  await assert.rejects(service.cancel(profiles.manager, ids.challenge, 'Motivo'), (error) => error.code === 'PROFILE_FORBIDDEN');
  const cancelled = await service.cancel(profiles.admin, ids.challenge, 'Decisão administrativa justificada');
  assert.equal(cancelled.status, 'CANCELADO');
  assert.match(cancelled.observacaoRevisao, /Decisão administrativa justificada/);
});

test('challenge decision requests are authenticated, and administrative cancellation requires a reason', async () => {
  let receivedRequest;
  await withServer({ desafiosService: {
    requestDecision: async (_actor, id, payload) => { receivedRequest = { id, ...payload }; return { id, status: 'ABERTO' }; },
    cancel: async (_actor, id, justificativa) => ({ id, status: 'CANCELADO', justificativa }),
  } }, async (baseUrl) => {
    const request = await fetch(`${baseUrl}/api/desafios/${ids.challenge}/solicitar-decisao`, {
      method: 'POST', headers: { ...auth('manager-token'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ acao: 'CANCELAR', justificativa: 'Mudança de prioridade' }),
    });
    assert.equal(request.status, 200);
    assert.equal(receivedRequest.acao, 'CANCELAR');
    assert.equal(receivedRequest.justificativa, 'Mudança de prioridade');

    const directManagerDecision = await fetch(`${baseUrl}/api/desafios/${ids.challenge}/cancelar`, {
      method: 'POST', headers: { ...auth('manager-token'), 'Content-Type': 'application/json' }, body: JSON.stringify({ justificativa: 'Motivo' }),
    });
    assert.equal(directManagerDecision.status, 403);
    const missingReason = await fetch(`${baseUrl}/api/desafios/${ids.challenge}/cancelar`, {
      method: 'POST', headers: { ...auth('admin-token'), 'Content-Type': 'application/json' }, body: JSON.stringify({}),
    });
    assert.equal(missingReason.status, 400);
  });
});

test('proposal update and submit increment version, refresh updatedAt, and store immutable snapshots', async () => {
  const calls = { updates: [], versions: [] };
  let current = {
    id: ids.proposal,
    desafioId: ids.challenge,
    equipeId: ids.team,
    titulo: 'Proposta v1',
    problema: 'Problema',
    solucao: 'Solução',
    justificativa: 'Justificativa',
    objetivos: 'Objetivos',
    metodologia: null,
    resultadosEsperados: null,
    versao: 1,
    status: 'RASCUNHO',
    criadoPor: ids.student,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    desafio: {
      id: ids.challenge,
      titulo: 'Desafio',
      status: 'ABERTO',
      dataAbertura: null,
      dataEncerramento: null,
      secretaria: { id: ids.secretary, nome: 'Secretaria' },
    },
    equipe: { id: ids.team, nome: 'Equipe', orientador: null },
    criador: { id: ids.student, nome: 'Estudante' },
  };
  const tx = {
    membroEquipe: { findFirst: async () => ({ id: 'membership' }) },
    proposta: {
      findUnique: async () => current,
      findFirst: async () => null,
      count: async () => 0,
      update: async ({ data }) => {
        calls.updates.push(data);
        current = {
          ...current,
          ...data,
          versao: current.versao + 1,
        };
        return current;
      },
    },
    propostaVersao: {
      create: async ({ data }) => {
        calls.versions.push(data);
        return { id: `v-${calls.versions.length}`, ...data };
      },
    },
  };
  const prisma = {
    $transaction: async (callback) => callback(tx),
  };
  const service = createPropostasService({ getPrisma: async () => prisma });

  const updated = await service.update(profiles.student, ids.proposal, { titulo: 'Proposta v2' });
  assert.equal(updated.versao, 2);
  assert.equal(updated.titulo, 'Proposta v2');
  assert.ok(calls.updates[0].updatedAt instanceof Date);
  assert.equal(calls.versions[0].numero, 2);
  assert.equal(calls.versions[0].status, 'RASCUNHO');

  const submitted = await service.submit(profiles.student, ids.proposal);
  assert.equal(submitted.versao, 3);
  assert.equal(submitted.status, 'ENVIADA');
  assert.ok(calls.updates[1].updatedAt instanceof Date);
  assert.equal(calls.versions[1].numero, 3);
  assert.equal(calls.versions[1].status, 'ENVIADA');

  await assert.rejects(
    service.update(profiles.student, ids.proposal, { titulo: 'Tentativa após envio' }),
    (error) => error instanceof DomainError && error.statusCode === 409 && error.code === 'PROPOSAL_SUBMITTED',
  );
});
