import { useEffect, useState } from 'react';
import { DomainEmpty, DomainNotice, DomainPage, DomainPagination, DomainStatus } from '../components/domain/DomainUi';
import { useDomainApi, formatDomainDate } from '../components/domain/domain-utils';
import { listarConsultas } from '../services/consultasService';

const tipos = [
  ['desafios', 'Desafios'], ['equipes', 'Equipes'], ['propostas', 'Propostas'],
  ['projetos', 'Projetos'], ['avaliacoes', 'Avaliações'], ['etapas', 'Etapas'],
  ['entregas', 'Entregas'],
];
const statusPorTipo = {
  desafios: ['RASCUNHO', 'EM_REVISAO', 'ABERTO', 'ENCERRADO', 'CANCELADO', 'ARQUIVADO'],
  propostas: ['RASCUNHO', 'ENVIADA', 'EM_AVALIACAO', 'APROVADA', 'REPROVADA'],
  projetos: ['EM_FORMACAO', 'EM_DESENVOLVIMENTO', 'EM_AVALIACAO', 'CONCLUIDO', 'ARQUIVADO'],
  avaliacoes: ['APROVADA', 'REPROVADA', 'NECESSITA_AJUSTES'],
  etapas: ['PENDENTE', 'EM_ANDAMENTO', 'CONCLUIDA', 'ATRASADA', 'CANCELADA'],
  entregas: ['PENDENTE', 'ENVIADA', 'APROVADA', 'DEVOLVIDA'],
};

function Consultas() {
  const request = useDomainApi();
  const [filtros, setFiltros] = useState({ tipo: 'desafios', search: '', status: '', de: '', ate: '' });
  const [aplicados, setAplicados] = useState(filtros);
  const [pagina, setPagina] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(0);
  const [registros, setRegistros] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

  useEffect(() => {
    let ativo = true;
    async function carregar() {
      setCarregando(true); setErro('');
      try {
        const data = await request(listarConsultas({ ...aplicados, page: pagina, pageSize: 20 }));
        if (ativo) { setRegistros(data.registros || []); setTotalPaginas(data.pagination?.totalPages || 0); }
      } catch (error) { if (ativo) setErro(error.message); }
      finally { if (ativo) setCarregando(false); }
    }
    void carregar();
    return () => { ativo = false; };
  }, [aplicados, pagina, request]);

  function aplicar(event) {
    event.preventDefault();
    setPagina(1);
    setAplicados({ ...filtros });
  }

  return (
    <DomainPage eyebrow="CONSULTAS" title="Consultas" description="Pesquise registros autorizados no seu escopo.">
      <DomainNotice>{erro}</DomainNotice>
      <form className="domain-panel domain-filters" onSubmit={aplicar}>
        <label className="domain-inline-field">Tipo<select value={filtros.tipo} onChange={(event) => setFiltros((atual) => ({ ...atual, tipo: event.target.value, status: '' }))}>{tipos.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className="domain-inline-field">Buscar<input maxLength="150" onChange={(event) => setFiltros((atual) => ({ ...atual, search: event.target.value }))} type="search" value={filtros.search} /></label>
        {statusPorTipo[filtros.tipo] && <label className="domain-inline-field">Situação<select value={filtros.status} onChange={(event) => setFiltros((atual) => ({ ...atual, status: event.target.value }))}><option value="">Todas</option>{statusPorTipo[filtros.tipo].map((status) => <option key={status} value={status}>{status}</option>)}</select></label>}
        <label className="domain-inline-field">De<input onChange={(event) => setFiltros((atual) => ({ ...atual, de: event.target.value }))} type="date" value={filtros.de} /></label>
        <label className="domain-inline-field">Até<input onChange={(event) => setFiltros((atual) => ({ ...atual, ate: event.target.value }))} type="date" value={filtros.ate} /></label>
        <button className="domain-button" type="submit">Aplicar filtros</button>
      </form>
      <section className="domain-panel">
        <h3>Resultados</h3>
        {carregando ? <p role="status">Consultando registros...</p> : registros.length ? <div className="domain-results">{registros.map((registro) => <article className="domain-card" key={`${registro.tipo}-${registro.id}`}><header className="domain-card-header"><div><small>{tipos.find(([value]) => value === registro.tipo)?.[1]}</small><h4>{registro.titulo || 'Registro sem título'}</h4><p>{registro.relacionado}</p></div>{registro.status && <DomainStatus value={registro.status} />}</header><p>Registrado em {formatDomainDate(registro.criadoEm)}{registro.prazo ? ` · Data relacionada ${formatDomainDate(registro.prazo)}` : ''}</p>{registro.meta !== undefined && <p>Meta: {registro.meta ?? '—'} · Valor obtido: {registro.valorObtido ?? '—'}</p>}</article>)}</div> : <DomainEmpty>Nenhum registro encontrado com os filtros selecionados.</DomainEmpty>}
        <DomainPagination page={pagina} totalPages={totalPaginas} onChange={setPagina} />
      </section>
    </DomainPage>
  );
}

export default Consultas;
