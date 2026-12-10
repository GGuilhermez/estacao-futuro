import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { authorizeProfiles } from '../src/middlewares/authorizeProfiles.middleware.js';
import { createAuthService } from '../src/services/auth.service.js';

const userId = '11111111-1111-4111-8111-111111111111';
const session = {
  access_token: 'test-access-token',
  refresh_token: 'test-refresh-token',
  expires_at: 1893456000,
  expires_in: 3600,
  token_type: 'bearer',
};

function createHarness({
  profile = { id: userId, nome: 'Pessoa de teste', perfil: 'ESTUDANTE', ativo: true },
  loginResult = { data: { session, user: { id: userId } }, error: null },
  tokenResult = { data: { user: { id: userId } }, error: null },
  providerError,
} = {}) {
  const calls = { login: [], getUser: [], findUnique: [], signOut: 0 };
  const supabase = {
    auth: {
      signInWithPassword: async (credentials) => {
        calls.login.push(credentials);
        if (providerError) throw providerError;
        return loginResult;
      },
      getUser: async (token) => {
        calls.getUser.push(token);
        if (providerError) throw providerError;
        return tokenResult;
      },
      setSession: async () => ({ error: null }),
      signOut: async () => {
        calls.signOut += 1;
        return { error: null };
      },
    },
  };
  const prisma = {
    usuario: {
      findUnique: async (query) => {
        calls.findUnique.push(query);
        return profile;
      },
    },
  };
  const authService = createAuthService({
    createSupabaseClient: () => supabase,
    getPrisma: async () => prisma,
  });

  return { authService, calls };
}

async function withServer(authService, run) {
  const server = createApp({ authService }).listen(0, '127.0.0.1');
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

test('POST /api/auth/login authenticates with Supabase and uses the database profile', async () => {
  const { authService, calls } = createHarness();

  await withServer(authService, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: '  Test@Example.com ',
        password: 'test-password',
        perfil: 'ADMINISTRADOR',
      }),
    });

    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.user.perfil, 'ESTUDANTE');
    assert.equal(result.user.id, userId);
    assert.equal(result.session.access_token, session.access_token);
    assert.deepEqual(calls.login, [{ email: 'test@example.com', password: 'test-password' }]);
  });
});

test('POST /api/auth/login rejects invalid credentials without exposing provider details', async () => {
  const { authService } = createHarness({
    loginResult: {
      data: { session: null, user: null },
      error: { status: 400, code: 'invalid_credentials', message: 'provider detail' },
    },
  });

  await withServer(authService, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'person@example.com', password: 'wrong-password' }),
    });

    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), {
      code: 'INVALID_CREDENTIALS',
      message: 'E-mail ou senha inválidos.',
    });
  });
});

test('POST /api/auth/login validates the request body', async () => {
  const { authService, calls } = createHarness();

  await withServer(authService, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', password: '' }),
    });

    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, 'INVALID_LOGIN_INPUT');
    assert.equal(calls.login.length, 0);
  });
});

test('authentication middleware rejects a missing Bearer token', async () => {
  const { authService, calls } = createHarness();

  await withServer(authService, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/me`);

    assert.equal(response.status, 401);
    assert.equal((await response.json()).code, 'AUTH_TOKEN_REQUIRED');
    assert.equal(calls.getUser.length, 0);
  });
});

for (const tokenError of [
  { status: 401, code: 'bad_jwt' },
  { status: 401, code: 'session_expired' },
]) {
  test(`authentication middleware rejects ${tokenError.code} tokens`, async () => {
    const { authService } = createHarness({
      tokenResult: { data: { user: null }, error: tokenError },
    });

    await withServer(authService, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: 'Bearer test-access-token' },
      });

      assert.equal(response.status, 401);
      assert.equal((await response.json()).code, 'INVALID_AUTH_TOKEN');
    });
  });
}

test('authenticated Supabase user without a public.usuarios row is denied', async () => {
  const { authService } = createHarness({ profile: null });

  await withServer(authService, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: 'Bearer test-access-token' },
    });

    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, 'USER_PROFILE_NOT_FOUND');
  });
});

test('inactive public.usuarios records are denied', async () => {
  const { authService } = createHarness({
    profile: { id: userId, nome: 'Pessoa inativa', perfil: 'PROFESSOR', ativo: false },
  });

  await withServer(authService, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: 'Bearer test-access-token' },
    });

    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, 'USER_INACTIVE');
  });
});

for (const profile of ['ADMINISTRADOR', 'GESTOR', 'PROFESSOR', 'ESTUDANTE']) {
  test(`GET /api/auth/me returns the database profile ${profile}`, async () => {
    const { authService } = createHarness({
      profile: { id: userId, nome: 'Pessoa de teste', perfil: profile, ativo: true },
    });

    await withServer(authService, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: 'Bearer test-access-token' },
      });

      assert.equal(response.status, 200);
      assert.equal((await response.json()).user.perfil, profile);
    });
  });
}

test('authorizeProfiles blocks a profile not in the route policy', () => {
  const middleware = authorizeProfiles('ADMINISTRADOR', 'GESTOR');
  let nextError;

  middleware({ user: { perfil: 'ESTUDANTE' } }, {}, (error) => {
    nextError = error;
  });

  assert.equal(nextError.statusCode, 403);
  assert.equal(nextError.code, 'PROFILE_FORBIDDEN');
});

test('authorizeProfiles accepts only the four official profile codes', () => {
  assert.throws(() => authorizeProfiles('AVALIADOR'), TypeError);
});

test('GET /api/auth/me maps Supabase provider failures to a safe response', async () => {
  const { authService } = createHarness({ providerError: new Error('private provider detail') });

  await withServer(authService, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: 'Bearer test-access-token' },
    });

    assert.equal(response.status, 503);
    const body = await response.text();
    assert.match(body, /AUTH_PROVIDER_UNAVAILABLE/);
    assert.doesNotMatch(body, /private provider detail|test-access-token/);
  });
});

test('POST /api/auth/logout requires a valid identity and returns no content', async () => {
  const { authService } = createHarness();

  await withServer(authService, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: 'Bearer test-access-token' },
    });

    assert.equal(response.status, 204);
    assert.equal(await response.text(), '');
  });
});
