import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import { validateLocalIntegrationTargets } from '../../test-support/integration-safety.js';

const enabled = process.env.ESTACAO_RUN_LOCAL_INTEGRATION === 'YES';
let prisma;
let adminAuth;
let createApp;

if (enabled) {
  validateLocalIntegrationTargets(process.env);

  // Deliberately do not fall back to DATABASE_URL or credentials from .env.
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = process.env.ESTACAO_TEST_DATABASE_URL;
  process.env.DIRECT_URL = process.env.ESTACAO_TEST_DATABASE_URL;
  process.env.SUPABASE_URL = process.env.ESTACAO_TEST_SUPABASE_URL;
  process.env.SUPABASE_ANON_KEY = process.env.ESTACAO_TEST_SUPABASE_ANON_KEY;
  process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.ESTACAO_TEST_SUPABASE_SERVICE_ROLE_KEY;

  const [{ getPrismaClient }, { createClient }, appModule] = await Promise.all([
    import('../../src/database/prisma.js'),
    import('@supabase/supabase-js'),
    import('../../src/app.js'),
  ]);
  prisma = await getPrismaClient();
  createApp = appModule.createApp;
  adminAuth = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

test('integração local persiste os fluxos da API em Supabase descartável', { skip: !enabled }, async () => {
  const suffix = randomUUID();
  const password = `Ef-${randomUUID()}-Aa9!`;
  const createdAuthIds = [];
  const createdUserIds = [];
  const secretariaIds = [];
  const desafioIds = [];
  const equipeIds = [];
  const propostaIds = [];
  const projetoIds = [];
  const etapaIds = [];
  const criterioIds = [];
  let server;

  async function createAuthIdentity(email, nome, perfil) {
    const { data, error } = await adminAuth.auth.admin.createUser({ email, password, email_confirm: true });
    assert.ifError(error);
    assert.ok(data.user?.id);
    createdAuthIds.push(data.user.id);
    await prisma.usuario.create({ data: { id: data.user.id, nome, perfil, ativo: true } });
    createdUserIds.push(data.user.id);
    return { id: data.user.id, email };
  }

  async function call(path, { token, method = 'GET', body, status = 200 } = {}) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = response.status === 204 ? null : await response.json();
    assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(data)}`);
    return data;
  }

  async function login(identity) {
    const result = await call('/auth/login', {
      method: 'POST', body: { email: identity.email, password }, status: 200,
    });
    assert.equal(result.user.id, identity.id);
    return result.session.access_token;
  }

  try {
    const admin = await createAuthIdentity(`admin-${suffix}@example.test`, 'Teste Admin', 'ADMINISTRADOR');
    server = createApp().listen(0, '127.0.0.1');
    await once(server, 'listening');
    const adminToken = await login(admin);

    // Exercise login and database-backed user provisioning for the four official profiles.
    const createdUsers = {};
    for (const [key, perfil] of [['gestor', 'GESTOR'], ['orientador', 'PROFESSOR'], ['avaliador', 'PROFESSOR'], ['estudante', 'ESTUDANTE']]) {
      const data = await call('/usuarios', {
        token: adminToken,
        method: 'POST',
        body: { nome: `Teste ${key} ${suffix}`, email: `${key}-${suffix}@example.test`, password, perfil },
        status: 201,
      });
      createdUsers[key] = { id: data.usuario.id, email: data.usuario.email };
      createdAuthIds.push(data.usuario.id);
      createdUserIds.push(data.usuario.id);
      const token = await login(createdUsers[key]);
      const current = await call('/auth/me', { token });
      assert.equal(current.user.perfil, perfil);
      createdUsers[key].token = token;
    }

    const secretariaResult = await call('/secretarias', {
      token: adminToken, method: 'POST', status: 201,
      body: { nome: `Secretaria ${suffix}`, descricao: 'Fixture de integração local' },
    });
    const secretariaId = secretariaResult.secretaria.id;
    secretariaIds.push(secretariaId);
    const challengeResult = await call('/desafios', {
      token: adminToken, method: 'POST', status: 201,
      body: {
        titulo: `Desafio ${suffix}`, descricao: 'Desafio integração local',
        problema: 'Problema de teste', objetivo: 'Objetivo de teste', secretariaId,
      },
    });
    const desafioId = challengeResult.desafio.id;
    desafioIds.push(desafioId);
    await call(`/desafios/${desafioId}/publicar`, { token: adminToken, method: 'POST' });

    const teamResult = await call('/equipes', {
      token: createdUsers.estudante.token, method: 'POST', status: 201,
      body: { nome: `Equipe ${suffix}`, descricao: 'Equipe de integração local' },
    });
    const equipeId = teamResult.equipe.id;
    equipeIds.push(equipeId);
    await call(`/equipes/${equipeId}/orientador`, {
      token: createdUsers.orientador.token, method: 'PUT',
      body: { orientadorId: createdUsers.orientador.id },
    });
    assert.ok((await call(`/equipes/${equipeId}/membros`, { token: createdUsers.estudante.token })).membros.length);

    const proposalBody = {
      desafioId, equipeId, titulo: `Proposta ${suffix}`, problema: 'Problema',
      solucao: 'Solução', justificativa: 'Justificativa', objetivos: 'Objetivos',
      metodologia: 'Método de teste', resultadosEsperados: 'Resultado de teste',
    };
    const proposalResult = await call('/propostas', {
      token: createdUsers.estudante.token, method: 'POST', status: 201, body: proposalBody,
    });
    const propostaId = proposalResult.proposta.id;
    propostaIds.push(propostaId);
    await call(`/propostas/${propostaId}`, {
      token: createdUsers.estudante.token, method: 'PATCH',
      body: { titulo: `Proposta revisada ${suffix}` },
    });
    await call(`/propostas/${propostaId}/enviar`, { token: createdUsers.estudante.token, method: 'POST' });
    assert.ok((await call(`/propostas/${propostaId}/versoes`, { token: adminToken })).versoes.length >= 3);

    const designation = await call('/avaliacoes/designacoes', {
      token: adminToken, method: 'POST', status: 201,
      body: { propostaId, avaliadorId: createdUsers.avaliador.id },
    });
    assert.equal(designation.designacao.propostaId, propostaId);
    const criterio = await prisma.criterioAvaliacao.create({
      data: { nome: `Critério ${suffix}`, descricao: 'Critério de integração', peso: '1.00', ativo: true },
    });
    criterioIds.push(criterio.id);
    const initialEvaluation = await call('/avaliacoes', {
      token: createdUsers.avaliador.token, method: 'POST', status: 201,
      body: { propostaId, resultado: 'APROVADA', observacoes: 'Avaliação de teste', notas: [{ criterioId: criterio.id, nota: 9, comentario: 'Persistido' }] },
    });
    assert.equal(initialEvaluation.avaliacao.resultado, 'APROVADA');
    assert.equal(await prisma.avaliacao.count({ where: { propostaId } }), 1);
    assert.equal(initialEvaluation.avaliacao.statusRevisao, 'PENDENTE');
    await call('/projetos', { token: adminToken, method: 'POST', status: 409, body: { propostaId } });
    const returned = await call(`/avaliacoes/${initialEvaluation.avaliacao.id}/devolver`, {
      token: adminToken, method: 'POST', status: 200,
      body: { justificativa: 'Revisar coerência entre problema e solução.' },
    });
    assert.equal(returned.avaliacao.statusRevisao, 'DEVOLVIDA');
    const correctedEvaluation = await call('/avaliacoes', {
      token: createdUsers.avaliador.token, method: 'POST', status: 201,
      body: { propostaId, resultado: 'NECESSITA_AJUSTES', justificativaAjustes: 'Detalhar o plano de execução.', notas: [{ criterioId: criterio.id, nota: 7, comentario: 'Ajuste necessário' }] },
    });
    assert.equal(correctedEvaluation.avaliacao.ciclo, 1);
    assert.equal(correctedEvaluation.avaliacao.revisao, 2);
    assert.equal(await prisma.avaliacao.count({ where: { propostaId } }), 2);
    assert.equal((await prisma.avaliacao.findUnique({ where: { id: initialEvaluation.avaliacao.id } })).statusRevisao, 'DEVOLVIDA');
    const needsAdjustments = await call(`/avaliacoes/${correctedEvaluation.avaliacao.id}/publicar`, {
      token: adminToken, method: 'POST', status: 200,
    });
    assert.equal(needsAdjustments.avaliacao.statusRevisao, 'PUBLICADA');
    assert.equal((await prisma.proposta.findUnique({ where: { id: propostaId } })).status, 'RASCUNHO');
    await call('/projetos', { token: adminToken, method: 'POST', status: 409, body: { propostaId } });
    await call(`/propostas/${propostaId}`, {
      token: createdUsers.estudante.token, method: 'PATCH', body: { titulo: `Proposta corrigida ${suffix}` },
    });
    await call(`/propostas/${propostaId}/enviar`, { token: createdUsers.estudante.token, method: 'POST' });
    assert.ok((await call(`/propostas/${propostaId}/versoes`, { token: adminToken })).versoes.length >= 5);
    const secondDesignation = await call('/avaliacoes/designacoes', {
      token: adminToken, method: 'POST', status: 201,
      body: { propostaId, avaliadorId: createdUsers.avaliador.id },
    });
    assert.equal(secondDesignation.designacao.ciclo, 2);
    const secondCycleEvaluation = await call('/avaliacoes', {
      token: createdUsers.avaliador.token, method: 'POST', status: 201,
      body: { propostaId, resultado: 'APROVADA', observacoes: 'Ajustes conferidos', notas: [{ criterioId: criterio.id, nota: 9.5, comentario: 'Versão corrigida' }] },
    });
    assert.equal(secondCycleEvaluation.avaliacao.ciclo, 2);
    assert.equal(secondCycleEvaluation.avaliacao.revisao, 1);
    await call('/projetos', { token: adminToken, method: 'POST', status: 409, body: { propostaId } });
    const published = await call(`/avaliacoes/${secondCycleEvaluation.avaliacao.id}/publicar`, {
      token: adminToken, method: 'POST', status: 200,
    });
    assert.equal(published.avaliacao.statusRevisao, 'PUBLICADA');
    assert.equal((await prisma.proposta.findUnique({ where: { id: propostaId } })).status, 'APROVADA');
    assert.equal(await prisma.avaliacao.count({ where: { propostaId } }), 3);
    assert.equal(await prisma.avaliacao.count({ where: { propostaId, statusRevisao: 'PUBLICADA' } }), 2);
    assert.equal(await prisma.avaliacao.count({ where: { propostaId, statusRevisao: 'DEVOLVIDA' } }), 1);
    const projectResult = await call('/projetos', {
      token: adminToken, method: 'POST', status: 201, body: { propostaId },
    });
    const projetoId = projectResult.projeto.id;
    projetoIds.push(projetoId);
    assert.equal(projectResult.projeto.desafioId, desafioId);

    const stageResult = await call(`/projetos/${projetoId}/etapas`, {
      token: createdUsers.orientador.token, method: 'POST', status: 201,
      body: { titulo: `Etapa ${suffix}`, descricao: 'Etapa integrada', ordem: 1, responsavelId: createdUsers.estudante.id },
    });
    const etapaId = stageResult.etapa.id;
    etapaIds.push(etapaId);
    const deliveryResult = await call(`/etapas/${etapaId}/entregas`, {
      token: createdUsers.estudante.token, method: 'POST', status: 201,
      body: { titulo: `Entrega ${suffix}`, descricao: 'Entrega integrada' },
    });
    await call(`/entregas/${deliveryResult.entrega.id}`, {
      token: createdUsers.orientador.token, method: 'PATCH',
      body: { status: 'APROVADA', observacoes: 'Feedback persistido' },
    });

    await call(`/projetos/${projetoId}/indicadores`, {
      token: createdUsers.orientador.token, method: 'POST', status: 404,
      body: { nome: `Indicador ${suffix}`, meta: 10 },
    });
    await call(`/projetos/${projetoId}/piloto`, { token: adminToken, method: 'PUT', status: 404, body: {} });
    await call(`/projetos/${projetoId}/memoria`, { token: adminToken, method: 'PUT', status: 404, body: {} });

    const dashboard = await call('/dashboard', { token: adminToken });
    assert.ok(dashboard.quantitativos.projetos >= 1);
    const consultation = await call('/consultas?tipo=projetos', { token: adminToken });
    assert.ok(consultation.registros.some((row) => row.id === projetoId));
    assert.equal(await prisma.entregaProjeto.count({ where: { etapaId } }), 1);
    assert.equal(await prisma.indicadorImpacto.count({ where: { projetoId } }), 0);
    assert.equal(await prisma.projetoPiloto.count({ where: { projetoId } }), 0);
    assert.equal(await prisma.memoriaInstitucional.count({ where: { projetoId } }), 0);
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (prisma) {
      await prisma.$transaction(async (tx) => {
        if (projetoIds.length) {
          await tx.entregaProjeto.deleteMany({ where: { etapa: { projetoId: { in: projetoIds } } } });
          await tx.etapaProjeto.deleteMany({ where: { projetoId: { in: projetoIds } } });
          await tx.indicadorImpacto.deleteMany({ where: { projetoId: { in: projetoIds } } });
          await tx.memoriaInstitucional.deleteMany({ where: { projetoId: { in: projetoIds } } });
          await tx.projetoPiloto.deleteMany({ where: { projetoId: { in: projetoIds } } });
          await tx.projeto.deleteMany({ where: { id: { in: projetoIds } } });
        }
        if (propostaIds.length) await tx.proposta.deleteMany({ where: { id: { in: propostaIds } } });
        if (etapaIds.length) await tx.etapaProjeto.deleteMany({ where: { id: { in: etapaIds } } });
        if (desafioIds.length) await tx.desafio.deleteMany({ where: { id: { in: desafioIds } } });
        if (equipeIds.length) await tx.equipe.deleteMany({ where: { id: { in: equipeIds } } });
        if (secretariaIds.length) await tx.secretaria.deleteMany({ where: { id: { in: secretariaIds } } });
        if (criterioIds.length) await tx.criterioAvaliacao.deleteMany({ where: { id: { in: criterioIds } } });
        if (createdUserIds.length) await tx.usuario.deleteMany({ where: { id: { in: createdUserIds } } });
      }).catch((error) => { throw new Error(`Falha limpando fixtures locais de integração: ${error.message}`); });
      for (const id of createdAuthIds) {
        const { error } = await adminAuth.auth.admin.deleteUser(id);
        if (error) throw new Error('Falha removendo usuário de teste do Supabase local.');
      }
      await prisma.$disconnect();
    }
  }
});
