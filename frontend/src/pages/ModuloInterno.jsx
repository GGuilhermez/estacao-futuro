import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { useWorkspace } from '../workflow/workspaceContext';
import { aguardaPrazo, calcularProgressoProjeto, normalizar } from '../workflow/workspace';

const situacoes = {
  desafios: ['Aguardando revisão', 'Publicado', 'Encerrado', 'Cancelado'],
  propostas: ['Rascunho', 'Submetida', 'Em avaliação', 'Necessita de ajustes', 'Aprovada', 'Reprovada'],
  avaliacoes: ['Em avaliação', 'Necessita de ajustes', 'Aprovada', 'Reprovada'],
  projetos: ['Em acompanhamento', 'Concluído'],
  etapas: ['Pendente', 'Em andamento', 'Concluída'],
  entregas: ['Pendente', 'Entregue', 'Em avaliação', 'Aprovada', 'Necessita de correção'],
  pessoas: ['Ativo', 'Inativo'],
};

const configuracoes = {
  desafios: {
    titulo: 'Desafios públicos',
    descricao: 'Cadastre e acompanhe demandas públicas relacionadas ao conhecimento acadêmico.',
    etiqueta: 'GESTÃO DE DEMANDAS',
    acao: 'Novo desafio',
    busca: 'Buscar por título, descrição, setor ou situação',
    buscaCampos: ['titulo', 'descricao', 'setor', 'status'],
    filtros: ['setor'],
    dataFiltro: 'prazo',
    campos: [
      { nome: 'titulo', rotulo: 'Título do desafio', tipo: 'text', obrigatorio: true },
      { nome: 'descricao', rotulo: 'Descrição', tipo: 'textarea', obrigatorio: true },
      { nome: 'setor', rotulo: 'Secretaria ou setor', tipo: 'text', obrigatorio: true },
      { nome: 'prazo', rotulo: 'Prazo para submissão', tipo: 'date' },
      { nome: 'status', rotulo: 'Situação', tipo: 'select', opcoes: situacoes.desafios, valorInicial: 'Aguardando revisão' },
    ],
    resumoCampos: ['setor', 'prazo'],
  },
  propostas: {
    titulo: 'Propostas acadêmicas',
    descricao: 'Crie e acompanhe propostas vinculadas a desafios públicos.',
    etiqueta: 'PROPOSTAS',
    acao: 'Nova proposta',
    busca: 'Buscar por título, desafio, equipe ou situação',
    buscaCampos: ['titulo', 'desafio', 'equipe', 'status'],
    filtros: ['equipe'],
    dataFiltro: 'prazo',
    campos: [
      { nome: 'titulo', rotulo: 'Título da proposta', tipo: 'text', obrigatorio: true },
      { nome: 'desafio', rotulo: 'Desafio relacionado', tipo: 'text', obrigatorio: true },
      { nome: 'equipe', rotulo: 'Equipe responsável', tipo: 'text', obrigatorio: true },
      { nome: 'prazo', rotulo: 'Prazo de submissão', tipo: 'date' },
      { nome: 'versao', rotulo: 'Observação sobre a versão', tipo: 'textarea' },
      { nome: 'status', rotulo: 'Situação', tipo: 'select', opcoes: situacoes.propostas, valorInicial: 'Rascunho' },
    ],
    resumoCampos: ['desafio', 'equipe', 'prazo'],
  },
  avaliacoes: {
    titulo: 'Avaliação e seleção',
    descricao: 'Registre notas, justificativas e o resultado da avaliação institucional.',
    etiqueta: 'AVALIAÇÃO INSTITUCIONAL',
    acao: 'Nova avaliação',
    busca: 'Buscar por proposta, critérios ou situação',
    buscaCampos: ['proposta', 'criterios', 'justificativa', 'status'],
    filtros: [],
    dataFiltro: null,
    campos: [
      { nome: 'proposta', rotulo: 'Proposta avaliada', tipo: 'text', obrigatorio: true },
      { nome: 'criterios', rotulo: 'Critérios aplicados', tipo: 'textarea', obrigatorio: true },
      { nome: 'nota', rotulo: 'Nota final (0 a 10)', tipo: 'number', obrigatorio: true, min: 0, max: 10, step: 0.1 },
      { nome: 'justificativa', rotulo: 'Justificativa', tipo: 'textarea', obrigatorio: true },
      { nome: 'status', rotulo: 'Resultado', tipo: 'select', opcoes: situacoes.avaliacoes, valorInicial: 'Em avaliação' },
    ],
    resumoCampos: ['nota', 'status'],
  },
  projetos: {
    titulo: 'Portfólio de projetos',
    descricao: 'Acompanhe projetos, suas equipes, orientação, prazos e etapas registradas.',
    etiqueta: 'PORTFÓLIO',
    acao: 'Novo projeto',
    busca: 'Buscar por projeto, desafio, equipe, professor ou situação',
    buscaCampos: ['titulo', 'desafio', 'equipe', 'orientador', 'status'],
    filtros: ['equipe', 'orientador'],
    dataFiltro: 'prazo',
    campos: [
      { nome: 'titulo', rotulo: 'Nome do projeto', tipo: 'text', obrigatorio: true },
      { nome: 'desafio', rotulo: 'Desafio de origem', tipo: 'text' },
      { nome: 'proposta', rotulo: 'Proposta de origem', tipo: 'text' },
      { nome: 'equipe', rotulo: 'Equipe responsável', tipo: 'text' },
      { nome: 'orientador', rotulo: 'Professor orientador', tipo: 'text' },
      { nome: 'inicio', rotulo: 'Data de início', tipo: 'date' },
      { nome: 'prazo', rotulo: 'Prazo de conclusão', tipo: 'date' },
      { nome: 'status', rotulo: 'Situação', tipo: 'select', opcoes: situacoes.projetos, valorInicial: 'Em acompanhamento' },
    ],
    resumoCampos: ['desafio', 'prazo'],
  },
  equipes: {
    titulo: 'Equipes',
    descricao: 'Organize integrantes, cursos e orientação acadêmica.',
    etiqueta: 'COLABORAÇÃO',
    acao: 'Nova equipe',
    busca: 'Buscar por equipe, integrantes, curso ou professor',
    buscaCampos: ['nome', 'integrantes', 'curso', 'orientador'],
    filtros: ['curso', 'orientador'],
    dataFiltro: null,
    campos: [
      { nome: 'nome', rotulo: 'Nome da equipe', tipo: 'text', obrigatorio: true },
      { nome: 'integrantes', rotulo: 'Integrantes', tipo: 'textarea' },
      { nome: 'curso', rotulo: 'Curso', tipo: 'text' },
      { nome: 'orientador', rotulo: 'Professor orientador', tipo: 'text' },
    ],
    resumoCampos: ['integrantes', 'curso', 'orientador'],
  },
  etapas: {
    titulo: 'Etapas e planejamento',
    descricao: 'Acompanhe etapas vinculadas a projetos, responsáveis e prazos.',
    etiqueta: 'ACOMPANHAMENTO',
    acao: 'Nova etapa',
    busca: 'Buscar por etapa, projeto ou responsável',
    buscaCampos: ['titulo', 'projeto', 'responsavel', 'status'],
    filtros: ['projeto', 'responsavel'],
    dataFiltro: 'prazo',
    campos: [
      { nome: 'titulo', rotulo: 'Nome da etapa', tipo: 'text', obrigatorio: true },
      { nome: 'projeto', rotulo: 'Projeto relacionado', tipo: 'text', obrigatorio: true },
      { nome: 'responsavel', rotulo: 'Responsável', tipo: 'text' },
      { nome: 'prazo', rotulo: 'Data limite', tipo: 'date' },
      { nome: 'status', rotulo: 'Situação', tipo: 'select', opcoes: situacoes.etapas, valorInicial: 'Pendente' },
    ],
    resumoCampos: ['projeto', 'responsavel', 'prazo'],
  },
  entregas: {
    titulo: 'Entregas',
    descricao: 'Registre entregas, evidências, prazos e feedback de orientação.',
    etiqueta: 'RESULTADOS',
    acao: 'Registrar entrega',
    busca: 'Buscar por entrega, projeto, estudante ou situação',
    buscaCampos: ['titulo', 'projeto', 'responsavel', 'status'],
    filtros: ['projeto', 'responsavel', 'avaliador'],
    dataFiltro: 'prazo',
    campos: [
      { nome: 'titulo', rotulo: 'Nome da entrega', tipo: 'text', obrigatorio: true },
      { nome: 'projeto', rotulo: 'Projeto relacionado', tipo: 'text', obrigatorio: true },
      { nome: 'responsavel', rotulo: 'Estudante responsável', tipo: 'text' },
      { nome: 'avaliador', rotulo: 'Professor responsável', tipo: 'text', roles: ['professor'] },
      { nome: 'prazo', rotulo: 'Prazo', tipo: 'date' },
      { nome: 'evidencias', rotulo: 'Evidências', tipo: 'textarea' },
      { nome: 'feedback', rotulo: 'Feedback do professor', tipo: 'textarea', roles: ['professor'] },
      { nome: 'status', rotulo: 'Situação', tipo: 'select', opcoes: situacoes.entregas, valorInicial: 'Pendente' },
    ],
    resumoCampos: ['projeto', 'responsavel', 'prazo'],
  },
  pessoas: {
    titulo: 'Usuários',
    descricao: 'Gerencie os perfis oficiais e as informações de atuação informadas.',
    etiqueta: 'ADMINISTRAÇÃO',
    acao: 'Novo usuário',
    busca: 'Buscar por nome, perfil, curso, setor ou situação',
    buscaCampos: ['nome', 'perfil', 'descricao', 'area', 'instituicao', 'curso', 'setor', 'status'],
    filtros: ['perfil', 'curso', 'setor'],
    dataFiltro: null,
    campos: [
      { nome: 'nome', rotulo: 'Nome completo', tipo: 'text', obrigatorio: true },
      {
        nome: 'perfil',
        rotulo: 'Perfil de acesso',
        tipo: 'select',
        obrigatorio: true,
        opcoes: ['Administrador institucional', 'Representante público', 'Professor', 'Estudante'],
      },
      { nome: 'descricao', rotulo: 'Descrição pessoal ou profissional', tipo: 'textarea' },
      { nome: 'area', rotulo: 'Área de atuação ou interesse', tipo: 'text' },
      { nome: 'instituicao', rotulo: 'Instituição ou contexto informado', tipo: 'text' },
      { nome: 'curso', rotulo: 'Curso', tipo: 'text', perfis: ['Professor', 'Estudante'] },
      { nome: 'setor', rotulo: 'Secretaria ou setor', tipo: 'text', perfis: ['Representante público'] },
      { nome: 'status', rotulo: 'Situação da conta', tipo: 'select', opcoes: situacoes.pessoas, valorInicial: 'Ativo' },
    ],
    resumoCampos: ['perfil', 'area', 'curso', 'setor', 'status'],
  },
  consultas: {
    titulo: 'Consultas',
    descricao: 'Consulte os registros disponíveis nesta prévia.',
    etiqueta: 'CONSULTAS',
    acao: '',
    busca: 'Buscar nos registros disponíveis',
    buscaCampos: [],
    filtros: [],
    dataFiltro: null,
    campos: [],
    resumoCampos: [],
  },
};

const nomesModulos = {
  desafios: 'Desafios públicos',
  propostas: 'Propostas acadêmicas',
  avaliacoes: 'Avaliações',
  projetos: 'Projetos',
  equipes: 'Equipes',
  etapas: 'Etapas',
  entregas: 'Entregas',
  pessoas: 'Usuários',
};

function iniciais(nome = '') {
  return nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase() || '')
    .join('');
}

function nomesIntegrantes(valor = '') {
  return String(valor)
    .split(/[\n,;]+/)
    .map((nome) => nome.trim())
    .filter(Boolean);
}

function situacaoPrazo(registro) {
  if (!registro.prazo || !aguardaPrazo(registro.status)) return null;
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const prazo = new Date(`${registro.prazo}T00:00:00`);
  const dias = Math.ceil((prazo - hoje) / 86400000);
  if (dias < 0) return { texto: 'Prazo vencido', classe: 'vencido' };
  if (dias <= 7) return { texto: dias === 0 ? 'Prazo hoje' : `Prazo em ${dias} dia(s)`, classe: 'proximo' };
  return null;
}

function classeStatus(status) {
  const valor = normalizar(status);
  if (['aprovada', 'publicado', 'concluida', 'concluido', 'ativo', 'entregue'].includes(valor)) return 'status-positivo';
  if (['reprovada', 'cancelado', 'inativo', 'necessita de ajustes', 'necessita de correcao'].includes(valor)) return 'status-atencao';
  if (['em avaliacao', 'em andamento', 'submetida', 'aguardando revisao', 'pendente'].includes(valor)) return 'status-processo';
  return 'status-neutro';
}

function criarValoresVazios(campos) {
  return Object.fromEntries(
    campos.map((campo) => [campo.nome, campo.valorInicial || '']),
  );
}

function protegerCsv(valor) {
  const texto = String(valor ?? '');
  const seguro = /^[\s]*[=+\-@]/.test(texto) ? `'${texto}` : texto;
  return `"${seguro.replaceAll('"', '""')}"`;
}

function ModuloInterno({ modulo }) {
  const navigate = useNavigate();
  const { perfil } = useAuth();
  const { registros, criarRegistro, atualizarRegistro } = useWorkspace();
  const configuracao = configuracoes[modulo] || configuracoes.desafios;
  const ehConsulta = modulo === 'consultas';
  const [busca, setBusca] = useState('');
  const [statusSelecionados, setStatusSelecionados] = useState([]);
  const [filtrosSecundarios, setFiltrosSecundarios] = useState({});
  const [dataInicial, setDataInicial] = useState('');
  const [dataFinal, setDataFinal] = useState('');
  const [ordenacao, setOrdenacao] = useState('recentes');
  const [pagina, setPagina] = useState(1);
  const [modal, setModal] = useState(null);
  const [detalhe, setDetalhe] = useState(null);
  const [detalheModulo, setDetalheModulo] = useState(modulo);
  const [erro, setErro] = useState('');
  const tamanhoPagina = 8;

  const podeGerenciar =
    perfil?.id === 'administrador' ||
    (perfil?.id === 'representante' && ['desafios', 'projetos'].includes(modulo)) ||
    (perfil?.id === 'professor' && ['equipes', 'etapas', 'entregas'].includes(modulo)) ||
    (perfil?.id === 'estudante' && ['propostas', 'equipes', 'entregas'].includes(modulo));

  function rotuloCampo(chave, registro = null) {
    const configRegistro = configuracoes[
      registro?.moduloRegistro || (registro === detalhe ? detalheModulo : modulo)
    ];
    return configRegistro?.campos.find((campo) => campo.nome === chave)?.rotulo
      || configuracao.campos.find((campo) => campo.nome === chave)?.rotulo
      || (chave === 'tipoRegistro' ? 'Tipo de registro' : chave);
  }

  function abrirDetalhe(registro, tipoModulo = modulo) {
    setDetalheModulo(registro?.moduloRegistro || tipoModulo);
    setDetalhe(registro);
  }

  function pessoaRelacionada(nome) {
    if (!nome) return null;
    const pessoa = registros.pessoas.find(
      (item) => normalizar(item.nome) === normalizar(nome),
    );
    const identificacao = pessoa?.perfil
      ? `${pessoa.perfil}${pessoa.curso ? ` · ${pessoa.curso}` : ''}${pessoa.setor ? ` · ${pessoa.setor}` : ''}`
      : 'Perfil não informado nesta prévia';
    const conteudo = (
      <>
        <span className="modulo-pessoa-avatar" aria-hidden="true">{iniciais(nome)}</span>
        <span className="modulo-pessoa-relacionada-texto">
          <strong>{nome}</strong>
          <small>{identificacao}</small>
        </span>
      </>
    );
    return pessoa ? (
      <button
        className="modulo-pessoa-relacionada"
        key={`${nome}-${pessoa.id}`}
        onClick={() => abrirDetalhe(pessoa, 'pessoas')}
        type="button"
      >
        {conteudo}
      </button>
    ) : (
      <span className="modulo-pessoa-relacionada modulo-pessoa-sem-perfil" key={nome}>
        {conteudo}
      </span>
    );
  }

  function equipeRelacionada(nome) {
    if (!nome) return null;
    const equipe = registros.equipes.find(
      (item) => normalizar(item.nome) === normalizar(nome),
    );
    const textoSecundario = equipe
      ? [equipe.curso, nomesIntegrantes(equipe.integrantes).join(', ')].filter(Boolean).join(' · ')
      : 'Equipe não cadastrada nesta prévia';
    const conteudo = (
      <>
        <span className="modulo-pessoa-avatar" aria-hidden="true">{iniciais(nome)}</span>
        <span className="modulo-pessoa-relacionada-texto">
          <strong>{nome}</strong>
          <small>{textoSecundario}</small>
        </span>
      </>
    );
    return equipe ? (
      <button
        className="modulo-pessoa-relacionada"
        key={`${nome}-${equipe.id}`}
        onClick={() => abrirDetalhe(equipe, 'equipes')}
        type="button"
      >
        {conteudo}
      </button>
    ) : (
      <span className="modulo-pessoa-relacionada modulo-pessoa-sem-perfil" key={nome}>
        {conteudo}
      </span>
    );
  }

  const registrosModulo = useMemo(
    () => ehConsulta
      ? Object.entries(registros).flatMap(([chaveModulo, lista]) =>
          lista.map((registro) => ({
            ...registro,
            moduloRegistro: chaveModulo,
            tipoRegistro: nomesModulos[chaveModulo],
          })),
        )
      : registros[modulo] || [],
    [ehConsulta, modulo, registros],
  );

  const statusDisponiveis = ehConsulta
    ? [...new Set(registrosModulo.map((registro) => registro.status).filter(Boolean))]
    : situacoes[modulo] || [];

  const camposFiltro = useMemo(
    () => ehConsulta ? ['tipoRegistro', 'setor', 'curso'] : configuracao.filtros || [],
    [ehConsulta, configuracao],
  );

  const opcoesFiltros = useMemo(() => {
    return Object.fromEntries(
      camposFiltro.map((campo) => [
        campo,
        [...new Set(registrosModulo.map((registro) => registro[campo]).filter(Boolean))]
          .sort((a, b) => String(a).localeCompare(String(b), 'pt-BR')),
      ]),
    );
  }, [camposFiltro, registrosModulo]);

  const registrosFiltrados = registrosModulo.filter((registro) => {
    const camposBusca = ehConsulta
      ? ['titulo', 'nome', 'descricao', 'setor', 'curso', 'equipe', 'projeto', 'status', 'tipoRegistro']
      : configuracao.buscaCampos;
    const atendeBusca = !busca.trim() || camposBusca.some((campo) =>
      normalizar(registro[campo]).includes(normalizar(busca)),
    );
    const atendeStatus = !statusSelecionados.length || statusSelecionados.includes(registro.status);
    const atendeFiltros = camposFiltro.every((campo) =>
      !filtrosSecundarios[campo] || registro[campo] === filtrosSecundarios[campo],
    );
    const campoData = ehConsulta ? 'criadoEm' : configuracao.dataFiltro;
    const dataRegistro = campoData
      ? String(registro[campoData] || '').slice(0, 10)
      : '';
    const atendeDataInicial = !dataInicial || Boolean(dataRegistro && dataRegistro >= dataInicial);
    const atendeDataFinal = !dataFinal || Boolean(dataRegistro && dataRegistro <= dataFinal);
    return atendeBusca && atendeStatus && atendeFiltros && atendeDataInicial && atendeDataFinal;
  });

  const registrosOrdenados = [...registrosFiltrados].sort((a, b) => {
    if (ordenacao === 'nome') {
      return String(a.titulo || a.nome || '').localeCompare(String(b.titulo || b.nome || ''), 'pt-BR');
    }
    if (ordenacao === 'prazo') {
      return String(a.prazo || '9999-12-31').localeCompare(String(b.prazo || '9999-12-31'));
    }
    return String(b.atualizadoEm || '').localeCompare(String(a.atualizadoEm || ''));
  });

  const totalPaginas = Math.max(1, Math.ceil(registrosOrdenados.length / tamanhoPagina));
  const paginaAtual = Math.min(pagina, totalPaginas);
  const registrosVisiveis = registrosOrdenados.slice(
    (paginaAtual - 1) * tamanhoPagina,
    paginaAtual * tamanhoPagina,
  );

  function limparFiltros() {
    setBusca('');
    setStatusSelecionados([]);
    setFiltrosSecundarios({});
    setDataInicial('');
    setDataFinal('');
    setOrdenacao('recentes');
    setPagina(1);
  }

  function alterarFiltroStatus(status) {
    setStatusSelecionados((atuais) =>
      atuais.includes(status)
        ? atuais.filter((item) => item !== status)
        : [...atuais, status],
    );
    setPagina(1);
  }

  function abrirNovo() {
    setErro('');
    setModal({ modo: 'novo', id: null, valores: criarValoresVazios(configuracao.campos) });
  }

  function abrirEdicao(registro) {
    setErro('');
    setDetalhe(null);
    setModal({ modo: 'editar', id: registro.id, valores: { ...registro } });
  }

  function alterarCampo(nome, valor) {
    setModal((atual) => ({ ...atual, valores: { ...atual.valores, [nome]: valor } }));
  }

  function opcoesStatus() {
    if (modulo === 'desafios' && perfil?.id === 'representante') return ['Aguardando revisão'];
    if (modulo === 'propostas' && perfil?.id === 'estudante') {
      return modal?.modo === 'editar' && normalizar(modal.valores.status) === 'necessita de ajustes'
        ? ['Necessita de ajustes', 'Submetida']
        : ['Rascunho', 'Submetida'];
    }
    if (modulo === 'projetos' && perfil?.id === 'representante') return ['Em acompanhamento'];
    if (modulo === 'entregas' && perfil?.id !== 'professor') return ['Pendente', 'Entregue'];
    return situacoes[modulo] || [];
  }

  function podeEditarRegistro(registro) {
    if (!podeGerenciar || ehConsulta) return false;
    if (perfil?.id === 'estudante' && modulo === 'propostas') {
      return ['rascunho', 'necessita de ajustes'].includes(normalizar(registro.status));
    }
    if (perfil?.id === 'estudante' && modulo === 'entregas') {
      return ['pendente', 'necessita de correcao'].includes(normalizar(registro.status));
    }
    if (perfil?.id === 'representante' && modulo === 'desafios') {
      return normalizar(registro.status) === 'aguardando revisao';
    }
    return true;
  }

  function salvar(evento) {
    evento.preventDefault();
    const camposAtivos = configuracao.campos.filter(
      (campo) =>
        (!campo.perfis || campo.perfis.includes(modal.valores.perfil)) &&
        (!campo.roles || campo.roles.includes(perfil?.id)),
    );
    const campoObrigatorioVazio = camposAtivos.find(
      (campo) => campo.obrigatorio && !String(modal.valores[campo.nome] || '').trim(),
    );
    if (campoObrigatorioVazio) {
      setErro(`Informe ${campoObrigatorioVazio.rotulo.toLowerCase()}.`);
      return;
    }

    if (modulo === 'avaliacoes') {
      const nota = Number(modal.valores.nota);
      if (!Number.isFinite(nota) || nota < 0 || nota > 10) {
        setErro('Informe uma nota entre 0 e 10.');
        return;
      }
    }

    const valores = Object.fromEntries(
      camposAtivos.map((campo) => [campo.nome, String(modal.valores[campo.nome] || '').trim()]),
    );
    if (modal.modo === 'editar') atualizarRegistro(modulo, modal.id, valores);
    else criarRegistro(modulo, valores);
    setErro('');
    setModal(null);
  }

  function exportarCsv() {
    const cabecalhos = ['Tipo', 'Nome ou título', 'Situação', 'Setor', 'Curso', 'Prazo'];
    const linhas = registrosOrdenados.map((registro) => [
      ehConsulta ? registro.tipoRegistro : configuracao.titulo,
      registro.titulo || registro.nome || '',
      registro.status || '',
      registro.setor || '',
      registro.curso || '',
      registro.prazo || '',
    ]);
    const csv = [cabecalhos, ...linhas]
      .map((linha) => linha.map(protegerCsv).join(';'))
      .join('\r\n');
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'consulta-estacao-futuro.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  const filtrosAtivos =
    Boolean(busca.trim()) ||
    statusSelecionados.length > 0 ||
    Object.values(filtrosSecundarios).some(Boolean) ||
    Boolean(dataInicial || dataFinal);

  function dataFormatada(valor) {
    if (!valor) return '';
    const data = new Date(`${valor}T00:00:00`);
    return Number.isNaN(data.getTime()) ? valor : data.toLocaleDateString('pt-BR');
  }

  return (
    <div className="pagina-modulo-institucional">
      <header className="modulo-cabecalho">
        <div>
          <span className="modulo-etiqueta">{configuracao.etiqueta}</span>
          <h2>{ehConsulta ? 'Consultas' : configuracao.titulo}</h2>
          <p>{ehConsulta ? 'Consulte os registros disponíveis nesta prévia por período, módulo, setor, curso e situação.' : configuracao.descricao}</p>
        </div>
        <div className="modulo-acoes">
          <button className="botao-voltar" onClick={() => navigate('/app/dashboard')} type="button">
            Voltar ao painel
          </button>
          {ehConsulta && (
            <button className="modulo-exportar" onClick={exportarCsv} type="button" disabled={!registrosOrdenados.length}>
              Exportar CSV
            </button>
          )}
          {podeGerenciar && !ehConsulta && (
            <button className="modulo-botao-adicionar" onClick={abrirNovo} type="button">
              <span aria-hidden="true">+</span> {configuracao.acao}
            </button>
          )}
        </div>
      </header>

      <section className="modulo-metricas" aria-label="Resumo dos resultados">
        <article>
          <span>Resultados encontrados</span>
          <strong>{registrosFiltrados.length}</strong>
        </article>
        <article>
          <span>{ehConsulta ? 'Registros disponíveis' : 'Registros neste módulo'}</span>
          <strong>{registrosModulo.length}</strong>
        </article>
      </section>

      <section className="modulo-listagem">
        <div className="modulo-listagem-cabecalho">
          <div>
            <h3>{ehConsulta ? 'Registros disponíveis para consulta' : 'Registros cadastrados'}</h3>
            <p>Os registros desta prévia existem somente enquanto esta sessão estiver aberta.</p>
          </div>
          <div className="modulo-filtros">
            <input
              aria-label="Buscar registros"
              onChange={(evento) => {
                setBusca(evento.target.value);
                setPagina(1);
              }}
              placeholder={ehConsulta ? 'Buscar nos registros...' : configuracao.busca}
              type="search"
              value={busca}
            />
            {camposFiltro.map((campo) => (
              <select
                aria-label={`Filtrar por ${rotuloCampo(campo) || campo}`}
                key={campo}
                onChange={(evento) => {
                  setFiltrosSecundarios((atuais) => ({ ...atuais, [campo]: evento.target.value }));
                  setPagina(1);
                }}
                value={filtrosSecundarios[campo] || ''}
              >
                <option value="">Todos: {rotuloCampo(campo) || 'tipo'}</option>
                {opcoesFiltros[campo]?.map((opcao) => <option key={opcao} value={opcao}>{opcao}</option>)}
              </select>
            ))}
            {statusDisponiveis.length > 0 && (
              <details className="modulo-status-filtro">
                <summary>Situação{statusSelecionados.length ? ` (${statusSelecionados.length})` : ''}</summary>
                <div className="modulo-status-opcoes">
                  {statusDisponiveis.map((status) => (
                    <label key={status}>
                      <input
                        checked={statusSelecionados.includes(status)}
                        onChange={() => alterarFiltroStatus(status)}
                        type="checkbox"
                      />
                      {status}
                    </label>
                  ))}
                </div>
              </details>
            )}
            {(configuracao.dataFiltro || ehConsulta) && (
              <div className="modulo-filtro-periodo" aria-label="Filtrar por período">
                <label>
                  De
                  <input aria-label="Data inicial" onChange={(evento) => { setDataInicial(evento.target.value); setPagina(1); }} type="date" value={dataInicial} />
                </label>
                <label>
                  Até
                  <input aria-label="Data final" onChange={(evento) => { setDataFinal(evento.target.value); setPagina(1); }} type="date" value={dataFinal} />
                </label>
              </div>
            )}
            <select
              aria-label="Ordenar registros"
              onChange={(evento) => setOrdenacao(evento.target.value)}
              value={ordenacao}
            >
              <option value="recentes">Mais recentes</option>
              <option value="nome">Nome</option>
              {(configuracao.dataFiltro || ehConsulta) && <option value="prazo">Prazo</option>}
            </select>
            {filtrosAtivos && (
              <button className="modulo-limpar-filtros" onClick={limparFiltros} type="button">
                Limpar filtros
              </button>
            )}
          </div>
        </div>

        <div className="modulo-contagem" aria-live="polite">
          {registrosFiltrados.length} {registrosFiltrados.length === 1 ? 'resultado' : 'resultados'}
          {filtrosAtivos ? ' com os filtros atuais' : ''}
        </div>

        {filtrosAtivos && (
          <div className="modulo-filtros-ativos" aria-label="Filtros ativos">
            {busca.trim() && <span>Busca: {busca.trim()}</span>}
            {statusSelecionados.map((status) => <span key={status}>Situação: {status}</span>)}
            {Object.entries(filtrosSecundarios).filter(([, valor]) => valor).map(([campo, valor]) => (
              <span key={campo}>{rotuloCampo(campo) || 'Tipo'}: {valor}</span>
            ))}
            {dataInicial && <span>De: {dataFormatada(dataInicial)}</span>}
            {dataFinal && <span>Até: {dataFormatada(dataFinal)}</span>}
          </div>
        )}

        {registrosVisiveis.length === 0 ? (
          <div className="modulo-vazio">
            <span aria-hidden="true">▤</span>
            <strong>{registrosModulo.length ? 'Nenhum resultado para estes filtros' : 'Nenhum registro disponível'}</strong>
            <p>
              {registrosModulo.length
                ? 'Ajuste os termos de busca ou limpe os filtros para ver outros resultados.'
                : ehConsulta
                  ? 'As consultas refletem somente os registros criados nesta prévia; nenhum dado demonstrativo foi inventado.'
                  : podeGerenciar
                    ? 'Cadastre um registro para iniciar o acompanhamento nesta prévia local.'
                    : 'Ainda não há registros disponíveis para este perfil.'}
            </p>
            {registrosModulo.length > 0 && filtrosAtivos && (
              <button type="button" onClick={limparFiltros}>Limpar filtros</button>
            )}
            {podeGerenciar && !ehConsulta && registrosModulo.length === 0 && (
              <button type="button" onClick={abrirNovo}>Adicionar primeiro registro</button>
            )}
          </div>
        ) : (
          <div className={`modulo-registros${modulo === 'pessoas' ? ' modulo-registros-pessoas' : ''}`}>
            {registrosVisiveis.map((registro) => {
              const statusPrazo = situacaoPrazo(registro);
              const progresso = modulo === 'projetos'
                ? calcularProgressoProjeto(registro, registros.etapas)
                : null;
              const titulo = ehConsulta
                ? registro.titulo || registro.nome || 'Registro sem título'
                : registro.titulo || registro.nome || registro.proposta || 'Registro local';
              const equipeDoProjeto = modulo === 'projetos'
                ? registros.equipes.find((equipe) => normalizar(equipe.nome) === normalizar(registro.equipe))
                : null;

              return (
                <article className={`modulo-registro${modulo === 'pessoas' ? ' modulo-registro-pessoa' : ''}`} key={registro.id}>
                  {modulo === 'pessoas' && <span className="modulo-pessoa-avatar" aria-hidden="true">{iniciais(registro.nome)}</span>}
                  <div className="modulo-registro-conteudo">
                    <div className="modulo-registro-etiquetas">
                      {ehConsulta && <span className="modulo-tipo-registro">{registro.tipoRegistro}</span>}
                      {modulo === 'pessoas' && registro.perfil && <span className="modulo-perfil-registro">{registro.perfil}</span>}
                      {registro.status && <span className={`modulo-registro-status ${classeStatus(registro.status)}`}>{registro.status}</span>}
                    </div>
                    <h4>{titulo}</h4>
                    {modulo === 'pessoas' && registro.descricao && <p className="modulo-pessoa-descricao">{registro.descricao}</p>}
                    {configuracao.resumoCampos?.map((campo) => registro[campo] && (
                      <p className="modulo-registro-resumo" key={campo}>
                        <strong>{rotuloCampo(campo, registro)}:</strong> {campo === 'prazo' ? dataFormatada(registro[campo]) : registro[campo]}
                      </p>
                    ))}
                    {modulo === 'equipes' && nomesIntegrantes(registro.integrantes).length > 0 && (
                      <div className="modulo-pessoas-vinculadas">
                        <small>Integrantes</small>
                        <div>{nomesIntegrantes(registro.integrantes).map((nome) => pessoaRelacionada(nome))}</div>
                      </div>
                    )}
                    {modulo === 'projetos' && (
                      <div className="modulo-pessoas-vinculadas">
                        {registro.equipe && <><small>Equipe responsável</small><div>{equipeRelacionada(registro.equipe)}</div></>}
                        {registro.orientador && <><small>Professor orientador</small><div>{pessoaRelacionada(registro.orientador)}</div></>}
                        {equipeDoProjeto?.integrantes && (
                          <>
                            <small>Participantes relacionados</small>
                            <div>{nomesIntegrantes(equipeDoProjeto.integrantes).map((nome) => pessoaRelacionada(nome))}</div>
                          </>
                        )}
                      </div>
                    )}
                    {modulo === 'entregas' && (
                      <div className="modulo-pessoas-vinculadas">
                        {registro.responsavel && <><small>Estudante responsável</small><div>{pessoaRelacionada(registro.responsavel)}</div></>}
                        {registro.avaliador && <><small>Professor responsável</small><div>{pessoaRelacionada(registro.avaliador)}</div></>}
                      </div>
                    )}
                    {statusPrazo && <span className={`modulo-aviso-prazo ${statusPrazo.classe}`}>{statusPrazo.texto}</span>}
                    {modulo === 'projetos' && progresso && (
                      <div className="projeto-progresso">
                        <div className="projeto-progresso-legenda">
                          <span>Etapas</span>
                          <strong>{progresso.percentual === null ? 'Sem etapas registradas' : `${progresso.percentual}%`}</strong>
                        </div>
                        {progresso.percentual !== null && (
                          <div
                            aria-label={`${progresso.percentual}% das etapas concluídas`}
                            aria-valuemax="100"
                            aria-valuemin="0"
                            aria-valuenow={progresso.percentual}
                            className="projeto-progresso-trilha"
                            role="progressbar"
                          >
                            <span style={{ width: `${progresso.percentual}%` }} />
                          </div>
                        )}
                        {progresso.total > 0 && (
                          <small>{progresso.concluidas} concluídas · {progresso.pendentes} pendentes</small>
                        )}
                      </div>
                    )}
                  </div>
                  <button className="modulo-registro-detalhes" type="button" onClick={() => abrirDetalhe(registro)}>
                    Ver detalhes <span aria-hidden="true">→</span>
                  </button>
                </article>
              );
            })}
          </div>
        )}

        {registrosFiltrados.length > tamanhoPagina && (
          <nav className="modulo-paginacao" aria-label="Paginação dos registros">
            <button disabled={paginaAtual <= 1} onClick={() => setPagina((atual) => Math.max(1, atual - 1))} type="button">
              Anterior
            </button>
            <span>Página {paginaAtual} de {totalPaginas}</span>
            <button disabled={paginaAtual >= totalPaginas} onClick={() => setPagina((atual) => Math.min(totalPaginas, atual + 1))} type="button">
              Próxima
            </button>
          </nav>
        )}
      </section>

      {modal && (
        <div className="modal-fundo" role="presentation" onMouseDown={() => setModal(null)}>
          <section className="modal-institucional" role="dialog" aria-modal="true" aria-labelledby="modal-titulo" onMouseDown={(evento) => evento.stopPropagation()}>
            <button className="modal-fechar" aria-label="Fechar" onClick={() => setModal(null)} type="button">×</button>
            <span className="modal-etiqueta">PRÉVIA LOCAL</span>
            <h3 id="modal-titulo">{modal.modo === 'editar' ? 'Atualizar registro' : configuracao.acao}</h3>
            <form className="modal-formulario" onSubmit={salvar}>
              {configuracao.campos
                .filter((campo) =>
                  (!campo.perfis || (modal.valores.perfil && campo.perfis.includes(modal.valores.perfil))) &&
                  (!campo.roles || campo.roles.includes(perfil?.id)),
                )
                .map((campo) => (
                  <label key={campo.nome}>
                    {campo.rotulo}{campo.obrigatorio ? ' *' : ''}
                    {campo.tipo === 'textarea' ? (
                      <textarea
                        onChange={(evento) => alterarCampo(campo.nome, evento.target.value)}
                        required={campo.obrigatorio}
                        rows="3"
                        value={modal.valores[campo.nome] || ''}
                      />
                    ) : campo.tipo === 'select' ? (
                      <select
                        onChange={(evento) => {
                          alterarCampo(campo.nome, evento.target.value);
                          if (campo.nome === 'perfil') {
                            setModal((atual) => ({
                              ...atual,
                              valores: { ...atual.valores, [campo.nome]: evento.target.value, curso: '', setor: '' },
                            }));
                          }
                        }}
                        required={campo.obrigatorio}
                        disabled={campo.nome === 'status' && !opcoesStatus().includes(modal.valores.status)}
                        value={modal.valores[campo.nome] || ''}
                      >
                        <option value="">Selecione</option>
                        {(campo.nome === 'status' ? opcoesStatus() : campo.opcoes).map((opcao) => <option key={opcao} value={opcao}>{opcao}</option>)}
                      </select>
                    ) : (
                      <input
                        max={campo.max}
                        min={campo.min}
                        placeholder={campo.placeholder}
                        required={campo.obrigatorio}
                        step={campo.step}
                        type={campo.tipo}
                        onChange={(evento) => alterarCampo(campo.nome, evento.target.value)}
                        value={modal.valores[campo.nome] || ''}
                      />
                    )}
                  </label>
                ))}
              {erro && <p className="modal-aviso modal-aviso-erro" role="alert">{erro}</p>}
              <p className="modal-aviso">As alterações ficam somente na memória desta sessão de demonstração e não são enviadas ao servidor.</p>
              <div className="modal-acoes">
                <button className="modal-cancelar" onClick={() => setModal(null)} type="button">Cancelar</button>
                <button className="modal-confirmar" type="submit">{modal.modo === 'editar' ? 'Salvar alterações' : 'Salvar nesta prévia'}</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {detalhe && (
        <div className="modal-fundo" role="presentation" onMouseDown={() => setDetalhe(null)}>
          <section className="modal-institucional modal-detalhe" role="dialog" aria-modal="true" aria-labelledby="detalhe-titulo" onMouseDown={(evento) => evento.stopPropagation()}>
            <button className="modal-fechar" aria-label="Fechar" onClick={() => setDetalhe(null)} type="button">×</button>
            <span className="modal-etiqueta">{detalheModulo === 'pessoas' ? 'PERFIL DE USUÁRIO' : 'DETALHES DO REGISTRO'}</span>
            <h3 id="detalhe-titulo">{detalhe.titulo || detalhe.nome || detalhe.proposta || 'Registro local'}</h3>
            {detalhe.status && <span className={`modulo-registro-status ${classeStatus(detalhe.status)}`}>{detalhe.status}</span>}
            {detalheModulo === 'pessoas' && (
              <div className="perfil-detalhe-identidade">
                <span className="modulo-pessoa-avatar" aria-hidden="true">{iniciais(detalhe.nome)}</span>
                <div>
                  <strong>{detalhe.nome}</strong>
                  <span>{detalhe.perfil || 'Perfil não informado'}</span>
                </div>
              </div>
            )}
            {detalheModulo === 'projetos' && (() => {
              const progresso = calcularProgressoProjeto(detalhe, registros.etapas);
              return (
                <section className="perfil-projeto-etapas">
                  <h4>Acompanhamento por etapas</h4>
                  <p>
                    {progresso.total
                      ? `${progresso.concluidas} concluídas · ${progresso.pendentes} pendentes · ${progresso.percentual}%`
                      : 'Ainda não há etapas vinculadas a este projeto.'}
                  </p>
                  {progresso.proximasEtapas.map((etapa) => (
                    <div key={etapa.id}>
                      <strong>{etapa.titulo}</strong>
                      <span>{etapa.status} · prazo {dataFormatada(etapa.prazo)}</span>
                    </div>
                  ))}
                </section>
              );
            })()}
            <div className="modal-detalhes">
              {Object.entries(detalhe)
                .filter(([chave, valor]) =>
                  !['id', 'criadoEm', 'atualizadoEm', 'email', 'moduloRegistro'].includes(chave) &&
                  valor !== '' && valor != null &&
                  !(detalheModulo === 'pessoas' && ['nome', 'perfil'].includes(chave)),
                )
                .map(([chave, valor]) => (
                  <p key={chave}>
                    <span>{rotuloCampo(chave, detalhe)}</span>
                    <strong>{chave === 'prazo' || chave === 'inicio' ? dataFormatada(valor) : String(valor)}</strong>
                  </p>
                ))}
            </div>
            <div className="modal-acoes">
              {detalheModulo === modulo && podeEditarRegistro(detalhe) && (
                <button className="modal-cancelar" onClick={() => abrirEdicao(detalhe)} type="button">Editar registro</button>
              )}
              <button className="modal-confirmar" onClick={() => setDetalhe(null)} type="button">Fechar</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default ModuloInterno;
