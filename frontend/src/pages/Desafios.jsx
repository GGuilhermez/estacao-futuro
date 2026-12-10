import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { DomainDialog, DomainEmpty, DomainNotice, DomainPage, DomainPagination, DomainStatus } from '../components/domain/DomainUi';
import { formatDomainDate, useDomainApi } from '../components/domain/domain-utils';
import {
  atualizarDesafio,
  cancelarDesafio,
  criarDesafio,
  devolverDesafioParaAjustes,
  encerrarDesafio,
  listarDesafios,
  publicarDesafio,
  submeterDesafioParaRevisao,
} from '../services/desafioService';
import { listarSecretarias } from '../services/secretariaService';

const TAMANHO_PAGINA = 20;
const STATUS_DESAFIO = [
  ['RASCUNHO', 'Rascunho'],
  ['EM_REVISAO', 'Em revisão'],
  ['ABERTO', 'Aberto para propostas'],
  ['ENCERRADO', 'Encerrado'],
  ['CANCELADO', 'Cancelado'],
  ['ARQUIVADO', 'Arquivado'],
];

const valoresIniciais = {
  titulo: '',
  descricao: '',
  problema: '',
  objetivo: '',
  secretariaId: '',
  dataAbertura: '',
  dataEncerramento: '',
};

function Desafios() {
  const { perfil } = useAuth();
  const request = useDomainApi();
  const administrador = perfil?.perfilCodigo === 'ADMINISTRADOR';
  const gestor = perfil?.perfilCodigo === 'GESTOR';
  const podeGerenciar = administrador || gestor;
  const [desafios, setDesafios] = useState([]);
  const [secretarias, setSecretarias] = useState([]);
  const [pagina, setPagina] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(0);
  const [busca, setBusca] = useState('');
  const [status, setStatus] = useState('');
  const [secretariaId, setSecretariaId] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [atualizacao, setAtualizacao] = useState(0);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [formulario, setFormulario] = useState(null);
  const [revisao, setRevisao] = useState(null);
  const [operacao, setOperacao] = useState('');

  const recarregar = useCallback(() => setAtualizacao((valor) => valor + 1), []);

  useEffect(() => {
    let active = true;
    async function carregar() {
      setCarregando(true);
      setErro('');
      try {
        const data = await request(listarDesafios({
          page: pagina,
          pageSize: TAMANHO_PAGINA,
          search: busca,
          status,
          secretariaId,
        }));
        if (!active) return;
        setDesafios(data.desafios || []);
        setTotalPaginas(data.pagination?.totalPages || 0);
      } catch (error) {
        if (active) setErro(error.message);
      } finally {
        if (active) setCarregando(false);
      }
    }
    void carregar();
    return () => { active = false; };
  }, [atualizacao, busca, pagina, request, secretariaId, status]);

  useEffect(() => {
    let active = true;
    async function carregarSecretarias() {
      try {
        const data = await request(listarSecretarias({
          page: 1,
          pageSize: 100,
          ativo: 'true',
        }));
        if (active) setSecretarias(data.secretarias || []);
      } catch (error) {
        if (active) setErro(error.message);
      }
    }
    void carregarSecretarias();
    return () => { active = false; };
  }, [atualizacao, request]);

  function abrirFormulario(desafio = null) {
    setErro('');
    setFormulario({
      id: desafio?.id || null,
      valores: {
        ...valoresIniciais,
        ...(desafio || {}),
        secretariaId: desafio?.secretariaId || '',
        dataAbertura: desafio?.dataAbertura?.slice(0, 10) || '',
        dataEncerramento: desafio?.dataEncerramento?.slice(0, 10) || '',
      },
    });
  }

  function alterarCampo(campo, valor) {
    setFormulario((atual) => ({ ...atual, valores: { ...atual.valores, [campo]: valor } }));
  }

  async function salvar(event) {
    event.preventDefault();
    setOperacao('salvar');
    setErro('');
    setSucesso('');
    const payload = {
      ...formulario.valores,
      dataAbertura: formulario.valores.dataAbertura || null,
      dataEncerramento: formulario.valores.dataEncerramento || null,
    };
    try {
      if (formulario.id) await request(atualizarDesafio(formulario.id, payload));
      else await request(criarDesafio(payload));
      setFormulario(null);
      setSucesso(formulario.id ? 'Desafio atualizado.' : 'Desafio cadastrado como rascunho.');
      recarregar();
    } catch (error) {
      setErro(error.message);
    } finally {
      setOperacao('');
    }
  }

  async function executarAcao(id, nome, requisicao, mensagem) {
    setOperacao(`${nome}:${id}`);
    setErro('');
    setSucesso('');
    try {
      await request(requisicao);
      setSucesso(mensagem);
      setRevisao(null);
      recarregar();
    } catch (error) {
      setErro(error.message);
    } finally {
      setOperacao('');
    }
  }

  async function devolverParaAjustes(event) {
    event.preventDefault();
    await executarAcao(
      revisao.id,
      'devolver',
      devolverDesafioParaAjustes(revisao.id, revisao.observacao),
      'Desafio devolvido para ajustes.',
    );
  }

  return (
    <DomainPage
      actions={podeGerenciar && <button className="domain-button" onClick={() => abrirFormulario()} type="button">+ Novo desafio</button>}
      description="Demandas públicas vinculadas a secretarias, com revisão e publicação antes do recebimento de propostas."
      eyebrow="GESTÃO DE DEMANDAS"
      title="Desafios públicos"
    >
      <DomainNotice>{erro}</DomainNotice>
      <DomainNotice kind="success">{sucesso}</DomainNotice>
      <section className="domain-panel">
        <div className="domain-filters">
          <input aria-label="Buscar desafios" onChange={(event) => { setBusca(event.target.value); setPagina(1); }} placeholder="Buscar por título ou descrição" type="search" value={busca} />
          <select aria-label="Filtrar por situação" onChange={(event) => { setStatus(event.target.value); setPagina(1); }} value={status}>
            <option value="">Todas as situações</option>
            {STATUS_DESAFIO.map(([codigo, rotulo]) => <option key={codigo} value={codigo}>{rotulo}</option>)}
          </select>
          <select aria-label="Filtrar por secretaria" onChange={(event) => { setSecretariaId(event.target.value); setPagina(1); }} value={secretariaId}>
            <option value="">Todas as secretarias</option>
            {secretarias.map((secretaria) => <option key={secretaria.id} value={secretaria.id}>{secretaria.nome}</option>)}
          </select>
        </div>
        {carregando ? <p className="domain-loading" role="status">Carregando desafios...</p> : (
          desafios.length ? (
            <div className="domain-results">
              {desafios.map((desafio) => {
                const estaEmOperacao = Boolean(operacao);
                const podeEditar = podeGerenciar &&
                  (administrador
                    ? !['ENCERRADO', 'CANCELADO', 'ARQUIVADO'].includes(desafio.status)
                    : desafio.status === 'RASCUNHO');
                return (
                  <article className="domain-card" key={desafio.id}>
                    <div className="domain-card-header">
                      <div>
                        <h3>{desafio.titulo}</h3>
                        <p>{desafio.descricao}</p>
                      </div>
                      <DomainStatus value={desafio.status} />
                    </div>
                    <div className="domain-card-meta">
                      <span>Secretaria: {desafio.secretaria?.nome || 'Não informada'}</span>
                      <span>{desafio._count?.propostas || 0} proposta(s)</span>
                      <span>Abertura: {formatDomainDate(desafio.dataAbertura)}</span>
                      <span>Encerramento: {formatDomainDate(desafio.dataEncerramento)}</span>
                    </div>
                    <p><strong>Problema:</strong> {desafio.problema}</p>
                    <p><strong>Objetivo:</strong> {desafio.objetivo}</p>
                    {desafio.observacaoRevisao && (
                      <p className="domain-review-note"><strong>Retorno da revisão:</strong> {desafio.observacaoRevisao}</p>
                    )}
                    <div className="domain-actions">
                      {podeEditar && <button className="secondary" onClick={() => abrirFormulario(desafio)} type="button">Editar</button>}
                      {gestor && desafio.status === 'RASCUNHO' && (
                        <button disabled={estaEmOperacao} onClick={() => void executarAcao(desafio.id, 'revisar', submeterDesafioParaRevisao(desafio.id), 'Desafio submetido para revisão institucional.')} type="button">
                          Submeter para revisão
                        </button>
                      )}
                      {administrador && ['RASCUNHO', 'EM_REVISAO'].includes(desafio.status) && (
                        <>
                          <button disabled={estaEmOperacao} onClick={() => void executarAcao(desafio.id, 'publicar', publicarDesafio(desafio.id), 'Desafio publicado.')} type="button">Publicar</button>
                          {desafio.status === 'EM_REVISAO' && (
                            <button className="secondary" disabled={estaEmOperacao} onClick={() => setRevisao({ id: desafio.id, observacao: '' })} type="button">Devolver para ajustes</button>
                          )}
                        </>
                      )}
                      {podeGerenciar && desafio.status === 'ABERTO' && (
                        <button className="secondary" disabled={estaEmOperacao} onClick={() => void executarAcao(desafio.id, 'encerrar', encerrarDesafio(desafio.id), 'Desafio encerrado para novas propostas.')} type="button">Encerrar</button>
                      )}
                      {podeGerenciar && ['RASCUNHO', 'EM_REVISAO'].includes(desafio.status) && (
                        <button className="danger" disabled={estaEmOperacao} onClick={() => void executarAcao(desafio.id, 'cancelar', cancelarDesafio(desafio.id), 'Desafio cancelado.')} type="button">Cancelar</button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : <DomainEmpty>{podeGerenciar ? 'Cadastre um desafio para iniciar o fluxo de revisão.' : 'Não há desafios abertos para propostas neste momento.'}</DomainEmpty>
        )}
        <DomainPagination page={pagina} totalPages={totalPaginas} onChange={setPagina} />
      </section>

      {formulario && (
        <DomainDialog onClose={() => setFormulario(null)} title={formulario.id ? 'Editar desafio' : 'Cadastrar desafio'}>
          <form className="domain-form" onSubmit={(event) => void salvar(event)}>
            <label>
              Título *
              <input maxLength="200" onChange={(event) => alterarCampo('titulo', event.target.value)} required value={formulario.valores.titulo} />
            </label>
            <div className="domain-form-grid">
              <label className="field-wide">
                Secretaria responsável *
                <select onChange={(event) => alterarCampo('secretariaId', event.target.value)} required value={formulario.valores.secretariaId}>
                  <option value="">Selecione</option>
                  {secretarias.map((secretaria) => <option key={secretaria.id} value={secretaria.id}>{secretaria.nome}</option>)}
                </select>
              </label>
              <label>
                Data de abertura
                <input onChange={(event) => alterarCampo('dataAbertura', event.target.value)} type="date" value={formulario.valores.dataAbertura} />
              </label>
              <label>
                Data de encerramento
                <input onChange={(event) => alterarCampo('dataEncerramento', event.target.value)} type="date" value={formulario.valores.dataEncerramento} />
              </label>
            </div>
            <label>
              Descrição *
              <textarea maxLength="10000" onChange={(event) => alterarCampo('descricao', event.target.value)} required rows="3" value={formulario.valores.descricao} />
            </label>
            <label>
              Problema público *
              <textarea maxLength="10000" onChange={(event) => alterarCampo('problema', event.target.value)} required rows="4" value={formulario.valores.problema} />
            </label>
            <label>
              Objetivo *
              <textarea maxLength="5000" onChange={(event) => alterarCampo('objetivo', event.target.value)} required rows="3" value={formulario.valores.objetivo} />
            </label>
            <DomainNotice>{erro}</DomainNotice>
            <div className="domain-actions">
              <button className="secondary" onClick={() => setFormulario(null)} type="button">Cancelar</button>
              <button disabled={operacao === 'salvar'} type="submit">{operacao === 'salvar' ? 'Salvando...' : 'Salvar rascunho'}</button>
            </div>
          </form>
        </DomainDialog>
      )}

      {revisao && (
        <DomainDialog onClose={() => setRevisao(null)} title="Devolver desafio para ajustes">
          <form className="domain-form" onSubmit={(event) => void devolverParaAjustes(event)}>
            <label>
              Orientação para o Gestor *
              <textarea maxLength="2000" onChange={(event) => setRevisao((atual) => ({ ...atual, observacao: event.target.value }))} required rows="5" value={revisao.observacao} />
            </label>
            <div className="domain-actions">
              <button className="secondary" onClick={() => setRevisao(null)} type="button">Cancelar</button>
              <button disabled={Boolean(operacao)} type="submit">Registrar revisão</button>
            </div>
          </form>
        </DomainDialog>
      )}
    </DomainPage>
  );
}

export default Desafios;
