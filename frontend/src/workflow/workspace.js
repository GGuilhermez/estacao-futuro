function normalizar(valor) {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function calcularProgressoProjeto(projeto, etapas = []) {
  const nomeProjeto = normalizar(projeto?.titulo);
  const etapasVinculadas = etapas.filter(
    (etapa) => normalizar(etapa.projeto) === nomeProjeto,
  );
  const concluidas = etapasVinculadas.filter(
    (etapa) => normalizar(etapa.status) === 'concluida',
  ).length;
  const proximasEtapas = etapasVinculadas
    .filter((etapa) => etapa.prazo && normalizar(etapa.status) !== 'concluida')
    .sort((a, b) => a.prazo.localeCompare(b.prazo))
    .slice(0, 3);

  return {
    total: etapasVinculadas.length,
    concluidas,
    pendentes: etapasVinculadas.length - concluidas,
    percentual: etapasVinculadas.length
      ? Math.round((concluidas / etapasVinculadas.length) * 100)
      : null,
    proximasEtapas,
  };
}

export function aguardaPrazo(status) {
  return ![
    'aprovada',
    'reprovada',
    'concluida',
    'concluido',
    'encerrado',
    'cancelado',
    'inativo',
    'entregue',
    'submetida',
    'em avaliacao',
  ].includes(normalizar(status));
}

export { normalizar };
