import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { useDomainApi } from '../components/domain/domain-utils';
import { listarAvaliacoes } from '../services/avaliacaoService';
import { listarDesafios } from '../services/desafioService';
import { listarEquipes } from '../services/equipeService';
import { listarPropostas } from '../services/propostaService';
import { listarProjetos, listarEtapas } from '../services/projetoService';
import { consultarResumoDashboard } from '../services/dashboardService';

const tamanhoPagina = 100;
const rotas = {
  desafios: '/app/desafios',
  propostas: '/app/propostas',
  avaliacoes: '/app/avaliacoes',
  projetos: '/app/projetos',
  equipes: '/app/equipes',
  etapas: '/app/etapas',
  entregas: '/app/entregas',
  consultas: '/app/consultas',
};

const acoesPorPerfil = {
  administrador: [
    { texto: 'Revisar desafios', detalhe: 'Analisar demandas cadastradas', modulo: 'desafios' },
    { texto: 'Avaliar propostas', detalhe: 'Consultar avaliações designadas', modulo: 'avaliacoes' },
    { texto: 'Acompanhar projetos', detalhe: 'Consultar andamento e etapas', modulo: 'projetos' },
  ],
  representante: [
    { texto: 'Cadastrar desafio', detalhe: 'Apresentar uma demanda pública', modulo: 'desafios' },
    { texto: 'Acompanhar propostas', detalhe: 'Consultar propostas relacionadas', modulo: 'propostas' },
    { texto: 'Ver projetos', detalhe: 'Acompanhar demandas do setor', modulo: 'projetos' },
  ],
  professor: [
    { texto: 'Ver equipes', detalhe: 'Consultar equipes orientadas', modulo: 'equipes' },
    { texto: 'Consultar avaliações', detalhe: 'Ver avaliações designadas', modulo: 'avaliacoes' },
    { texto: 'Acompanhar projetos', detalhe: 'Ver etapas e prazos', modulo: 'projetos' },
  ],
  estudante: [
    { texto: 'Consultar desafios', detalhe: 'Conhecer demandas disponíveis', modulo: 'desafios' },
    { texto: 'Minhas propostas', detalhe: 'Acompanhar propostas da equipe', modulo: 'propostas' },
    { texto: 'Minhas entregas', detalhe: 'Consultar etapas e prazos', modulo: 'entregas' },
  ],
};

const saudacoes = {
  administrador: 'Acompanhe revisões, avaliações e atividades institucionais.',
  representante: 'Veja os desafios do seu setor e os projetos relacionados.',
  professor: 'Acompanhe equipes orientadas, projetos e avaliações.',
  estudante: 'Consulte suas equipes, propostas e próximos prazos.',
};

const indicadoresPorPerfil = {
  administrador: [
    ['desafios', 'Desafios', 'Desafios no escopo institucional'],
    ['propostas', 'Propostas', 'Propostas disponíveis para consulta'],
    ['projetos', 'Projetos', 'Projetos em acompanhamento'],
    ['avaliacoes', 'Avaliações', 'Avaliações disponíveis no seu escopo'],
  ],
  representante: [
    ['desafios', 'Desafios do setor', 'Desafios vinculados às secretarias permitidas'],
    ['desafiosAbertos', 'Desafios publicados', 'Desafios abertos no escopo permitido'],
    ['propostas', 'Propostas relacionadas', 'Propostas dos desafios acessíveis'],
    ['projetos', 'Projetos relacionados', 'Projetos dos desafios acessíveis'],
  ],
  professor: [
    ['equipes', 'Equipes orientadas', 'Equipes disponíveis para consulta'],
    ['propostas', 'Propostas vinculadas', 'Propostas das equipes orientadas'],
    ['projetos', 'Projetos acompanhados', 'Projetos relacionados às equipes'],
    ['avaliacoes', 'Avaliações designadas', 'Avaliações disponíveis para sua conta'],
  ],
  estudante: [
    ['desafios', 'Desafios públicos', 'Desafios abertos para consulta'],
    ['equipes', 'Minha equipe', 'Equipes das quais você participa'],
    ['propostas', 'Minhas propostas', 'Propostas das suas equipes'],
    ['projetos', 'Projetos relacionados', 'Projetos das suas equipes'],
  ],
};

function listaDa(resposta, chave) {
  return resposta?.[chave] || [];
}

function tituloDe(registro) {
  return registro?.titulo || registro?.nome || registro?.proposta?.titulo || 'Registro sem título';
}

function formatarData(valor, incluirHora = false) {
  if (!valor) return 'Data não informada';
  const dataSomente = !incluirHora && /^\d{4}-\d{2}-\d{2}/.test(String(valor));
  const data = new Date(dataSomente ? `${String(valor).slice(0, 10)}T00:00:00` : valor);
  if (Number.isNaN(data.getTime())) return String(valor);
  return data.toLocaleString('pt-BR', incluirHora
    ? { dateStyle: 'short', timeStyle: 'short' }
    : { dateStyle: 'short' });
}

function formatarStatus(valor) {
  return String(valor || 'Situação não informada').replaceAll('_', ' ').toLocaleLowerCase('pt-BR');
}

function hojeLocal() {
  const hoje = new Date();
  const mes = String(hoje.getMonth() + 1).padStart(2, '0');
  const dia = String(hoje.getDate()).padStart(2, '0');
  return `${hoje.getFullYear()}-${mes}-${dia}`;
}

function Dashboard() {
  const navigate = useNavigate();
  const request = useDomainApi();
  const { perfil } = useAuth();
  const papel = perfil?.id || 'estudante';
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

  useEffect(() => {
    let ativo = true;
    async function carregar() {
      setCarregando(true);
      setErro('');
      const consultas = [
        ['resumo', consultarResumoDashboard()],
        ['desafiosResposta', listarDesafios({ page: 1, pageSize: tamanhoPagina })],
        ['propostasResposta', listarPropostas({ page: 1, pageSize: tamanhoPagina })],
        ['projetosResposta', listarProjetos({ page: 1, pageSize: tamanhoPagina })],
      ];
      if (papel !== 'representante') {
        consultas.push(['avaliacoesResposta', listarAvaliacoes({ page: 1, pageSize: tamanhoPagina })]);
      }
      if (papel === 'representante') {
        consultas.push(['desafiosAbertosResposta', listarDesafios({ page: 1, pageSize: 1, status: 'ABERTO' })]);
      }
      if (papel !== 'representante') {
        consultas.push(['equipesResposta', listarEquipes({ page: 1, pageSize: tamanhoPagina })]);
      }
      const resultados = await Promise.all(consultas.map(async ([chave, chamada]) => {
        try {
          return [chave, await request(chamada), null];
        } catch (error) {
          return [chave, null, error.message];
        }
      }));
      if (!ativo) return;
      const respostas = Object.fromEntries(resultados.map(([chave, resposta, falha]) => [chave, { resposta, falha }]));
      const resumo = respostas.resumo;
      if (resumo?.falha) setErro(resumo.falha);
      setDados(respostas);
      setCarregando(false);
    }
    void carregar();
    return () => { ativo = false; };
  }, [papel, request]);

  const desafios = listaDa(dados?.desafiosResposta?.resposta, 'desafios');
  const propostas = listaDa(dados?.propostasResposta?.resposta, 'propostas');
  const projetos = listaDa(dados?.projetosResposta?.resposta, 'projetos');
  const equipes = listaDa(dados?.equipesResposta?.resposta, 'equipes');
  const avaliacoes = listaDa(dados?.avaliacoesResposta?.resposta, 'avaliacoes');
  const quantitativos = dados?.resumo?.resposta?.quantitativos;
  const falhaListagem = (chave) => dados?.[chave]?.falha;

  const projetosVisiveis = useMemo(() => projetos.slice(0, 4), [projetos]);
  const projetoIds = useMemo(() => projetosVisiveis.map((projeto) => projeto.id), [projetosVisiveis]);
  const [etapasPorProjeto, setEtapasPorProjeto] = useState({});

  useEffect(() => {
    let ativo = true;
    async function carregarEtapas() {
      const resultados = await Promise.all(projetoIds.map(async (projetoId) => {
        try {
          const resposta = await request(listarEtapas(projetoId));
          return [projetoId, resposta.etapas || []];
        } catch {
          return [projetoId, null];
        }
      }));
      if (ativo) setEtapasPorProjeto(Object.fromEntries(resultados));
    }
    void carregarEtapas();
    return () => { ativo = false; };
  }, [projetoIds, request]);

  const atividades = useMemo(() => {
    const fontes = [
      ['Desafio', desafios], ['Equipe', equipes], ['Proposta', propostas],
      ['Projeto', projetos], ['Avaliação', avaliacoes],
    ];
    return fontes.flatMap(([tipo, registros]) => registros.map((registro) => ({
      id: `${tipo}-${registro.id}`,
      tipo,
      titulo: tituloDe(registro),
      status: registro.status || registro.resultado,
      data: registro.updatedAt || registro.createdAt || registro.dataAvaliacao,
    })).filter((item) => item.data))
      .sort((a, b) => new Date(b.data) - new Date(a.data))
      .slice(0, 5);
  }, [desafios, equipes, propostas, projetos, avaliacoes]);

  const prazos = useMemo(() => Object.entries(etapasPorProjeto).flatMap(([projetoId, etapas]) =>
    (etapas || []).filter((etapa) => etapa.dataPrazo && String(etapa.dataPrazo).slice(0, 10) >= hojeLocal() && !['CONCLUIDA', 'CANCELADA'].includes(etapa.status))
      .map((etapa) => ({ ...etapa, projetoId })))
    .sort((a, b) => String(a.dataPrazo).localeCompare(String(b.dataPrazo)))
    .slice(0, 4), [etapasPorProjeto]);

  const projetosPorId = useMemo(() => new Map(projetos.map((projeto) => [projeto.id, projeto])), [projetos]);
  const acoes = acoesPorPerfil[papel] || acoesPorPerfil.estudante;
  const indicadores = indicadoresPorPerfil[papel] || indicadoresPorPerfil.estudante;
  const desafiosVisiveis = desafios.slice(0, 4);
  const equipesVisiveis = equipes.slice(0, 4);
  const resultadosPropostas = propostas.filter((proposta) =>
    ['APROVADA', 'REPROVADA', 'NECESSITA_AJUSTES'].includes(proposta.status));

  return (
    <main className="dashboard">
      <section className="dashboard-boasvindas">
        <div className="boasvindas-texto">
          <span className="dashboard-etiqueta">VISÃO GERAL</span>
          <h2>Olá, {perfil?.nome?.split(' ')[0] || 'usuário'}!</h2>
          <p>{saudacoes[papel] || saudacoes.estudante}</p>
        </div>
        <div className="dashboard-acoes">
          <button className="dashboard-botao-primario" onClick={() => navigate(rotas[acoes[0].modulo])} type="button">
            {acoes[0].texto} <span aria-hidden="true">→</span>
          </button>
          <button className="dashboard-botao-secundario" onClick={() => navigate(papel === 'estudante' ? rotas.propostas : rotas.consultas)} type="button">
            {papel === 'estudante' ? 'Consultar propostas' : 'Consultar registros'}
          </button>
        </div>
      </section>

      {erro && <p className="domain-notice domain-notice-error" role="alert">{erro}</p>}
      {carregando && <p role="status">Carregando informações do painel...</p>}

      {!carregando && (
        <>
          <section aria-label="Indicadores do perfil" className="indicadores">
            {indicadores.map(([chave, titulo, detalhe]) => (
              <button className="indicador-card" key={chave} onClick={() => navigate(rotas[chave])} type="button">
                <div className="indicador-topo"><span>{titulo}</span><span aria-hidden="true">↗</span></div>
                <strong className="indicador-valor">{chave === 'desafiosAbertos'
                  ? dados?.desafiosAbertosResposta?.resposta?.pagination?.total ?? '—'
                  : quantitativos ? quantitativos[chave] : '—'}</strong>
                <small className="indicador-detalhe">{detalhe}</small>
              </button>
            ))}
          </section>

          <section className={`dashboard-grid dashboard-grid-${papel}`}>
            <article className="painel painel-analitico">
              <div className="painel-cabecalho">
                <h3>Resumo de desafios públicos</h3>
                <button className="painel-link painel-link-borda" onClick={() => navigate(rotas.desafios)} type="button">Ver desafios</button>
              </div>
              {falhaListagem('desafiosResposta') ? <div className="painel-vazio"><strong>Não foi possível carregar os desafios</strong><p>{falhaListagem('desafiosResposta')}</p></div>
                : desafiosVisiveis.length ? <div className="dashboard-projetos">{desafiosVisiveis.map((desafio) => (
                  <button className="dashboard-projeto" key={desafio.id} onClick={() => navigate(rotas.desafios)} type="button">
                    <span className="dashboard-projeto-cabecalho"><strong>{tituloDe(desafio)}</strong><small>{formatarStatus(desafio.status)}</small></span>
                    <span className="dashboard-projeto-resumo">{desafio.secretaria?.nome || 'Secretaria não informada'}{desafio.dataEncerramento ? ` · encerra em ${formatarData(desafio.dataEncerramento)}` : ''}</span>
                  </button>
                ))}</div> : <div className="painel-vazio"><strong>Nenhum desafio disponível</strong><p>Os desafios visíveis para seu perfil aparecerão aqui.</p></div>}
            </article>

            <article className="painel painel-pendencias">
              <div className="painel-cabecalho"><h3>Próximas ações</h3></div>
              <div className="passos-lista">{acoes.map((acao, indice) => (
                <button key={acao.modulo} onClick={() => navigate(rotas[acao.modulo])} type="button">
                  <span>{String(indice + 1).padStart(2, '0')}</span><div><strong>{acao.texto}</strong><small>{acao.detalhe}</small></div><b aria-hidden="true">›</b>
                </button>
              ))}</div>
            </article>

            {papel !== 'representante' && <article className="painel painel-equipes">
              <div className="painel-cabecalho">
                <h3>{papel === 'estudante' ? 'Minha equipe' : 'Equipes relacionadas'}</h3>
                <button className="painel-link painel-link-borda" onClick={() => navigate(rotas.equipes)} type="button">Ver equipes</button>
              </div>
              {falhaListagem('equipesResposta') ? <div className="painel-vazio painel-vazio-pequeno"><strong>Não foi possível carregar as equipes</strong><p>{falhaListagem('equipesResposta')}</p></div>
                : equipesVisiveis.length ? <div className="dashboard-lista-relacionada">{equipesVisiveis.map((equipe) => (
                  <button key={equipe.id} onClick={() => navigate(rotas.equipes)} type="button">
                    <span className="modulo-pessoa-avatar" aria-hidden="true">{equipe.nome?.slice(0, 2).toUpperCase() || 'EQ'}</span>
                    <span><strong>{equipe.nome}</strong><small>{equipe.curso || 'Curso não informado'} · Orientador: {equipe.orientador?.nome || 'Não informado'}</small></span>
                  </button>
                ))}</div> : <div className="painel-vazio painel-vazio-pequeno"><strong>Nenhuma equipe vinculada</strong><p>As equipes disponíveis no seu escopo aparecerão aqui.</p></div>}
              {papel === 'estudante' && <section className="dashboard-resultados">
                <h4>Resultados das propostas</h4>
                {resultadosPropostas.length ? resultadosPropostas.map((proposta) => <div key={proposta.id}><strong>{tituloDe(proposta)}</strong><span>{formatarStatus(proposta.status)}</span></div>)
                  : <p>Nenhum resultado publicado disponível para as propostas vinculadas à sua equipe.</p>}
              </section>}
            </article>}

            <article className="painel painel-projetos">
              <div className="painel-cabecalho">
                <h3>Resumo dos projetos</h3>
                <button className="painel-link painel-link-borda" onClick={() => navigate(rotas.projetos)} type="button">Ver projetos</button>
              </div>
              {falhaListagem('projetosResposta') ? <div className="painel-vazio"><strong>Não foi possível carregar os projetos</strong><p>{falhaListagem('projetosResposta')}</p></div>
                : projetosVisiveis.length ? <div className="dashboard-projetos">{projetosVisiveis.map((projeto) => {
                  const etapas = etapasPorProjeto[projeto.id];
                  const concluidas = etapas?.filter((etapa) => etapa.status === 'CONCLUIDA').length || 0;
                  const percentual = etapas?.length ? Math.round((concluidas / etapas.length) * 100) : 0;
                  return <button className="dashboard-projeto" key={projeto.id} onClick={() => navigate(rotas.projetos)} type="button">
                    <span className="dashboard-projeto-cabecalho"><strong>{tituloDe(projeto)}</strong><small>{formatarStatus(projeto.status)}</small></span>
                    <span className="projeto-progresso-trilha" aria-label={etapas?.length ? `${percentual}% das etapas concluídas` : 'Progresso indisponível'}><span style={{ width: `${percentual}%` }} /></span>
                    <span className="dashboard-projeto-resumo">{etapas === undefined ? 'Carregando etapas...' : etapas === null ? 'Progresso indisponível' : etapas.length ? `${concluidas} de ${etapas.length} etapas concluídas · ${percentual}%` : 'Sem etapas registradas'}{projeto.dataConclusao ? ` · prazo ${formatarData(projeto.dataConclusao)}` : ''}</span>
                  </button>;
                })}</div> : <div className="painel-vazio"><strong>Nenhum projeto relacionado</strong><p>Os projetos disponíveis no seu escopo aparecerão aqui.</p></div>}
            </article>

            <article className="painel painel-progresso">
              <div className="painel-cabecalho"><h3>Próximos prazos</h3><button className="painel-link painel-link-borda" onClick={() => navigate(rotas.etapas)} type="button">Ver etapas</button></div>
              {prazos.length ? <div className="dashboard-lista-prazos">{prazos.map((etapa) => (
                <button key={etapa.id} onClick={() => navigate(rotas.etapas)} type="button">
                  <span className="dashboard-prazo-data">{formatarData(etapa.dataPrazo)}</span>
                  <span><strong>{tituloDe(etapa)}</strong><small>{projetosPorId.get(etapa.projetoId)?.titulo || 'Projeto relacionado'}</small></span>
                </button>
              ))}</div> : <div className="painel-vazio painel-vazio-pequeno"><strong>Sem prazos informados</strong><p>Os prazos de etapas disponíveis aparecerão aqui.</p></div>}
            </article>

            <article className="painel dashboard-atividade">
              <div className="painel-cabecalho"><h3>Atividades recentes</h3></div>
              {atividades.length ? <ul className="dashboard-atividade-lista">{atividades.map((atividade) => (
                <li key={atividade.id}><span>{atividade.tipo}: {atividade.titulo}</span><small>{formatarStatus(atividade.status)} · {formatarData(atividade.data, true)}</small></li>
              ))}</ul> : <div className="painel-vazio painel-vazio-pequeno"><strong>Sem atividades disponíveis</strong><p>Não há registros com data de criação ou atualização para exibir.</p></div>}
            </article>
          </section>
        </>
      )}
    </main>
  );
}

export default Dashboard;
