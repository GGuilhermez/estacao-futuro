BEGIN;

DO $$
BEGIN
    IF to_regclass('public.propostas_versoes') IS NOT NULL THEN
        RAISE EXCEPTION 'public.propostas_versoes already exists; inspect its definition before applying this repair';
    END IF;
    IF to_regclass('public.propostas') IS NULL OR to_regclass('public.usuarios') IS NULL THEN
        RAISE EXCEPTION 'Required parent tables public.propostas and public.usuarios must exist';
    END IF;
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'propostas'
          AND column_name = 'id' AND udt_name = 'uuid'
    ) OR NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'propostas'
          AND column_name = 'status' AND udt_name = 'status_proposta'
    ) OR NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'usuarios'
          AND column_name = 'id' AND udt_name = 'uuid'
    ) THEN
        RAISE EXCEPTION 'Parent columns do not match the approved proposal-version model';
    END IF;
    IF to_regtype('public.status_proposta') IS NULL THEN
        RAISE EXCEPTION 'Required enum public.status_proposta is missing';
    END IF;
    IF to_regclass('public.propostas_versoes_alterado_por_idx') IS NOT NULL THEN
        RAISE EXCEPTION 'The expected index name already exists; inspect the conflicting object';
    END IF;
END;
$$;

CREATE TABLE public.propostas_versoes (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    proposta_id UUID NOT NULL,
    numero INTEGER NOT NULL,
    titulo VARCHAR(200) NOT NULL,
    problema TEXT NOT NULL,
    solucao TEXT NOT NULL,
    justificativa TEXT NOT NULL,
    objetivos TEXT NOT NULL,
    metodologia TEXT,
    resultados_esperados TEXT,
    status public.status_proposta NOT NULL,
    alterado_por UUID NOT NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT propostas_versoes_pkey PRIMARY KEY (id),
    CONSTRAINT propostas_versoes_proposta_id_fkey
        FOREIGN KEY (proposta_id) REFERENCES public.propostas(id)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT propostas_versoes_alterado_por_fkey
        FOREIGN KEY (alterado_por) REFERENCES public.usuarios(id)
        ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT propostas_versoes_proposta_id_numero_key
        UNIQUE (proposta_id, numero)
);

CREATE INDEX propostas_versoes_alterado_por_idx
    ON public.propostas_versoes(alterado_por);

ALTER TABLE public.propostas_versoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.propostas_versoes FROM PUBLIC;

DO $$
DECLARE
    api_role TEXT;
BEGIN
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
            EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.propostas_versoes FROM %I', api_role);
        END IF;
    END LOOP;
END;
$$;

COMMIT;
