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

test('secretariat API is authenticated and manager operations require assigned scope', async () => {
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

test('secretariat list is scoped to the logged-in Gestor', async () => {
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
  assert.deepEqual(receivedWhere.gestores, { some: { gestorId: ids.manager } });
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

test('student-created team automatically associates its creator as a member', async () => {
  let receivedData;
  const prisma = {
    equipe: {
      create: async ({ data }) => {
        receivedData = data;
        return { id: ids.team, ...data, orientador: null, membros: [], _count: { propostas: 0 } };
      },
    },
  };
  const service = createEquipesService({ getPrisma: async () => prisma });
  await service.create(profiles.student, { nome: 'Equipe acadêmica', descricao: null });
  assert.equal(receivedData.orientadorId, null);
  assert.deepEqual(receivedData.membros.create, {
    usuarioId: ids.student,
    funcao: 'ESTUDANTE',
  });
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
    equipe: { findUnique: async () => ({ id: ids.team }) },
    membroEquipe: { findFirst: async () => ({ id: 'membership' }) },
    proposta: {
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
