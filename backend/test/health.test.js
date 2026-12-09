import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { env } from '../src/config/env.js';
import { createApp } from '../src/app.js';

async function withServer(run) {
  const server = createApp().listen(0, '127.0.0.1');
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

test('GET /api/health returns the API health status', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/health`);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      service: 'estacao-futuro-api',
      status: 'ok',
    });
  });
});

test('development CORS allows only the configured frontend origin', async () => {
  await withServer(async (baseUrl) => {
    const allowedResponse = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: env.frontendOrigin },
    });
    const deniedResponse = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://origem-nao-autorizada.example' },
    });

    if (env.nodeEnv === 'development') {
      assert.equal(
        allowedResponse.headers.get('access-control-allow-origin'),
        env.frontendOrigin,
      );
      assert.equal(deniedResponse.headers.get('access-control-allow-origin'), null);
    } else {
      assert.equal(allowedResponse.headers.get('access-control-allow-origin'), null);
      assert.equal(deniedResponse.headers.get('access-control-allow-origin'), null);
    }
  });
});

test('unknown routes return the API error response format', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/nao-existe`);

    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), {
      code: 'ROUTE_NOT_FOUND',
      message: 'A rota solicitada não foi encontrada.',
    });
  });
});

test('invalid JSON is reported through the error middleware', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/health`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{',
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
      code: 'INVALID_JSON',
      message: 'O corpo da requisição contém JSON inválido.',
    });
  });
});
