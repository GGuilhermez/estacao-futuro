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
  solicitarDecisaoDesafio,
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
  const [erroFormulario, setErroFormulario] = useState('');
  const [revisao, setRevisao] = useState(null);
  const [decisao, setDecisao] = useState(null);
  const [erroRevisao, setErroRevisao] = useState('');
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
          search: busca.trim(),
          status: podeGerenciar ? status : '',
          secretariaId: podeGerenciar ? secretariaId : '',
        }));
        if (!active) return;
        const total = data.pagination?.totalPages || 0;
        const ultimaPagina = Math.max(1, total);
        if (pagina > ultimaPagina) {
          setPagina(ultimaPagina);
          return;
        }
        setDesafios(data.desafios || []);
        setTotalPaginas(total);
      } catch (error) {
        if (active) setErro(error.message);
      } finally {
        if (active) setCarregando(false);
      }
    }
    void carregar();
    return () => { active = false; };
  }, [atualizacao, busca, pagina, podeGerenciar, request, secretariaId, status]);

  useEffect(() => {
    let active = true;
    if (!podeGerenciar) {
      return () => { active = false; };
    }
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
  }, [atualizacao, podeGerenciar, request]);

  function abrirFormulario(desafio = null) {
    setErroFormulario('');
    setFormulario({
      id: desafio?.id || null,
      valores: {
        titulo: desafio?.titulo || valoresIniciais.titulo,
        descricao: desafio?.descricao || valoresIniciais.descricao,
        problema: desafio?.problema || valoresIniciais.problema,
        objetivo: desafio?.objetivo || valoresIniciais.objetivo,
        secretariaId: desafio?.secretariaId || '',
        dataAbertura: desafio?.dataAbertura?.slice(0, 10) || '',
        dataEncerramento: desafio?.dataEncerramento?.slice(0, 10) || '',
      },
    });
  }

  function fecharFormulario() {
    setFormulario(null);
    setErroFormulario('');
  }

  function alterarCampo(campo, valor) {
    setFormulario((atual) => ({ ...atual, valores: { ...atual.valores, [campo]: valor } }));
  }

  async function salvar(event) {
    event.preventDefault();
    if (!formulario) return;

    const valores = formulario.valores;
    const payload = {
      titulo: valores.titulo.trim(),
      descricao: valores.descricao.trim(),
      problema: valores.problema.trim(),
      objetivo: valores.objetivo.trim(),
      secretariaId: valores.secretariaId,
      dataAbertura: valores.dataAbertura || null,
      dataEncerramento: valores.dataEncerramento || null,
    };

    if (!payload.titulo) {
      setErroFormulario('Informe o título do desafio.');
      return;
    }
    if (!payload.secretariaId) {
      setErroFormulario('Selecione a secretaria responsável.');
      return;
    }
    if (!payload.descricao || !payload.problema || !payload.objetivo) {
      setErroFormulario('Preencha descrição, problema público e objetivo.');
      return;
    }
    if (payload.dataAbertura && payload.dataEncerramento &&
        payload.dataAbertura > payload.dataEncerramento) {
      setErroFormulario('A data de encerramento deve ser igual ou posterior à data de abertura.');
      return;
    }

    setOperacao('salvar');
    setErro('');
    setErroFormulario('');
    setSucesso('');
    try {
      if (formulario.id) await request(atualizarDesafio(formulario.id, payload));
      else await request(criarDesafio(payload));
      setFormulario(null);
      setSucesso(formulario.id ? 'Desafio atualizado.' : 'Desafio cadastrado como rascunho.');
      recarregar();
    } catch (error) {
      setErroFormulario(error.message);
    } finally {
      setOperacao('');
    }
  }

  async function executarAcao(id, nome, requisicao, mensagem, { emRevisao = false } = {}) {
    setOperacao(`${nome}:${id}`);
    setErro('');
    if (emRevisao) setErroRevisao('');
    setSucesso('');
    try {
      await request(requisicao);
      setSucesso(mensagem);
      setRevisao(null);
      setDecisao(null);
      setErroRevisao('');
      recarregar();
    } catch (error) {
      if (emRevisao) setErroRevisao(error.message);
      else setErro(error.message);
    } finally {
      setOperacao('');
    }
  }

  async function devolverParaAjustes(event) {
    event.preventDefault();
    const observacao = String(revisao?.observacao || '').trim();
    if (!observacao) {
      setErroRevisao('Informe a observação da revisão para devolver ao gestor.');
      return;
    }
    await executarAcao(
      revisao.id,
      'devolver',
      devolverDesafioParaAjustes(revisao.id, observacao),
      'Desafio devolvido para ajustes.',
      { emRevisao: true },
    );
  }

  async function confirmarDecisao(event) {
    event.preventDefault();
    const justificativa = String(decisao?.justificativa || '').trim();
    if (decisao?.acao === 'CANCELAR' && !justificativa) {
      setErroRevisao('Informe a justificativa obrigatória para o cancelamento.');
      return;
    }
    const requisicao = decisao.solicitacao
      ? solicitarDecisaoDesafio(decisao.id, decisao.acao, justificativa || null)
      : cancelarDesafio(decisao.id, justificativa);
    const mensagem = decisao.solicitacao
      ? 'Solicitação encaminhada ao Administrador Institucional.'
      : 'Desafio cancelado com justificativa registrada.';
    await executarAcao(decisao.id, 'decisao', requisicao, mensagem, { emRevisao: true });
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
          <input aria-label="Buscar desafios" maxLength={150} onChange={(event) => { setBusca(event.target.value); setPagina(1); }} placeholder="Buscar por título ou descrição" type="search" value={busca} />
          {podeGerenciar && (
            <>
              <select aria-label="Filtrar por situação" onChange={(event) => { setStatus(event.target.value); setPagina(1); }} value={status}>
                <option value="">Todas as situações</option>
                {STATUS_DESAFIO.map(([codigo, rotulo]) => <option key={codigo} value={codigo}>{rotulo}</option>)}
              </select>
              <select aria-label="Filtrar por secretaria" onChange={(event) => { setSecretariaId(event.target.value); setPagina(1); }} value={secretariaId}>
                <option value="">Todas as secretarias</option>
                {secretarias.map((secretaria) => <option key={secretaria.id} value={secretaria.id}>{secretaria.nome}</option>)}
              </select>
            </>
          )}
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
                      <p className="domain-review-note"><strong>Histórico e encaminhamentos:</strong> {desafio.observacaoRevisao}</p>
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
                            <button className="secondary" disabled={estaEmOperacao} onClick={() => { setErroRevisao(''); setRevisao({ id: desafio.id, observacao: '' }); }} type="button">Devolver para ajustes</button>
                          )}
                        </>
                      )}
                      {administrador && desafio.status === 'ABERTO' && (
                        <button className="secondary" disabled={estaEmOperacao} onClick={() => void executarAcao(desafio.id, 'encerrar', encerrarDesafio(desafio.id), 'Desafio encerrado para novas propostas.')} type="button">Encerrar</button>
                      )}
                      {gestor && desafio.status === 'ABERTO' && (
                        <button className="secondary" disabled={estaEmOperacao} onClick={() => { setErroRevisao(''); setDecisao({ id: desafio.id, acao: 'ENCERRAR', solicitacao: true, justificativa: '' }); }} type="button">Solicitar encerramento</button>
                      )}
                      {administrador && !['ENCERRADO', 'CANCELADO', 'ARQUIVADO'].includes(desafio.status) && (
                        <button className="danger" disabled={estaEmOperacao} onClick={() => { setErroRevisao(''); setDecisao({ id: desafio.id, acao: 'CANCELAR', solicitacao: false, justificativa: '' }); }} type="button">Cancelar</button>
                      )}
                      {gestor && !['ENCERRADO', 'CANCELADO', 'ARQUIVADO'].includes(desafio.status) && (
                        <button className="danger" disabled={estaEmOperacao} onClick={() => { setErroRevisao(''); setDecisao({ id: desafio.id, acao: 'CANCELAR', solicitacao: true, justificativa: '' }); }} type="button">Solicitar cancelamento</button>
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
        <DomainDialog onClose={fecharFormulario} title={formulario.id ? 'Editar desafio' : 'Cadastrar desafio'}>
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
            <DomainNotice>{erroFormulario}</DomainNotice>
            <div className="domain-actions">
              <button className="secondary" onClick={fecharFormulario} type="button">Cancelar</button>
              <button disabled={operacao === 'salvar'} type="submit">{operacao === 'salvar' ? 'Salvando...' : formulario.id ? 'Salvar alterações' : 'Salvar rascunho'}</button>
            </div>
          </form>
        </DomainDialog>
      )}

      {revisao && (
        <DomainDialog onClose={() => { setRevisao(null); setErroRevisao(''); }} title="Devolver desafio para ajustes">
          <form className="domain-form" onSubmit={(event) => void devolverParaAjustes(event)}>
            <label>
              Orientação para o Gestor *
              <textarea maxLength="2000" onChange={(event) => setRevisao((atual) => ({ ...atual, observacao: event.target.value }))} required rows="5" value={revisao.observacao} />
            </label>
            <DomainNotice>{erroRevisao}</DomainNotice>
            <div className="domain-actions">
              <button className="secondary" onClick={() => { setRevisao(null); setErroRevisao(''); }} type="button">Cancelar</button>
              <button disabled={Boolean(operacao)} type="submit">Registrar revisão</button>
            </div>
          </form>
        </DomainDialog>
      )}
      {decisao && (
        <DomainDialog onClose={() => { setDecisao(null); setErroRevisao(''); }} title={decisao.acao === 'CANCELAR' ? (decisao.solicitacao ? 'Solicitar cancelamento' : 'Cancelar desafio') : 'Solicitar encerramento'}>
          <form className="domain-form" onSubmit={(event) => void confirmarDecisao(event)}>
            <p>{decisao.solicitacao ? 'A solicitação ficará registrada para decisão administrativa; a situação do desafio não muda neste momento.' : 'A decisão administrativa será registrada no histórico do desafio.'}</p>
            <label>
              {decisao.acao === 'CANCELAR' ? 'Justificativa *' : 'Motivo ou observação (opcional)'}
              <textarea maxLength="2000" onChange={(event) => setDecisao((atual) => ({ ...atual, justificativa: event.target.value }))} required={decisao.acao === 'CANCELAR'} rows="4" value={decisao.justificativa} />
            </label>
            <DomainNotice>{erroRevisao}</DomainNotice>
            <div className="domain-actions">
              <button className="secondary" onClick={() => { setDecisao(null); setErroRevisao(''); }} type="button">Voltar</button>
              <button disabled={Boolean(operacao)} type="submit">{operacao ? 'Registrando...' : 'Confirmar'}</button>
            </div>
          </form>
        </DomainDialog>
      )}
    </DomainPage>
  );
}

export default Desafios;
