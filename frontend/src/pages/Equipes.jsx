import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { DomainDialog, DomainEmpty, DomainNotice, DomainPage, DomainPagination } from '../components/domain/DomainUi';
import { useDomainApi } from '../components/domain/domain-utils';
import { listarDesafios } from '../services/desafioService';
import { adicionarMembro, atribuirOrientador, atualizarEquipe, criarEquipe, encerrarEquipe, listarCandidatos, listarEquipes, removerMembro } from '../services/equipeService';

const PAGE_SIZE = 20;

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
  const [desafios, setDesafios] = useState([]);
  const [pagina, setPagina] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(0);
  const [busca, setBusca] = useState('');
  const [atualizacao, setAtualizacao] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [formulario, setFormulario] = useState(null);
  const [erroFormulario, setErroFormulario] = useState('');
  const [alunosSelecionados, setAlunosSelecionados] = useState({});
  const [orientadoresSelecionados, setOrientadoresSelecionados] = useState({});
  const [operacao, setOperacao] = useState('');
  const recarregar = useCallback(() => setAtualizacao((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    async function carregar() {
      setCarregando(true); setErro('');
      try {
        const data = await request(listarEquipes({ page: pagina, pageSize: PAGE_SIZE, search: busca.trim() }));
        if (!active) return;
        const pages = data.pagination?.totalPages || 0;
        if (pagina > Math.max(1, pages)) { setPagina(Math.max(1, pages)); return; }
        setEquipes(data.equipes || []); setTotalPaginas(pages);
      } catch (error) { if (active) setErro(error.message); }
      finally { if (active) setCarregando(false); }
    }
    void carregar(); return () => { active = false; };
  }, [atualizacao, busca, pagina, request]);

  useEffect(() => {
    if (!administrador && !professor) return undefined;
    let active = true;
    async function carregarOpcoes() {
      try {
        const tasks = [request(listarCandidatos('ESTUDANTE')), request(listarDesafios({ page: 1, pageSize: 100, status: 'ABERTO' }))];
        if (administrador) tasks.push(request(listarCandidatos('PROFESSOR')));
        const [students, challenges, teachers] = await Promise.all(tasks);
        if (!active) return;
        setEstudantes(students.usuarios || []); setDesafios(challenges.desafios || []);
        if (administrador) setProfessores(teachers.usuarios || []);
      } catch (error) { if (active) setErro(error.message); }
    }
    void carregarOpcoes(); return () => { active = false; };
  }, [administrador, professor, request]);

  function abrirFormulario(equipe = null) {
    setErroFormulario('');
    setFormulario({ id: equipe?.id || null, valores: { nome: equipe?.nome || '', descricao: equipe?.descricao || '', desafioId: equipe?.desafioId || '', orientadorId: equipe?.orientadorId || '', estudanteIds: (equipe?.membros || []).filter((m) => !m.dataSaida).map((m) => m.usuario.id) } });
  }
  function fecharFormulario() { setFormulario(null); setErroFormulario(''); }
  function alterar(campo, valor) { setFormulario((current) => ({ ...current, valores: { ...current.valores, [campo]: valor } })); }

  async function salvar(event) {
    event.preventDefault(); if (!formulario) return;
    const values = formulario.valores;
    const payload = { nome: values.nome.trim(), descricao: values.descricao.trim() || null };
    if (!formulario.id) Object.assign(payload, { desafioId: values.desafioId, estudanteIds: values.estudanteIds, ...(administrador ? { orientadorId: values.orientadorId } : {}) });
    else if (administrador) payload.desafioId = values.desafioId;
    if (!payload.nome || (!formulario.id && (!payload.desafioId || !payload.estudanteIds || (administrador && !payload.orientadorId)))) { setErroFormulario('Preencha nome, desafio, orientador e estudantes selecionados.'); return; }
    setOperacao('salvar'); setErroFormulario(''); setErro(''); setSucesso('');
    try {
      if (formulario.id) await request(atualizarEquipe(formulario.id, payload)); else await request(criarEquipe(payload));
      setFormulario(null); setSucesso(formulario.id ? 'Equipe atualizada.' : 'Equipe cadastrada.'); recarregar();
    } catch (error) { setErroFormulario(error.message); } finally { setOperacao(''); }
  }

  async function executar(equipe, nome, requisicao, mensagem) {
    setOperacao(`${nome}:${equipe.id}`); setErro(''); setSucesso('');
    try { await request(requisicao); setSucesso(mensagem); recarregar(); }
    catch (error) { setErro(error.message); } finally { setOperacao(''); }
  }
  function orientadorSelecionado(equipe) {
    const orientadorId = orientadoresSelecionados[equipe.id];
    if (!orientadorId) { setErro('Selecione um Professor ativo.'); return; }
    void executar(equipe, 'orientador', atribuirOrientador(equipe.id, orientadorId), 'Professor orientador atualizado.');
  }

  if (!equipePermitida) return <DomainPage description="O perfil atual não possui acesso ao módulo de equipes." eyebrow="COLABORAÇÃO" title="Equipes"><DomainNotice>Seu perfil não está autorizado a consultar equipes.</DomainNotice></DomainPage>;
  return <DomainPage actions={(administrador || professor) && <button className="domain-button" onClick={() => abrirFormulario()} type="button">+ Cadastrar equipe</button>} description="Equipes constituídas presencialmente e registradas para acompanhamento institucional." eyebrow="COLABORAÇÃO ACADÊMICA" title="Equipes">
    <DomainNotice>{erro}</DomainNotice><DomainNotice kind="success">{sucesso}</DomainNotice>
    <section className="domain-panel"><div className="domain-filters"><input aria-label="Buscar equipes" maxLength={150} onChange={(event) => { setBusca(event.target.value); setPagina(1); }} placeholder="Buscar por nome da equipe" type="search" value={busca} /></div>
      {carregando ? <p className="domain-loading" role="status">Carregando equipes...</p> : equipes.length ? <div className="domain-results">{equipes.map((equipe) => {
        const members = equipe.membros?.filter((m) => !m.dataSaida) || [];
        const own = equipe.orientadorId === perfil?.usuarioId;
        const canManage = administrador || (professor && own);
        return <article className="domain-card" key={equipe.id}><div className="domain-card-header"><div><h3>{equipe.nome}</h3>{equipe.descricao && <p>{equipe.descricao}</p>}</div><span className={`domain-status ${equipe.estado === 'ATIVA' ? 'is-positive' : 'is-pending'}`}>{equipe.estado === 'ATIVA' ? 'Ativa' : 'Encerrada'} · {members.length}/5 estudantes</span></div>
          <div className="domain-card-meta"><span>Desafio: {equipe.desafio?.titulo || 'Registro legado sem desafio'}</span><span>Orientador: {equipe.orientador?.nome || 'Não informado'}</span><span>{equipe._count?.propostas || 0} proposta(s)</span></div>
          {canManage && equipe.estado === 'ATIVA' && <div className="domain-actions"><button className="secondary" onClick={() => abrirFormulario(equipe)} type="button">Editar dados</button></div>}
          {administrador && equipe.estado === 'ATIVA' && <div className="domain-inline-form"><select aria-label={`Orientador de ${equipe.nome}`} onChange={(event) => setOrientadoresSelecionados((current) => ({ ...current, [equipe.id]: event.target.value }))} value={orientadoresSelecionados[equipe.id] || ''}><option value="">Alterar orientador</option>{professores.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.nome}</option>)}</select><button disabled={Boolean(operacao) || !orientadoresSelecionados[equipe.id]} onClick={() => orientadorSelecionado(equipe)} type="button">Salvar orientador</button></div>}
          {administrador && equipe.estado === 'ATIVA' && <div className="domain-actions"><button className="danger" disabled={Boolean(operacao)} onClick={() => void executar(equipe, 'encerrar', encerrarEquipe(equipe.id), 'Equipe encerrada.')} type="button">Encerrar equipe</button></div>}
          <strong>Integrantes</strong>{members.length ? <div className="domain-inline-list">{members.map((member) => <div className="domain-inline-list-item" key={member.id}><span>{member.usuario.nome}</span>{canManage && equipe.estado === 'ATIVA' && <button className="danger" disabled={Boolean(operacao)} onClick={() => void executar(equipe, 'remover', removerMembro(equipe.id, member.usuario.id), 'Estudante removido da equipe.')} type="button">Remover</button>}</div>)}</div> : <p>Nenhum estudante vinculado.</p>}
          {canManage && equipe.estado === 'ATIVA' && members.length < 5 && <div className="domain-inline-form"><select aria-label={`Adicionar estudante em ${equipe.nome}`} onChange={(event) => setAlunosSelecionados((current) => ({ ...current, [equipe.id]: event.target.value }))} value={alunosSelecionados[equipe.id] || ''}><option value="">Selecionar Estudante</option>{estudantes.filter((student) => !members.some((member) => member.usuario.id === student.id)).map((student) => <option key={student.id} value={student.id}>{student.nome}</option>)}</select><button disabled={Boolean(operacao) || !alunosSelecionados[equipe.id]} onClick={() => void executar(equipe, 'membro', adicionarMembro(equipe.id, { usuarioId: alunosSelecionados[equipe.id] }), 'Estudante adicionado à equipe.')} type="button">Adicionar integrante</button></div>}
          {estudante && <div className="domain-actions"><Link className="secondary" to="/app/propostas">Ver propostas</Link><Link className="secondary" to="/app/projetos">Ver projetos</Link></div>}
        </article>;
      })}</div> : <DomainEmpty>{estudante ? 'Você ainda não participa de uma equipe.' : 'Nenhuma equipe disponível para este perfil.'}</DomainEmpty>}
      <DomainPagination page={pagina} totalPages={totalPaginas} onChange={setPagina} />
    </section>
    {formulario && <DomainDialog onClose={fecharFormulario} title={formulario.id ? 'Editar dados da equipe' : 'Cadastrar equipe'}><form className="domain-form" onSubmit={(event) => void salvar(event)}>
      <label>Nome da equipe *<input maxLength="150" onChange={(event) => alterar('nome', event.target.value)} required value={formulario.valores.nome} /></label>
      <label>Descrição<textarea maxLength="5000" onChange={(event) => alterar('descricao', event.target.value)} rows="3" value={formulario.valores.descricao} /></label>
      {(!formulario.id || administrador) && <label>Desafio público disponível *<select onChange={(event) => alterar('desafioId', event.target.value)} required={!formulario.id} value={formulario.valores.desafioId}><option value="">Selecione</option>{formulario.id && !desafios.some((challenge) => challenge.id === formulario.valores.desafioId) && formulario.valores.desafioId && <option value={formulario.valores.desafioId}>{equipes.find((team) => team.id === formulario.id)?.desafio?.titulo || 'Desafio atual'}</option>}{desafios.map((challenge) => <option key={challenge.id} value={challenge.id}>{challenge.titulo}</option>)}</select></label>}
      {!formulario.id && <>
        {administrador && <label>Professor orientador *<select onChange={(event) => alterar('orientadorId', event.target.value)} required value={formulario.valores.orientadorId}><option value="">Selecione</option>{professores.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.nome}</option>)}</select></label>}
        <label>Estudantes (até cinco) · {formulario.valores.estudanteIds.length}/5<select multiple onChange={(event) => alterar('estudanteIds', Array.from(event.target.selectedOptions, (option) => option.value))} size="6" value={formulario.valores.estudanteIds}>{estudantes.map((student) => <option key={student.id} value={student.id}>{student.nome}</option>)}</select></label>
        {professor && <p>Você será definido automaticamente como Professor orientador.</p>}
      </>}
      <DomainNotice>{erroFormulario}</DomainNotice><div className="domain-actions"><button className="secondary" onClick={fecharFormulario} type="button">Cancelar</button><button disabled={operacao === 'salvar'} type="submit">{operacao === 'salvar' ? 'Salvando...' : 'Salvar equipe'}</button></div>
    </form></DomainDialog>}
  </DomainPage>;
}
export default Equipes;
