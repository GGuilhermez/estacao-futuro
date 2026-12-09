function Header({
  paginaAtual,
  perfil,
  onSair,
  perfilAberto,
  onVerPerfil,
  onFecharPerfil,
}) {
  return (
    <>
      <header className="header">
        <div className="header-titulo">
          <span className="header-breadcrumb">
            <small>ESTAÇÃO FUTURO</small>
            <strong>{paginaAtual}</strong>
          </span>
          <h1>{paginaAtual}</h1>
          <p>Estação Futuro / {paginaAtual}</p>
        </div>

        <div className="header-acoes">
          <span className="header-selo-demonstracao">Ambiente demonstrativo</span>
          <button
            aria-expanded={perfilAberto}
            aria-haspopup="dialog"
            className="header-perfil-trigger"
            onClick={onVerPerfil}
            type="button"
          >
            <span className="header-avatar">{perfil?.sigla || 'EF'}</span>
            <span className="header-perfil-info">
              <strong>{perfil?.nome || 'Usuário demonstrativo'}</strong>
              <span>{perfil?.nome || 'Perfil demonstrativo'}</span>
            </span>
            <span aria-hidden="true" className="header-seta">⌄</span>
          </button>
          <button className="header-sair" onClick={onSair} type="button">
            Sair
          </button>
        </div>
      </header>

      {perfilAberto && (
        <div className="modal-fundo" role="presentation" onMouseDown={onFecharPerfil}>
          <section
            aria-labelledby="perfil-demonstrativo-titulo"
            aria-modal="true"
            className="modal-institucional perfil-modal"
            onMouseDown={(evento) => evento.stopPropagation()}
            role="dialog"
          >
            <button aria-label="Fechar" className="modal-fechar" onClick={onFecharPerfil} type="button">×</button>
            <span className="modal-etiqueta">PERFIL DE DEMONSTRAÇÃO</span>
            <div className="perfil-modal-cabecalho">
              <span className="header-avatar perfil-modal-avatar">{perfil?.sigla || 'EF'}</span>
              <div>
                <h2 id="perfil-demonstrativo-titulo">{perfil?.nome || 'Usuário demonstrativo'}</h2>
                <p>{perfil?.responsabilidade || 'Perfil de acesso demonstrativo.'}</p>
              </div>
            </div>
            <dl className="perfil-modal-dados">
              <div>
                <dt>Nome informado</dt>
                <dd>{perfil?.nome || 'Não informado'}</dd>
              </div>
              <div>
                <dt>Perfil de acesso</dt>
                <dd>{perfil?.nome || 'Não informado'}</dd>
              </div>
              <div>
                <dt>Área de atuação</dt>
                <dd>{perfil?.area || 'Não informada'}</dd>
              </div>
              <div>
                <dt>Curso ou setor</dt>
                <dd>{perfil?.curso || perfil?.setor || 'Não informado'}</dd>
              </div>
              <div>
                <dt>Instituição ou contexto</dt>
                <dd>{perfil?.instituicao || 'Não informado'}</dd>
              </div>
              <div>
                <dt>Situação</dt>
                <dd>Sessão demonstrativa ativa</dd>
              </div>
            </dl>
            <p className="perfil-modal-aviso">
              Dados pessoais e descrições individuais não foram fornecidos nesta demonstração.
            </p>
            <div className="modal-acoes">
              <button className="modal-confirmar" onClick={onFecharPerfil} type="button">Fechar perfil</button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

export default Header;
