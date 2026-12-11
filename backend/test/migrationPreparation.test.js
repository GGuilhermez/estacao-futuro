import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const base = new URL('../prisma/', import.meta.url);
const read = (path) => readFile(new URL(path, base), 'utf8');

test('baseline contains only the existing core schema and retains the Auth foreign key', async () => {
  const [sql, schema] = await Promise.all([
    read('migrations/20261209000000_baseline/migration.sql'),
    read('schema.baseline.prisma'),
  ]);

  assert.equal((sql.match(/^CREATE TABLE /gm) || []).length, 15);
  for (const absentObject of ['secretaria_gestores', 'propostas_versoes', 'designacoes_avaliacao']) {
    assert.doesNotMatch(sql, new RegExp(`CREATE TABLE[^;]*${absentObject}`, 'i'));
    assert.doesNotMatch(schema, new RegExp(`@@map\\("${absentObject}"\\)`));
  }
  assert.match(sql, /CREATE TYPE "status_desafio" AS ENUM \('RASCUNHO', 'ABERTO', 'ENCERRADO', 'ARQUIVADO'\)/);
  assert.doesNotMatch(sql, /observacao_revisao|EM_REVISAO/);
  assert.match(sql, /REFERENCES "auth"\."users"\("id"\) ON DELETE CASCADE ON UPDATE NO ACTION/);
  assert.doesNotMatch(sql, /CREATE (SCHEMA|TABLE|TYPE).*auth/i);
  assert.match(sql, /CREATE TRIGGER trg_validar_origem_projeto/);
  assert.match(sql, /CREATE TRIGGER trg_impedir_desaprovacao_proposta/);
  assert.match(sql, /CREATE INDEX "idx_projetos_proposta_id"/);
  assert.match(sql, /ALTER TABLE public\.usuarios ENABLE ROW LEVEL SECURITY/);
  assert.equal((sql.match(/^CREATE POLICY /gm) || []).length, 26);
  assert.match(sql, /CREATE POLICY "Usuário pode visualizar próprio perfil"/);
  assert.match(sql, /auth\.uid\(\) = avaliador_id/);
  assert.match(sql, /GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES/);
  assert.match(sql, /TO anon, authenticated, service_role/);
  assert.match(sql, /GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role/);
});

test('baseline security preflight is read-only and exports the remote policy/grant inventory', async () => {
  const sql = await read('preflight_baseline_security.sql');
  assert.match(sql, /FROM pg_policies/);
  assert.match(sql, /FROM information_schema\.role_table_grants/);
  assert.match(sql, /relrowsecurity/);
  assert.doesNotMatch(sql, /\b(INSERT|UPDATE|DELETE|TRUNCATE|ALTER|DROP|CREATE|GRANT|REVOKE)\b/i);
});

test('domain migration inserts challenge enum values in Prisma order and protects new tables', async () => {
  const sql = await read('migrations/20261210000000_domain_workflows/migration.sql');
  assert.match(sql, /ADD VALUE IF NOT EXISTS 'EM_REVISAO' BEFORE 'ABERTO'/);
  assert.match(sql, /ADD VALUE IF NOT EXISTS 'CANCELADO' BEFORE 'ARQUIVADO'/);
  assert.doesNotMatch(sql, /secretaria_gestores/);
  assert.match(sql, /ALTER TABLE public\.propostas_versoes ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE ALL PRIVILEGES ON TABLE public\.propostas_versoes FROM %I/);
  assert.match(sql, /REVOKE ALL PRIVILEGES ON TABLE public\.propostas_versoes FROM PUBLIC/);
  assert.match(sql, /propostas_versoes_proposta_id_fkey[\s\S]*ON DELETE CASCADE ON UPDATE NO ACTION/);
});

test('proposal-version repair is forward-only and creates only the verified missing snapshot table', async () => {
  const sql = await read('migrations/20261214000000_repair_proposal_versions/migration.sql');
  assert.match(sql, /to_regclass\('public\.propostas_versoes'\) IS NOT NULL[\s\S]*RAISE EXCEPTION/);
  assert.equal((sql.match(/^CREATE TABLE /gm) || []).length, 1);
  assert.match(sql, /proposta_id UUID NOT NULL/);
  assert.match(sql, /status public\.status_proposta NOT NULL/);
  assert.match(sql, /propostas_versoes_proposta_id_fkey[\s\S]*ON DELETE CASCADE ON UPDATE NO ACTION/);
  assert.match(sql, /propostas_versoes_alterado_por_fkey[\s\S]*ON DELETE RESTRICT ON UPDATE NO ACTION/);
  assert.match(sql, /UNIQUE \(proposta_id, numero\)/);
  assert.match(sql, /ALTER TABLE public\.propostas_versoes ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE ALL PRIVILEGES ON TABLE public\.propostas_versoes FROM PUBLIC/);
  assert.doesNotMatch(sql, /\b(DROP|DELETE FROM|UPDATE public\.)\b/i);
});

test('designation and API-only migrations prevent direct Data API access', async () => {
  const [designation, access] = await Promise.all([
    read('migrations/20261211000000_avaliacao_designacoes/migration.sql'),
    read('migrations/20261212000000_api_only_access/migration.sql'),
  ]);
  assert.match(designation, /ALTER TABLE public\.designacoes_avaliacao ENABLE ROW LEVEL SECURITY/);
  assert.match(designation, /REVOKE ALL PRIVILEGES ON TABLE public\.designacoes_avaliacao FROM %I/);
  assert.match(designation, /REVOKE ALL PRIVILEGES ON TABLE public\.designacoes_avaliacao FROM PUBLIC/);
  assert.match(access, /REVOKE ALL PRIVILEGES ON TABLE public\.%I FROM %I/);
  assert.match(access, /PostgreSQL also revokes the table's column-level ACLs/);
  assert.match(access, /REVOKE ALL PRIVILEGES ON TABLE public\.%I FROM PUBLIC/);
  assert.match(access, /REVOKE ALL ON TABLES FROM PUBLIC/);
  assert.match(access, /ARRAY\['anon', 'authenticated', 'service_role'\]/);
  assert.match(access, /FROM pg_policies/);
  assert.match(access, /DROP POLICY IF EXISTS/);
  assert.match(access, /current_user IN \('anon', 'authenticated', 'service_role'\)/);
  assert.match(access, /current_user <> 'postgres'/);
  assert.match(access, /ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM %I/);
  assert.match(access, /defaults\.defaclnamespace = 0/);
  assert.match(access, /Global table default ACLs exist/);
});

test('evaluation review migration preserves prior records and enforces one active assignment per cycle', async () => {
  const sql = await read('migrations/20261213000000_evaluation_review_cycles/migration.sql');
  const preflight = await read('preflight_evaluation_cycles.sql');
  assert.match(sql, /GROUP BY proposta_id HAVING COUNT\(\*\) > 1/);
  assert.match(sql, /d\.created_at <= a\.data_avaliacao/);
  assert.doesNotMatch(sql, /row_number\(\)|DISTINCT ON/);
  assert.match(sql, /SET designacao_id = d\.id/);
  assert.match(sql, /FOREIGN KEY \(designacao_id\) REFERENCES public\.designacoes_avaliacao/);
  assert.match(sql, /FOREIGN KEY \(revisada_por\) REFERENCES public\.usuarios/);
  assert.match(sql, /UNIQUE INDEX designacoes_avaliacao_um_ativa_por_ciclo_key[\s\S]*WHERE ativa/);
  assert.match(sql, /avaliacoes_proposta_ciclo_revisao_key[\s\S]*\(proposta_id, ciclo, revisao\)/);
  assert.match(sql, /CHECK \(status_revisao IN \('PENDENTE', 'DEVOLVIDA', 'PUBLICADA'\)\)/);
  assert.doesNotMatch(sql, /\bDELETE\s+FROM\s+public\.(avaliacoes|designacoes_avaliacao)|\bTRUNCATE\b|\bDROP\s+TABLE\b/i);
  assert.match(preflight, /^WITH avaliacao_counts/m);
  assert.match(preflight, /FROM public\.avaliacoes/);
  assert.match(preflight, /FROM public\.designacoes_avaliacao/);
  assert.doesNotMatch(preflight, /\b(INSERT|UPDATE|DELETE|TRUNCATE|ALTER|DROP|CREATE)\b/i);
});

test('Prisma keeps Supabase Auth external and supplies only an Auth PK placeholder to shadow databases', async () => {
  const [config, schema] = await Promise.all([
    read('../prisma.config.ts'),
    read('schema.prisma'),
  ]);
  assert.match(config, /experimental:\s*\{\s*externalTables:\s*true\s*\}/);
  assert.match(config, /external:\s*\[[\s\S]*'auth\.users'/);
  assert.match(config, /enums:\s*\{\s*external:\s*\[/);
  assert.match(config, /CREATE TABLE auth\.users \(id UUID PRIMARY KEY\)/);
  assert.match(config, /CREATE OR REPLACE FUNCTION auth\.uid\(\)[\s\S]*current_setting\('request\.jwt\.claim\.sub', true\)/);
  assert.match(schema, /identidadeAuth SupabaseAuthIdentity @relation\(fields: \[id\], references: \[id\], onDelete: Cascade, onUpdate: NoAction\)/);
  assert.match(schema, /@@map\("users"\)[\s\S]*@@schema\("auth"\)/);
  assert.match(schema, /previewFeatures = \["partialIndexes"\]/);
  assert.match(schema, /@@unique\(\[propostaId, ciclo\], map: "designacoes_avaliacao_um_ativa_por_ciclo_key", where: \{ ativa: true \}\)/);
  assert.doesNotMatch(config, /datasource:\s*\{[^}]*auth/i);
});
