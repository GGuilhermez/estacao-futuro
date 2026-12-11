import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { DomainDialog, DomainEmpty, DomainNotice, DomainPage, DomainPagination, DomainStatus } from '../components/domain/DomainUi';
import { formatDomainDate, useDomainApi } from '../components/domain/domain-utils';
import { listarDesafios } from '../services/desafioService';
import { listarEquipes } from '../services/equipeService';
import {
  atualizarProposta,
  criarProposta,
  enviarProposta,
  listarPropostas,
  listarVersoesProposta,
} from '../services/propostaService';

const TAMANHO_PAGINA = 20;
const campos = [
  ['titulo', 'Título', true],
  ['problema', 'Problema que a proposta busca resolver', true],
  ['solucao', 'Solução proposta', true],
  ['justificativa', 'Justificativa', true],
  ['objetivos', 'Objetivos', true],
  ['metodologia', 'Metodologia', false],
  ['resultadosEsperados', 'Resultados esperados', false],
];
const valoresVazios = Object.fromEntries(campos.map(([campo]) => [campo, '']));

function formatarErroApi(error) {
  if (!error?.status) return error?.message || 'Não foi possível concluir a operação.';
  const codigo = error.code ? ` · ${error.code}` : '';
  return `${error.message} (HTTP ${error.status}${codigo})`;
}

function Propostas() {
  const { perfil } = useAuth();
  const request = useDomainApi();
  const estudante = perfil?.perfilCodigo === 'ESTUDANTE';
  const [propostas, setPropostas] = useState([]);
  const [desafios, setDesafios] = useState([]);
  const [equipes, setEquipes] = useState([]);
  const [equipesSemOrientador, setEquipesSemOrientador] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(0);
  const [busca, setBusca] = useState('');
  const [status, setStatus] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [atualizacao, setAtualizacao] = useState(0);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [formulario, setFormulario] = useState(null);
  const [erroFormulario, setErroFormulario] = useState('');
  const [historicos, setHistoricos] = useState({});
  const [carregandoHistorico, setCarregandoHistorico] = useState('');
  const [operacao, setOperacao] = useState('');

  const recarregar = useCallback(() => setAtualizacao((valor) => valor + 1), []);

  useEffect(() => {
    let active = true;
    async function carregar() {
      setCarregando(true);
      setErro('');
      try {
        const data = await request(listarPropostas({
          page: pagina,
          pageSize: TAMANHO_PAGINA,
          search: busca.trim(),
          status,
        }));
        if (!active) return;
        const total = data.pagination?.totalPages || 0;
        const ultimaPagina = Math.max(1, total);
        if (pagina > ultimaPagina) {
          setPagina(ultimaPagina);
          return;
        }
        setPropostas(data.propostas || []);
        setTotalPaginas(total);
      } catch (error) {
        if (active) setErro(formatarErroApi(error));
      } finally {
        if (active) setCarregando(false);
      }
    }
    void carregar();
    return () => { active = false; };
  }, [atualizacao, busca, pagina, request, status]);

  async function abrirNovaProposta() {
    setErro('');
    setErroFormulario('');
    setSucesso('');
    setOperacao('opcoes');
    try {
      const [challengeData, teamData] = await Promise.all([
        request(listarDesafios({ page: 1, pageSize: 100, status: 'ABERTO' })),
        request(listarEquipes({ page: 1, pageSize: 100 })),
      ]);
      setDesafios(challengeData.desafios || []);
      const equipesDisponiveis = teamData.equipes || [];
      setEquipes(equipesDisponiveis.filter((equipe) => equipe.orientadorId));
      setEquipesSemOrientador(equipesDisponiveis.some((equipe) => !equipe.orientadorId));
      setFormulario({
        id: null,
        desafioId: '',
        equipeId: '',
        valores: { ...valoresVazios },
      });
    } catch (error) {
      setErro(formatarErroApi(error));
    } finally {
      setOperacao('');
    }
  }

  function abrirEdicao(proposta) {
    setFormulario({
      id: proposta.id,
      desafioId: proposta.desafioId,
      equipeId: proposta.equipeId,
      valores: Object.fromEntries(campos.map(([campo]) => [campo, proposta[campo] || ''])),
    });
    setErroFormulario('');
  }

  function fecharFormulario() {
    setFormulario(null);
    setErroFormulario('');
  }

  function alterarCampo(campo, valor) {
    setFormulario((atual) => ({
      ...atual,
      valores: { ...atual.valores, [campo]: valor },
    }));
  }

  async function salvar(event) {
    event.preventDefault();
    if (!formulario) return;

    if (!formulario.id && (!formulario.desafioId || !formulario.equipeId)) {
      setErroFormulario('Selecione um desafio aberto e uma equipe.');
      return;
    }

    const texto = Object.fromEntries(
      campos.map(([campo]) => [campo, String(formulario.valores[campo] || '').trim()]),
    );
    const campoObrigatorioFaltante = campos.find(
      ([campo, , obrigatorio]) => obrigatorio && !texto[campo],
    );
    if (campoObrigatorioFaltante) {
      setErroFormulario(`Informe ${campoObrigatorioFaltante[1].toLowerCase()}.`);
      return;
    }

    setOperacao('salvar');
    setErro('');
    setErroFormulario('');
    setSucesso('');
    try {
      const propostaId = formulario.id;
      if (propostaId) {
        await request(atualizarProposta(propostaId, texto));
        setHistoricos((atual) => {
          if (!atual[propostaId]) return atual;
          const proximo = { ...atual };
          delete proximo[propostaId];
          return proximo;
        });
      } else {
        await request(criarProposta({
          ...texto,
          desafioId: formulario.desafioId,
          equipeId: formulario.equipeId,
        }));
      }
      setFormulario(null);
      setSucesso(propostaId ? 'Rascunho atualizado e versionado.' : 'Proposta salva como rascunho.');
      recarregar();
    } catch (error) {
      setErroFormulario(formatarErroApi(error));
    } finally {
      setOperacao('');
    }
  }

  async function enviar(proposta) {
    setOperacao(proposta.id);
    setErro('');
    setSucesso('');
    try {
      await request(enviarProposta(proposta.id));
      setHistoricos((atual) => {
        if (!atual[proposta.id]) return atual;
        const proximo = { ...atual };
        delete proximo[proposta.id];
        return proximo;
      });
      setSucesso('Proposta enviada. O conteúdo e o novo status foram registrados no histórico.');
      recarregar();
    } catch (error) {
      setErro(formatarErroApi(error));
    } finally {
      setOperacao('');
    }
  }

  async function alternarHistorico(proposta) {
    if (historicos[proposta.id]) {
      setHistoricos((atual) => {
        const proximo = { ...atual };
        delete proximo[proposta.id];
        return proximo;
      });
      return;
    }
    setCarregandoHistorico(proposta.id);
    setErro('');
    try {
      const data = await request(listarVersoesProposta(proposta.id));
      setHistoricos((atual) => ({ ...atual, [proposta.id]: data.versoes || [] }));
    } catch (error) {
      setErro(formatarErroApi(error));
    } finally {
      setCarregandoHistorico('');
    }
  }

  return (
    <DomainPage
      actions={estudante && <button className="domain-button" disabled={operacao === 'opcoes'} onClick={() => void abrirNovaProposta()} type="button">+ Nova proposta</button>}
      description="Propostas persistidas, vinculadas a um desafio aberto e a uma equipe da qual o autor participa."
      eyebrow="PRODUÇÃO ACADÊMICA"
      title="Propostas acadêmicas"
    >
      <DomainNotice>{erro}</DomainNotice>
      <DomainNotice kind="success">{sucesso}</DomainNotice>
      <section className="domain-panel">
        <div className="domain-filters">
          <input aria-label="Buscar propostas" maxLength={150} onChange={(event) => { setBusca(event.target.value); setPagina(1); }} placeholder="Buscar por título ou problema" type="search" value={busca} />
          <select aria-label="Filtrar por situação" onChange={(event) => { setStatus(event.target.value); setPagina(1); }} value={status}>
            <option value="">Todas as situações</option>
            <option value="RASCUNHO">Rascunho</option>
            <option value="ENVIADA">Enviada</option>
            <option value="EM_AVALIACAO">Em avaliação</option>
            <option value="APROVADA">Aprovada</option>
            <option value="REPROVADA">Reprovada</option>
          </select>
        </div>
        {carregando ? <p className="domain-loading" role="status">Carregando propostas...</p> : (
          propostas.length ? (
            <div className="domain-results">
              {propostas.map((proposta) => {
                const avaliacaoMaisRecente = proposta.avaliacoes?.[0];
                const ajustesPendentes = proposta.status === 'RASCUNHO' &&
                  avaliacaoMaisRecente?.statusRevisao === 'PUBLICADA' &&
                  avaliacaoMaisRecente?.resultado === 'NECESSITA_AJUSTES';
                const podeEditar = estudante && proposta.status === 'RASCUNHO';
                return (
                  <article className="domain-card" key={proposta.id}>
                    <div className="domain-card-header">
                      <div>
                        <h3>{proposta.titulo}</h3>
                        <p>{proposta.problema}</p>
                      </div>
                      <DomainStatus value={ajustesPendentes ? 'NECESSITA_AJUSTES' : proposta.status} />
                    </div>
                    <div className="domain-card-meta">
                      <span>Desafio: {proposta.desafio?.titulo || 'Não informado'}</span>
                      <span>Secretaria: {proposta.desafio?.secretaria?.nome || 'Não informada'}</span>
                      <span>Equipe: {proposta.equipe?.nome || 'Não informada'}</span>
                      <span>Versão atual: {proposta.versao}</span>
                      <span>Atualizada: {formatDomainDate(proposta.updatedAt)}</span>
                    </div>
                    {ajustesPendentes && <p><strong>Ajustes solicitados:</strong> {avaliacaoMaisRecente.justificativaAjustes || 'Consulte a avaliação publicada antes de reenviar.'}{avaliacaoMaisRecente.prazoAjustes && ` Prazo: ${formatDomainDate(avaliacaoMaisRecente.prazoAjustes)}.`}</p>}
                    <div className="domain-actions">
                      {podeEditar && <button className="secondary" onClick={() => abrirEdicao(proposta)} type="button">Editar rascunho</button>}
                      {podeEditar && <button disabled={Boolean(operacao)} onClick={() => void enviar(proposta)} type="button">Enviar proposta</button>}
                      <button
                        className="secondary"
                        disabled={carregandoHistorico === proposta.id}
                        onClick={() => void alternarHistorico(proposta)}
                        type="button"
                      >
                        {carregandoHistorico === proposta.id
                          ? 'Carregando histórico...'
                          : historicos[proposta.id] ? 'Ocultar histórico' : 'Ver histórico de versões'}
                      </button>
                    </div>
                    {historicos[proposta.id] && (
                      <div className="domain-inline-list" aria-label="Histórico de versões">
                        {historicos[proposta.id].map((versao) => (
                          <article className="domain-version" key={versao.id}>
                            <h4>Versão {versao.numero} · {versao.status}</h4>
                            <small>{formatDomainDate(versao.createdAt)} · {versao.autor?.nome || 'Autor não informado'}</small>
                            <p><strong>{versao.titulo}</strong></p>
                            <p><strong>Problema:</strong> {versao.problema}</p>
                            <p><strong>Solução:</strong> {versao.solucao}</p>
                            <p><strong>Justificativa:</strong> {versao.justificativa}</p>
                            <p><strong>Objetivos:</strong> {versao.objetivos}</p>
                            {versao.metodologia && <p><strong>Metodologia:</strong> {versao.metodologia}</p>}
                            {versao.resultadosEsperados && <p><strong>Resultados esperados:</strong> {versao.resultadosEsperados}</p>}
                          </article>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : <DomainEmpty>{estudante ? 'Crie um rascunho enquanto houver desafios abertos e uma equipe vinculada.' : 'Não há propostas disponíveis para este perfil e escopo.'}</DomainEmpty>
        )}
        <DomainPagination page={pagina} totalPages={totalPaginas} onChange={setPagina} />
      </section>

      {formulario && (
        <DomainDialog onClose={fecharFormulario} title={formulario.id ? 'Editar proposta' : 'Nova proposta'}>
          <form className="domain-form" onSubmit={(event) => void salvar(event)}>
            {!formulario.id && (
              <>
                {(!desafios.length || !equipes.length) && (
  <DomainNotice>
    {!desafios.length && !equipes.length
      ? equipesSemOrientador
        ? 'É necessário haver desafios abertos e uma equipe ativa com Professor orientador para cadastrar uma proposta.'
        : 'É necessário haver desafios abertos e uma equipe vinculada para cadastrar uma proposta.'
      : !desafios.length
        ? 'Não há desafios abertos disponíveis para receber propostas.'
        : equipesSemOrientador
          ? 'Sua equipe precisa ter um Professor orientador vinculado antes de receber propostas.'
          : 'Você precisa integrar uma equipe ativa com Professor orientador antes de criar uma proposta.'}
  </DomainNotice>
)}
                <div className="domain-form-grid">
                  <label>
                    Desafio aberto *
                    <select onChange={(event) => setFormulario((atual) => ({ ...atual, desafioId: event.target.value }))} required value={formulario.desafioId}>
                      <option value="">Selecione</option>
                      {desafios.map((desafio) => <option key={desafio.id} value={desafio.id}>{desafio.titulo}</option>)}
                    </select>
                  </label>
                  <label>
                    Minha equipe *
                    <select onChange={(event) => setFormulario((atual) => ({ ...atual, equipeId: event.target.value }))} required value={formulario.equipeId}>
                      <option value="">Selecione</option>
                      {equipes.map((equipe) => <option key={equipe.id} value={equipe.id}>{equipe.nome}</option>)}
                    </select>
                  </label>
                </div>
              </>
            )}
            {campos.map(([campo, rotulo, obrigatorio]) => (
              <label key={campo}>
                {rotulo}{obrigatorio ? ' *' : ''}
                {campo === 'titulo' ? (
                  <input maxLength="200" onChange={(event) => alterarCampo(campo, event.target.value)} required={obrigatorio} value={formulario.valores[campo]} />
                ) : (
                  <textarea maxLength="10000" onChange={(event) => alterarCampo(campo, event.target.value)} required={obrigatorio} rows="3" value={formulario.valores[campo]} />
                )}
              </label>
            ))}
            <DomainNotice>{erroFormulario}</DomainNotice>
            <div className="domain-actions">
              <button className="secondary" onClick={fecharFormulario} type="button">Cancelar</button>
              <button disabled={operacao === 'salvar' || (!formulario.id && (!desafios.length || !equipes.length))} type="submit">{operacao === 'salvar' ? 'Salvando...' : 'Salvar rascunho'}</button>
            </div>
          </form>
        </DomainDialog>
      )}
    </DomainPage>
  );
}

export default Propostas;
