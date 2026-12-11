# Back-end — Estação Futuro

API REST Node.js + Express. O Supabase Auth gerencia identidades e sessões; o Prisma consulta o cadastro complementar em `public.usuarios`.

## Requisitos

- Node.js 24 ou superior.
- npm.

## Instalação e configuração

No PowerShell, na pasta `backend/`:

```powershell
npm.cmd ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Configure estas variáveis em `backend/.env` sem versionar o arquivo:

- `DATABASE_URL`: conexão Transaction Pooler usada pela aplicação.
- `DIRECT_URL`: conexão PostgreSQL direta usada pelo Prisma CLI.
- `SUPABASE_URL` e `SUPABASE_ANON_KEY`: URL do projeto e chave pública do projeto Supabase. Obtenha em **Project Settings > API Keys** (a URL também aparece em **Project Settings > API**).
- `SUPABASE_SERVICE_ROLE_KEY`: chave de servidor necessária somente para a gestão administrativa de usuários. Obtenha em **Project Settings > API Keys > Secret keys**. Configure-a apenas em `backend/.env`; nunca a coloque no frontend, em respostas HTTP ou em logs. Sem ela, o login existente continua disponível, mas as rotas de gestão retornam erro de configuração.
- `PORT`, `NODE_ENV` e `FRONTEND_ORIGIN`: porta, ambiente e origem exata do frontend permitida pelo CORS.

Nunca compartilhe nem versione arquivos `.env`; os exemplos não contêm credenciais.

## Prisma

```powershell
npm.cmd run prisma:validate
npm.cmd run prisma:generate
```

O schema Prisma 7 declara os modelos de domínio e os oito enums em `public`. As tabelas e enums atualmente enumerados no schema `auth` são declarados externos em `prisma.config.ts`; `auth.users` mantém a relação UUID com `usuarios.id`. A shadow database recebe somente um placeholder de `auth.users`, e o Prisma não cria, altera nem remove objetos internos de Auth.

O baseline `20261209000000_baseline` descreve o estado core existente: 15 tabelas, oito enums, FKs, índices, RLS habilitado e os dois triggers de integridade verificados no remoto. Ele não contém os estados novos de desafio, `observacao_revisao` ou as três tabelas adicionadas nas migrations posteriores.

## Execução e testes

```powershell
npm.cmd run dev
```

A API fica em `http://localhost:3000`; a rota de saúde é `http://localhost:3000/api/health`. Para executar sem reinicialização automática, use `npm.cmd start`. Para os testes, use `npm.cmd test`.

O servidor encerra o Prisma Client de forma graciosa ao receber `SIGINT` ou `SIGTERM`. A rota de saúde não depende de conexão com o banco; a autenticação requer `DATABASE_URL`, `SUPABASE_URL` e `SUPABASE_ANON_KEY`.

## Autenticação

- `POST /api/auth/login`: recebe e-mail e senha, autentica com `signInWithPassword` do Supabase e só retorna a sessão se existir usuário ativo no cadastro Prisma.
- `GET /api/auth/me`: requer `Authorization: Bearer <access_token>`, valida o JWT com `supabase.auth.getUser(token)` e retorna os dados consultados em `public.usuarios`.
- `POST /api/auth/logout`: requer um token válido; a API é stateless e confirma a identidade. O frontend encerra a sessão local com o SDK oficial do Supabase, que também solicita a revogação do refresh token da sessão atual.

Não há endpoint `/refresh`: o cliente oficial do Supabase persiste a sessão e renova tokens automaticamente. A lista dos quatro códigos aceitos é `ADMINISTRADOR`, `GESTOR`, `PROFESSOR` e `ESTUDANTE`; não existe perfil `AVALIADOR`.

## Gestão de usuários

Todas as rotas abaixo exigem Bearer token válido e perfil `ADMINISTRADOR`. A autorização é feita no backend; o perfil informado pelo frontend nunca é usado como fonte de permissão.

- `GET /api/usuarios`: lista com `page`, `pageSize`, `search` (nome), `perfil` e `ativo` opcionais; retorna `usuarios` e paginação.
- `GET /api/usuarios/:id`: consulta um usuário.
- `POST /api/usuarios`: recebe `nome`, `email`, `password` (8–128 caracteres) e `perfil`. Cria a identidade confirmada no Supabase Auth e o cadastro Prisma com o mesmo UUID. O password inicial não é persistido nem devolvido.
- `PATCH /api/usuarios/:id`: atualiza `nome` e/ou `perfil`.
- `PATCH /api/usuarios/:id/status`: ativa ou desativa por `ativo: boolean`. O backend de autenticação também consulta `usuarios.ativo` em cada autenticação, bloqueando login e tokens de usuários inativos.

Se a gravação no PostgreSQL falhar após a criação no Auth, a API tenta excluir a identidade recém-criada; se a compensação falhar, retorna `USER_CREATE_COMPENSATION_FAILED` para revisão manual. As alterações que poderiam remover o último administrador ativo usam transação serializável. Promoções para `ADMINISTRADOR` estão bloqueadas até existir uma regra institucional de aprovação adicional; usuários administradores iniciais devem ser provisionados fora deste endpoint.

O frontend usa os campos existentes no schema (`nome`, `perfil`, `ativo`) e obtém o e-mail do Supabase Auth. E-mail de uma conta existente não é alterado por esta API. Nenhuma exclusão de usuário é oferecida.

## Secretarias, desafios, equipes e propostas

As rotas abaixo exigem Bearer token válido. As permissões e o escopo são verificados no backend; a navegação condicional do frontend é apenas UX.

- Secretarias (`/api/secretarias`): Admin lista, cadastra, edita e ativa/desativa. Representantes consultam as secretarias dos desafios que criaram. O modelo disponível não contém uma atribuição Secretaria–Representante; a delegação de escopo institucional continua pendente de definição aprovada.
- Desafios (`/api/desafios`): Admin consulta todos; Representante consulta e gerencia os desafios que criou; Professor e Estudante só consultam desafios abertos. Admin cadastra e edita desafios; Representante pode submeter seus rascunhos para revisão; Admin publica ou devolve para ajustes; somente Admin decide encerramento/cancelamento. A criação inicial de escopo para um Representante requer a definição institucional pendente.
- Equipes (`/api/equipes`): Admin consulta todas; Professor consulta equipes que orienta ou sem orientador; Estudante consulta equipes das quais é integrante ativo. Estudantes criam equipes e são associados automaticamente; Admin/Professor gerenciam estudantes e orientadores conforme o escopo autorizado.
- Propostas (`/api/propostas`): Estudantes integrantes ativos criam, editam rascunhos e enviam propostas enquanto o desafio estiver aberto e dentro do período configurado. Cada alteração grava um snapshot imutável consultável em `GET /api/propostas/:id/versoes`. Admin, Gestor e Professor consultam apenas o escopo definido pelo serviço.

Endpoints adicionais:

| Recurso | Operações |
| --- | --- |
| Secretarias | `GET/POST /api/secretarias`, `GET/PATCH /api/secretarias/:id`, `PATCH /api/secretarias/:id/status` |
| Desafios | `GET/POST /api/desafios`, `GET/PATCH /api/desafios/:id`, `POST /api/desafios/:id/submeter-revisao`, `/publicar`, `/devolver`, `/encerrar`, `/cancelar` |
| Equipes | `GET/POST /api/equipes`, `GET/PATCH /api/equipes/:id`, `PUT /api/equipes/:id/orientador`, `GET/POST /api/equipes/:id/membros`, `DELETE /api/equipes/:id/membros/:usuarioId`, `GET /api/equipes/candidatos` |
| Propostas | `GET/POST /api/propostas`, `GET/PATCH /api/propostas/:id`, `GET /api/propostas/:id/versoes`, `POST /api/propostas/:id/enviar` |
| Avaliações | `GET /api/avaliacoes`, `GET /api/avaliacoes/criterios`, `GET/POST /api/avaliacoes/designacoes`, `POST /api/avaliacoes` |
| Projetos | `GET/POST /api/projetos`, `GET /api/projetos/:id` |
| Etapas e entregas | `GET/POST /api/projetos/:id/etapas`, `PATCH /api/etapas/:id`, `GET /api/projetos/:id/entregas`, `POST /api/etapas/:id/entregas`, `PATCH /api/entregas/:id` |
| Dashboard e consultas | `GET /api/dashboard`, `GET /api/consultas` |

Conforme atualização do responsável pelo Supabase, a migration `repair_domain_evaluation_schema` foi aplicada diretamente e as telas de Desafios, Propostas e Avaliações voltaram a funcionar. Isso substitui as notas históricas abaixo que diziam que as estruturas estavam ausentes. Não reaplique as migrations locais de domínio, designações ou ciclos e não execute `20261212000000_api_only_access` como parte desta correção.

### Estado e reconciliação de migrations

O inventário remoto e o plano antigo desta seção estão desatualizados. `supabase_migrations.schema_migrations` e `public._prisma_migrations` são ledgers independentes; não marque migrations antigas como aplicadas nem execute migrations pendentes para “sincronizar” os ledgers sem comparar seus efeitos com o schema atual. Não use `prisma migrate deploy` com a cadeia local atual: ela contém migrations antigas e `20261212000000_api_only_access`, que não faz parte desta correção.

O baseline local é material de comparação/teste e não deve ser executado sobre o banco existente. A configuração de shadow database é exclusiva do Prisma em teste e não cria objetos no Supabase remoto.

### Testes reais de integração

`npm test` usa serviços/dados controlados pelos testes locais. O fluxo de persistência real está em `test/integration/flows.integration.test.js` e só pode ser habilitado contra um Supabase local descartável. O teste exige URLs loopback nas portas locais 54321/54322, um sinal explícito de confirmação e variáveis `ESTACAO_TEST_*` dedicadas. Ele nunca usa `DATABASE_URL`/credenciais do `.env` como fallback e falha antes de importar a aplicação se o destino não for loopback.

No PowerShell, com um stack Supabase local já inicializado e o banco de teste preparado com as migrations, configure as variáveis apenas na sessão atual, sem salvar chaves no repositório:

```powershell
$env:ESTACAO_RUN_LOCAL_INTEGRATION = 'YES'
$env:ESTACAO_LOCAL_INTEGRATION_CONFIRM = 'I_UNDERSTAND_LOCAL_TEST_DATA'
$env:ESTACAO_TEST_DATABASE_URL = 'postgresql://postgres:<senha-local>@127.0.0.1:54322/postgres'
$env:ESTACAO_TEST_SUPABASE_URL = 'http://127.0.0.1:54321'
$env:ESTACAO_TEST_SUPABASE_ANON_KEY = '<chave-anon-local>'
$env:ESTACAO_TEST_SUPABASE_SERVICE_ROLE_KEY = '<chave-service-role-local>'
npm run test:integration
```

O harness cria usuários temporários pelo Auth local e registros próprios; no `finally`, remove somente os IDs criados nessa execução. Ele percorre a designação, revisão/devolução, publicação da aprovação, criação de projeto, etapa e entrega sem marcar manualmente a proposta como aprovada.

Não há autorização para executar alterações de schema nesta validação. Testes persistentes devem usar somente o harness local descartável descrito acima; ele rejeita URLs hospedadas e nunca usa DATABASE_URL como fallback.

O acesso a dados é exclusivamente pela API. O frontend usa Supabase Auth para sessão e tokens, não `.from()` nem chamadas diretas a tabelas. `DATABASE_URL` precisa apontar para um papel servidor com acesso às tabelas; `SUPABASE_SERVICE_ROLE_KEY` é usada somente na API Auth administrativa e nunca deve ser copiada ao frontend. O banco remoto contém atualmente uma identidade Auth sem linha em `usuarios`; `prisma/preflight_auth_links.sql` identifica a divergência sem apagar registros.

O dashboard e as consultas usam contagens e registros do banco, aplicando escopo por perfil no backend. Não existe perfil `AVALIADOR`; `GESTOR` é o código de Representante Público. Não há exportação CSV na aplicação.

Para recuperação de senha, configure o provedor de e-mail em **Authentication > Sign In / Providers** e adicione a URL do frontend, incluindo `/login`, em **Authentication > URL Configuration > Redirect URLs**. Defina também a origem publicada como Site URL.

Nenhum service-role key é enviado ao navegador. As rotas administrativas de usuários não alteram a estrutura do banco.
