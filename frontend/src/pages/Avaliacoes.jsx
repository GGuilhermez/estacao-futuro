import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { DomainDialog, DomainEmpty, DomainNotice, DomainPage, DomainStatus } from '../components/domain/DomainUi';
import { useDomainApi, formatDomainDate } from '../components/domain/domain-utils';
import { listarAvaliacoes, listarCriteriosAvaliacao, listarDesignacoes, designarAvaliador, registrarAvaliacao, publicarResultado, devolverAvaliacao } from '../services/avaliacaoService';
import { listarPropostas } from '../services/propostaService';
import { listarUsuarios } from '../services/usuarioService';

function Avaliacoes() {
  const request = useDomainApi();
  const { perfil } = useAuth();
  const [avaliacoes, setAvaliacoes] = useState([]);
  const [criterios, setCriterios] = useState([]);
  const [designacoes, setDesignacoes] = useState([]);
  const [propostas, setPropostas] = useState([]);
  const [avaliadores, setAvaliadores] = useState([]);
  const [modal, setModal] = useState(null);
  const [propostaId, setPropostaId] = useState('');
  const [avaliadorId, setAvaliadorId] = useState('');
  const [justificativaSubstituicao, setJustificativaSubstituicao] = useState('');
  const [atualizacao, setAtualizacao] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const administrador = perfil?.perfilCodigo === 'ADMINISTRADOR';
  const avaliador = ['PROFESSOR', 'GESTOR'].includes(perfil?.perfilCodigo);

  const recarregar = useCallback(() => setAtualizacao((valor) => valor + 1), []);

  useEffect(() => {
    let ativo = true;
    async function carregar() {
      setCarregando(true);
      setErro('');
      try {
        const [avaliacaoResult, criterioResult, designacaoResult] = await Promise.allSettled([
          request(listarAvaliacoes({ page: 1, pageSize: 100 })),
          request(listarCriteriosAvaliacao()),
          perfil?.perfilCodigo !== 'ESTUDANTE'
            ? request(listarDesignacoes({ page: 1, pageSize: 100 }))
            : Promise.resolve({ designacoes: [] }),
        ]);
        if (avaliacaoResult.status === 'rejected') throw avaliacaoResult.reason;
        if (criterioResult.status === 'rejected') throw criterioResult.reason;
        if (ativo) {
          setAvaliacoes(avaliacaoResult.value.avaliacoes || []);
          setCriterios(criterioResult.value.criterios || []);
          setDesignacoes(designacaoResult.status === 'fulfilled' ? designacaoResult.value.designacoes || [] : []);
          if (designacaoResult.status === 'rejected') setErro(designacaoResult.reason.message);
        }
      } catch (error) {
        if (ativo) setErro(error.message);
      } finally {
        if (ativo) setCarregando(false);
      }
    }
    void carregar();
    return () => { ativo = false; };
  }, [atualizacao, perfil?.perfilCodigo, request]);

  async function abrirDesignacao() {
    setErro('');
    try {
      const [enviadas, emAvaliacao, professores, gestores] = await Promise.all([
        request(listarPropostas({ page: 1, pageSize: 100, status: 'ENVIADA' })),
        request(listarPropostas({ page: 1, pageSize: 100, status: 'EM_AVALIACAO' })),
        request(listarUsuarios({ page: 1, pageSize: 100, perfil: 'PROFESSOR', ativo: true })),
        request(listarUsuarios({ page: 1, pageSize: 100, perfil: 'GESTOR', ativo: true })),
      ]);
      setPropostas([...enviadas.propostas || [], ...emAvaliacao.propostas || []]);
      setAvaliadores([...professores.usuarios || [], ...gestores.usuarios || []]);
      setPropostaId('');
      setAvaliadorId('');
      setJustificativaSubstituicao('');
      setModal('designar');
    } catch (error) { setErro(error.message); }
  }

  async function salvarDesignacao(event) {
    event.preventDefault();
    setSalvando(true);
    setErro('');
    try {
      await request(designarAvaliador({ propostaId, avaliadorId, justificativaSubstituicao: justificativaSubstituicao.trim() || undefined }));
      setModal(null);
      recarregar();
    } catch (error) { setErro(error.message); }
    finally { setSalvando(false); }
  }

  async function salvarAvaliacao(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const notas = criterios.flatMap((criterio) => {
      const valor = form.get(`nota-${criterio.id}`);
      if (valor === '') return [];
      return [{ criterioId: criterio.id, nota: Number(valor), comentario: form.get(`comentario-${criterio.id}`) || undefined }];
    });
    setSalvando(true);
    setErro('');
    try {
      await request(registrarAvaliacao({
        propostaId: modal.propostaId,
        resultado: form.get('resultado'),
        observacoes: form.get('observacoes') || undefined,
        justificativaAjustes: form.get('justificativaAjustes') || undefined,
        prazoAjustes: form.get('prazoAjustes') || undefined,
        notas,
      }));
      setModal(null);
      recarregar();
    } catch (error) { setErro(error.message); }
    finally { setSalvando(false); }
  }

  async function publicar(avaliacaoId) {
    setSalvando(true);
    setErro('');
    try {
      await request(publicarResultado(avaliacaoId));
      setModal(null);
      recarregar();
    } catch (error) { setErro(error.message); }
    finally { setSalvando(false); }
  }

  async function salvarDevolucao(event) {
    event.preventDefault();
    const justificativa = new FormData(event.currentTarget).get('justificativa');
    setSalvando(true);
    setErro('');
    try {
      await request(devolverAvaliacao(modal.avaliacaoId, { justificativa }));
      setModal(null);
      recarregar();
    } catch (error) { setErro(error.message); }
    finally { setSalvando(false); }
  }

  return (
    <DomainPage
      eyebrow="AVALIAÇÃO INSTITUCIONAL"
      title="Avaliação e seleção"
      description="Consulte os critérios ativos e as avaliações registradas no seu escopo."
      actions={administrador && <button className="domain-button" onClick={() => void abrirDesignacao()} type="button">Designar avaliador</button>}
    >
      <DomainNotice>{erro}</DomainNotice>
      <section className="domain-panel">
        <h3>{administrador ? 'Designações' : 'Minhas designações'}</h3>
        {carregando ? <p role="status">Carregando designações...</p> : designacoes.length ? (
          <div className="domain-results">
            {designacoes.map((designacao) => (
              <article className="domain-card" key={designacao.id}>
                <header className="domain-card-header">
                  <div><h4>{designacao.proposta.titulo}</h4><p>{designacao.proposta.desafio.titulo} · Equipe {designacao.proposta.equipe.nome}</p></div>
                  <DomainStatus value={designacao.concluida ? designacao.avaliacao.resultado : 'DESIGNADA'} />
                </header>
                <p>Avaliador: {designacao.avaliador.nome} · Designada por {designacao.autor.nome} · {formatDomainDate(designacao.createdAt)}</p>
                <p>Ciclo {designacao.ciclo} · {designacao.ativa ? 'Designação ativa' : 'Designação encerrada'}</p>
                {designacao.justificativaSubstituicao && <p><strong>Substituição:</strong> {designacao.justificativaSubstituicao}</p>}
                {avaliador && designacao.avaliador.id === perfil?.usuarioId && !designacao.concluida && (
                  <button className="domain-button" onClick={() => setModal({ modo: 'avaliar', propostaId: designacao.propostaId })} type="button">{designacao.avaliacao?.statusRevisao === 'DEVOLVIDA' ? 'Corrigir avaliação' : 'Avaliar proposta'}</button>
                )}
                {designacao.historico?.map((registro) => <p key={registro.id}>Revisão {registro.revisao}: {registro.resultado} · {registro.statusRevisao}{registro.justificativaDevolucao ? ` · Devolvida: ${registro.justificativaDevolucao}` : ''}</p>)}
              </article>
            ))}
          </div>
        ) : <DomainEmpty>Não há designações registradas no seu escopo.</DomainEmpty>}
      </section>

      <section className="domain-panel">
        <h3>Critérios ativos</h3>
        {carregando ? <p role="status">Carregando critérios...</p> : criterios.length ? (
          <div className="domain-results">
            {criterios.map((criterio) => (
              <article className="domain-card" key={criterio.id}>
                <header className="domain-card-header"><h4>{criterio.nome}</h4><span>Peso: {Number(criterio.peso)}</span></header>
                {criterio.descricao && <p>{criterio.descricao}</p>}
              </article>
            ))}
          </div>
        ) : <DomainEmpty>Não há critérios ativos cadastrados.</DomainEmpty>}
      </section>

      {modal === 'designar' && (
        <DomainDialog title="Designar avaliador" onClose={() => setModal(null)}>
          <form className="domain-form" onSubmit={(event) => void salvarDesignacao(event)}>
            <label>Proposta enviada *<select required value={propostaId} onChange={(event) => setPropostaId(event.target.value)}><option value="">Selecione</option>{propostas.map((item) => <option key={item.id} value={item.id}>{item.titulo} · {item.equipe.nome}</option>)}</select></label>
            <label>Professor ou Representante Público *<select required value={avaliadorId} onChange={(event) => setAvaliadorId(event.target.value)}><option value="">Selecione</option>{avaliadores.map((item) => <option key={item.id} value={item.id}>{item.nome} · {item.perfil}</option>)}</select></label>
            <label>Justificativa para substituir uma designação ativa<textarea maxLength="2000" value={justificativaSubstituicao} onChange={(event) => setJustificativaSubstituicao(event.target.value)} rows="2" /></label>
            <div className="domain-actions"><button className="secondary" onClick={() => setModal(null)} type="button">Cancelar</button><button disabled={salvando || !propostas.length || !avaliadores.length} type="submit">{salvando ? 'Salvando...' : 'Confirmar designação'}</button></div>
          </form>
          {!propostas.length && <p>Não há propostas enviadas disponíveis.</p>}
          {!avaliadores.length && <p>Não há Professores ou Representantes Públicos ativos disponíveis.</p>}
        </DomainDialog>
      )}

      {modal?.modo === 'avaliar' && (
        <DomainDialog title="Registrar avaliação" onClose={() => setModal(null)}>
          <form className="domain-form" onSubmit={(event) => void salvarAvaliacao(event)}>
            <label>Resultado *<select name="resultado" required><option value="">Selecione</option><option value="APROVADA">Aprovada</option><option value="REPROVADA">Reprovada</option><option value="NECESSITA_AJUSTES">Necessita ajustes</option></select></label>
            {criterios.map((criterio) => <div className="domain-form-grid" key={criterio.id}><label>{criterio.nome} (opcional)<input name={`nota-${criterio.id}`} step="any" type="number" /></label><label>Comentário<input maxLength="2000" name={`comentario-${criterio.id}`} /></label></div>)}
            <label>Observações<textarea maxLength="5000" name="observacoes" rows="3" /></label>
            <label>Justificativa de ajustes<textarea maxLength="5000" name="justificativaAjustes" rows="3" /></label>
            <label>Prazo para ajustes<input name="prazoAjustes" type="date" /></label>
            <div className="domain-actions"><button className="secondary" onClick={() => setModal(null)} type="button">Cancelar</button><button disabled={salvando} type="submit">{salvando ? 'Salvando...' : 'Registrar avaliação'}</button></div>
          </form>
        </DomainDialog>
      )}

      {modal?.modo === 'devolver' && (
        <DomainDialog title="Devolver avaliação para correção" onClose={() => setModal(null)}>
          <form className="domain-form" onSubmit={(event) => void salvarDevolucao(event)}>
            <label>Justificativa da devolução *<textarea autoFocus maxLength="2000" minLength="3" name="justificativa" required rows="4" /></label>
            <div className="domain-actions"><button className="secondary" onClick={() => setModal(null)} type="button">Cancelar</button><button disabled={salvando} type="submit">{salvando ? 'Salvando...' : 'Devolver para correção'}</button></div>
          </form>
        </DomainDialog>
      )}

      <section className="domain-panel">
        <h3>Avaliações registradas</h3>
        {carregando ? <p role="status">Carregando avaliações...</p> : avaliacoes.length ? (
          <div className="domain-results">
            {avaliacoes.map((avaliacao) => (
              <article className="domain-card" key={avaliacao.id}>
                <header className="domain-card-header">
                  <div><h4>{avaliacao.proposta?.titulo || 'Proposta'}</h4><p>{avaliacao.proposta?.desafio?.titulo} · Equipe {avaliacao.proposta?.equipe?.nome}</p></div>
                  <DomainStatus value={avaliacao.statusRevisao === 'PUBLICADA' ? avaliacao.resultado : avaliacao.statusRevisao} />
                </header>
                <p>Avaliador: {avaliacao.avaliador?.nome} · Ciclo {avaliacao.ciclo}, revisão {avaliacao.revisao} · {formatDomainDate(avaliacao.dataAvaliacao)}</p>
                {avaliacao.statusRevisao === 'PUBLICADA' && <p>Resultado publicado por {avaliacao.revisor?.nome} · {formatDomainDate(avaliacao.dataRevisao)}</p>}
                {avaliacao.observacoes && <p>{avaliacao.observacoes}</p>}
                {avaliacao.justificativaAjustes && <p><strong>Ajustes solicitados:</strong> {avaliacao.justificativaAjustes}</p>}
                {avaliacao.justificativaDevolucao && <p><strong>Devolvida por {avaliacao.revisor?.nome}:</strong> {avaliacao.justificativaDevolucao}</p>}
                {avaliacao.notas?.length > 0 && (
                  <ul>{avaliacao.notas.map((nota) => <li key={nota.id}>{nota.criterio.nome}: {Number(nota.nota)}{nota.comentario ? ` — ${nota.comentario}` : ''}</li>)}</ul>
                )}
                {administrador && avaliacao.statusRevisao === 'PENDENTE' && <div className="domain-actions"><button disabled={salvando} onClick={() => void publicar(avaliacao.id)} type="button">{salvando ? 'Salvando...' : 'Publicar resultado'}</button><button className="secondary" disabled={salvando} onClick={() => setModal({ modo: 'devolver', avaliacaoId: avaliacao.id })} type="button">Devolver para correção</button></div>}
              </article>
            ))}
          </div>
        ) : <DomainEmpty>Não há avaliações registradas disponíveis no seu escopo.</DomainEmpty>}
      </section>
    </DomainPage>
  );
}

export default Avaliacoes;
