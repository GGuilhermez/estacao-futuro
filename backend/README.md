# Backend — Estação Futuro

API REST independente do aplicativo React.

## Desenvolvimento

1. Instale as dependências com `npm install`.
2. Copie `.env.example` para `.env` e ajuste as configurações locais.
3. Execute `npm run dev`.
4. Verifique `http://localhost:3000/api/health`.

Use `npm start` para executar sem reinicialização automática e `npm test` para rodar os testes.

Nesta etapa, a API contém somente a rota de saúde. Não há conexão com PostgreSQL/Supabase, autenticação, CRUD ou alterações de esquema. Nenhuma credencial deve ser adicionada ao repositório; arquivos `.env` locais são ignorados pelo Git.
