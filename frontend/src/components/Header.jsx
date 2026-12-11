import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDomainApi } from './domain/domain-utils';
import { listarAlertasInternos } from '../services/alertasService';

function Header({
  paginaAtual,
  perfil,
  onSair,
  perfilAberto,
  onVerPerfil,
  onFecharPerfil,
}) {
  const request = useDomainApi();
  const navigate = useNavigate();
  const [alertas, setAlertas] = useState([]);
  const [carregandoAlertas, setCarregandoAlertas] = useState(true);
  const [erroAlertas, setErroAlertas] = useState('');
  const [alertasAbertos, setAlertasAbertos] = useState(false);

  useEffect(() => {
    let ativo = true;
    async function carregar() {
      setCarregandoAlertas(true);
      try {
        const data = await request(listarAlertasInternos());
        if (ativo) { setAlertas(data.alertas || []); setErroAlertas(''); }
      } catch (error) {
        if (ativo) setErroAlertas(error.message);
      } finally {
        if (ativo) setCarregandoAlertas(false);
      }
    }
    void carregar();
    return () => { ativo = false; };
  }, [paginaAtual, perfil?.usuarioId, request]);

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
          <span className="header-selo-demonstracao">{perfil?.nomePerfil || 'Conta autenticada'}</span>
          <div className="header-notificacao">
            <button aria-expanded={alertasAbertos} aria-label={`Alertas internos${alertas.length ? `, ${alertas.length} pendentes` : ''}`} className="header-notificacao-botao" onClick={() => setAlertasAbertos((open) => !open)} type="button">
              <span aria-hidden="true">♢</span>{alertas.length > 0 && <span className="header-notificacao-contagem">{alertas.length > 9 ? '9+' : alertas.length}</span>}
            </button>
            {alertasAbertos && <section aria-label="Alertas internos" className="header-notificacao-painel">
              <header><strong>Alertas internos</strong><button aria-label="Fechar alertas" onClick={() => setAlertasAbertos(false)} type="button">×</button></header>
              {carregandoAlertas ? <p role="status">Consultando alertas...</p> : erroAlertas ? <p role="alert">{erroAlertas}</p> : alertas.length ? <ul>{alertas.map((alerta, index) => <li key={`${alerta.tipo}-${alerta.titulo}-${index}`}><button onClick={() => { setAlertasAbertos(false); navigate(`/app/${alerta.modulo}`); }} type="button"><strong>{alerta.titulo}</strong><span>{alerta.detalhe}</span>{alerta.prazo && <time dateTime={alerta.prazo}>{new Date(`${alerta.prazo}T00:00:00`).toLocaleDateString('pt-BR')}</time>}</button></li>)}</ul> : <p>Nenhum prazo ou atividade pendente no seu escopo.</p>}
            </section>}
          </div>
          <button
            aria-expanded={perfilAberto}
            aria-haspopup="dialog"
            className="header-perfil-trigger"
            onClick={onVerPerfil}
            type="button"
          >
            <span className="header-avatar">{perfil?.sigla || 'EF'}</span>
            <span className="header-perfil-info">
              <strong>{perfil?.nome || 'Usuário autenticado'}</strong>
              <span>{perfil?.nomePerfil || 'Perfil não informado'}</span>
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
            aria-labelledby="perfil-autenticado-titulo"
            aria-modal="true"
            className="modal-institucional perfil-modal"
            onMouseDown={(evento) => evento.stopPropagation()}
            role="dialog"
          >
            <button aria-label="Fechar" className="modal-fechar" onClick={onFecharPerfil} type="button">×</button>
            <span className="modal-etiqueta">PERFIL INSTITUCIONAL</span>
            <div className="perfil-modal-cabecalho">
              <span className="header-avatar perfil-modal-avatar">{perfil?.sigla || 'EF'}</span>
              <div>
                <h2 id="perfil-autenticado-titulo">{perfil?.nome || 'Usuário autenticado'}</h2>
                <p>Perfil definido no cadastro institucional.</p>
              </div>
            </div>
            <dl className="perfil-modal-dados">
              <div>
                <dt>Nome completo</dt>
                <dd>{perfil?.nome || 'Não informado'}</dd>
              </div>
              <div>
                <dt>Perfil de acesso</dt>
                <dd>{perfil?.nomePerfil || 'Não informado'}</dd>
              </div>
              <div>
                <dt>Código do perfil</dt>
                <dd>{perfil?.perfilCodigo || 'Não informado'}</dd>
              </div>
              <div>
                <dt>Situação</dt>
                <dd>Conta ativa</dd>
              </div>
            </dl>
            <p className="perfil-modal-aviso">
              Os dados exibidos vêm do cadastro do usuário no sistema.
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
