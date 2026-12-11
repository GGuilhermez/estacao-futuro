CREATE TABLE public.designacoes_avaliacao (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    proposta_id UUID NOT NULL,
    avaliador_id UUID NOT NULL,
    designado_por UUID NOT NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT designacoes_avaliacao_pkey PRIMARY KEY (id),
    CONSTRAINT designacoes_avaliacao_proposta_id_avaliador_id_key UNIQUE (proposta_id, avaliador_id),
    CONSTRAINT designacoes_avaliacao_proposta_id_fkey
        FOREIGN KEY (proposta_id) REFERENCES public.propostas(id)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT designacoes_avaliacao_avaliador_id_fkey
        FOREIGN KEY (avaliador_id) REFERENCES public.usuarios(id)
        ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT designacoes_avaliacao_designado_por_fkey
        FOREIGN KEY (designado_por) REFERENCES public.usuarios(id)
        ON DELETE RESTRICT ON UPDATE NO ACTION
);

CREATE INDEX designacoes_avaliacao_avaliador_id_idx
ON public.designacoes_avaliacao(avaliador_id);

CREATE INDEX designacoes_avaliacao_designado_por_idx
ON public.designacoes_avaliacao(designado_por);

ALTER TABLE public.designacoes_avaliacao ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.designacoes_avaliacao FROM PUBLIC;
DO $$
DECLARE
    api_role TEXT;
BEGIN
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
            EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.designacoes_avaliacao FROM %I', api_role);
        END IF;
    END LOOP;
END;
$$;
