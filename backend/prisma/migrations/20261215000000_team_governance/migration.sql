BEGIN;

ALTER TABLE public.equipes
  ADD COLUMN desafio_id UUID,
  ADD COLUMN estado VARCHAR(20) NOT NULL DEFAULT 'ATIVA',
  ADD COLUMN criado_por UUID,
  ADD COLUMN atualizado_por UUID;

ALTER TABLE public.equipes
  ADD CONSTRAINT equipes_desafio_id_fkey FOREIGN KEY (desafio_id)
    REFERENCES public.desafios(id) ON DELETE NO ACTION ON UPDATE NO ACTION,
  ADD CONSTRAINT equipes_criado_por_fkey FOREIGN KEY (criado_por)
    REFERENCES public.usuarios(id) ON DELETE NO ACTION ON UPDATE NO ACTION,
  ADD CONSTRAINT equipes_atualizado_por_fkey FOREIGN KEY (atualizado_por)
    REFERENCES public.usuarios(id) ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE INDEX idx_equipes_desafio_id ON public.equipes(desafio_id);
CREATE INDEX idx_equipes_criado_por ON public.equipes(criado_por);

CREATE TABLE public.historico_equipes (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  equipe_id UUID NOT NULL,
  autor_id UUID NOT NULL,
  acao VARCHAR(40) NOT NULL,
  detalhes JSONB NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT historico_equipes_pkey PRIMARY KEY (id),
  CONSTRAINT historico_equipes_equipe_id_fkey FOREIGN KEY (equipe_id)
    REFERENCES public.equipes(id) ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT historico_equipes_autor_id_fkey FOREIGN KEY (autor_id)
    REFERENCES public.usuarios(id) ON DELETE RESTRICT ON UPDATE NO ACTION
);
CREATE INDEX idx_historico_equipes_equipe_created
  ON public.historico_equipes(equipe_id, created_at);

ALTER TABLE public.historico_equipes ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.historico_equipes FROM PUBLIC;
DO $$
DECLARE api_role TEXT;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.historico_equipes FROM %I', api_role);
    END IF;
  END LOOP;
END;
$$;

COMMIT;
