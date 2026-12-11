import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { DomainEmpty, DomainNotice, DomainPage, DomainStatus } from '../components/domain/DomainUi';
import { useDomainApi } from '../components/domain/domain-utils';
import { listarProjetos } from '../services/projetoService';
import {
  atualizarEntrega, atualizarEtapa, atualizarIndicador, consultarMemoria, consultarPiloto,
  criarEtapa, criarIndicador, listarEntregas, listarEtapas, listarIndicadores,
  registrarEntrega, salvarMemoria, salvarPiloto,
} from '../services/acompanhamentoService';

const configuracao = {
  etapas: { titulo: 'Etapas e planejamento', descricao: 'Consulte etapas, responsáveis e prazos dos projetos.' },
  entregas: { titulo: 'Entregas', descricao: 'Acompanhe entregas vinculadas às etapas e registre feedback.' },
  indicadores: { titulo: 'Indicadores de impacto', descricao: 'Registre e acompanhe indicadores básicos dos projetos.' },
  pilotos: { titulo: 'Projetos-piloto', descricao: 'Registre o piloto associado ao projeto.' },
  memoria: { titulo: 'Memória institucional', descricao: 'Registre resultados, aprendizados e recomendações do projeto.' },
};

function formatarDataHoraFeedback(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Data não informada';
  const partes = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date).reduce((resultado, parte) => {
    resultado[parte.type] = parte.value;
    return resultado;
  }, {});
  return `${partes.day}/${partes.month}/${partes.year} às ${partes.hour}:${partes.minute}`;
}

function ProjectWorkflow({ modulo }) {
  const request = useDomainApi();
  const { perfil } = useAuth();
  const staff = ['ADMINISTRADOR', 'GESTOR', 'PROFESSOR'].includes(perfil?.perfilCodigo);
  const professorOrAdmin = ['ADMINISTRADOR', 'PROFESSOR'].includes(perfil?.perfilCodigo);
  const [projetos, setProjetos] = useState([]);
  const [projetoId, setProjetoId] = useState('');
  const [registros, setRegistros] = useState([]);
  const [etapas, setEtapas] = useState([]);
  const [registroUnico, setRegistroUnico] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [atualizacao, setAtualizacao] = useState(0);

  const recarregar = useCallback(() => setAtualizacao((value) => value + 1), []);

  useEffect(() => {
    let ativo = true;
    async function carregar() {
      setCarregando(true);
      try {
        const data = await request(listarProjetos({ page: 1, pageSize: 100 }));
        if (ativo) {
          setProjetos(data.projetos || []);
          setProjetoId((atual) => atual || data.projetos?.[0]?.id || '');
        }
      } catch (error) { if (ativo) setErro(error.message); }
      finally { if (ativo) setCarregando(false); }
    }
    void carregar();
    return () => { ativo = false; };
  }, [request]);

  useEffect(() => {
    if (!projetoId) return undefined;
    let ativo = true;
    async function carregar() {
      setCarregando(true);
      setErro('');
      try {
        if (modulo === 'etapas') {
          const data = await request(listarEtapas(projetoId));
          if (ativo) setRegistros(data.etapas || []);
        } else if (modulo === 'entregas') {
          const [deliveryData, stageData] = await Promise.all([request(listarEntregas(projetoId)), request(listarEtapas(projetoId))]);
          if (ativo) { setRegistros(deliveryData.entregas || []); setEtapas(stageData.etapas || []); }
        } else if (modulo === 'indicadores') {
          const data = await request(listarIndicadores(projetoId));
          if (ativo) setRegistros(data.indicadores || []);
        } else if (modulo === 'pilotos') {
          const data = await request(consultarPiloto(projetoId));
          if (ativo) setRegistroUnico(data.piloto || null);
        } else {
          const data = await request(consultarMemoria(projetoId));
          if (ativo) setRegistroUnico(data.memoria || null);
        }
      } catch (error) { if (ativo) setErro(error.message); }
      finally { if (ativo) setCarregando(false); }
    }
    void carregar();
    return () => { ativo = false; };
  }, [atualizacao, modulo, projetoId, request]);

  async function executar(operacao, sucessoTexto) {
    setSalvando(true); setErro(''); setSucesso('');
    try { await request(operacao); setSucesso(sucessoTexto); recarregar(); }
    catch (error) { setErro(error.message); }
    finally { setSalvando(false); }
  }

  function valores(event) { return Object.fromEntries(new FormData(event.currentTarget).entries()); }

  const titulo = configuracao[modulo]?.titulo || 'Acompanhamento de projetos';
  return (
    <DomainPage eyebrow="ACOMPANHAMENTO" title={titulo} description={configuracao[modulo]?.descricao}>
      <DomainNotice>{erro}</DomainNotice>
      <DomainNotice kind="success">{sucesso}</DomainNotice>
      {projetos.length > 0 && <label className="domain-inline-field">Projeto<select value={projetoId} onChange={(event) => setProjetoId(event.target.value)}>{projetos.map((projeto) => <option key={projeto.id} value={projeto.id}>{projeto.titulo}</option>)}</select></label>}
      {carregando ? <p role="status">Carregando dados do projeto...</p> : !projetos.length ? <DomainEmpty>Não há projetos disponíveis no seu escopo.</DomainEmpty> : null}

      {modulo === 'etapas' && !carregando && (
        <>
          {professorOrAdmin && <form className="domain-panel domain-form" onSubmit={(event) => { event.preventDefault(); const data = valores(event); void executar(criarEtapa(projetoId, { titulo: data.titulo, descricao: data.descricao || null, ordem: Math.max(0, ...registros.map((item) => item.ordem)) + 1, dataPrazo: data.dataPrazo || null }), 'Etapa cadastrada.'); }}>
            <h3>Nova etapa</h3><label>Título *<input maxLength="200" name="titulo" required /></label><label>Descrição<textarea maxLength="5000" name="descricao" rows="2" /></label><label>Prazo<input name="dataPrazo" type="date" /></label><button disabled={salvando || !projetoId} type="submit">Cadastrar etapa</button>
          </form>}
          {registros.length ? <div className="domain-results">{registros.map((item) => <article className="domain-card" key={item.id}><header className="domain-card-header"><div><h3>{item.ordem}. {item.titulo}</h3><p>{item.descricao}</p></div><DomainStatus value={item.status} /></header><p>Responsável: {item.responsavel?.nome || 'Não informado'} · Prazo: {item.dataPrazo ? new Date(item.dataPrazo).toLocaleDateString('pt-BR') : 'Não informado'}</p>{professorOrAdmin && <label>Status<select value={item.status} onChange={(event) => void executar(atualizarEtapa(projetoId, item.id, { status: event.target.value }), 'Etapa atualizada.')}><option value="PENDENTE">Pendente</option><option value="EM_ANDAMENTO">Em andamento</option><option value="CONCLUIDA">Concluída</option><option value="ATRASADA">Atrasada</option><option value="CANCELADA">Cancelada</option></select></label>}</article>)}</div> : <DomainEmpty>Não há etapas cadastradas para este projeto.</DomainEmpty>}
        </>
      )}

      {modulo === 'entregas' && !carregando && (
        <>
          {perfil?.perfilCodigo === 'ESTUDANTE' && <form className="domain-panel domain-form" onSubmit={(event) => { event.preventDefault(); const data = valores(event); void executar(registrarEntrega(data.etapaId, { titulo: data.titulo, descricao: data.descricao || null }), 'Entrega enviada.'); }}>
            <h3>Registrar entrega</h3><label>Etapa *<select name="etapaId" required><option value="">Selecione</option>{etapas.map((item) => <option key={item.id} value={item.id}>{item.ordem}. {item.titulo}</option>)}</select></label><label>Título *<input maxLength="200" name="titulo" required /></label><label>Descrição ou evidência<textarea maxLength="5000" name="descricao" rows="3" /></label><button disabled={salvando || !etapas.length} type="submit">Enviar entrega</button>
          </form>}
          {registros.length ? (
            <div className="domain-results">
              {registros.map((item) => (
                <article className="domain-card" key={item.id}>
                  <header className="domain-card-header">
                    <div>
                      <h3>{item.titulo}</h3>
                      <p>{item.etapa?.titulo} · {item.remetente?.nome || 'Remetente não informado'}</p>
                    </div>
                    <DomainStatus value={item.status} />
                  </header>
                  {item.descricao && <p>{item.descricao}</p>}
                  {item.dataEnvio && <p>Enviada em {new Date(item.dataEnvio).toLocaleString('pt-BR')}</p>}
                  {item.historicoFeedback?.length > 0 && (
                    <section className="feedback-historico" aria-label="Histórico de feedback">
                      <h4>Histórico de feedback</h4>
                      <ol>
                        {item.historicoFeedback.map((entrada, indice) => (
                          <li key={`${entrada.dataHora || 'anterior'}-${indice}`}>
                            <div className="feedback-historico-meta">
                              <div className="feedback-historico-responsavel">
                                <strong>{entrada.responsavel?.nome || 'Responsável não identificado'}</strong>
                                {entrada.responsavel?.perfil && <span>{entrada.responsavel.perfil}</span>}
                              </div>
                              {entrada.dataHora && <time dateTime={entrada.dataHora}>{formatarDataHoraFeedback(entrada.dataHora)}</time>}
                            </div>
                            {entrada.acao && <p className="feedback-historico-acao">{entrada.acao}</p>}
                            {entrada.feedback && <p className="feedback-historico-texto">{entrada.feedback}</p>}
                          </li>
                        ))}
                      </ol>
                    </section>
                  )}
                  {professorOrAdmin && (
                    <form className="domain-inline-form" onSubmit={(event) => {
                      event.preventDefault();
                      const data = valores(event);
                      void executar(atualizarEntrega(item.id, { status: data.status, observacoes: data.observacoes || null }), 'Feedback da entrega registrado.');
                    }}>
                      <select aria-label="Situação da entrega" defaultValue={item.status} name="status">
                        <option value="ENVIADA">Enviada</option>
                        <option value="APROVADA">Aprovada</option>
                        <option value="DEVOLVIDA">Devolvida</option>
                      </select>
                      <input aria-label="Novo feedback" maxLength="5000" name="observacoes" placeholder="Novo feedback ou observação" />
                      <button disabled={salvando} type="submit">Registrar feedback</button>
                    </form>
                  )}
                </article>
              ))}
            </div>
          ) : <DomainEmpty>Não há entregas registradas para este projeto.</DomainEmpty>}
        </>
      )}

      {modulo === 'indicadores' && !carregando && (
        <>
          {staff && <form className="domain-panel domain-form" onSubmit={(event) => { event.preventDefault(); const data = valores(event); void executar(criarIndicador(projetoId, { nome: data.nome, descricao: data.descricao || null, unidadeMedida: data.unidadeMedida || null, meta: data.meta === '' ? null : Number(data.meta), valorObtido: data.valorObtido === '' ? null : Number(data.valorObtido) }), 'Indicador cadastrado.'); }}><h3>Novo indicador</h3><label>Nome *<input maxLength="150" name="nome" required /></label><label>Descrição<textarea name="descricao" maxLength="3000" rows="2" /></label><div className="domain-form-grid"><label>Unidade<input maxLength="50" name="unidadeMedida" /></label><label>Meta<input name="meta" step="any" type="number" /></label><label>Valor obtido<input name="valorObtido" step="any" type="number" /></label></div><button disabled={salvando} type="submit">Cadastrar indicador</button></form>}
          {registros.length ? <div className="domain-results">{registros.map((item) => <article className="domain-card" key={item.id}><h3>{item.nome}</h3><p>{item.descricao}</p><p>Meta: {item.meta ?? 'Não informada'} {item.unidadeMedida} · Valor obtido: {item.valorObtido ?? 'Não informado'}</p>{staff && <form className="domain-inline-form" onSubmit={(event) => { event.preventDefault(); const data = valores(event); void executar(atualizarIndicador(item.id, { meta: data.meta === '' ? null : Number(data.meta), valorObtido: data.valorObtido === '' ? null : Number(data.valorObtido) }), 'Indicador atualizado.'); }}><input aria-label="Meta" defaultValue={item.meta ?? ''} name="meta" placeholder="Meta" step="any" type="number" /><input aria-label="Valor obtido" defaultValue={item.valorObtido ?? ''} name="valorObtido" placeholder="Valor obtido" step="any" type="number" /><button disabled={salvando} type="submit">Atualizar valores</button></form>}</article>)}</div> : <DomainEmpty>Não há indicadores cadastrados para este projeto.</DomainEmpty>}
        </>
      )}

      {modulo === 'pilotos' && !carregando && staff && <form className="domain-panel domain-form" onSubmit={(event) => { event.preventDefault(); const data = valores(event); void executar(salvarPiloto(projetoId, { titulo: data.titulo, descricao: data.descricao || null, localAplicacao: data.localAplicacao || null, status: data.status, dataInicio: data.dataInicio || null, dataFim: data.dataFim || null, resultado: data.resultado || null }), 'Registro de projeto-piloto salvo.'); }}><h3>{registroUnico ? 'Atualizar projeto-piloto' : 'Registrar projeto-piloto'}</h3><label>Título *<input defaultValue={registroUnico?.titulo || ''} maxLength="200" name="titulo" required /></label><label>Descrição<textarea defaultValue={registroUnico?.descricao || ''} maxLength="5000" name="descricao" rows="2" /></label><label>Local de aplicação<input defaultValue={registroUnico?.localAplicacao || ''} maxLength="200" name="localAplicacao" /></label><label>Status<select defaultValue={registroUnico?.status || 'PLANEJADO'} name="status"><option value="PLANEJADO">Planejado</option><option value="REGISTRADO">Registrado</option><option value="CONCLUIDO">Concluído</option><option value="CANCELADO">Cancelado</option></select></label><div className="domain-form-grid"><label>Início<input defaultValue={registroUnico?.dataInicio?.slice(0, 10) || ''} name="dataInicio" type="date" /></label><label>Fim<input defaultValue={registroUnico?.dataFim?.slice(0, 10) || ''} name="dataFim" type="date" /></label></div><label>Resultado<textarea defaultValue={registroUnico?.resultado || ''} maxLength="5000" name="resultado" rows="2" /></label><button disabled={salvando} type="submit">Salvar registro</button></form>}

      {modulo === 'memoria' && !carregando && staff && <form className="domain-panel domain-form" onSubmit={(event) => { event.preventDefault(); const data = valores(event); void executar(salvarMemoria(projetoId, data), 'Memória institucional salva.'); }}><h3>{registroUnico ? 'Atualizar memória institucional' : 'Registrar memória institucional'}</h3><label>Resumo *<textarea defaultValue={registroUnico?.resumo || ''} maxLength="10000" name="resumo" required rows="4" /></label><label>Resultados<textarea defaultValue={registroUnico?.resultados || ''} maxLength="10000" name="resultados" rows="3" /></label><label>Aprendizados<textarea defaultValue={registroUnico?.aprendizados || ''} maxLength="10000" name="aprendizados" rows="3" /></label><label>Recomendações<textarea defaultValue={registroUnico?.recomendacoes || ''} maxLength="10000" name="recomendacoes" rows="3" /></label><button disabled={salvando} type="submit">Salvar memória</button></form>}

      {!staff && modulo === 'pilotos' && !carregando && (registroUnico ? <article className="domain-card"><h3>{registroUnico.titulo}</h3><p>{registroUnico.descricao}</p><DomainStatus value={registroUnico.status} /></article> : <DomainEmpty>Não há projeto-piloto registrado para este projeto.</DomainEmpty>)}
      {!staff && modulo === 'memoria' && !carregando && (registroUnico ? <article className="domain-card"><h3>Memória institucional</h3><p>{registroUnico.resumo}</p><p>{registroUnico.resultados}</p><p>{registroUnico.aprendizados}</p><p>{registroUnico.recomendacoes}</p></article> : <DomainEmpty>Não há memória institucional registrada para este projeto.</DomainEmpty>)}
    </DomainPage>
  );
}

export default ProjectWorkflow;
