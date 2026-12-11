import assert from 'node:assert/strict';

function localUrl(value, expectedPort, label) {
  assert.ok(value, `${label} não foi configurada`);
  const parsed = new URL(value);
  assert.ok(['127.0.0.1', 'localhost', '::1', '[::1]'].includes(parsed.hostname), `${label} deve apontar para loopback local`);
  assert.equal(parsed.port, String(expectedPort), `${label} deve usar a porta do Supabase local`);
  assert.doesNotMatch(value, /supabase\.(co|com)/i, `${label} não pode apontar para Supabase hospedado`);
  return parsed;
}

export function validateLocalIntegrationTargets(env) {
  assert.equal(env.ESTACAO_LOCAL_INTEGRATION_CONFIRM, 'I_UNDERSTAND_LOCAL_TEST_DATA',
    'Confirme que este teste usa somente um stack Supabase local descartável.');
  const databaseUrl = localUrl(env.ESTACAO_TEST_DATABASE_URL, 54322, 'ESTACAO_TEST_DATABASE_URL');
  assert.equal(databaseUrl.pathname, '/postgres', 'Use o banco postgres do stack Supabase local isolado.');
  assert.equal(decodeURIComponent(databaseUrl.username), 'postgres', 'Use o papel local postgres do stack de teste.');
  const supabaseUrl = localUrl(env.ESTACAO_TEST_SUPABASE_URL, 54321, 'ESTACAO_TEST_SUPABASE_URL');
  assert.ok(['', '/'].includes(supabaseUrl.pathname), 'ESTACAO_TEST_SUPABASE_URL deve ser a origem do Supabase local.');
  assert.ok(env.ESTACAO_TEST_SUPABASE_ANON_KEY, 'ESTACAO_TEST_SUPABASE_ANON_KEY não foi configurada');
  assert.ok(env.ESTACAO_TEST_SUPABASE_SERVICE_ROLE_KEY, 'ESTACAO_TEST_SUPABASE_SERVICE_ROLE_KEY não foi configurada');
}
