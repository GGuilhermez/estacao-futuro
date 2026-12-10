import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useState } from 'react';

import Sidebar from '../Sidebar';
import Header from '../Header';
import { useAuth } from '../../auth/useAuth';

const nomesDosModulos = {
  dashboard: 'Início',
  secretarias: 'Secretarias',
  desafios: 'Desafios públicos',
  propostas: 'Propostas',
  avaliacoes: 'Avaliação e seleção',
  projetos: 'Portfólio de projetos',
  equipes: 'Equipes',
  etapas: 'Etapas e planejamento',
  entregas: 'Entregas',
  pessoas: 'Pessoas',
  consultas: 'Consultas',
};

function Layout() {
  const navigate = useNavigate();
  const { perfil, sair } = useAuth();
  const [menuMobileAberto, setMenuMobileAberto] = useState(false);
  const [perfilAberto, setPerfilAberto] = useState(false);
  const location = useLocation();
  const modulo = location.pathname.split('/').filter(Boolean).pop();
  const paginaAtual = nomesDosModulos[modulo] || 'Módulo';

  function navegar(nome) {
    const rotas = {
      Início: 'dashboard',
      Secretarias: 'secretarias',
      'Desafios públicos': 'desafios',
      Propostas: 'propostas',
      'Avaliação e seleção': 'avaliacoes',
      'Portfólio de projetos': 'projetos',
      Equipes: 'equipes',
      'Etapas e planejamento': 'etapas',
      Entregas: 'entregas',
      Pessoas: 'pessoas',
      Consultas: 'consultas',
    };

    navigate(`/app/${rotas[nome]}`);
    setMenuMobileAberto(false);
  }

  async function encerrarSessao() {
    await sair();
    navigate('/login', { replace: true });
  }

  return (
    <div className="layout">
      <button
        aria-label={menuMobileAberto ? 'Fechar menu' : 'Abrir menu'}
        className={`layout-menu-mobile${menuMobileAberto ? ' is-open' : ''}`}
        onClick={() => setMenuMobileAberto((aberto) => !aberto)}
        type="button"
      >
        <span />
        <span />
        <span />
      </button>
      {menuMobileAberto && (
        <button
          aria-label="Fechar menu"
          className="layout-menu-overlay"
          onClick={() => setMenuMobileAberto(false)}
          type="button"
        />
      )}
      <Sidebar
        className={menuMobileAberto ? 'is-open' : ''}
        paginaAtual={paginaAtual}
        onNavegar={navegar}
        perfil={perfil}
        onSair={encerrarSessao}
        onVerPerfil={() => setPerfilAberto(true)}
      />

      <div className="area-principal">
        <Header
          paginaAtual={paginaAtual}
          perfil={perfil}
          onSair={encerrarSessao}
          perfilAberto={perfilAberto}
          onVerPerfil={() => setPerfilAberto(true)}
          onFecharPerfil={() => setPerfilAberto(false)}
        />

        <main className="conteudo-principal">
          <Outlet />
        </main>

        <footer className="rodape">
          <span>Estação Futuro</span>
          <span>Desafios públicos, soluções acadêmicas</span>

          <button onClick={encerrarSessao} type="button">
            Sair
          </button>
        </footer>
      </div>
    </div>
  );
}

export default Layout;
