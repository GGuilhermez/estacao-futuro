-- Preserve existing records, then attach an explicit cycle/revision and
-- administrative review lifecycle to the existing evaluation tables.
-- Legacy schemas did not record cycle identifiers. Refuse to guess when a
-- proposal has multiple historical assignments or evaluations.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.avaliacoes GROUP BY proposta_id HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Ambiguous legacy data: a proposal has multiple evaluations; reconcile cycles before applying evaluation_review_cycles.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.designacoes_avaliacao GROUP BY proposta_id HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Ambiguous legacy data: a proposal has multiple designations; reconcile cycles before applying evaluation_review_cycles.';
  END IF;
END;
$$;

ALTER TABLE public.designacoes_avaliacao
  ADD COLUMN ciclo INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN ativa BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN justificativa_substituicao TEXT;

ALTER TABLE public.avaliacoes
  ADD COLUMN designacao_id UUID,
  ADD COLUMN ciclo INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN revisao INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN status_revisao VARCHAR(20) NOT NULL DEFAULT 'PENDENTE',
  ADD COLUMN revisada_por UUID,
  ADD COLUMN data_revisao TIMESTAMPTZ(6),
  ADD COLUMN justificativa_devolucao TEXT;

-- Cycle 1 is safe only because the guard above guarantees at most one row of
-- each kind per proposal. Link only if assignment predates the submission.
UPDATE public.designacoes_avaliacao AS d
SET ciclo = a.ciclo
FROM public.avaliacoes AS a
WHERE a.proposta_id = d.proposta_id
  AND a.avaliador_id = d.avaliador_id
  AND d.created_at <= a.data_avaliacao;

UPDATE public.avaliacoes AS a
SET designacao_id = d.id
FROM public.designacoes_avaliacao AS d
WHERE a.proposta_id = d.proposta_id
  AND a.avaliador_id = d.avaliador_id
  AND d.created_at <= a.data_avaliacao;

-- Re-enable only an unambiguous assignment with no submitted evaluation.
UPDATE public.designacoes_avaliacao AS d
SET ativa = TRUE
FROM public.propostas AS p
WHERE p.id = d.proposta_id
  AND p.status = 'EM_AVALIACAO'::public.status_proposta
  AND (SELECT COUNT(*) FROM public.designacoes_avaliacao d2 WHERE d2.proposta_id = d.proposta_id) = 1
  AND NOT EXISTS (SELECT 1 FROM public.avaliacoes a WHERE a.proposta_id = d.proposta_id);

ALTER TABLE public.avaliacoes
  ADD CONSTRAINT avaliacoes_designacao_id_fkey
    FOREIGN KEY (designacao_id) REFERENCES public.designacoes_avaliacao(id)
    ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD CONSTRAINT avaliacoes_revisada_por_fkey
    FOREIGN KEY (revisada_por) REFERENCES public.usuarios(id)
    ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD CONSTRAINT avaliacoes_status_revisao_check
    CHECK (status_revisao IN ('PENDENTE', 'DEVOLVIDA', 'PUBLICADA')),
  ADD CONSTRAINT avaliacoes_ciclo_check CHECK (ciclo > 0),
  ADD CONSTRAINT avaliacoes_revisao_check CHECK (revisao > 0);

ALTER TABLE public.designacoes_avaliacao
  ADD CONSTRAINT designacoes_avaliacao_ciclo_check CHECK (ciclo > 0);

ALTER TABLE public.avaliacoes
  DROP CONSTRAINT IF EXISTS avaliacoes_proposta_id_avaliador_id_key;
DROP INDEX IF EXISTS public.avaliacoes_proposta_id_avaliador_id_key;
ALTER TABLE public.designacoes_avaliacao
  DROP CONSTRAINT designacoes_avaliacao_proposta_id_avaliador_id_key;

CREATE UNIQUE INDEX avaliacoes_proposta_ciclo_revisao_key
  ON public.avaliacoes(proposta_id, ciclo, revisao);
CREATE UNIQUE INDEX avaliacoes_designacao_revisao_key
  ON public.avaliacoes(designacao_id, revisao);
CREATE INDEX idx_avaliacoes_status_revisao
  ON public.avaliacoes(status_revisao);
CREATE UNIQUE INDEX designacoes_avaliacao_proposta_ciclo_avaliador_key
  ON public.designacoes_avaliacao(proposta_id, ciclo, avaliador_id);
CREATE UNIQUE INDEX designacoes_avaliacao_um_ativa_por_ciclo_key
  ON public.designacoes_avaliacao(proposta_id, ciclo) WHERE ativa;
