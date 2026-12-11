import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { createConsultasService } from '../src/services/consultas.service.js';
import { validateConsultationQuery } from '../src/validations/domain.validation.js';

test('consultation queries keep Student project results within active team scope', async () => {
  let where;
  const service = createConsultasService({ getPrisma: async () => ({ projeto: {
    findMany: async (query) => { where = query.where; return []; },
    count: async () => 0,
  } }) });
  await service.list({ id: '44444444-4444-4444-8444-444444444444', perfil: 'ESTUDANTE' }, { tipo: 'projetos', page: 1, pageSize: 10, search: '', status: undefined });
  assert.deepEqual(where.AND[0], { proposta: { equipe: { membros: { some: { usuarioId: '44444444-4444-4444-8444-444444444444', dataSaida: null } } } } });
});

test('CSV export escapes spreadsheet formulas and includes only authorized query rows', async () => {
  let where;
  const service = createConsultasService({ getPrisma: async () => ({ desafio: {
    findMany: async (query) => { where = query.where; return [{ id: '1', titulo: '=HYPERLINK("x")', status: 'ABERTO', createdAt: new Date('2026-12-01T00:00:00Z'), secretaria: { nome: 'Secretaria' } }]; },
    count: async () => 1,
  } }) });
  const csv = await service.exportCsv({ id: '11111111-1111-4111-8111-111111111111', perfil: 'ADMINISTRADOR' }, { tipo: 'desafios', page: 1, pageSize: 20, search: '' });
  assert.match(csv, /'=HYPERLINK/);
  assert.deepEqual(where.AND[0], {});
});

test('consultation filters reject invalid dates and statuses', () => {
  assert.throws(() => validateConsultationQuery({ tipo: 'projetos', status: 'APROVADA' }), /filtro de situação não é válido/i);
  assert.throws(() => validateConsultationQuery({ tipo: 'desafios', de: '2026-12-20', ate: '2026-12-01' }), /data final deve ser igual/i);
  for (const tipo of ['indicadores', 'pilotos', 'memoria']) {
    assert.throws(() => validateConsultationQuery({ tipo }), /tipo de registro para consulta é inválido/i);
  }
});

test('CSV export URL remains registered but is no longer exposed as a product function', async () => {
  const server = createApp({
    authService: { authenticateAccessToken: async () => ({ id: '11111111-1111-4111-8111-111111111111', perfil: 'ADMINISTRADOR' }) },
    consultasService: { list: async () => ({ registros: [] }), exportCsv: async () => { throw new Error('must not be called'); } },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/consultas/exportar`, { headers: { Authorization: 'Bearer valid-token' } });
    assert.equal(response.status, 404);
    assert.equal((await response.json()).code, 'NOT_FOUND');
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
