ALTER TYPE public.status_desafio ADD VALUE IF NOT EXISTS 'EM_REVISAO';
ALTER TYPE public.status_desafio ADD VALUE IF NOT EXISTS 'CANCELADO';

ALTER TABLE public.desafios
ADD COLUMN observacao_revisao TEXT;

CREATE TABLE public.secretaria_gestores (
    secretaria_id UUID NOT NULL,
    gestor_id UUID NOT NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT secretaria_gestores_pkey PRIMARY KEY (secretaria_id, gestor_id),
    CONSTRAINT secretaria_gestores_secretaria_id_fkey
        FOREIGN KEY (secretaria_id) REFERENCES public.secretarias(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT secretaria_gestores_gestor_id_fkey
        FOREIGN KEY (gestor_id) REFERENCES public.usuarios(id)
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX secretaria_gestores_gestor_id_idx
ON public.secretaria_gestores(gestor_id);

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
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT propostas_versoes_alterado_por_fkey
        FOREIGN KEY (alterado_por) REFERENCES public.usuarios(id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT propostas_versoes_proposta_id_numero_key
        UNIQUE (proposta_id, numero)
);

CREATE INDEX propostas_versoes_alterado_por_idx
ON public.propostas_versoes(alterado_por);
