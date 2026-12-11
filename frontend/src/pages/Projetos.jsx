import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { DomainDialog, DomainEmpty, DomainNotice, DomainPage, DomainStatus } from '../components/domain/DomainUi';
import { useDomainApi } from '../components/domain/domain-utils';
import { listarPropostas } from '../services/propostaService';
import { atualizarSituacaoProjeto, criarProjeto, listarProjetos } from '../services/projetoService';

const situacoesProjeto = ['EM_FORMACAO', 'EM_DESENVOLVIMENTO', 'EM_AVALIACAO', 'CONCLUIDO', 'ARQUIVADO'];

function Projetos() {
  const request = useDomainApi();
  const { perfil } = useAuth();
  const podeCriar = ['ADMINISTRADOR', 'GESTOR'].includes(perfil?.perfilCodigo);
  const podeAtualizarSituacao = ['ADMINISTRADOR', 'PROFESSOR'].includes(perfil?.perfilCodigo);
  const [projetos, setProjetos] = useState([]);
  const [propostas, setPropostas] = useState([]);
  const [propostaId, setPropostaId] = useState('');
  const [abrirFormulario, setAbrirFormulario] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [operacao, setOperacao] = useState(false);
  const [atualizacao, setAtualizacao] = useState(0);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [situacoesEditadas, setSituacoesEditadas] = useState({});

  const recarregar = useCallback(() => setAtualizacao((value) => value + 1), []);

  useEffect(() => {
    let ativo = true;
    async function carregar() {
      setCarregando(true);
      setErro('');
      try {
        const data = await request(listarProjetos({ page: 1, pageSize: 100 }));
        if (ativo) setProjetos(data.projetos || []);
      } catch (error) {
        if (ativo) setErro(error.message);
      } finally {
        if (ativo) setCarregando(false);
      }
    }
    void carregar();
    return () => { ativo = false; };
  }, [atualizacao, request]);

  async function iniciarCriacao() {
    setErro('');
    setSucesso('');
    setOperacao(true);
    try {
      const data = await request(listarPropostas({ page: 1, pageSize: 100, status: 'APROVADA' }));
      setPropostas(data.propostas || []);
      setPropostaId('');
      setAbrirFormulario(true);
    } catch (error) {
      setErro(error.message);
    } finally {
      setOperacao(false);
    }
  }

  async function salvar(event) {
    event.preventDefault();
    setErro('');
    setSucesso('');
    setOperacao(true);
    try {
      await request(criarProjeto({ propostaId }));
      setAbrirFormulario(false);
      setSucesso('Projeto criado a partir da proposta aprovada.');
      recarregar();
    } catch (error) {
      setErro(error.message);
    } finally {
      setOperacao(false);
    }
  }

  async function salvarSituacao(event, projetoId) {
    event.preventDefault();
    setErro('');
    setSucesso('');
    setOperacao(true);
    try {
      await request(atualizarSituacaoProjeto(projetoId, situacoesEditadas[projetoId]));
      setSucesso('Situação do projeto atualizada.');
      recarregar();
    } catch (error) {
      setErro(error.message);
    } finally {
      setOperacao(false);
    }
  }

  return (
    <DomainPage
      eyebrow="PORTFÓLIO"
      title="Projetos"
      description="Acompanhe projetos criados a partir de propostas aprovadas."
      actions={podeCriar && <button className="domain-button" disabled={operacao} onClick={() => void iniciarCriacao()} type="button">Novo projeto</button>}
    >
      <DomainNotice>{erro}</DomainNotice>
      <DomainNotice kind="success">{sucesso}</DomainNotice>
      {carregando ? <p role="status">Carregando projetos...</p> : projetos.length ? (
        <div className="domain-results">
          {projetos.map((projeto) => (
            <article className="domain-card" key={projeto.id}>
              <header className="domain-card-header">
                <div><h3>{projeto.titulo}</h3><p>{projeto.desafio?.titulo || 'Desafio relacionado'}</p></div>
                <DomainStatus value={projeto.status} />
              </header>
              <p>{projeto.descricao}</p>
              <div className="domain-card-meta">
                {projeto.proposta && <span>Proposta: {projeto.proposta.titulo || projeto.proposta.id}</span>}
                {projeto.proposta?.equipe?.nome && <span>Equipe: {projeto.proposta.equipe.nome}</span>}
                {projeto.orientador?.nome && <span>Orientador: {projeto.orientador.nome}</span>}
              </div>
              {podeAtualizarSituacao && (
                <form className="domain-inline-form" onSubmit={(event) => void salvarSituacao(event, projeto.id)}>
                  <label>Situação
                    <select onChange={(event) => setSituacoesEditadas((current) => ({ ...current, [projeto.id]: event.target.value }))} value={situacoesEditadas[projeto.id] || projeto.status}>
                      {situacoesProjeto.map((situacao) => <option key={situacao} value={situacao}>{situacao.replaceAll('_', ' ')}</option>)}
                    </select>
                  </label>
                  <button disabled={operacao || (situacoesEditadas[projeto.id] || projeto.status) === projeto.status} type="submit">{operacao ? 'Salvando...' : 'Atualizar situação'}</button>
                </form>
              )}
            </article>
          ))}
        </div>
      ) : <DomainEmpty>Ainda não há projetos disponíveis no seu escopo.</DomainEmpty>}

      {abrirFormulario && (
        <DomainDialog onClose={() => setAbrirFormulario(false)} title="Criar projeto">
          <form className="domain-form" onSubmit={(event) => void salvar(event)}>
            <label>
              Proposta aprovada *
              <select onChange={(event) => setPropostaId(event.target.value)} required value={propostaId}>
                <option value="">Selecione uma proposta</option>
                {propostas.map((proposta) => <option key={proposta.id} value={proposta.id}>{proposta.titulo}</option>)}
              </select>
            </label>
            {!propostas.length && <DomainNotice kind="info">Não há propostas aprovadas disponíveis no seu escopo.</DomainNotice>}
            <div className="domain-actions">
              <button className="secondary" onClick={() => setAbrirFormulario(false)} type="button">Cancelar</button>
              <button disabled={operacao || !propostas.length} type="submit">{operacao ? 'Salvando...' : 'Criar projeto'}</button>
            </div>
          </form>
        </DomainDialog>
      )}
    </DomainPage>
  );
}

export default Projetos;
