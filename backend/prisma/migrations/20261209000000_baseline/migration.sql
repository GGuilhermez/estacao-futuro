-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "perfil_usuario" AS ENUM ('ADMINISTRADOR', 'GESTOR', 'PROFESSOR', 'ESTUDANTE');

-- CreateEnum
CREATE TYPE "resultado_avaliacao" AS ENUM ('APROVADA', 'REPROVADA', 'NECESSITA_AJUSTES');

-- CreateEnum
CREATE TYPE "status_desafio" AS ENUM ('RASCUNHO', 'ABERTO', 'ENCERRADO', 'ARQUIVADO');

-- CreateEnum
CREATE TYPE "status_entrega" AS ENUM ('PENDENTE', 'ENVIADA', 'APROVADA', 'DEVOLVIDA');

-- CreateEnum
CREATE TYPE "status_etapa" AS ENUM ('PENDENTE', 'EM_ANDAMENTO', 'CONCLUIDA', 'ATRASADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "status_piloto" AS ENUM ('PLANEJADO', 'REGISTRADO', 'CONCLUIDO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "status_projeto" AS ENUM ('EM_FORMACAO', 'EM_DESENVOLVIMENTO', 'EM_AVALIACAO', 'CONCLUIDO', 'ARQUIVADO');

-- CreateEnum
CREATE TYPE "status_proposta" AS ENUM ('RASCUNHO', 'ENVIADA', 'EM_AVALIACAO', 'APROVADA', 'REPROVADA');

-- CreateTable
CREATE TABLE "usuarios" (
    "id" UUID NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "perfil" "perfil_usuario" NOT NULL DEFAULT 'ESTUDANTE',
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "secretarias" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "nome" VARCHAR(150) NOT NULL,
    "descricao" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "secretarias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "desafios" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "titulo" VARCHAR(200) NOT NULL,
    "descricao" TEXT NOT NULL,
    "problema" TEXT NOT NULL,
    "objetivo" TEXT NOT NULL,
    "secretaria_id" UUID NOT NULL,
    "criado_por" UUID NOT NULL,
    "status" "status_desafio" NOT NULL DEFAULT 'RASCUNHO',
    "data_abertura" DATE,
    "data_encerramento" DATE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "desafios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "nome" VARCHAR(150) NOT NULL,
    "descricao" TEXT,
    "orientador_id" UUID,
    "projeto_legado_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "equipes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membros_equipe" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "equipe_id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "funcao" VARCHAR(100) NOT NULL,
    "data_entrada" DATE NOT NULL DEFAULT CURRENT_DATE,
    "data_saida" DATE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "membros_equipe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "propostas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "desafio_id" UUID NOT NULL,
    "equipe_id" UUID NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "problema" TEXT NOT NULL,
    "solucao" TEXT NOT NULL,
    "justificativa" TEXT NOT NULL,
    "objetivos" TEXT NOT NULL,
    "metodologia" TEXT,
    "resultados_esperados" TEXT,
    "versao" INTEGER NOT NULL DEFAULT 1,
    "status" "status_proposta" NOT NULL DEFAULT 'RASCUNHO',
    "criado_por" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "propostas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projetos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "titulo" VARCHAR(200) NOT NULL,
    "descricao" TEXT NOT NULL,
    "desafio_id" UUID NOT NULL,
    "proposta_id" UUID,
    "orientador_id" UUID,
    "status" "status_projeto" NOT NULL DEFAULT 'EM_FORMACAO',
    "data_inicio" DATE,
    "data_conclusao" DATE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "projetos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "criterios_avaliacao" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "nome" VARCHAR(150) NOT NULL,
    "descricao" TEXT,
    "peso" DECIMAL NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "criterios_avaliacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "avaliacoes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "proposta_id" UUID NOT NULL,
    "avaliador_id" UUID NOT NULL,
    "resultado" "resultado_avaliacao" NOT NULL,
    "observacoes" TEXT,
    "justificativa_ajustes" TEXT,
    "prazo_ajustes" DATE,
    "data_avaliacao" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "avaliacoes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notas_avaliacao" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "avaliacao_id" UUID NOT NULL,
    "criterio_id" UUID NOT NULL,
    "nota" DECIMAL NOT NULL,
    "comentario" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notas_avaliacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "etapas_projeto" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "projeto_id" UUID NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "descricao" TEXT,
    "ordem" INTEGER NOT NULL,
    "status" "status_etapa" NOT NULL DEFAULT 'PENDENTE',
    "data_inicio" DATE,
    "data_prazo" DATE,
    "data_conclusao" DATE,
    "responsavel_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "etapas_projeto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "entregas_projeto" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "etapa_id" UUID NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "descricao" TEXT,
    "status" "status_entrega" NOT NULL DEFAULT 'PENDENTE',
    "enviado_por" UUID,
    "data_envio" TIMESTAMPTZ(6),
    "observacoes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "entregas_projeto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "indicadores_impacto" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "projeto_id" UUID NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "descricao" TEXT,
    "unidade_medida" VARCHAR(50),
    "meta" DECIMAL,
    "valor_obtido" DECIMAL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "indicadores_impacto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "memoria_institucional" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "projeto_id" UUID NOT NULL,
    "resumo" TEXT NOT NULL,
    "resultados" TEXT,
    "aprendizados" TEXT,
    "recomendacoes" TEXT,
    "registrado_por" UUID,
    "data_registro" DATE NOT NULL DEFAULT CURRENT_DATE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "memoria_institucional_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projetos_piloto" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "projeto_id" UUID NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "descricao" TEXT,
    "local_aplicacao" VARCHAR(200),
    "responsavel_id" UUID,
    "status" "status_piloto" NOT NULL DEFAULT 'PLANEJADO',
    "data_inicio" DATE,
    "data_fim" DATE,
    "resultado" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "projetos_piloto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "secretarias_nome_key" ON "secretarias"("nome");

-- CreateIndex
CREATE INDEX "idx_desafios_secretaria_id" ON "desafios"("secretaria_id");

-- CreateIndex
CREATE INDEX "idx_desafios_criado_por" ON "desafios"("criado_por");

-- CreateIndex
CREATE INDEX "idx_equipes_orientador_id" ON "equipes"("orientador_id");

-- CreateIndex
CREATE INDEX "idx_equipes_projeto_legado_id" ON "equipes"("projeto_legado_id");

-- CreateIndex
CREATE INDEX "idx_membros_usuario_id" ON "membros_equipe"("usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "membros_equipe_equipe_id_usuario_id_key" ON "membros_equipe"("equipe_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_propostas_desafio_id" ON "propostas"("desafio_id");

-- CreateIndex
CREATE INDEX "idx_propostas_equipe_id" ON "propostas"("equipe_id");

-- CreateIndex
CREATE INDEX "idx_propostas_criado_por" ON "propostas"("criado_por");

-- CreateIndex
CREATE UNIQUE INDEX "projetos_proposta_id_unique" ON "projetos"("proposta_id");

-- CreateIndex
CREATE INDEX "idx_projetos_desafio_id" ON "projetos"("desafio_id");

-- CreateIndex
CREATE INDEX "idx_projetos_orientador_id" ON "projetos"("orientador_id");

-- CreateIndex
CREATE INDEX "idx_projetos_proposta_id" ON "projetos"("proposta_id");

-- CreateIndex
CREATE INDEX "idx_avaliacoes_avaliador_id" ON "avaliacoes"("avaliador_id");

-- CreateIndex
CREATE INDEX "idx_avaliacoes_proposta_id" ON "avaliacoes"("proposta_id");

-- CreateIndex
CREATE UNIQUE INDEX "avaliacoes_proposta_id_avaliador_id_key" ON "avaliacoes"("proposta_id", "avaliador_id");

-- CreateIndex
CREATE INDEX "idx_notas_criterio_id" ON "notas_avaliacao"("criterio_id");

-- CreateIndex
CREATE UNIQUE INDEX "notas_avaliacao_avaliacao_id_criterio_id_key" ON "notas_avaliacao"("avaliacao_id", "criterio_id");

-- CreateIndex
CREATE INDEX "idx_etapas_responsavel_id" ON "etapas_projeto"("responsavel_id");

-- CreateIndex
CREATE UNIQUE INDEX "etapas_projeto_projeto_id_ordem_key" ON "etapas_projeto"("projeto_id", "ordem");

-- CreateIndex
CREATE INDEX "idx_entregas_etapa_id" ON "entregas_projeto"("etapa_id");

-- CreateIndex
CREATE INDEX "idx_entregas_enviado_por" ON "entregas_projeto"("enviado_por");

-- CreateIndex
CREATE INDEX "idx_indicadores_projeto_id" ON "indicadores_impacto"("projeto_id");

-- CreateIndex
CREATE UNIQUE INDEX "memoria_institucional_projeto_id_key" ON "memoria_institucional"("projeto_id");

-- CreateIndex
CREATE INDEX "idx_memoria_registrado_por" ON "memoria_institucional"("registrado_por");

-- CreateIndex
CREATE UNIQUE INDEX "projetos_piloto_projeto_id_key" ON "projetos_piloto"("projeto_id");

-- CreateIndex
CREATE INDEX "idx_projetos_piloto_responsavel_id" ON "projetos_piloto"("responsavel_id");

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "desafios" ADD CONSTRAINT "desafios_secretaria_id_fkey" FOREIGN KEY ("secretaria_id") REFERENCES "secretarias"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "desafios" ADD CONSTRAINT "desafios_criado_por_fkey" FOREIGN KEY ("criado_por") REFERENCES "usuarios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "equipes" ADD CONSTRAINT "equipes_orientador_id_fkey" FOREIGN KEY ("orientador_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "equipes" ADD CONSTRAINT "equipes_projeto_legado_id_fkey" FOREIGN KEY ("projeto_legado_id") REFERENCES "projetos"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "membros_equipe" ADD CONSTRAINT "membros_equipe_equipe_id_fkey" FOREIGN KEY ("equipe_id") REFERENCES "equipes"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "membros_equipe" ADD CONSTRAINT "membros_equipe_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "propostas" ADD CONSTRAINT "propostas_desafio_id_fkey" FOREIGN KEY ("desafio_id") REFERENCES "desafios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "propostas" ADD CONSTRAINT "propostas_equipe_id_fkey" FOREIGN KEY ("equipe_id") REFERENCES "equipes"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "propostas" ADD CONSTRAINT "propostas_criado_por_fkey" FOREIGN KEY ("criado_por") REFERENCES "usuarios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "projetos" ADD CONSTRAINT "projetos_desafio_id_fkey" FOREIGN KEY ("desafio_id") REFERENCES "desafios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "projetos" ADD CONSTRAINT "projetos_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "propostas"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "projetos" ADD CONSTRAINT "projetos_orientador_id_fkey" FOREIGN KEY ("orientador_id") REFERENCES "usuarios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "avaliacoes" ADD CONSTRAINT "avaliacoes_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "propostas"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "avaliacoes" ADD CONSTRAINT "avaliacoes_avaliador_id_fkey" FOREIGN KEY ("avaliador_id") REFERENCES "usuarios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "notas_avaliacao" ADD CONSTRAINT "notas_avaliacao_avaliacao_id_fkey" FOREIGN KEY ("avaliacao_id") REFERENCES "avaliacoes"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "notas_avaliacao" ADD CONSTRAINT "notas_avaliacao_criterio_id_fkey" FOREIGN KEY ("criterio_id") REFERENCES "criterios_avaliacao"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "etapas_projeto" ADD CONSTRAINT "etapas_projeto_projeto_id_fkey" FOREIGN KEY ("projeto_id") REFERENCES "projetos"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "etapas_projeto" ADD CONSTRAINT "etapas_projeto_responsavel_id_fkey" FOREIGN KEY ("responsavel_id") REFERENCES "usuarios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "entregas_projeto" ADD CONSTRAINT "entregas_projeto_etapa_id_fkey" FOREIGN KEY ("etapa_id") REFERENCES "etapas_projeto"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "entregas_projeto" ADD CONSTRAINT "entregas_projeto_enviado_por_fkey" FOREIGN KEY ("enviado_por") REFERENCES "usuarios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "indicadores_impacto" ADD CONSTRAINT "indicadores_impacto_projeto_id_fkey" FOREIGN KEY ("projeto_id") REFERENCES "projetos"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "memoria_institucional" ADD CONSTRAINT "memoria_institucional_projeto_id_fkey" FOREIGN KEY ("projeto_id") REFERENCES "projetos"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "memoria_institucional" ADD CONSTRAINT "memoria_institucional_registrado_por_fkey" FOREIGN KEY ("registrado_por") REFERENCES "usuarios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "projetos_piloto" ADD CONSTRAINT "projetos_piloto_projeto_id_fkey" FOREIGN KEY ("projeto_id") REFERENCES "projetos"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "projetos_piloto" ADD CONSTRAINT "projetos_piloto_responsavel_id_fkey" FOREIGN KEY ("responsavel_id") REFERENCES "usuarios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- Reproduce the observed RLS-enabled state before the API-only hardening
-- migration removes legacy Data API policies and grants.
ALTER TABLE public.usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.secretarias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.desafios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membros_equipe ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.propostas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projetos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.criterios_avaliacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.avaliacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notas_avaliacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.etapas_projeto ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entregas_projeto ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.indicadores_impacto ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memoria_institucional ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projetos_piloto ENABLE ROW LEVEL SECURITY;

-- Existing Supabase default ACL for tables created by postgres in public.
-- These grants are deliberately removed by the later API-only migration.
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES
TO anon, authenticated, service_role;

-- Existing table ACLs observed on the remote database (PostgreSQL 17).
GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE
  public.usuarios, public.secretarias, public.desafios, public.equipes,
  public.membros_equipe, public.propostas, public.projetos,
  public.criterios_avaliacao, public.avaliacoes, public.notas_avaliacao,
  public.etapas_projeto, public.entregas_projeto, public.indicadores_impacto,
  public.memoria_institucional, public.projetos_piloto
TO anon, service_role;

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE
  public.usuarios, public.secretarias, public.desafios, public.equipes,
  public.membros_equipe, public.propostas, public.projetos,
  public.criterios_avaliacao, public.avaliacoes, public.notas_avaliacao,
  public.etapas_projeto, public.entregas_projeto, public.indicadores_impacto,
  public.memoria_institucional, public.projetos_piloto
TO authenticated;

GRANT SELECT ON TABLE
  public.usuarios, public.secretarias, public.desafios, public.equipes,
  public.membros_equipe, public.propostas, public.projetos,
  public.criterios_avaliacao, public.avaliacoes, public.notas_avaliacao
TO authenticated;

GRANT INSERT ON TABLE
  public.desafios, public.equipes, public.membros_equipe, public.propostas,
  public.projetos, public.criterios_avaliacao, public.avaliacoes,
  public.notas_avaliacao
TO authenticated;

GRANT UPDATE ON TABLE
  public.equipes, public.membros_equipe, public.propostas, public.projetos,
  public.criterios_avaliacao, public.avaliacoes, public.notas_avaliacao
TO authenticated;

-- Preserve all 26 existing policies exactly. The API-only migration drops
-- policies solely on the explicit application-table allow-list.
CREATE POLICY "Usuários autenticados podem criar avaliações"
  ON public.avaliacoes FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = avaliador_id);
CREATE POLICY "Usuários autenticados podem editar avaliações"
  ON public.avaliacoes FOR UPDATE TO authenticated
  USING (auth.uid() = avaliador_id)
  WITH CHECK (auth.uid() = avaliador_id);
CREATE POLICY "Usuários autenticados podem visualizar avaliações"
  ON public.avaliacoes FOR SELECT TO authenticated USING (true);

CREATE POLICY "Usuários autenticados podem criar critérios"
  ON public.criterios_avaliacao FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Usuários autenticados podem editar critérios"
  ON public.criterios_avaliacao FOR UPDATE TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Usuários autenticados podem visualizar critérios"
  ON public.criterios_avaliacao FOR SELECT TO authenticated USING (true);

CREATE POLICY "Usuários autenticados podem criar desafios"
  ON public.desafios FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = criado_por);
CREATE POLICY "Usuários autenticados podem visualizar desafios"
  ON public.desafios FOR SELECT TO authenticated USING (true);

CREATE POLICY "Usuários autenticados podem criar equipes"
  ON public.equipes FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Usuários autenticados podem editar equipes"
  ON public.equipes FOR UPDATE TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Usuários autenticados podem visualizar equipes"
  ON public.equipes FOR SELECT TO authenticated USING (true);

CREATE POLICY "Usuários autenticados podem adicionar membros"
  ON public.membros_equipe FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Usuários autenticados podem editar membros"
  ON public.membros_equipe FOR UPDATE TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Usuários autenticados podem visualizar membros das equipes"
  ON public.membros_equipe FOR SELECT TO authenticated USING (true);

CREATE POLICY "Usuários autenticados podem criar notas"
  ON public.notas_avaliacao FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.avaliacoes a
    WHERE a.id = notas_avaliacao.avaliacao_id
      AND a.avaliador_id = auth.uid()
  ));
CREATE POLICY "Usuários autenticados podem editar notas"
  ON public.notas_avaliacao FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.avaliacoes a
    WHERE a.id = notas_avaliacao.avaliacao_id
      AND a.avaliador_id = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.avaliacoes a
    WHERE a.id = notas_avaliacao.avaliacao_id
      AND a.avaliador_id = auth.uid()
  ));
CREATE POLICY "Usuários autenticados podem visualizar notas"
  ON public.notas_avaliacao FOR SELECT TO authenticated USING (true);

CREATE POLICY "Usuários autenticados podem criar projetos"
  ON public.projetos FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Usuários autenticados podem editar projetos"
  ON public.projetos FOR UPDATE TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Usuários autenticados podem visualizar projetos"
  ON public.projetos FOR SELECT TO authenticated USING (true);

CREATE POLICY "Usuários autenticados podem criar propostas"
  ON public.propostas FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Usuários autenticados podem editar propostas"
  ON public.propostas FOR UPDATE TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Usuários autenticados podem visualizar propostas"
  ON public.propostas FOR SELECT TO authenticated USING (true);

CREATE POLICY "Usuários autenticados podem visualizar secretarias"
  ON public.secretarias FOR SELECT TO authenticated USING (true);

CREATE POLICY "Usuário pode visualizar próprio perfil"
  ON public.usuarios FOR SELECT TO authenticated
  USING (auth.uid() = id);
CREATE POLICY "Usuários ativos podem ser visualizados"
  ON public.usuarios FOR SELECT TO authenticated
  USING (ativo = true AND perfil = ANY (ARRAY['PROFESSOR'::public.perfil_usuario, 'ESTUDANTE'::public.perfil_usuario]));

-- Existing integrity trigger: projects originate from approved proposals and
-- inherit their challenge relation.
CREATE OR REPLACE FUNCTION public.validar_origem_projeto()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  v_status public.status_proposta;
  v_desafio_id uuid;
BEGIN
  IF TG_OP = 'INSERT' AND NEW.proposta_id IS NULL THEN
    RAISE EXCEPTION 'Um novo projeto deve ser criado a partir de uma proposta aprovada.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.proposta_id IS NOT NULL THEN
    SELECT status, desafio_id
      INTO v_status, v_desafio_id
    FROM public.propostas
    WHERE id = NEW.proposta_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'A proposta informada não existe.'
        USING ERRCODE = 'foreign_key_violation';
    END IF;

    IF v_status <> 'APROVADA'::public.status_proposta THEN
      RAISE EXCEPTION 'Somente propostas aprovadas podem originar projetos.'
        USING ERRCODE = 'check_violation';
    END IF;

    NEW.desafio_id := v_desafio_id;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_validar_origem_projeto
BEFORE INSERT OR UPDATE OF proposta_id ON public.projetos
FOR EACH ROW EXECUTE FUNCTION public.validar_origem_projeto();

-- Existing integrity trigger: a proposal already linked to a project remains
-- approved.
CREATE OR REPLACE FUNCTION public.impedir_desaprovacao_de_proposta_vinculada()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.status <> 'APROVADA'::public.status_proposta
     AND EXISTS (SELECT 1 FROM public.projetos p WHERE p.proposta_id = NEW.id) THEN
    RAISE EXCEPTION 'Uma proposta que já originou um projeto não pode deixar de estar aprovada.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_impedir_desaprovacao_proposta
BEFORE UPDATE OF status ON public.propostas
FOR EACH ROW EXECUTE FUNCTION public.impedir_desaprovacao_de_proposta_vinculada();
