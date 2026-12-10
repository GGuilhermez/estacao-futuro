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

O schema Prisma 7 declara 15 modelos de domínio, 8 enums e a identidade externa `auth.users` ignorada pelo Prisma Client. Os modelos e enums de domínio pertencem ao schema `public`. A autenticação consulta `Usuario` por UUID e exige `ativo = true`; o papel vem exclusivamente do enum guardado no banco.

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

- Secretarias (`/api/secretarias`): Admin lista, cadastra, edita, ativa/desativa e associa Gestores. Gestores só consultam secretarias às quais estão associados.
- Desafios (`/api/desafios`): Admin e Gestor consultam de acordo com o escopo da secretaria; Professor e Estudante só consultam desafios abertos. Admin/Gestor cadastram e editam rascunhos dentro do escopo; Gestor envia para revisão; Admin publica ou devolve para ajustes; Admin/Gestor encerram desafios abertos. Cancelamento só é permitido antes da abertura e enquanto não houver propostas.
- Equipes (`/api/equipes`): Admin consulta todas; Professor consulta equipes que orienta ou sem orientador; Estudante consulta equipes das quais é integrante ativo. Estudantes criam equipes e são associados automaticamente; Admin/Professor gerenciam estudantes e orientadores conforme o escopo autorizado.
- Propostas (`/api/propostas`): Estudantes integrantes ativos criam, editam rascunhos e enviam propostas enquanto o desafio estiver aberto e dentro do período configurado. Cada alteração grava um snapshot imutável consultável em `GET /api/propostas/:id/versoes`. Admin, Gestor e Professor consultam apenas o escopo definido pelo serviço.

Endpoints adicionais:

| Recurso | Operações |
| --- | --- |
| Secretarias | `GET/POST /api/secretarias`, `GET/PATCH /api/secretarias/:id`, `PATCH /api/secretarias/:id/status`, `GET/POST /api/secretarias/:id/gestores`, `DELETE /api/secretarias/:id/gestores/:usuarioId` |
| Desafios | `GET/POST /api/desafios`, `GET/PATCH /api/desafios/:id`, `POST /api/desafios/:id/submeter-revisao`, `/publicar`, `/devolver`, `/encerrar`, `/cancelar` |
| Equipes | `GET/POST /api/equipes`, `GET/PATCH /api/equipes/:id`, `PUT /api/equipes/:id/orientador`, `GET/POST /api/equipes/:id/membros`, `DELETE /api/equipes/:id/membros/:usuarioId`, `GET /api/equipes/candidatos` |
| Propostas | `GET/POST /api/propostas`, `GET/PATCH /api/propostas/:id`, `GET /api/propostas/:id/versoes`, `POST /api/propostas/:id/enviar` |

O fluxo exige as estruturas adicionadas por `prisma/migrations/20261210000000_domain_workflows/migration.sql`: estados de revisão/cancelamento, observação de revisão, associação Gestor–Secretaria e histórico de versões. A migration é aditiva; ela não foi implantada. `prisma migrate deploy` retornou `P3005` porque o banco Supabase já contém tabelas, mas não possui baseline no histórico do Prisma. Não tente marcar essa migration como aplicada diretamente: isso deixaria a base sem as estruturas que o código exige. Antes de habilitar esses módulos no banco real, faça o baseline do schema existente após comparar o schema atual com o banco, e então aplique a migration pendente por um procedimento de implantação revisado.

Avaliação, criação de projetos a partir de propostas aprovadas, acompanhamento de projetos e dashboard ainda não fazem parte deste conjunto de rotas e devem ser tratados em etapas próprias. Não existe perfil `AVALIADOR`.

Para recuperação de senha, configure o provedor de e-mail em **Authentication > Sign In / Providers** e adicione a URL do frontend, incluindo `/login`, em **Authentication > URL Configuration > Redirect URLs**. Defina também a origem publicada como Site URL.

Nenhum service-role key é enviado ao navegador. As rotas administrativas de usuários não alteram a estrutura do banco.
