-- Read-only preflight for the legacy evaluation schema. Run after
-- avaliacao_designacoes and before evaluation_review_cycles.

WITH avaliacao_counts AS (
  SELECT proposta_id, COUNT(*)::INTEGER AS avaliacoes
  FROM public.avaliacoes
  GROUP BY proposta_id
), designacao_counts AS (
  SELECT proposta_id, COUNT(*)::INTEGER AS designacoes
  FROM public.designacoes_avaliacao
  GROUP BY proposta_id
)
SELECT
  p.id AS proposta_id,
  p.status AS status_proposta,
  COALESCE(a.avaliacoes, 0) AS quantidade_avaliacoes,
  COALESCE(d.designacoes, 0) AS quantidade_designacoes
FROM public.propostas AS p
LEFT JOIN avaliacao_counts AS a ON a.proposta_id = p.id
LEFT JOIN designacao_counts AS d ON d.proposta_id = p.id
WHERE COALESCE(a.avaliacoes, 0) > 1 OR COALESCE(d.designacoes, 0) > 1
ORDER BY p.id;

-- These assessments are retained but cannot be linked to a designation by
-- proposal, evaluator, and chronological order. Review them before operation.
SELECT
  a.id AS avaliacao_id,
  a.proposta_id,
  a.avaliador_id,
  a.data_avaliacao,
  d.id AS possivel_designacao_id,
  d.created_at AS data_designacao
FROM public.avaliacoes AS a
LEFT JOIN public.designacoes_avaliacao AS d
  ON d.proposta_id = a.proposta_id
 AND d.avaliador_id = a.avaliador_id
 AND d.created_at <= a.data_avaliacao
WHERE d.id IS NULL
ORDER BY a.proposta_id, a.data_avaliacao;

-- These designations have no corresponding submitted assessment. Only a
-- single such assignment on an EM_AVALIACAO proposal can be safely activated.
SELECT
  d.id AS designacao_id,
  d.proposta_id,
  d.avaliador_id,
  d.created_at,
  p.status AS status_proposta,
  COUNT(*) OVER (PARTITION BY d.proposta_id) AS designacoes_na_proposta
FROM public.designacoes_avaliacao AS d
JOIN public.propostas AS p ON p.id = d.proposta_id
WHERE NOT EXISTS (
  SELECT 1 FROM public.avaliacoes AS a
  WHERE a.proposta_id = d.proposta_id AND a.avaliador_id = d.avaliador_id
)
ORDER BY d.proposta_id, d.created_at;
