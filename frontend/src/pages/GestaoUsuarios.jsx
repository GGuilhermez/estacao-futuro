import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import {
  atualizarStatusUsuario,
  atualizarUsuario,
  criarUsuario,
  listarUsuarios,
} from '../services/usuarioService';
import './GestaoUsuarios.css';

const TAMANHO_PAGINA = 8;
const PERFIS = [
  { codigo: 'ADMINISTRADOR', nome: 'Administrador institucional' },
  { codigo: 'GESTOR', nome: 'Representante público' },
  { codigo: 'PROFESSOR', nome: 'Professor' },
  { codigo: 'ESTUDANTE', nome: 'Estudante' },
];

function iniciais(nome = '') {
  return nome.trim().split(/\s+/).slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase() || '')
    .join('');
}

function nomePerfil(codigo) {
  return PERFIS.find((perfil) => perfil.codigo === codigo)?.nome || 'Perfil inválido';
}

function GestaoUsuarios() {
  const navigate = useNavigate();
  const { perfil: perfilAutenticado, sair } = useAuth();
  const [usuarios, setUsuarios] = useState([]);
  const [pagina, setPagina] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPaginas, setTotalPaginas] = useState(0);
  const [buscaDigitada, setBuscaDigitada] = useState('');
  const [busca, setBusca] = useState('');
  const [perfilFiltro, setPerfilFiltro] = useState('');
  const [ativoFiltro, setAtivoFiltro] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [atualizacao, setAtualizacao] = useState(0);
  const [operacaoId, setOperacaoId] = useState(null);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [formulario, setFormulario] = useState(null);
  const [erroFormulario, setErroFormulario] = useState('');
  const [salvando, setSalvando] = useState(false);

  const encerrarSessaoExpirada = useCallback(async (mensagem = 'Sua sessão expirou. Entre novamente.') => {
    await sair();
    navigate('/login', { replace: true, state: { avisoSessao: mensagem } });
  }, [navigate, sair]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setBusca(buscaDigitada.trim());
      setPagina(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [buscaDigitada]);

  useEffect(() => {
    let active = true;

    async function carregarUsuarios() {
      setCarregando(true);
      setErro('');
      const resultado = await listarUsuarios({
        page: pagina,
        pageSize: TAMANHO_PAGINA,
        search: busca,
        perfil: perfilFiltro,
        ativo: ativoFiltro,
      });

      if (!active) return;
      if (resultado.error) {
        if (resultado.status === 401 || (resultado.status === 403 && ['USER_INACTIVE', 'USER_PROFILE_NOT_FOUND', 'USER_PROFILE_INVALID'].includes(resultado.error.code))) {
          await encerrarSessaoExpirada(resultado.status === 401 ? undefined : resultado.error.message);
          return;
        }
        setErro(resultado.error.message);
        setCarregando(false);
        return;
      }

      const lista = resultado.data?.usuarios;
      const paginacao = resultado.data?.pagination;
      if (!Array.isArray(lista) || !paginacao ||
          !Number.isInteger(paginacao.total) ||
          !Number.isInteger(paginacao.totalPages)) {
        setErro('A API retornou uma resposta inválida para a lista de usuários.');
        setCarregando(false);
        return;
      }

      const ultimaPagina = Math.max(1, paginacao.totalPages);
      if (pagina > ultimaPagina) {
        setPagina(ultimaPagina);
        return;
      }

      setUsuarios(lista);
      setTotal(paginacao.total);
      setTotalPaginas(paginacao.totalPages);
      setCarregando(false);
    }

    void carregarUsuarios();
    return () => {
      active = false;
    };
  }, [
    ativoFiltro,
    atualizacao,
    busca,
    encerrarSessaoExpirada,
    pagina,
    perfilFiltro,
  ]);

  const filtrosAtivos = Boolean(busca || perfilFiltro || ativoFiltro);

  function limparFiltros() {
    setBuscaDigitada('');
    setBusca('');
    setPerfilFiltro('');
    setAtivoFiltro('');
    setPagina(1);
  }

  function abrirNovoUsuario() {
    setErroFormulario('');
    setFormulario({
      modo: 'novo',
      usuario: null,
      valores: {
        nome: '',
        email: '',
        password: '',
        perfil: 'ESTUDANTE',
        ativo: true,
      },
    });
  }

  function abrirEdicao(usuario) {
    setErroFormulario('');
    setFormulario({
      modo: 'editar',
      usuario,
      valores: {
        nome: usuario.nome,
        email: usuario.email || '',
        perfil: usuario.perfil,
        ativo: usuario.ativo,
      },
    });
  }

  function alterarCampo(campo, valor) {
    setFormulario((anterior) => ({
      ...anterior,
      valores: { ...anterior.valores, [campo]: valor },
    }));
  }

  async function processarResposta(resultado, setMensagemErro) {
    if (resultado.error) {
      if (resultado.status === 401 || (resultado.status === 403 && ['USER_INACTIVE', 'USER_PROFILE_NOT_FOUND', 'USER_PROFILE_INVALID'].includes(resultado.error.code))) {
        await encerrarSessaoExpirada(resultado.status === 401 ? undefined : resultado.error.message);
      } else {
        setMensagemErro(resultado.error.message);
      }
      return false;
    }
    return true;
  }

  async function salvarUsuario(evento) {
    evento.preventDefault();
    if (!formulario || salvando) return;

    const { valores, modo, usuario } = formulario;
    const payload = {
      nome: valores.nome.trim(),
      perfil: valores.perfil,
    };
    if (!payload.nome) {
      setErroFormulario('Informe o nome completo.');
      return;
    }
    if (modo === 'novo') {
      payload.email = valores.email.trim();
      payload.password = valores.password;
      if (!payload.email) {
        setErroFormulario('Informe o e-mail.');
        return;
      }
      if (!payload.password || payload.password.length < 8) {
        setErroFormulario('A senha inicial deve conter entre 8 e 128 caracteres.');
        return;
      }
    } else {
      payload.ativo = valores.ativo;
    }

    setSalvando(true);
    setErroFormulario('');

    const resultado = modo === 'novo'
      ? await criarUsuario(payload)
      : await atualizarUsuario(usuario.id, payload);
    const sucessoOperacao = await processarResposta(resultado, setErroFormulario);
    setSalvando(false);
    if (!sucessoOperacao) return;

    const usuarioAtualizado = resultado.data?.usuario;
    if (!usuarioAtualizado?.id) {
      setErroFormulario('A API não confirmou o usuário atualizado.');
      return;
    }

    setFormulario(null);
    setSucesso(modo === 'novo' ? 'Usuário cadastrado com sucesso.' : 'Usuário atualizado com sucesso.');
    setErro('');
    setAtualizacao((valorAtual) => valorAtual + 1);

    const perdeuAcesso =
      modo === 'editar' &&
      usuario.id === perfilAutenticado?.usuarioId &&
      (!usuarioAtualizado.ativo ||
        usuarioAtualizado.perfil !== perfilAutenticado.perfilCodigo);
    if (perdeuAcesso) await encerrarSessaoExpirada();
  }

  async function alternarAtivo(usuario) {
    if (operacaoId) return;
    const novoEstado = !usuario.ativo;
    setOperacaoId(usuario.id);
    setErro('');
    setSucesso('');
    const resultado = await atualizarStatusUsuario(usuario.id, novoEstado);
    const sucessoOperacao = await processarResposta(resultado, setErro);
    setOperacaoId(null);
    if (!sucessoOperacao) return;

    setSucesso(novoEstado ? 'Usuário ativado com sucesso.' : 'Usuário desativado com sucesso.');
    setAtualizacao((valorAtual) => valorAtual + 1);
    if (!novoEstado && usuario.id === perfilAutenticado?.usuarioId) {
      await encerrarSessaoExpirada();
    }
  }

  const perfisDisponiveis = formulario?.modo === 'editar' &&
      formulario.usuario?.perfil === 'ADMINISTRADOR'
    ? PERFIS
    : PERFIS.filter((perfil) => perfil.codigo !== 'ADMINISTRADOR');

  return (
    <div className="pagina-modulo-institucional">
      <header className="modulo-cabecalho">
        <div>
          <span className="modulo-etiqueta">ADMINISTRAÇÃO</span>
          <h2>Usuários</h2>
          <p>Gerencie contas, perfis oficiais e situação de acesso.</p>
        </div>
        <div className="modulo-acoes">
          <button
            className="botao-voltar"
            onClick={() => navigate('/app/dashboard')}
            type="button"
          >
            Voltar ao painel
          </button>
          <button
            className="modulo-botao-adicionar"
            onClick={abrirNovoUsuario}
            type="button"
          >
            <span aria-hidden="true">+</span> Novo usuário
          </button>
        </div>
      </header>

      {erro && <p className="gestao-usuarios-alerta erro" role="alert">{erro}</p>}
      {sucesso && <p className="gestao-usuarios-alerta sucesso" role="status">{sucesso}</p>}

      <section className="modulo-metricas" aria-label="Resumo dos usuários">
        <article>
          <span>Usuários encontrados</span>
          <strong>{total}</strong>
        </article>
        <article>
          <span>Registros nesta página</span>
          <strong>{usuarios.length}</strong>
        </article>
      </section>

      <section className="modulo-listagem">
        <div className="modulo-listagem-cabecalho">
          <div>
            <h3>Usuários cadastrados</h3>
            <p>Os dados são consultados no cadastro institucional e no Supabase Auth.</p>
          </div>
          <div className="modulo-filtros">
            <input
              aria-label="Buscar usuários por nome"
              maxLength={150}
              onChange={(evento) => setBuscaDigitada(evento.target.value)}
              placeholder="Buscar por nome"
              type="search"
              value={buscaDigitada}
            />
            <select
              aria-label="Filtrar por perfil"
              onChange={(evento) => {
                setPerfilFiltro(evento.target.value);
                setPagina(1);
              }}
              value={perfilFiltro}
            >
              <option value="">Todos os perfis</option>
              {PERFIS.map((perfil) => (
                <option key={perfil.codigo} value={perfil.codigo}>{perfil.nome}</option>
              ))}
            </select>
            <select
              aria-label="Filtrar por situação"
              onChange={(evento) => {
                setAtivoFiltro(evento.target.value);
                setPagina(1);
              }}
              value={ativoFiltro}
            >
              <option value="">Todas as situações</option>
              <option value="true">Ativo</option>
              <option value="false">Inativo</option>
            </select>
            {filtrosAtivos && (
              <button className="modulo-limpar-filtros" onClick={limparFiltros} type="button">
                Limpar filtros
              </button>
            )}
          </div>
        </div>

        <div className="modulo-contagem" aria-live="polite">
          {total} {total === 1 ? 'usuário' : 'usuários'}
          {filtrosAtivos ? ' com os filtros atuais' : ''}
        </div>

        {carregando ? (
          <p className="gestao-usuarios-carregando" role="status">Carregando usuários...</p>
        ) : usuarios.length === 0 ? (
          <div className="modulo-vazio">
            <span aria-hidden="true">♧</span>
            <strong>{filtrosAtivos ? 'Nenhum usuário corresponde aos filtros' : 'Nenhum usuário cadastrado'}</strong>
            <p>
              {filtrosAtivos
                ? 'Ajuste os filtros ou limpe a busca para consultar outros usuários.'
                : 'Cadastre uma conta para iniciar a gestão institucional.'}
            </p>
            {filtrosAtivos ? (
              <button onClick={limparFiltros} type="button">Limpar filtros</button>
            ) : (
              <button onClick={abrirNovoUsuario} type="button">Cadastrar primeiro usuário</button>
            )}
          </div>
        ) : (
          <div className="modulo-registros modulo-registros-pessoas">
            {usuarios.map((usuario) => (
              <article className="modulo-registro modulo-registro-pessoa" key={usuario.id}>
                <span className="modulo-pessoa-avatar" aria-hidden="true">{iniciais(usuario.nome)}</span>
                <div className="modulo-registro-conteudo">
                  <div className="modulo-registro-etiquetas">
                    <span className="modulo-perfil-registro">{nomePerfil(usuario.perfil)}</span>
                    <span className={`modulo-registro-status ${usuario.ativo ? 'status-positivo' : 'status-atencao'}`}>
                      {usuario.ativo ? 'Ativo' : 'Inativo'}
                    </span>
                  </div>
                  <h4>{usuario.nome}</h4>
                  <p className="modulo-pessoa-descricao">{usuario.email || 'E-mail não disponível'}</p>
                </div>
                <div className="gestao-usuarios-acoes">
                  <button
                    className="modulo-registro-detalhes"
                    onClick={() => abrirEdicao(usuario)}
                    type="button"
                  >
                    Editar
                  </button>
                  <button
                    className="modulo-registro-detalhes"
                    disabled={operacaoId === usuario.id}
                    onClick={() => alternarAtivo(usuario)}
                    type="button"
                  >
                    {operacaoId === usuario.id
                      ? 'Salvando...'
                      : usuario.ativo ? 'Desativar' : 'Ativar'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        {!carregando && totalPaginas > 1 && (
          <nav className="modulo-paginacao" aria-label="Paginação dos usuários">
            <button
              disabled={pagina <= 1}
              onClick={() => setPagina((valor) => Math.max(1, valor - 1))}
              type="button"
            >
              Anterior
            </button>
            <span>Página {pagina} de {totalPaginas}</span>
            <button
              disabled={pagina >= totalPaginas}
              onClick={() => setPagina((valor) => Math.min(totalPaginas, valor + 1))}
              type="button"
            >
              Próxima
            </button>
          </nav>
        )}
      </section>

      {formulario && (
        <div className="modal-fundo" role="presentation" onMouseDown={() => setFormulario(null)}>
          <section
            className="modal-institucional"
            role="dialog"
            aria-modal="true"
            aria-labelledby="usuario-modal-titulo"
            onMouseDown={(evento) => evento.stopPropagation()}
          >
            <button
              className="modal-fechar"
              aria-label="Fechar"
              onClick={() => setFormulario(null)}
              type="button"
            >
              ×
            </button>
            <span className="modal-etiqueta">GESTÃO INSTITUCIONAL</span>
            <h3 id="usuario-modal-titulo">
              {formulario.modo === 'novo' ? 'Novo usuário' : 'Editar usuário'}
            </h3>
            <form className="modal-formulario" onSubmit={salvarUsuario}>
              <label>
                Nome completo *
                <input
                  autoComplete="name"
                  maxLength={150}
                  onChange={(evento) => alterarCampo('nome', evento.target.value)}
                  required
                  value={formulario.valores.nome}
                />
              </label>
              {formulario.modo === 'novo' ? (
                <>
                  <label>
                    E-mail *
                    <input
                      autoComplete="email"
                      maxLength={254}
                      onChange={(evento) => alterarCampo('email', evento.target.value)}
                      required
                      type="email"
                      value={formulario.valores.email}
                    />
                  </label>
                  <label>
                    Senha inicial (mínimo 8 caracteres) *
                    <input
                      autoComplete="new-password"
                      maxLength={128}
                      minLength={8}
                      onChange={(evento) => alterarCampo('password', evento.target.value)}
                      required
                      type="password"
                      value={formulario.valores.password}
                    />
                  </label>
                </>
              ) : (
                <label>
                  E-mail da conta (não editável)
                  <input disabled type="email" value={formulario.valores.email} />
                </label>
              )}
              <label>
                Perfil de acesso *
                <select
                  onChange={(evento) => alterarCampo('perfil', evento.target.value)}
                  required
                  value={formulario.valores.perfil}
                >
                  {perfisDisponiveis.map((perfil) => (
                    <option key={perfil.codigo} value={perfil.codigo}>{perfil.nome}</option>
                  ))}
                </select>
              </label>
              {formulario.modo === 'editar' && (
                <label>
                  Situação da conta
                  <select
                    onChange={(evento) => alterarCampo('ativo', evento.target.value === 'true')}
                    value={String(formulario.valores.ativo)}
                  >
                    <option value="true">Ativo</option>
                    <option value="false">Inativo</option>
                  </select>
                </label>
              )}
              {formulario.modo === 'novo' &&
                formulario.valores.perfil !== 'ADMINISTRADOR' && (
                  <p className="modal-aviso">
                    A promoção para Administrador está bloqueada até que exista uma aprovação institucional adicional.
                  </p>
                )}
              {formulario.modo === 'editar' &&
                formulario.usuario?.perfil !== 'ADMINISTRADOR' && (
                  <p className="modal-aviso">
                    A promoção para Administrador está bloqueada até que exista uma aprovação institucional adicional.
                  </p>
                )}
              {erroFormulario && (
                <p className="modal-aviso modal-aviso-erro" role="alert">{erroFormulario}</p>
              )}
              <p className="modal-aviso">
                A identidade é criada no Supabase Auth e o cadastro associado recebe o mesmo UUID.
                A senha inicial não é exibida novamente.
              </p>
              <div className="modal-acoes">
                <button
                  className="modal-cancelar"
                  onClick={() => setFormulario(null)}
                  type="button"
                >
                  Cancelar
                </button>
                <button className="modal-confirmar" disabled={salvando} type="submit">
                  {salvando ? 'Salvando...' : 'Salvar usuário'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export default GestaoUsuarios;
