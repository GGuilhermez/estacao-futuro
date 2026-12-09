# Estação Futuro

O projeto está separado em dois módulos independentes:

- `frontend/`: aplicação React + Vite.
- `backend/`: API Node.js + Express.

## Requisitos

- Node.js e npm. O back-end requer Node.js 20 ou superior.

## Executar o front-end

No PowerShell, a partir da raiz do projeto:

```powershell
Set-Location .\frontend
npm.cmd ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd run dev
```

O Vite informa no terminal o endereço local da aplicação. Se necessário, configure `VITE_API_BASE_URL` no arquivo `frontend/.env` (por exemplo, `http://localhost:3000/api`) para apontar para a API.

## Executar o back-end

Em outro terminal PowerShell, a partir da raiz do projeto:

```powershell
Set-Location .\backend
npm.cmd ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd run dev
```

A API fica disponível em `http://localhost:3000`; verifique-a em `http://localhost:3000/api/health`. Para executar os testes do back-end, use `npm.cmd test` dentro de `backend/`.

O back-end atualmente implementa somente a rota de saúde. As demais operações chamadas pelos serviços do front-end ainda não estão implementadas na API.
