import Marca from './Marca';

const grupos = [
  {
    titulo: 'Visão institucional',
    itens: [
      { nome: 'Início', icone: '⌂' },
      { nome: 'Desafios públicos', icone: '△' },
      { nome: 'Propostas', icone: '▤' },
      { nome: 'Avaliação e seleção', icone: '▱' },
    ],
  },
  {
    titulo: 'Gestão e execução',
    itens: [
      { nome: 'Portfólio de projetos', icone: '▣' },
      { nome: 'Equipes', icone: '♧' },
      { nome: 'Etapas e planejamento', icone: '□' },
      { nome: 'Entregas', icone: '▣' },
    ],
  },
  {
    titulo: 'Comunidade',
    itens: [
      { nome: 'Pessoas', icone: '♧' },
      { nome: 'Consultas', icone: '⌕' },
    ],
  },
];

function Sidebar({ paginaAtual, onNavegar, perfil, onSair, onVerPerfil, className = '' }) {
  const permitidos = {
    administrador: ['Início', 'Desafios públicos', 'Propostas', 'Avaliação e seleção', 'Portfólio de projetos', 'Equipes', 'Etapas e planejamento', 'Entregas', 'Pessoas', 'Consultas'],
    representante: ['Início', 'Desafios públicos', 'Propostas', 'Portfólio de projetos', 'Consultas'],
    professor: ['Início', 'Equipes', 'Portfólio de projetos', 'Etapas e planejamento', 'Entregas', 'Consultas'],
    estudante: ['Início', 'Desafios públicos', 'Propostas', 'Portfólio de projetos', 'Equipes', 'Etapas e planejamento', 'Entregas'],
  }[perfil?.id] || ['Início'];

  return (
    <aside className={`sidebar ${className}`.trim()}>
      <div className="sidebar-logo">
        <Marca className="marca-sidebar" />
      </div>

      <nav className="sidebar-menu" aria-label="Menu principal">
        {grupos.map((grupo) => (
          grupo.itens.some((menu) => permitidos.includes(menu.nome)) && (
          <div className="sidebar-grupo" key={grupo.titulo}>
            <div className="sidebar-titulo">{grupo.titulo}</div>
            {grupo.itens
              .filter((menu) => permitidos.includes(menu.nome))
              .map((menu) => (
              <button
                key={menu.nome}
                className={`sidebar-item ${
                  paginaAtual === menu.nome ? 'ativo' : ''
                }`}
                onClick={() => onNavegar(menu.nome)}
                type="button"
              >
                <span className="sidebar-icone">{menu.icone}</span>
                <span className="sidebar-label">{menu.nome}</span>
              </button>
            ))}
          </div>
          )
        ))}
      </nav>

      <div className="sidebar-rodape">
        <div className="sidebar-usuario">
          <div className="usuario-avatar">{perfil?.sigla || 'GH'}</div>

          <div className="usuario-info">
            <strong>{perfil?.nome || 'Usuário demonstrativo'}</strong>
            <span>Acesso de demonstração</span>
          </div>

          <button
            aria-label="Ver perfil demonstrativo"
            className="usuario-menu"
            onClick={onVerPerfil}
            title="Ver perfil demonstrativo"
            type="button"
          >
            ⋯
          </button>
        </div>
        <button className="sidebar-sair" onClick={onSair} type="button">
          <span aria-hidden="true">↗</span>
          Sair
        </button>
      </div>
    </aside>
  );
}

export default Sidebar;