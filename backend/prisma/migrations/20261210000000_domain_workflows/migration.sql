ALTER TYPE public.status_desafio ADD VALUE IF NOT EXISTS 'EM_REVISAO' BEFORE 'ABERTO';
ALTER TYPE public.status_desafio ADD VALUE IF NOT EXISTS 'CANCELADO' BEFORE 'ARQUIVADO';

ALTER TABLE public.desafios
ADD COLUMN observacao_revisao TEXT;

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

-- Data is accessed through the Estação Futuro API, using the database owner
-- connection. Direct PostgREST roles receive no table privileges.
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
