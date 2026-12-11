import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { createProjetosService } from '../src/services/projetos.service.js';
import { DomainError } from '../src/errors/domainError.js';
import { validateProjectStatusPayload } from '../src/validations/domain.validation.js';

const actor = { id: '11111111-1111-4111-8111-111111111111', perfil: 'ADMINISTRADOR' };
const proposta = {
  id: '88888888-8888-4888-8888-888888888888',
  titulo: 'Horta comunitária',
  problema: 'Falta de áreas verdes.',
  solucao: 'Implantar uma horta.',
  status: 'APROVADA',
  desafioId: '66666666-6666-4666-8666-666666666666',
  equipe: { orientadorId: '33333333-3333-4333-8333-333333333333' },
  desafio: { secretaria: { gestores: [] } },
};

test('project creation copies proposal origin and team advisor only from an approved proposal', async () => {
  let created;
  const tx = {
    proposta: { findUnique: async () => proposta },
    avaliacao: { findFirst: async () => ({ resultado: 'APROVADA', statusRevisao: 'PUBLICADA' }) },
    projeto: { create: async ({ data }) => (created = data) },
  };
  const service = createProjetosService({ getPrisma: async () => ({ $transaction: (callback) => callback(tx) }) });
  const result = await service.create(actor, { propostaId: proposta.id });
  assert.equal(result.propostaId, proposta.id);
  assert.equal(result.desafioId, proposta.desafioId);
  assert.equal(result.orientadorId, proposta.equipe.orientadorId);
  assert.equal(result.titulo, proposta.titulo);
  assert.match(result.descricao, /Implantar uma horta/);
});

test('project creation rejects non-approved or not-administratively-published proposals and students', async () => {
  const tx = { proposta: { findUnique: async () => ({ ...proposta, status: 'ENVIADA' }) }, avaliacao: { findFirst: async () => null } };
  const service = createProjetosService({ getPrisma: async () => ({ $transaction: (callback) => callback(tx) }) });
  await assert.rejects(service.create(actor, { propostaId: proposta.id }), (error) => error instanceof DomainError && error.code === 'PROPOSAL_NOT_APPROVED');
  tx.proposta.findUnique = async () => proposta;
  await assert.rejects(service.create(actor, { propostaId: proposta.id }), (error) => error instanceof DomainError && error.code === 'PROPOSAL_NOT_APPROVED');
  await assert.rejects(service.create({ ...actor, perfil: 'ESTUDANTE' }, { propostaId: proposta.id }), (error) => error instanceof DomainError && error.statusCode === 403);
});

test('project creation does not accept a published rejection or a pending evaluation', async () => {
  const tx = {
    proposta: { findUnique: async () => proposta },
    avaliacao: { findFirst: async () => ({ resultado: 'REPROVADA', statusRevisao: 'PUBLICADA' }) },
  };
  const service = createProjetosService({ getPrisma: async () => ({ $transaction: (callback) => callback(tx) }) });
  await assert.rejects(service.create(actor, { propostaId: proposta.id }), (error) => error.code === 'PROPOSAL_NOT_APPROVED');
  tx.avaliacao.findFirst = async ({ where }) => where.statusRevisao === 'PUBLICADA' ? null : ({ resultado: 'APROVADA', statusRevisao: 'PENDENTE' });
  await assert.rejects(service.create(actor, { propostaId: proposta.id }), (error) => error.code === 'PROPOSAL_NOT_APPROVED');
  tx.avaliacao.findFirst = async () => ({ resultado: 'APROVADA', statusRevisao: 'PENDENTE' });
  await assert.rejects(service.create(actor, { propostaId: proposta.id }), (error) => error.code === 'PROPOSAL_NOT_APPROVED');
});

test('project status is updated only by an administrator or the assigned professor', async () => {
  let current = { id: '99999999-9999-4999-8999-999999999999', status: 'EM_FORMACAO', orientadorId: proposta.equipe.orientadorId, proposta: { equipe: { orientadorId: proposta.equipe.orientadorId } } };
  const tx = {
    projeto: {
      findFirst: async () => current,
      updateMany: async ({ where, data }) => {
        if (where.status !== current.status) return { count: 0 };
        current = { ...current, ...data };
        return { count: 1 };
      },
      findUnique: async () => ({ ...current }),
    },
  };
  const service = createProjetosService({ getPrisma: async () => ({ $transaction: (callback) => callback(tx) }) });
  assert.equal((await service.updateStatus(actor, current.id, 'EM_DESENVOLVIMENTO')).status, 'EM_DESENVOLVIMENTO');
  assert.equal((await service.updateStatus({ id: proposta.equipe.orientadorId, perfil: 'PROFESSOR' }, current.id, 'CONCLUIDO')).status, 'CONCLUIDO');
  await assert.rejects(service.updateStatus({ ...actor, perfil: 'GESTOR' }, current.id, 'ARQUIVADO'), (error) => error.code === 'PROFILE_FORBIDDEN');
  assert.throws(() => validateProjectStatusPayload({ status: 'CANCELADO' }), /situação do projeto é inválida/i);
});

test('project API authenticates reads and restricts creation to institutional staff', async () => {
  const users = {
    'admin-token': actor,
    'student-token': { id: '44444444-4444-4444-8444-444444444444', perfil: 'ESTUDANTE' },
  };
  const projetosService = {
    list: async () => ({ projetos: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } }),
    create: async (_user, body) => body,
    updateStatus: async (_user, _id, status) => ({ status }),
  };
  const server = createApp({ authService: { authenticateAccessToken: async (token) => users[token] }, projetosService }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const base = `http://127.0.0.1:${server.address().port}/api/projetos`;
    assert.equal((await fetch(base)).status, 401);
    assert.equal((await fetch(base, { headers: { Authorization: 'Bearer student-token' } })).status, 200);
    const denied = await fetch(base, { method: 'POST', headers: { Authorization: 'Bearer student-token', 'Content-Type': 'application/json' }, body: JSON.stringify({ propostaId: proposta.id }) });
    assert.equal(denied.status, 403);
    const created = await fetch(base, { method: 'POST', headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' }, body: JSON.stringify({ propostaId: proposta.id }) });
    assert.equal(created.status, 201);
    assert.deepEqual((await created.json()).projeto, { propostaId: proposta.id });
    const statusResponse = await fetch(`${base}/${proposta.id}/status`, { method: 'PATCH', headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'CONCLUIDO' }) });
    assert.equal(statusResponse.status, 200);
    const studentStatus = await fetch(`${base}/${proposta.id}/status`, { method: 'PATCH', headers: { Authorization: 'Bearer student-token', 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'CONCLUIDO' }) });
    assert.equal(studentStatus.status, 403);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
