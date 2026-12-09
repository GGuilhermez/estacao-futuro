import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { perfisDemonstrativos } from '../auth/perfis';
import { useAuth } from '../auth/useAuth';
import Marca from '../components/Marca';
import './Login.css';

function Login() {
  const navigate = useNavigate();
  const { entrarDemonstracao } = useAuth();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [lembrar, setLembrar] = useState(false);
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [erros, setErros] = useState({});
  const [mensagem, setMensagem] = useState('');
  const [recuperacaoAberta, setRecuperacaoAberta] = useState(false);
  const [emailRecuperacao, setEmailRecuperacao] = useState('');
  const [erroRecuperacao, setErroRecuperacao] = useState('');
  const [mensagemRecuperacao, setMensagemRecuperacao] = useState('');

  function validarEmail(valor) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor);
  }

  function enviarFormulario(evento) {
    evento.preventDefault();
    const novosErros = {};
    if (!email.trim()) novosErros.email = 'Informe seu e-mail.';
    else if (!validarEmail(email)) novosErros.email = 'Informe um e-mail válido.';
    if (!senha) novosErros.senha = 'Informe sua senha.';
    setErros(novosErros);

    if (Object.keys(novosErros).length === 0) {
      setMensagem('A autenticação real ainda não está disponível. Utilize o acesso demonstrativo abaixo.');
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

  function enviarRecuperacao(evento) {
    evento.preventDefault();
    if (!emailRecuperacao.trim()) {
      setErroRecuperacao('Informe seu e-mail.');
      setMensagemRecuperacao('');
      return;
    }
    if (!validarEmail(emailRecuperacao)) {
      setErroRecuperacao('Informe um e-mail válido.');
      setMensagemRecuperacao('');
      return;
    }
    setErroRecuperacao('');
    setMensagemRecuperacao('A recuperação de senha estará disponível após a integração da autenticação.');
  }

  function selecionarPerfil(perfil) {
    entrarDemonstracao(perfil);
    navigate('/app/dashboard', { replace: true });
  }

  return (
    <main className="login-demonstracao">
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
            <h2>Bem-vindo ao Estação Futuro</h2>
            <p>Entre com suas credenciais para acessar a plataforma.</p>
          </div>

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
              <label className="login-lembrar">
                <input
                  checked={lembrar}
                  onChange={(evento) => setLembrar(evento.target.checked)}
                  type="checkbox"
                />
                <span aria-hidden="true" />
                Lembrar de mim
              </label>
              <button className="login-esqueci" onClick={abrirRecuperacao} type="button">
                Esqueci minha senha
              </button>
            </div>

            {mensagem && <div className="login-aviso" role="status">{mensagem}</div>}

            <button className="login-entrar" type="submit">
              Entrar <span aria-hidden="true">→</span>
            </button>
          </form>

          <section className="login-demonstracao-area" aria-labelledby="titulo-demonstracao">
            <div className="login-demonstracao-cabecalho">
              <div>
                <span>AMBIENTE DE DEMONSTRAÇÃO</span>
                <h3 id="titulo-demonstracao">Acessar demonstração</h3>
              </div>
              <small>Sem autenticação real</small>
            </div>
            <div className="login-demonstracao-perfis">
              {perfisDemonstrativos.map((perfil) => (
                <button
                  key={perfil.id}
                  onClick={() => selecionarPerfil(perfil)}
                  type="button"
                >
                  <span className="login-perfil-sigla">{perfil.sigla}</span>
                  <strong>{perfil.nome}</strong>
                  <span aria-hidden="true">›</span>
                </button>
              ))}
            </div>
          </section>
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
                <button className="login-modal-confirmar" type="submit">
                  Enviar instruções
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
