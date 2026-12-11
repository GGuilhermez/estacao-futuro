import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import Marca from '../components/Marca';
import './Login.css';

function Login() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    atualizarSenha,
    carregando,
    entrar,
    erroAuth,
    estaAutenticado,
    limparErro,
    recuperacaoSenha,
    solicitarRecuperacaoSenha,
  } = useAuth();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erros, setErros] = useState({});
  const [mensagem, setMensagem] = useState('');
  const [avisoDispensado, setAvisoDispensado] = useState(false);
  const [recuperacaoAberta, setRecuperacaoAberta] = useState(false);
  const [emailRecuperacao, setEmailRecuperacao] = useState('');
  const [erroRecuperacao, setErroRecuperacao] = useState('');
  const [mensagemRecuperacao, setMensagemRecuperacao] = useState('');
  const avisoSessao = !avisoDispensado ? (location.state?.avisoSessao || '') : '';

  useEffect(() => {
    if (!carregando && estaAutenticado && !recuperacaoSenha) {
      navigate('/app/dashboard', { replace: true });
    }
  }, [carregando, estaAutenticado, recuperacaoSenha, navigate]);

  function validarEmail(valor) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor);
  }

  async function enviarFormulario(evento) {
    evento.preventDefault();
    setAvisoDispensado(true);
    limparErro();
    const novosErros = {};
    if (!email.trim()) novosErros.email = 'Informe seu e-mail.';
    else if (!validarEmail(email.trim())) novosErros.email = 'Informe um e-mail válido.';
    if (!senha) novosErros.senha = 'Informe sua senha.';
    setErros(novosErros);

    if (Object.keys(novosErros).length === 0) {
      setEnviando(true);
      setMensagem('');
      const result = await entrar({ email: email.trim(), password: senha });
      setEnviando(false);
      if (result.error) {
        setMensagem(result.error.message);
      } else {
        navigate('/app/dashboard', { replace: true });
      }
    } else {
      setMensagem('');
    }
  }

  function abrirRecuperacao() {
    setEmailRecuperacao('');
    setErroRecuperacao('');
    setMensagemRecuperacao('');
    setRecuperacaoAberta(true);
  }

  async function enviarRecuperacao(evento) {
    evento.preventDefault();
    if (!emailRecuperacao.trim()) {
      setErroRecuperacao('Informe seu e-mail.');
      setMensagemRecuperacao('');
      return;
    }
    if (!validarEmail(emailRecuperacao.trim())) {
      setErroRecuperacao('Informe um e-mail válido.');
      setMensagemRecuperacao('');
      return;
    }
    setErroRecuperacao('');
    setEnviando(true);
    const result = await solicitarRecuperacaoSenha(emailRecuperacao.trim());
    setEnviando(false);
    setMensagemRecuperacao(result.error
      ? result.error.message
      : 'Se houver uma conta vinculada a este e-mail, enviaremos instruções para redefinir a senha.');
  }

  async function enviarNovaSenha(evento) {
    evento.preventDefault();
    limparErro();
    if (!novaSenha) {
      setMensagem('Informe a nova senha.');
      return;
    }
    if (novaSenha.length < 8) {
      setMensagem('A nova senha deve conter pelo menos 8 caracteres.');
      return;
    }
    if (novaSenha !== confirmarSenha) {
      setMensagem('As senhas não coincidem.');
      return;
    }

    setEnviando(true);
    setMensagem('');
    const result = await atualizarSenha(novaSenha);
    setEnviando(false);
    if (result.error) {
      setMensagem(result.error.message);
      return;
    }
    navigate('/app/dashboard', { replace: true });
  }

  return (
    <main className="login-pagina">
      <section className="login-apresentacao" aria-label="Apresentação institucional">
        <Link className="login-marca" to="/">
          <Marca />
        </Link>

        <div className="login-apresentacao-conteudo">
          <span className="login-apresentacao-etiqueta">INOVAÇÃO · EDUCAÇÃO · CIDADE</span>
          <h1>Conecte conhecimento a desafios reais.</h1>
          <p>
            Uma plataforma institucional para aproximar demandas públicas,
            equipes acadêmicas e soluções colaborativas.
          </p>

          <div className="login-ilustracao">
            <img src="/img/hero.jpg" alt="Estudantes colaborando em projeto acadêmico" />
            <div className="login-ilustracao-selo">
              <span aria-hidden="true">✦</span>
              <span>
                <strong>Ideias em movimento</strong>
                <small>Universidade + cidade</small>
              </span>
            </div>
          </div>
        </div>

        <footer className="login-apresentacao-rodape">
          <span>Estação Futuro</span>
          <span>Ambiente acadêmico institucional</span>
        </footer>
      </section>

      <section className="login-acesso" aria-label="Área de autenticação">
        <div className="login-acesso-cabecalho">
          <Link className="login-voltar" to="/">
            <span aria-hidden="true">←</span> Voltar para o início
          </Link>
        </div>

        <div className="login-cartao">
          <div className="login-cartao-introducao">
            <span className="login-etiqueta">ACESSO À PLATAFORMA</span>
            <h2>{recuperacaoSenha ? 'Defina sua nova senha' : 'Bem-vindo ao Estação Futuro'}</h2>
            <p>
              {recuperacaoSenha
                ? 'Escolha uma nova senha para sua conta institucional.'
                : 'Entre com suas credenciais para acessar a plataforma.'}
            </p>
          </div>

          {recuperacaoSenha ? (
            <form className="login-formulario" onSubmit={enviarNovaSenha} noValidate>
              <label className="login-campo">
                <span>Nova senha</span>
                <span className="login-campo-controle">
                  <input
                    autoComplete="new-password"
                    minLength={8}
                    onChange={(evento) => {
                      setNovaSenha(evento.target.value);
                      setMensagem('');
                      limparErro();
                    }}
                    type="password"
                    value={novaSenha}
                  />
                </span>
              </label>
              <label className="login-campo">
                <span>Confirme a nova senha</span>
                <span className="login-campo-controle">
                  <input
                    autoComplete="new-password"
                    minLength={8}
                    onChange={(evento) => {
                      setConfirmarSenha(evento.target.value);
                      setMensagem('');
                      limparErro();
                    }}
                    type="password"
                    value={confirmarSenha}
                  />
                </span>
              </label>
              {(mensagem || erroAuth) && (
                <div className="login-aviso" role="status">{mensagem || erroAuth}</div>
              )}
              <button className="login-entrar" disabled={enviando} type="submit">
                {enviando ? 'Salvando...' : 'Atualizar senha'}
              </button>
            </form>
          ) : (
            <form className="login-formulario" onSubmit={enviarFormulario} noValidate>
              <label className="login-campo">
                <span>E-mail</span>
                <span className={`login-campo-controle${erros.email ? ' login-campo-erro' : ''}`}>
                  <span className="login-campo-icone" aria-hidden="true">@</span>
                  <input
                    autoComplete="email"
                    name="email"
                    onChange={(evento) => {
                      setEmail(evento.target.value);
                      setMensagem('');
                      setAvisoDispensado(true);
                      limparErro();
                      if (erros.email) setErros((atuais) => ({ ...atuais, email: undefined }));
                    }}
                    placeholder="Digite seu e-mail institucional"
                    type="email"
                    value={email}
                  />
                </span>
                {erros.email && <small className="login-mensagem-erro">{erros.email}</small>}
              </label>

              <label className="login-campo">
                <span>Senha</span>
                <span className={`login-campo-controle${erros.senha ? ' login-campo-erro' : ''}`}>
                  <span className="login-campo-icone login-cadeado" aria-hidden="true">■</span>
                  <input
                    autoComplete="current-password"
                    name="senha"
                    onChange={(evento) => {
                      setSenha(evento.target.value);
                      setMensagem('');
                      setAvisoDispensado(true);
                      limparErro();
                      if (erros.senha) setErros((atuais) => ({ ...atuais, senha: undefined }));
                    }}
                    placeholder="Digite sua senha"
                    type={mostrarSenha ? 'text' : 'password'}
                    value={senha}
                  />
                  <button
                    aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                    className="login-revelar-senha"
                    onClick={() => setMostrarSenha((visivel) => !visivel)}
                    type="button"
                  >
                    {mostrarSenha ? 'Ocultar' : 'Ver'}
                  </button>
                </span>
                {erros.senha && <small className="login-mensagem-erro">{erros.senha}</small>}
              </label>

              <div className="login-opcoes">
                <button className="login-esqueci" onClick={abrirRecuperacao} type="button">
                  Esqueci minha senha
                </button>
              </div>

              {(mensagem || erroAuth || avisoSessao) && (
                <div className="login-aviso" role="status">{mensagem || erroAuth || avisoSessao}</div>
              )}

              <button className="login-entrar" disabled={enviando} type="submit">
                {enviando ? 'Validando...' : <>Entrar <span aria-hidden="true">→</span></>}
              </button>
              <p className="login-ambiente-nota">
                Acesso disponível para contas ativas cadastradas pela instituição.
              </p>
            </form>
          )}

        </div>
      </section>

      {recuperacaoAberta && (
        <div
          className="login-modal-fundo"
          onMouseDown={(evento) => {
            if (evento.target === evento.currentTarget) setRecuperacaoAberta(false);
          }}
          role="presentation"
        >
          <section
            aria-labelledby="recuperacao-titulo"
            aria-modal="true"
            className="login-modal"
            role="dialog"
          >
            <button
              aria-label="Fechar"
              className="login-modal-fechar"
              onClick={() => setRecuperacaoAberta(false)}
              type="button"
            >
              ×
            </button>
            <span className="login-modal-etiqueta">RECUPERAÇÃO DE ACESSO</span>
            <h2 id="recuperacao-titulo">Recuperar senha</h2>
            <p>
              Informe seu e-mail institucional para iniciar o processo de recuperação.
            </p>
            <form onSubmit={enviarRecuperacao} noValidate>
              <label className="login-campo">
                <span>E-mail institucional</span>
                <span className={`login-campo-controle${erroRecuperacao ? ' login-campo-erro' : ''}`}>
                  <span className="login-campo-icone" aria-hidden="true">@</span>
                  <input
                    onChange={(evento) => {
                      setEmailRecuperacao(evento.target.value);
                      setErroRecuperacao('');
                      setMensagemRecuperacao('');
                    }}
                    placeholder="Digite seu e-mail institucional"
                    type="email"
                    value={emailRecuperacao}
                  />
                </span>
                {erroRecuperacao && <small className="login-mensagem-erro">{erroRecuperacao}</small>}
              </label>
              {mensagemRecuperacao && (
                <div className="login-modal-mensagem" role="status">
                  {mensagemRecuperacao}
                </div>
              )}
              <div className="login-modal-acoes">
                <button
                  className="login-modal-cancelar"
                  onClick={() => setRecuperacaoAberta(false)}
                  type="button"
                >
                  Cancelar
                </button>
                <button className="login-modal-confirmar" disabled={enviando} type="submit">
                  {enviando ? 'Enviando...' : 'Enviar instruções'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

export default Login;
