# Estação Futuro

O projeto está separado em dois módulos independentes:

- `frontend/`: aplicação React + Vite.
- `backend/`: API Node.js + Express.

## Requisitos

- Node.js e npm. O back-end requer Node.js 24 ou superior.

## Executar o front-end

No PowerShell, a partir da raiz do projeto:

```powershell
Set-Location .\frontend
npm.cmd ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd run dev
```

O Vite informa no terminal o endereço local da aplicação. Configure `VITE_API_BASE_URL` no arquivo `frontend/.env` (por exemplo, `http://localhost:3000/api`) para apontar para a API; em desenvolvimento o frontend usa `http://localhost:3000/api` como fallback, mas em build de produção a variável precisa estar definida.

Para habilitar login, configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no `frontend/.env`, com os valores públicos do projeto em **Supabase Dashboard > Project Settings > API Keys**. A chave anon/public é apropriada ao cliente; nunca use uma service-role key no frontend. Configure também a URL de redirecionamento de recuperação em **Authentication > URL Configuration**.

## Executar o back-end

Em outro terminal PowerShell, a partir da raiz do projeto:

```powershell
Set-Location .\backend
npm.cmd ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd run dev
```

A API fica disponível em `http://localhost:3000`; verifique-a em `http://localhost:3000/api/health`. Para executar os testes do back-end, use `npm.cmd test` dentro de `backend/`.

Em `backend/.env`, além de `DATABASE_URL` (Transaction Pooler) e `DIRECT_URL` (conexão direta para Prisma CLI), configure `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PORT`, `NODE_ENV` e `FRONTEND_ORIGIN`. Obtenha as URLs de banco em **Project Settings > Database > Connection string** e as chaves do Supabase em **Project Settings > API Keys**. `SUPABASE_SERVICE_ROLE_KEY` é exclusiva do backend e necessária para a gestão administrativa de usuários; nunca a copie para o frontend. Não versione `.env` nem inclua credenciais neste repositório.

## Estado dos módulos

- **Integrados à API REST e persistência Prisma/Supabase (Ciclo 1):**
  - Autenticação: `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`;
  - Gestão de usuários (`/api/usuarios`);
  - Secretarias (`/api/secretarias`);
  - Desafios públicos (`/api/desafios`);
  - Equipes (`/api/equipes`);
  - Propostas acadêmicas e histórico de versões (`/api/propostas`).
- **Integrados à API e ao Prisma:** autenticação, usuários, secretarias, desafios, equipes, propostas, avaliações/designações, projetos, etapas, entregas, dashboard e consultas.
- Conforme atualização do responsável pelo Supabase, `repair_domain_evaluation_schema` foi aplicada e os fluxos de Desafios, Propostas e Avaliações voltaram a funcionar. Não aplique migrations locais antigas automaticamente; reconcilie os históricos Prisma e Supabase antes de qualquer deploy.

Consulte [backend/README.md](./backend/README.md) para detalhes dos endpoints, regras de autorização, limitações e o plano seguro para resolver o baseline de migrações Prisma (`P3005`) antes de operar os módulos de domínio no banco Supabase real.
