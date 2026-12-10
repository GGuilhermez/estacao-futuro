import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { DomainDialog, DomainEmpty, DomainNotice, DomainPage, DomainPagination, DomainStatus } from '../components/domain/DomainUi';
import { useDomainApi } from '../components/domain/domain-utils';
import {
  atribuirGestorSecretaria,
  atualizarSecretaria,
  atualizarStatusSecretaria,
  criarSecretaria,
  listarSecretarias,
  removerGestorSecretaria,
} from '../services/secretariaService';
import { listarUsuarios } from '../services/usuarioService';

const TAMANHO_PAGINA = 20;

function Secretarias() {
  const { perfil } = useAuth();
  const request = useDomainApi();
  const administrador = perfil?.perfilCodigo === 'ADMINISTRADOR';
  const [secretarias, setSecretarias] = useState([]);
  const [gestoresDisponiveis, setGestoresDisponiveis] = useState([]);
  const [pagina, setPagina] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(0);
  const [busca, setBusca] = useState('');
  const [ativo, setAtivo] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [atualizacao, setAtualizacao] = useState(0);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [formulario, setFormulario] = useState(null);
  const [gestorSelecionado, setGestorSelecionado] = useState({});
  const [operacao, setOperacao] = useState('');

  const recarregar = useCallback(() => setAtualizacao((valor) => valor + 1), []);

  useEffect(() => {
    let active = true;
    async function carregar() {
      setCarregando(true);
      setErro('');
      try {
        const data = await request(listarSecretarias({
          page: pagina,
          pageSize: TAMANHO_PAGINA,
          search: busca,
          ativo,
        }));
        if (!active) return;
        setSecretarias(Array.isArray(data.secretarias) ? data.secretarias : []);
        setTotalPaginas(data.pagination?.totalPages || 0);
      } catch (error) {
        if (active) setErro(error.message);
      } finally {
        if (active) setCarregando(false);
      }
    }
    void carregar();
    return () => { active = false; };
  }, [ativo, atualizacao, busca, pagina, request]);

  useEffect(() => {
    let active = true;
    if (!administrador) return () => { active = false; };
    async function carregarGestores() {
      try {
        const data = await request(listarUsuarios({ page: 1, pageSize: 100, perfil: 'GESTOR', ativo: 'true' }));
        if (active) setGestoresDisponiveis(data.usuarios || []);
      } catch (error) {
        if (active) setErro(error.message);
      }
    }
    void carregarGestores();
    return () => { active = false; };
  }, [administrador, atualizacao, request]);

  function abrirFormulario(secretaria = null) {
    setErro('');
    setFormulario({
      id: secretaria?.id || null,
      valores: {
        nome: secretaria?.nome || '',
        descricao: secretaria?.descricao || '',
      },
    });
  }

  function alterarFormulario(campo, valor) {
    setFormulario((atual) => ({ ...atual, valores: { ...atual.valores, [campo]: valor } }));
  }

  async function salvar(event) {
    event.preventDefault();
    setOperacao('salvar');
    setErro('');
    setSucesso('');
    try {
      const resultado = formulario.id
        ? await request(atualizarSecretaria(formulario.id, formulario.valores))
        : await request(criarSecretaria(formulario.valores));
      setFormulario(null);
      setSucesso(formulario.id ? 'Secretaria atualizada.' : 'Secretaria cadastrada.');
      setSecretarias((atual) => atual.map((item) =>
        item.id === resultado.secretaria?.id ? resultado.secretaria : item));
      recarregar();
    } catch (error) {
      setErro(error.message);
    } finally {
      setOperacao('');
    }
  }

  async function alternarStatus(secretaria) {
    setOperacao(secretaria.id);
    setErro('');
    setSucesso('');
    try {
      await request(atualizarStatusSecretaria(secretaria.id, !secretaria.ativo));
      setSucesso(secretaria.ativo ? 'Secretaria desativada.' : 'Secretaria ativada.');
      recarregar();
    } catch (error) {
      setErro(error.message);
    } finally {
      setOperacao('');
    }
  }

  async function atribuirGestor(secretaria) {
    const usuarioId = gestorSelecionado[secretaria.id];
    if (!usuarioId) {
      setErro('Selecione um Gestor para atribuir à secretaria.');
      return;
    }
    setOperacao(secretaria.id);
    setErro('');
    setSucesso('');
    try {
      await request(atribuirGestorSecretaria(secretaria.id, usuarioId));
      setSucesso('Gestor vinculado à secretaria.');
      setGestorSelecionado((atual) => ({ ...atual, [secretaria.id]: '' }));
      recarregar();
    } catch (error) {
      setErro(error.message);
    } finally {
      setOperacao('');
    }
  }

  async function removerGestor(secretaria, gestor) {
    setOperacao(`${secretaria.id}:${gestor.id}`);
    setErro('');
    setSucesso('');
    try {
      await request(removerGestorSecretaria(secretaria.id, gestor.id));
      setSucesso('Vínculo do Gestor removido.');
      recarregar();
    } catch (error) {
      setErro(error.message);
    } finally {
      setOperacao('');
    }
  }

  return (
    <DomainPage
      actions={administrador && <button className="domain-button" onClick={() => abrirFormulario()} type="button">+ Nova secretaria</button>}
      description="Organize as secretarias responsáveis e seus vínculos autorizados."
      eyebrow="GESTÃO INSTITUCIONAL"
      title="Secretarias"
    >
      <DomainNotice>{erro}</DomainNotice>
      <DomainNotice kind="success">{sucesso}</DomainNotice>
      <section className="domain-panel">
        <div className="domain-filters">
          <input
            aria-label="Buscar secretarias"
            onChange={(event) => { setBusca(event.target.value); setPagina(1); }}
            placeholder="Buscar por nome"
            type="search"
            value={busca}
          />
          {administrador && (
            <select aria-label="Filtrar por situação" onChange={(event) => { setAtivo(event.target.value); setPagina(1); }} value={ativo}>
              <option value="">Todas as situações</option>
              <option value="true">Ativas</option>
              <option value="false">Inativas</option>
            </select>
          )}
        </div>
        {carregando ? <p className="domain-loading" role="status">Carregando secretarias...</p> : (
          secretarias.length ? (
            <div className="domain-results">
              {secretarias.map((secretaria) => (
                <article className="domain-card" key={secretaria.id}>
                  <div className="domain-card-header">
                    <div>
                      <h3>{secretaria.nome}</h3>
                      {secretaria.descricao && <p>{secretaria.descricao}</p>}
                    </div>
                    <DomainStatus value={secretaria.ativo ? 'ATIVO' : 'INATIVO'} />
                  </div>
                  <div className="domain-card-meta">
                    <span>{secretaria._count?.desafios || 0} desafio(s)</span>
                    <span>{secretaria.gestores?.length || 0} Gestor(es) vinculado(s)</span>
                  </div>
                  {secretaria.gestores?.length > 0 && (
                    <div className="domain-inline-list" aria-label="Gestores vinculados">
                      {secretaria.gestores.map((gestor) => (
                        <div className="domain-inline-list-item" key={gestor.id}>
                          <span>{gestor.nome} · {gestor.perfil}</span>
                          {administrador && (
                            <button
                              className="domain-button danger"
                              disabled={Boolean(operacao)}
                              onClick={() => void removerGestor(secretaria, gestor)}
                              type="button"
                            >
                              Remover vínculo
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {administrador && (
                    <div className="domain-actions">
                      <button className="secondary" onClick={() => abrirFormulario(secretaria)} type="button">Editar</button>
                      <button
                        className={secretaria.ativo ? 'danger' : 'secondary'}
                        disabled={Boolean(operacao)}
                        onClick={() => void alternarStatus(secretaria)}
                        type="button"
                      >
                        {secretaria.ativo ? 'Desativar' : 'Ativar'}
                      </button>
                      <div className="domain-inline-form">
                        <select
                          aria-label={`Selecionar Gestor para ${secretaria.nome}`}
                          onChange={(event) => setGestorSelecionado((atual) => ({ ...atual, [secretaria.id]: event.target.value }))}
                          value={gestorSelecionado[secretaria.id] || ''}
                        >
                          <option value="">Selecionar Gestor</option>
                          {gestoresDisponiveis
                            .filter((gestor) => !secretaria.gestores?.some((vinculo) => vinculo.id === gestor.id))
                            .map((gestor) => <option key={gestor.id} value={gestor.id}>{gestor.nome}</option>)}
                        </select>
                        <button
                          disabled={Boolean(operacao) || !gestorSelecionado[secretaria.id]}
                          onClick={() => void atribuirGestor(secretaria)}
                          type="button"
                        >
                          Vincular Gestor
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : <DomainEmpty>{administrador ? 'Cadastre a primeira secretaria para iniciar a gestão.' : 'Nenhuma secretaria está vinculada ao seu perfil.'}</DomainEmpty>
        )}
        <DomainPagination page={pagina} totalPages={totalPaginas} onChange={setPagina} />
      </section>

      {formulario && (
        <DomainDialog
          onClose={() => setFormulario(null)}
          title={formulario.id ? 'Editar secretaria' : 'Cadastrar secretaria'}
        >
          <form className="domain-form" onSubmit={(event) => void salvar(event)}>
            <label>
              Nome *
              <input maxLength="150" onChange={(event) => alterarFormulario('nome', event.target.value)} required value={formulario.valores.nome} />
            </label>
            <label>
              Descrição
              <textarea maxLength="5000" onChange={(event) => alterarFormulario('descricao', event.target.value)} rows="4" value={formulario.valores.descricao} />
            </label>
            <DomainNotice>{erro}</DomainNotice>
            <div className="domain-actions">
              <button className="secondary" onClick={() => setFormulario(null)} type="button">Cancelar</button>
              <button disabled={operacao === 'salvar'} type="submit">{operacao === 'salvar' ? 'Salvando...' : 'Salvar'}</button>
            </div>
          </form>
        </DomainDialog>
      )}
    </DomainPage>
  );
}

export default Secretarias;
