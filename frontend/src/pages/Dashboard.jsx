import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { useWorkspace } from '../workflow/workspaceContext';
import { aguardaPrazo, calcularProgressoProjeto, normalizar } from '../workflow/workspace';

const rotas = {
  desafios: '/app/desafios',
  propostas: '/app/propostas',
  avaliacoes: '/app/avaliacoes',
  projetos: '/app/projetos',
  equipes: '/app/equipes',
  etapas: '/app/etapas',
  entregas: '/app/entregas',
  pessoas: '/app/pessoas',
  consultas: '/app/consultas',
};

function contar(registros, criterio) {
  return registros.filter(criterio).length;
}

function corresponde(valor, termo) {
  return normalizar(valor).includes(normalizar(termo));
}

function tituloRegistro(registro) {
  return registro.titulo || registro.nome || registro.proposta || 'Registro sem título';
}

function formatarData(valor) {
  if (!valor) return 'Prazo não informado';
  const data = new Date(`${valor}T00:00:00`);
  return Number.isNaN(data.getTime()) ? valor : data.toLocaleDateString('pt-BR');
}

function Dashboard() {
  const navigate = useNavigate();
  const { perfil } = useAuth();
  const { registros } = useWorkspace();
  const nomeExibicao = perfil?.nome || 'Usuário demonstrativo';
  const papel = perfil?.id || 'estudante';
  const dados = useMemo(() => {
    const desafios = registros.desafios || [];
    const propostas = registros.propostas || [];
    const projetos = registros.projetos || [];
    const equipes = registros.equipes || [];
    const entregas = registros.entregas || [];
    const etapas = registros.etapas || [];
    const ehAdministrador = papel === 'administrador';
    const ehRepresentante = papel === 'representante';
    const ehProfessor = papel === 'professor';
    const ehEstudante = papel === 'estudante';
    const equipesDoPerfil = ehProfessor
      ? equipes.filter((equipe) => corresponde(equipe.orientador, nomeExibicao))
      : ehEstudante
        ? equipes.filter((equipe) => corresponde(equipe.integrantes, nomeExibicao))
        : equipes;
    const projetosDoPerfil = ehProfessor
      ? projetos.filter((projeto) => corresponde(projeto.orientador, nomeExibicao))
      : ehRepresentante
        ? perfil?.setor
          ? projetos.filter((projeto) => desafios.some(
            (desafio) =>
              corresponde(desafio.setor, perfil.setor) &&
              normalizar(desafio.titulo) === normalizar(projeto.desafio),
            ))
          : []
        : ehEstudante
          ? projetos.filter((projeto) => equipesDoPerfil.some(
              (equipe) => normalizar(equipe.nome) === normalizar(projeto.equipe),
            ))
          : projetos;
    const propostasDoPerfil = ehEstudante
      ? propostas.filter((proposta) => equipesDoPerfil.some(
          (equipe) => normalizar(equipe.nome) === normalizar(proposta.equipe),
        ))
      : propostas;
    const entregasDoPerfil = ehProfessor
      ? entregas.filter((entrega) => corresponde(entrega.avaliador, nomeExibicao))
      : ehEstudante
        ? entregas.filter((entrega) => corresponde(entrega.responsavel, nomeExibicao))
        : entregas;
    const desafiosDoPerfil = ehRepresentante && perfil?.setor
      ? desafios.filter((desafio) => corresponde(desafio.setor, perfil.setor))
      : ehRepresentante
        ? []
        : desafios;
    const etapasDoPerfil = ehAdministrador
      ? etapas
      : etapas.filter((etapa) => projetosDoPerfil.some(
          (projeto) => normalizar(projeto.titulo) === normalizar(etapa.projeto),
        ));
    const entregasDoPrazo = ehAdministrador
      ? entregas
      : ehProfessor || ehEstudante
        ? entregasDoPerfil
        : entregas.filter((entrega) => projetosDoPerfil.some(
            (projeto) => normalizar(projeto.titulo) === normalizar(entrega.projeto),
          ));
    const datasVisiveis = [
      ...etapasDoPerfil,
      ...entregasDoPrazo,
      ...(ehRepresentante ? desafiosDoPerfil : []),
    ];
    const datasFuturas = datasVisiveis
      .filter((registro) => registro.prazo && aguardaPrazo(registro.status))
      .sort((a, b) => a.prazo.localeCompare(b.prazo))
      .slice(0, 4);
    const atividades = Object.entries(registros)
      .flatMap(([modulo, lista]) => lista.map((registro) => ({ ...registro, modulo })))
      .sort((a, b) => String(b.atualizadoEm || '').localeCompare(String(a.atualizadoEm || '')))
      .slice(0, 5);

    let indicadores;
    if (ehAdministrador) {
      indicadores = [
        { titulo: 'Desafios aguardando revisão', valor: contar(desafios, (item) => normalizar(item.status) === 'aguardando revisao'), rota: 'desafios' },
        { titulo: 'Propostas para avaliar', valor: contar(propostas, (item) => ['submetida', 'em avaliacao'].includes(normalizar(item.status))), rota: 'propostas' },
        { titulo: 'Projetos em acompanhamento', valor: contar(projetos, (item) => normalizar(item.status) === 'em acompanhamento'), rota: 'projetos' },
        { titulo: 'Etapas e entregas pendentes', valor: contar([...etapas, ...entregas], (item) => ['pendente', 'necessita de correcao'].includes(normalizar(item.status))), rota: 'entregas' },
      ];
    } else if (ehRepresentante) {
      indicadores = [
        {
          titulo: 'Desafios do setor',
          valor: desafiosDoPerfil.length,
          detalhe: perfil?.setor ? 'Registros do setor informado' : 'Setor não informado no perfil',
          rota: 'desafios',
        },
        { titulo: 'Desafios publicados', valor: contar(desafiosDoPerfil, (item) => normalizar(item.status) === 'publicado'), rota: 'desafios' },
        { titulo: 'Projetos relacionados', valor: projetosDoPerfil.length, rota: 'projetos' },
        { titulo: 'Próximos prazos', valor: datasFuturas.length, rota: 'consultas' },
      ];
    } else if (ehProfessor) {
      indicadores = [
        { titulo: 'Equipes orientadas', valor: equipesDoPerfil.length, rota: 'equipes' },
        { titulo: 'Projetos acompanhados', valor: projetosDoPerfil.length, rota: 'projetos' },
        { titulo: 'Entregas para avaliar', valor: contar(entregasDoPerfil, (item) => ['entregue', 'em avaliacao'].includes(normalizar(item.status))), rota: 'entregas' },
        { titulo: 'Correções solicitadas', valor: contar(entregasDoPerfil, (item) => normalizar(item.status) === 'necessita de correcao'), rota: 'entregas' },
      ];
    } else {
      indicadores = [
        { titulo: 'Minha equipe', valor: equipesDoPerfil.length, rota: 'equipes' },
        { titulo: 'Minhas propostas', valor: propostasDoPerfil.length, rota: 'propostas' },
        { titulo: 'Projetos relacionados', valor: projetosDoPerfil.length, rota: 'projetos' },
        { titulo: 'Entregas pendentes', valor: contar(entregasDoPerfil, (item) => ['pendente', 'necessita de correcao'].includes(normalizar(item.status))), rota: 'entregas' },
      ];
    }

    return {
      desafiosDoPerfil,
      propostasDoPerfil,
      projetosDoPerfil,
      equipesDoPerfil,
      entregasDoPerfil,
      etapas,
      indicadores,
      datasFuturas,
      atividades,
    };
  }, [nomeExibicao, papel, perfil, registros]);

  const saudacoes = {
    administrador: 'Acompanhe revisões, avaliações e atividades institucionais.',
    representante: 'Veja os desafios do seu setor e os projetos relacionados.',
    professor: 'Acompanhe equipes orientadas, projetos e entregas.',
    estudante: 'Consulte suas equipes, propostas e próximos prazos.',
  };
  const acoes = {
    administrador: [
      { texto: 'Revisar desafios', detalhe: 'Analisar demandas cadastradas', modulo: 'desafios' },
      { texto: 'Avaliar propostas', detalhe: 'Registrar critérios e resultados', modulo: 'avaliacoes' },
      { texto: 'Acompanhar projetos', detalhe: 'Consultar andamento e etapas', modulo: 'projetos' },
    ],
    representante: [
      { texto: 'Cadastrar desafio', detalhe: 'Apresentar uma demanda pública', modulo: 'desafios' },
      { texto: 'Acompanhar propostas', detalhe: 'Consultar propostas relacionadas', modulo: 'propostas' },
      { texto: 'Ver projetos', detalhe: 'Acompanhar demandas do setor', modulo: 'projetos' },
    ],
    professor: [
      { texto: 'Ver equipes', detalhe: 'Consultar orientações', modulo: 'equipes' },
      { texto: 'Avaliar entregas', detalhe: 'Registrar feedback acadêmico', modulo: 'entregas' },
      { texto: 'Acompanhar projetos', detalhe: 'Ver etapas e prazos', modulo: 'projetos' },
    ],
    estudante: [
      { texto: 'Consultar desafios', detalhe: 'Conhecer demandas disponíveis', modulo: 'desafios' },
      { texto: 'Minhas propostas', detalhe: 'Preparar e acompanhar propostas', modulo: 'propostas' },
      { texto: 'Minhas entregas', detalhe: 'Consultar tarefas e prazos', modulo: 'entregas' },
    ],
  };
  const resultadosPropostas = dados.propostasDoPerfil.filter((proposta) =>
    ['aprovada', 'reprovada', 'necessita de ajustes'].includes(normalizar(proposta.status)),
  );

  return (
    <div className="dashboard">
      <section className="dashboard-boasvindas">
        <div className="boasvindas-texto">
          <span className="dashboard-etiqueta">VISÃO GERAL · DEMONSTRAÇÃO</span>
          <h2>Olá, {nomeExibicao.split(' ')[0]}!</h2>
          <p>
            {papel === 'representante' && !perfil?.setor
              ? 'O setor não foi informado no perfil demonstrativo; os registros serão filtrados quando esse dado estiver disponível.'
              : saudacoes[papel] || saudacoes.estudante}
          </p>
        </div>
        <div className="dashboard-acoes">
          <button className="dashboard-botao-primario" onClick={() => navigate(rotas[acoes[papel]?.[0]?.modulo || 'desafios'])} type="button">
            {acoes[papel]?.[0]?.texto || 'Acessar módulos'} <span aria-hidden="true">→</span>
          </button>
          <button className="dashboard-botao-secundario" onClick={() => navigate(papel === 'estudante' ? rotas.propostas : rotas.consultas)} type="button">
            {papel === 'estudante' ? 'Consultar propostas' : 'Consultar registros'}
          </button>
        </div>
      </section>

      <section aria-label="Indicadores do perfil" className="indicadores">
        {dados.indicadores.map((item) => (
          <button className="indicador-card" key={item.titulo} onClick={() => navigate(rotas[item.rota])} type="button">
            <div className="indicador-topo">
              <span>{item.titulo}</span>
              <span aria-hidden="true">↗</span>
            </div>
            <strong className="indicador-valor">{item.valor}</strong>
            <small className="indicador-detalhe">{item.detalhe || 'Derivado dos registros desta sessão'}</small>
          </button>
        ))}
      </section>

      <section className="dashboard-grid">
        <article className="painel painel-analitico">
          <div className="painel-cabecalho">
            <h3>Progresso dos projetos</h3>
            <button className="painel-link painel-link-borda" onClick={() => navigate('/app/projetos')} type="button">Ver projetos</button>
          </div>
          {dados.projetosDoPerfil.length === 0 ? (
            <div className="painel-vazio">
              <span aria-hidden="true">▦</span>
              <strong>Nenhum projeto relacionado</strong>
              <p>O progresso será calculado quando houver projetos e etapas cadastrados nesta prévia.</p>
            </div>
          ) : (
            <div className="dashboard-projetos">
              {dados.projetosDoPerfil.slice(0, 4).map((projeto) => {
                const progresso = calcularProgressoProjeto(projeto, dados.etapas);
                return (
                  <button className="dashboard-projeto" key={projeto.id} onClick={() => navigate('/app/projetos')} type="button">
                    <span className="dashboard-projeto-cabecalho">
                      <strong>{tituloRegistro(projeto)}</strong>
                      <small>{projeto.status || 'Situação não informada'}</small>
                    </span>
                    <span className="projeto-progresso-trilha" aria-hidden="true">
                      <span style={{ width: `${progresso.percentual || 0}%` }} />
                    </span>
                    <span className="dashboard-projeto-resumo">
                      {progresso.total
                        ? `${progresso.concluidas} de ${progresso.total} etapas concluídas · ${progresso.percentual}%`
                        : 'Sem etapas registradas'}
                      {projeto.prazo && ` · prazo ${formatarData(projeto.prazo)}`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </article>

        <article className="painel painel-pendencias">
          <div className="painel-cabecalho">
            <h3>Próximas ações</h3>
          </div>
          <div className="passos-lista">
            {(acoes[papel] || acoes.estudante).map((acao, indice) => (
              <button key={acao.modulo} onClick={() => navigate(rotas[acao.modulo])} type="button">
                <span>{String(indice + 1).padStart(2, '0')}</span>
                <div>
                  <strong>{acao.texto}</strong>
                  <small>{acao.detalhe}</small>
                </div>
                <b aria-hidden="true">›</b>
              </button>
            ))}
          </div>
        </article>

        <article className="painel painel-equipes">
          <div className="painel-cabecalho">
            <h3>{papel === 'estudante' ? 'Minha equipe' : 'Equipes relacionadas'}</h3>
            <button className="painel-link painel-link-borda" onClick={() => navigate('/app/equipes')} type="button">Ver equipes</button>
          </div>
          {dados.equipesDoPerfil.length === 0 ? (
            <div className="painel-vazio painel-vazio-pequeno">
              <span aria-hidden="true">♧</span>
              <strong>Nenhuma equipe vinculada</strong>
              <p>Os vínculos serão exibidos quando forem informados nos registros da prévia.</p>
            </div>
          ) : (
            <div className="dashboard-lista-relacionada">
              {dados.equipesDoPerfil.slice(0, 4).map((equipe) => (
                <button key={equipe.id} onClick={() => navigate('/app/equipes')} type="button">
                  <span className="modulo-pessoa-avatar" aria-hidden="true">{equipe.nome.slice(0, 2).toUpperCase()}</span>
                  <span><strong>{equipe.nome}</strong><small>{equipe.curso || 'Curso não informado'} · Orientador: {equipe.orientador || 'Não informado'}</small></span>
                </button>
              ))}
            </div>
          )}
          {papel === 'estudante' && (
            <section className="dashboard-resultados">
              <h4>Resultados das propostas</h4>
              {resultadosPropostas.length === 0 ? (
                <p>Nenhum resultado de avaliação disponível para as propostas vinculadas a esta equipe.</p>
              ) : (
                resultadosPropostas.map((proposta) => (
                  <div key={proposta.id}>
                    <strong>{tituloRegistro(proposta)}</strong>
                    <span>{proposta.status}</span>
                  </div>
                ))
              )}
            </section>
          )}
        </article>

        <article className="painel painel-progresso">
          <div className="painel-cabecalho">
            <h3>Próximos prazos</h3>
            <button className="painel-link painel-link-borda" onClick={() => navigate('/app/entregas')} type="button">Ver pendências</button>
          </div>
          {dados.datasFuturas.length === 0 ? (
            <div className="painel-vazio painel-vazio-pequeno">
              <span aria-hidden="true">◷</span>
              <strong>Sem prazos informados</strong>
              <p>Datas serão listadas quando forem registradas em etapas ou entregas.</p>
            </div>
          ) : (
            <div className="dashboard-lista-prazos">
              {dados.datasFuturas.map((registro) => (
                <button key={registro.id} onClick={() => navigate(rotas[registro.projeto ? 'etapas' : 'entregas'])} type="button">
                  <span className="dashboard-prazo-data">{formatarData(registro.prazo)}</span>
                  <span><strong>{tituloRegistro(registro)}</strong><small>{registro.projeto || registro.status || 'Situação não informada'}</small></span>
                </button>
              ))}
            </div>
          )}
        </article>

        <article className="painel dashboard-atividade">
          <div className="painel-cabecalho">
            <h3>Atividades recentes</h3>
          </div>
          {dados.atividades.length === 0 ? (
            <div className="painel-vazio painel-vazio-pequeno">
              <span aria-hidden="true">◷</span>
              <strong>Sem movimentações nesta sessão</strong>
              <p>As atividades aparecerão após registros serem criados ou atualizados.</p>
            </div>
          ) : (
            <ul className="dashboard-atividade-lista">
              {dados.atividades.map((atividade) => (
                <li key={atividade.id}>
                  <span>{tituloRegistro(atividade)}</span>
                  <small>{atividade.status || 'Atualizado'} · {new Date(atividade.atualizadoEm).toLocaleString('pt-BR')}</small>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>
    </div>
  );
}

export default Dashboard;
