import assert from 'node:assert/strict';
import test from 'node:test';
import { validateLocalIntegrationTargets } from '../../test-support/integration-safety.js';

const valid = {
  ESTACAO_LOCAL_INTEGRATION_CONFIRM: 'I_UNDERSTAND_LOCAL_TEST_DATA',
  ESTACAO_TEST_DATABASE_URL: 'postgresql://postgres:local-only@127.0.0.1:54322/postgres',
  ESTACAO_TEST_SUPABASE_URL: 'http://127.0.0.1:54321',
  ESTACAO_TEST_SUPABASE_ANON_KEY: 'local-anon-test-key',
  ESTACAO_TEST_SUPABASE_SERVICE_ROLE_KEY: 'local-service-test-key',
};

test('integration target guard accepts only the explicitly confirmed local stack', () => {
  assert.doesNotThrow(() => validateLocalIntegrationTargets(valid));
  assert.throws(() => validateLocalIntegrationTargets({
    ...valid,
    ESTACAO_TEST_SUPABASE_URL: 'https://project.supabase.co',
  }), /loopback local/);
  assert.throws(() => validateLocalIntegrationTargets({
    ...valid,
    ESTACAO_TEST_DATABASE_URL: 'postgresql://postgres:secret@10.0.0.4:54322/postgres',
  }), /loopback local/);
  assert.throws(() => validateLocalIntegrationTargets({
    ...valid,
    ESTACAO_LOCAL_INTEGRATION_CONFIRM: '',
  }), /Confirme que este teste usa/);
});
