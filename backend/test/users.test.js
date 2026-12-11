import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { createUsersService } from '../src/services/users.service.js';

const adminId = '11111111-1111-4111-8111-111111111111';
const secondAdminId = '22222222-2222-4222-8222-222222222222';
const studentId = '33333333-3333-4333-8333-333333333333';
const baseUser = {
  id: adminId,
  nome: 'Administradora',
  email: 'admin@example.test',
  perfil: 'ADMINISTRADOR',
  ativo: true,
  createdAt: new Date('2025-01-01T00:00:00.000Z'),
};

function createAuthClient(overrides = {}) {
  const calls = { createUser: [], deleteUser: [], getUserById: [] };
  const client = {
    auth: {
      admin: {
        createUser: async (attributes) => {
          calls.createUser.push(attributes);
          return {
            data: {
              user: {
                id: studentId,
                email: attributes.email,
              },
            },
            error: null,
          };
        },
        deleteUser: async (id) => {
          calls.deleteUser.push(id);
          return { data: { user: { id } }, error: null };
        },
        getUserById: async (id) => {
          calls.getUserById.push(id);
          return {
            data: { user: { id, email: id === adminId ? 'admin@example.test' : 'person@example.test' } },
            error: null,
          };
        },
        ...overrides,
      },
    },
  };

  return { client, calls };
}

function createPrisma(users = [], { createError } = {}) {
  const records = new Map(users.map((user) => [user.id, { ...user }]));
  const calls = { create: [], update: [], transactionOptions: [] };

  function matches(user, where = {}) {
    if (where.perfil && user.perfil !== where.perfil) return false;
    if (typeof where.ativo === 'boolean' && user.ativo !== where.ativo) return false;
    if (where.nome?.contains &&
        !user.nome.toLowerCase().includes(where.nome.contains.toLowerCase())) return false;
    return true;
  }

  const prisma = {
    usuario: {
      findMany: async ({ where, skip = 0, take = 50 } = {}) =>
        [...records.values()].filter((user) => matches(user, where))
          .sort((a, b) => a.nome.localeCompare(b.nome))
          .slice(skip, skip + take),
      count: async ({ where } = {}) =>
        [...records.values()].filter((user) => matches(user, where)).length,
      findUnique: async ({ where }) => records.get(where.id) || null,
      create: async ({ data }) => {
        calls.create.push(data);
        if (createError) throw createError;
        const user = { ...data, createdAt: new Date('2025-01-01T00:00:00.000Z') };
        records.set(user.id, user);
        return user;
      },
      update: async ({ where, data }) => {
        calls.update.push({ id: where.id, data });
        const current = records.get(where.id);
        if (!current) {
          const error = new Error('not found');
          error.code = 'P2025';
          throw error;
        }
        const updated = { ...current, ...data };
        records.set(where.id, updated);
        return updated;
      },
    },
    $transaction: async (callback, options) => {
      calls.transactionOptions.push(options);
      return callback(prisma);
    },
  };

  return { prisma, records, calls };
}

function createService({ users = [], authOverrides, createError } = {}) {
  const { client, calls: authCalls } = createAuthClient(authOverrides);
  const { prisma, records, calls: prismaCalls } = createPrisma(users, { createError });
  const service = createUsersService({
    getPrisma: async () => prisma,
    getSupabaseAdminClient: () => client,
  });

  return { service, authCalls, records, prismaCalls };
}

async function withServer({ usersService }, run) {
  const authService = {
    authenticateAccessToken: async (token) => {
      if (token === 'admin-token') {
        return { id: adminId, nome: 'Administradora', perfil: 'ADMINISTRADOR' };
      }
      if (token === 'student-token') {
        return { id: studentId, nome: 'Estudante', perfil: 'ESTUDANTE' };
      }
      throw Object.assign(new Error('Invalid token'), {
        statusCode: 401,
        code: 'INVALID_AUTH_TOKEN',
        expose: true,
      });
    },
  };
  const server = createApp({ authService, usersService }).listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

test('user routes require authentication and the administrator profile', async () => {
  let listCalls = 0;
  const usersService = {
    list: async () => {
      listCalls += 1;
      return { usuarios: [], pagination: { page: 1, pageSize: 8, total: 0, totalPages: 0 } };
    },
  };

  await withServer({ usersService }, async (baseUrl) => {
    const missing = await fetch(`${baseUrl}/api/usuarios`);
    assert.equal(missing.status, 401);

    const forbidden = await fetch(`${baseUrl}/api/usuarios`, {
      headers: { Authorization: 'Bearer student-token' },
    });
    assert.equal(forbidden.status, 403);

    const authorized = await fetch(`${baseUrl}/api/usuarios`, {
      headers: { Authorization: 'Bearer admin-token' },
    });
    assert.equal(authorized.status, 200);
    assert.equal(listCalls, 1);
  });
});

test('administrator can list users using validated filters and pagination', async () => {
  let receivedQuery;
  const usersService = {
    list: async (query) => {
      receivedQuery = query;
      return { usuarios: [baseUser], pagination: { page: 2, pageSize: 5, total: 6, totalPages: 2 } };
    },
  };

  await withServer({ usersService }, async (baseUrl) => {
    const response = await fetch(
      `${baseUrl}/api/usuarios?search=ana&perfil=ADMINISTRADOR&ativo=true&page=2&pageSize=5`,
      { headers: { Authorization: 'Bearer admin-token' } },
    );

    assert.equal(response.status, 200);
    assert.deepEqual(receivedQuery, {
      search: 'ana',
      perfil: 'ADMINISTRADOR',
      ativo: true,
      page: 2,
      pageSize: 5,
    });
    assert.equal((await response.json()).usuarios[0].email, baseUser.email);
  });
});

test('administrator can create, read, edit, activate, and deactivate users over HTTP', async () => {
  const calls = [];
  const usersService = {
    create: async (payload) => {
      calls.push(['create', payload]);
      return { ...baseUser, ...payload, password: undefined };
    },
    getById: async (id) => {
      calls.push(['getById', id]);
      return baseUser;
    },
    update: async (id, payload) => {
      calls.push(['update', id, payload]);
      return { ...baseUser, ...payload };
    },
    updateStatus: async (id, ativo) => {
      calls.push(['updateStatus', id, ativo]);
      return { ...baseUser, ativo };
    },
  };

  await withServer({ usersService }, async (baseUrl) => {
    const headers = {
      Authorization: 'Bearer admin-token',
      'Content-Type': 'application/json',
    };
    const created = await fetch(`${baseUrl}/api/usuarios`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        nome: 'Nova pessoa',
        email: 'new@example.test',
        password: 'test-password-123',
        perfil: 'PROFESSOR',
      }),
    });
    assert.equal(created.status, 201);
    assert.equal((await created.json()).usuario.email, 'new@example.test');

    const read = await fetch(`${baseUrl}/api/usuarios/${adminId}`, {
      headers: { Authorization: 'Bearer admin-token' },
    });
    assert.equal(read.status, 200);
    assert.equal((await read.json()).usuario.id, adminId);

    const updated = await fetch(`${baseUrl}/api/usuarios/${adminId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ nome: 'Nome atualizado' }),
    });
    assert.equal(updated.status, 200);

    const deactivated = await fetch(`${baseUrl}/api/usuarios/${adminId}/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ ativo: false }),
    });
    assert.equal(deactivated.status, 200);
    assert.equal((await deactivated.json()).usuario.ativo, false);

    const activated = await fetch(`${baseUrl}/api/usuarios/${adminId}/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ ativo: true }),
    });
    assert.equal(activated.status, 200);

    assert.deepEqual(calls.map(([method]) => method), [
      'create',
      'getById',
      'update',
      'updateStatus',
      'updateStatus',
    ]);
  });
});

test('invalid input is rejected before creating a Supabase identity', async () => {
  let createCalls = 0;
  const usersService = {
    create: async () => {
      createCalls += 1;
    },
  };

  await withServer({ usersService }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/usuarios`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer admin-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        nome: 'Pessoa',
        email: 'invalid-email',
        password: 'short',
        perfil: 'AVALIADOR',
      }),
    });

    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, 'INVALID_USER_INPUT');
    assert.equal(createCalls, 0);
  });
});

test('Supabase Auth creation failure is mapped to a safe service error', async () => {
  const { service } = createService({
    authOverrides: {
      createUser: async () => {
        throw new Error('private provider details');
      },
    },
  });

  await assert.rejects(
    service.create({
      nome: 'Pessoa',
      email: 'person@example.test',
      password: 'test-password-123',
      perfil: 'ESTUDANTE',
    }),
    (error) => error.statusCode === 503 &&
      error.code === 'SUPABASE_AUTH_UNAVAILABLE' &&
      !error.message.includes('private provider details'),
  );
});

test('valid user creation keeps the Supabase UUID and database UUID consistent', async () => {
  const { service, authCalls, records, prismaCalls } = createService();
  const user = await service.create({
    nome: 'Nova pessoa',
    email: ' New.Person@Example.test ',
    password: 'test-password-123',
    perfil: 'PROFESSOR',
  });

  assert.equal(authCalls.createUser.length, 1);
  assert.equal(authCalls.createUser[0].email, 'new.person@example.test');
  assert.equal(records.get(studentId).id, studentId);
  assert.deepEqual(prismaCalls.create[0], {
    id: studentId,
    nome: 'Nova pessoa',
    perfil: 'PROFESSOR',
    ativo: true,
  });
  assert.equal(user.id, studentId);
  assert.equal(user.email, 'new.person@example.test');
  assert.equal(Object.hasOwn(user, 'password'), false);
  assert.equal(Object.hasOwn(user, 'access_token'), false);
});

test('duplicate Auth email is returned as a conflict without provider details', async () => {
  const { service } = createService({
    authOverrides: {
      createUser: async () => ({
        data: { user: null },
        error: { status: 422, code: 'email_exists', message: 'private provider detail' },
      }),
    },
  });

  await assert.rejects(
    service.create({
      nome: 'Pessoa',
      email: 'duplicate@example.test',
      password: 'test-password-123',
      perfil: 'ESTUDANTE',
    }),
    (error) => error.statusCode === 409 &&
      error.code === 'EMAIL_ALREADY_REGISTERED' &&
      !error.message.includes('private provider detail'),
  );
});

test('database persistence failure compensates by deleting the newly created Auth identity', async () => {
  const { service, authCalls } = createService({
    createError: Object.assign(new Error('database internals'), { code: 'P2002' }),
  });

  await assert.rejects(
    service.create({
      nome: 'Pessoa',
      email: 'person@example.test',
      password: 'test-password-123',
      perfil: 'ESTUDANTE',
    }),
    (error) => error.statusCode === 409 && error.code === 'USER_CONFLICT',
  );
  assert.deepEqual(authCalls.deleteUser, [studentId]);
});

test('failed Auth compensation is surfaced as a partial-creation error', async () => {
  const { service } = createService({
    createError: new Error('database internals'),
    authOverrides: {
      deleteUser: async () => ({
        data: { user: null },
        error: { message: 'private provider detail' },
      }),
    },
  });

  await assert.rejects(
    service.create({
      nome: 'Pessoa',
      email: 'person@example.test',
      password: 'test-password-123',
      perfil: 'ESTUDANTE',
    }),
    (error) => error.statusCode === 503 &&
      error.code === 'USER_CREATE_COMPENSATION_FAILED' &&
      !error.message.includes('private provider detail'),
  );
});

test('administrator can edit a user and activate or deactivate their account', async () => {
  const { service, records } = createService({
    users: [{
      id: studentId,
      nome: 'Estudante',
      perfil: 'ESTUDANTE',
      ativo: true,
      createdAt: new Date('2025-01-01T00:00:00.000Z'),
    }],
  });

  const updated = await service.update(studentId, {
    nome: 'Professora',
    perfil: 'PROFESSOR',
  });
  assert.equal(updated.nome, 'Professora');
  assert.equal(updated.perfil, 'PROFESSOR');
  assert.equal(updated.ativo, true);

  const disabled = await service.updateStatus(studentId, false);
  assert.equal(disabled.ativo, false);
  assert.equal(records.get(studentId).ativo, false);

  const enabled = await service.updateStatus(studentId, true);
  assert.equal(enabled.ativo, true);
});

test('promotion to administrator is denied until an additional approval rule exists', async () => {
  const { service, prismaCalls } = createService({
    users: [{
      id: studentId,
      nome: 'Estudante',
      perfil: 'ESTUDANTE',
      ativo: true,
      createdAt: new Date('2025-01-01T00:00:00.000Z'),
    }],
  });

  await assert.rejects(
    service.update(studentId, { perfil: 'ADMINISTRADOR' }),
    (error) => error.statusCode === 403 && error.code === 'ADMIN_PROMOTION_REQUIRES_APPROVAL',
  );
  assert.equal(prismaCalls.update.length, 0);
});

test('deactivation of the last active administrator is rejected', async () => {
  const { service, records } = createService({
    users: [{
      id: adminId,
      nome: 'Administradora',
      perfil: 'ADMINISTRADOR',
      ativo: true,
      createdAt: new Date('2025-01-01T00:00:00.000Z'),
    }],
  });

  await assert.rejects(
    service.updateStatus(adminId, false),
    (error) => error.statusCode === 409 && error.code === 'LAST_ACTIVE_ADMIN',
  );
  assert.equal(records.get(adminId).ativo, true);
});

test('administrator can be deactivated when another active administrator remains', async () => {
  const { service, records, prismaCalls } = createService({
    users: [
      {
        id: adminId,
        nome: 'Administradora',
        perfil: 'ADMINISTRADOR',
        ativo: true,
        createdAt: new Date('2025-01-01T00:00:00.000Z'),
      },
      {
        id: secondAdminId,
        nome: 'Segundo administrador',
        perfil: 'ADMINISTRADOR',
        ativo: true,
        createdAt: new Date('2025-01-01T00:00:00.000Z'),
      },
    ],
  });

  await service.updateStatus(adminId, false);
  assert.equal(records.get(adminId).ativo, false);
  assert.equal(prismaCalls.transactionOptions[0].isolationLevel, 'Serializable');
});

test('updating a nonexistent user returns 404 before querying Supabase Auth', async () => {
  const nonexistentId = '99999999-9999-4999-8999-999999999999';
  const { service, authCalls } = createService({ users: [baseUser] });

  await assert.rejects(
    service.update(nonexistentId, { nome: 'Inexistente' }),
    (error) => error.statusCode === 404 && error.code === 'USER_NOT_FOUND',
  );
  assert.equal(authCalls.getUserById.length, 0);
});
