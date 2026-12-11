import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { DomainDialog, DomainEmpty, DomainNotice, DomainPage, DomainPagination } from '../components/domain/DomainUi';
import { useDomainApi } from '../components/domain/domain-utils';
import {
  adicionarMembro,
  atribuirOrientador,
  atualizarEquipe,
  criarEquipe,
  listarCandidatos,
  listarEquipes,
  removerMembro,
} from '../services/equipeService';

const TAMANHO_PAGINA = 20;

function Equipes() {
  const { perfil } = useAuth();
  const request = useDomainApi();
  const codigoPerfil = perfil?.perfilCodigo;
  const administrador = codigoPerfil === 'ADMINISTRADOR';
  const professor = codigoPerfil === 'PROFESSOR';
  const estudante = codigoPerfil === 'ESTUDANTE';
  const equipePermitida = administrador || professor || estudante;
  const [equipes, setEquipes] = useState([]);
  const [estudantes, setEstudantes] = useState([]);
  const [professores, setProfessores] = useState([]);
  const [pagina, setPagina] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(0);
  const [busca, setBusca] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [atualizacao, setAtualizacao] = useState(0);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [formulario, setFormulario] = useState(null);
  const [erroFormulario, setErroFormulario] = useState('');
  const [alunosSelecionados, setAlunosSelecionados] = useState({});
  const [orientadoresSelecionados, setOrientadoresSelecionados] = useState({});
  const [operacao, setOperacao] = useState('');

  const recarregar = useCallback(() => setAtualizacao((valor) => valor + 1), []);

  useEffect(() => {
    let active = true;
    async function carregar() {
      setCarregando(true);
      setErro('');
      try {
        const data = await request(listarEquipes({
          page: pagina,
          pageSize: TAMANHO_PAGINA,
          search: busca.trim(),
        }));
        if (!active) return;
        const total = data.pagination?.totalPages || 0;
        const ultimaPagina = Math.max(1, total);
        if (pagina > ultimaPagina) {
          setPagina(ultimaPagina);
          return;
        }
        setEquipes(data.equipes || []);
        setTotalPaginas(total);
      } catch (error) {
        if (active) setErro(error.message);
      } finally {
        if (active) setCarregando(false);
      }
    }
    void carregar();
    return () => { active = false; };
  }, [atualizacao, busca, pagina, request]);

  useEffect(() => {
    let active = true;
    if (!administrador && !professor) return () => { active = false; };
    async function carregarCandidatos() {
      try {
        const requests = [request(listarCandidatos('ESTUDANTE'))];
        if (administrador) requests.push(request(listarCandidatos('PROFESSOR')));
        const [studentResult, professorResult] = await Promise.all(requests);
        if (!active) return;
        setEstudantes(studentResult.usuarios || []);
        if (administrador) setProfessores(professorResult.usuarios || []);
      } catch (error) {
        if (active) setErro(error.message);
      }
    }
    void carregarCandidatos();
    return () => { active = false; };
  }, [administrador, atualizacao, professor, request]);

  function abrirFormulario(equipe = null) {
    setErroFormulario('');
    setFormulario({
      id: equipe?.id || null,
      valores: {
        nome: equipe?.nome || '',
        descricao: equipe?.descricao || '',
      },
    });
  }

  function fecharFormulario() {
    setFormulario(null);
    setErroFormulario('');
  }

  function alterarFormulario(campo, valor) {
    setFormulario((atual) => ({ ...atual, valores: { ...atual.valores, [campo]: valor } }));
  }

  async function salvar(event) {
    event.preventDefault();
    if (!formulario) return;

    const payload = {
      nome: String(formulario.valores.nome || '').trim(),
      descricao: String(formulario.valores.descricao || '').trim() || null,
    };
    if (!payload.nome) {
      setErroFormulario('Informe o nome da equipe.');
      return;
    }

    setOperacao('salvar');
    setErro('');
    setErroFormulario('');
    setSucesso('');
    try {
      if (formulario.id) await request(atualizarEquipe(formulario.id, payload));
      else await request(criarEquipe(payload));
      setFormulario(null);
      setSucesso(formulario.id ? 'Equipe atualizada.' : 'Equipe criada.');
      recarregar();
    } catch (error) {
      setErroFormulario(error.message);
    } finally {
      setOperacao('');
    }
  }

  async function adicionarEstudante(equipe) {
    const usuarioId = alunosSelecionados[equipe.id];
    if (!usuarioId) {
      setErro('Selecione um Estudante para vincular à equipe.');
      return;
    }
    setOperacao(equipe.id);
    setErro('');
    setSucesso('');
    try {
      await request(adicionarMembro(equipe.id, { usuarioId }));
      setSucesso('Estudante vinculado à equipe.');
      setAlunosSelecionados((atual) => ({ ...atual, [equipe.id]: '' }));
      recarregar();
    } catch (error) {
      setErro(error.message);
    } finally {
      setOperacao('');
    }
  }

  async function retirarEstudante(equipe, usuarioId) {
    setOperacao(equipe.id);
    setErro('');
    setSucesso('');
    try {
      await request(removerMembro(equipe.id, usuarioId));
      setSucesso(estudante ? 'Você saiu da equipe.' : 'Estudante removido da equipe.');
      recarregar();
    } catch (error) {
      setErro(error.message);
    } finally {
      setOperacao('');
    }
  }

  async function vincularOrientador(equipe) {
    const orientadorId = administrador ? orientadoresSelecionados[equipe.id] : null;
    if (administrador && !orientadorId) {
      setErro('Selecione um Professor ativo.');
      return;
    }
    setOperacao(equipe.id);
    setErro('');
    setSucesso('');
    try {
      await request(atribuirOrientador(equipe.id, orientadorId));
      setSucesso('Professor orientador vinculado à equipe.');
      if (administrador) {
        setOrientadoresSelecionados((atual) => ({ ...atual, [equipe.id]: '' }));
      }
      recarregar();
    } catch (error) {
      setErro(error.message);
    } finally {
      setOperacao('');
    }
  }

  if (!equipePermitida) {
    return <DomainPage description="O perfil atual não possui acesso ao módulo de equipes." eyebrow="COLABORAÇÃO" title="Equipes"><DomainNotice>Seu perfil não está autorizado a consultar equipes.</DomainNotice></DomainPage>;
  }

  return (
    <DomainPage
      actions={(administrador || professor || estudante) && <button className="domain-button" onClick={() => abrirFormulario()} type="button">+ Nova equipe</button>}
      description="Organize estudantes, vínculos de orientação e equipes acadêmicas."
      eyebrow="COLABORAÇÃO ACADÊMICA"
      title="Equipes"
    >
      <DomainNotice>{erro}</DomainNotice>
      <DomainNotice kind="success">{sucesso}</DomainNotice>
      <section className="domain-panel">
        <div className="domain-filters">
          <input aria-label="Buscar equipes" maxLength={150} onChange={(event) => { setBusca(event.target.value); setPagina(1); }} placeholder="Buscar por nome da equipe" type="search" value={busca} />
        </div>
        {carregando ? <p className="domain-loading" role="status">Carregando equipes...</p> : (
          equipes.length ? (
            <div className="domain-results">
              {equipes.map((equipe) => {
                const integrantesAtivos = equipe.membros?.filter((item) => item.dataSaida === null) || [];
                const podeSair = estudante && integrantesAtivos.some((item) => item.usuario.id === perfil?.usuarioId);
                const podeEditar = administrador || equipe.orientadorId === perfil?.usuarioId || podeSair;
                const podeOrientar = professor && !equipe.orientadorId;
                const podeGerenciarMembros = administrador || (professor && equipe.orientadorId === perfil?.usuarioId);
                return (
                  <article className="domain-card" key={equipe.id}>
                    <div className="domain-card-header">
                      <div>
                        <h3>{equipe.nome}</h3>
                        {equipe.descricao && <p>{equipe.descricao}</p>}
                      </div>
                      <span className="domain-status is-pending">{integrantesAtivos.length} integrante(s)</span>
                    </div>
                    <div className="domain-card-meta">
                      <span>Orientador: {equipe.orientador?.nome || 'Ainda não atribuído'}</span>
                      <span>{equipe._count?.propostas || 0} proposta(s)</span>
                    </div>
                    {podeEditar && <div className="domain-actions"><button className="secondary" onClick={() => abrirFormulario(equipe)} type="button">Editar equipe</button></div>}
                    {equipe.orientadorId === perfil?.usuarioId && professor && <span className="domain-status is-positive">Você orienta esta equipe</span>}
                    {podeOrientar && (
                      <div className="domain-actions">
                        <button disabled={Boolean(operacao)} onClick={() => void vincularOrientador(equipe)} type="button">Assumir orientação</button>
                      </div>
                    )}
                    {administrador && (
                      <div className="domain-inline-form">
                        <select
                          aria-label={`Selecionar orientador para ${equipe.nome}`}
                          onChange={(event) => setOrientadoresSelecionados((atual) => ({ ...atual, [equipe.id]: event.target.value }))}
                          value={orientadoresSelecionados[equipe.id] || ''}
                        >
                          <option value="">Selecionar orientador</option>
                          {professores.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
                        </select>
                        <button disabled={Boolean(operacao) || !orientadoresSelecionados[equipe.id]} onClick={() => void vincularOrientador(equipe)} type="button">Atribuir orientador</button>
                      </div>
                    )}
                    <div>
                      <strong>Integrantes</strong>
                      {integrantesAtivos.length ? (
                        <div className="domain-inline-list">
                          {integrantesAtivos.map((membro) => (
                            <div className="domain-inline-list-item" key={membro.id}>
                              <span>{membro.usuario.nome} · {membro.usuario.perfil}</span>
                              {(podeGerenciarMembros || membro.usuario.id === perfil?.usuarioId) && (
                                <button
                                  className="domain-button danger"
                                  disabled={Boolean(operacao)}
                                  onClick={() => void retirarEstudante(equipe, membro.usuario.id)}
                                  type="button"
                                >
                                  {membro.usuario.id === perfil?.usuarioId && estudante ? 'Sair da equipe' : 'Remover'}
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : <p>Nenhum integrante ativo vinculado.</p>}
                    </div>
                    {podeGerenciarMembros && (
                      <div className="domain-inline-form">
                        <select
                          aria-label={`Selecionar estudante para ${equipe.nome}`}
                          onChange={(event) => setAlunosSelecionados((atual) => ({ ...atual, [equipe.id]: event.target.value }))}
                          value={alunosSelecionados[equipe.id] || ''}
                        >
                          <option value="">Selecionar Estudante</option>
                          {estudantes
                            .filter((aluno) => !integrantesAtivos.some((item) => item.usuario.id === aluno.id))
                            .map((aluno) => <option key={aluno.id} value={aluno.id}>{aluno.nome}</option>)}
                        </select>
                        <button disabled={Boolean(operacao) || !alunosSelecionados[equipe.id]} onClick={() => void adicionarEstudante(equipe)} type="button">Vincular estudante</button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : <DomainEmpty>{estudante ? 'Crie sua primeira equipe. Você será associado automaticamente como integrante.' : 'Nenhuma equipe está disponível para este perfil.'}</DomainEmpty>
        )}
        <DomainPagination page={pagina} totalPages={totalPaginas} onChange={setPagina} />
      </section>

      {formulario && (
        <DomainDialog onClose={fecharFormulario} title={formulario.id ? 'Editar equipe' : 'Cadastrar equipe'}>
          <form className="domain-form" onSubmit={(event) => void salvar(event)}>
            <label>
              Nome da equipe *
              <input maxLength="150" onChange={(event) => alterarFormulario('nome', event.target.value)} required value={formulario.valores.nome} />
            </label>
            <label>
              Descrição
              <textarea maxLength="5000" onChange={(event) => alterarFormulario('descricao', event.target.value)} rows="4" value={formulario.valores.descricao} />
            </label>
            <DomainNotice>{erroFormulario}</DomainNotice>
            <div className="domain-actions">
              <button className="secondary" onClick={fecharFormulario} type="button">Cancelar</button>
              <button disabled={operacao === 'salvar'} type="submit">{operacao === 'salvar' ? 'Salvando...' : 'Salvar equipe'}</button>
            </div>
          </form>
        </DomainDialog>
      )}
    </DomainPage>
  );
}

export default Equipes;
