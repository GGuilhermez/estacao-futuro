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

function Propostas() {
  const { perfil } = useAuth();
  const request = useDomainApi();
  const estudante = perfil?.perfilCodigo === 'ESTUDANTE';
  const [propostas, setPropostas] = useState([]);
  const [desafios, setDesafios] = useState([]);
  const [equipes, setEquipes] = useState([]);
  const [pagina, setPagina] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(0);
  const [busca, setBusca] = useState('');
  const [status, setStatus] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [atualizacao, setAtualizacao] = useState(0);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [formulario, setFormulario] = useState(null);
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
          search: busca,
          status,
        }));
        if (!active) return;
        setPropostas(data.propostas || []);
        setTotalPaginas(data.pagination?.totalPages || 0);
      } catch (error) {
        if (active) setErro(error.message);
      } finally {
        if (active) setCarregando(false);
      }
    }
    void carregar();
    return () => { active = false; };
  }, [atualizacao, busca, pagina, request, status]);

  async function abrirNovaProposta() {
    setErro('');
    setSucesso('');
    setOperacao('opcoes');
    try {
      const [challengeData, teamData] = await Promise.all([
        request(listarDesafios({ page: 1, pageSize: 100, status: 'ABERTO' })),
        request(listarEquipes({ page: 1, pageSize: 100 })),
      ]);
      setDesafios(challengeData.desafios || []);
      setEquipes(teamData.equipes || []);
      setFormulario({
        id: null,
        desafioId: '',
        equipeId: '',
        valores: { ...valoresVazios },
      });
    } catch (error) {
      setErro(error.message);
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
    setErro('');
  }

  function alterarCampo(campo, valor) {
    setFormulario((atual) => ({ ...atual, [campo]: valor }));
  }

  async function salvar(event) {
    event.preventDefault();
    setOperacao('salvar');
    setErro('');
    setSucesso('');
    const texto = Object.fromEntries(
      campos.map(([campo]) => [campo, formulario.valores[campo] || '']),
    );
    try {
      if (formulario.id) await request(atualizarProposta(formulario.id, texto));
      else await request(criarProposta({
        ...texto,
        desafioId: formulario.desafioId,
        equipeId: formulario.equipeId,
      }));
      setFormulario(null);
      setSucesso(formulario.id ? 'Rascunho atualizado e versionado.' : 'Proposta salva como rascunho.');
      recarregar();
    } catch (error) {
      setErro(error.message);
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
      setSucesso('Proposta enviada. O conteúdo e o novo status foram registrados no histórico.');
      recarregar();
    } catch (error) {
      setErro(error.message);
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
      setErro(error.message);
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
          <input aria-label="Buscar propostas" onChange={(event) => { setBusca(event.target.value); setPagina(1); }} placeholder="Buscar por título ou problema" type="search" value={busca} />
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
                const podeEditar = estudante &&
                  proposta.criadoPor === perfil.usuarioId &&
                  proposta.status === 'RASCUNHO';
                return (
                  <article className="domain-card" key={proposta.id}>
                    <div className="domain-card-header">
                      <div>
                        <h3>{proposta.titulo}</h3>
                        <p>{proposta.problema}</p>
                      </div>
                      <DomainStatus value={proposta.status} />
                    </div>
                    <div className="domain-card-meta">
                      <span>Desafio: {proposta.desafio?.titulo || 'Não informado'}</span>
                      <span>Secretaria: {proposta.desafio?.secretaria?.nome || 'Não informada'}</span>
                      <span>Equipe: {proposta.equipe?.nome || 'Não informada'}</span>
                      <span>Versão atual: {proposta.versao}</span>
                      <span>Atualizada: {formatDomainDate(proposta.updatedAt)}</span>
                    </div>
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
        <DomainDialog onClose={() => setFormulario(null)} title={formulario.id ? 'Editar proposta' : 'Nova proposta'}>
          <form className="domain-form" onSubmit={(event) => void salvar(event)}>
            {!formulario.id && (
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
            <DomainNotice>{erro}</DomainNotice>
            <div className="domain-actions">
              <button className="secondary" onClick={() => setFormulario(null)} type="button">Cancelar</button>
              <button disabled={operacao === 'salvar'} type="submit">{operacao === 'salvar' ? 'Salvando...' : 'Salvar rascunho'}</button>
            </div>
          </form>
        </DomainDialog>
      )}
    </DomainPage>
  );
}

export default Propostas;
