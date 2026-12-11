import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { DomainDialog, DomainEmpty, DomainNotice, DomainPage, DomainPagination, DomainStatus } from '../components/domain/DomainUi';
import { useDomainApi } from '../components/domain/domain-utils';
import {
  atualizarSecretaria,
  atualizarStatusSecretaria,
  criarSecretaria,
  listarSecretarias,
} from '../services/secretariaService';

const TAMANHO_PAGINA = 20;

function Secretarias() {
  const { perfil } = useAuth();
  const request = useDomainApi();
  const administrador = perfil?.perfilCodigo === 'ADMINISTRADOR';
  const [secretarias, setSecretarias] = useState([]);
  const [pagina, setPagina] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(0);
  const [busca, setBusca] = useState('');
  const [ativo, setAtivo] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [atualizacao, setAtualizacao] = useState(0);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [formulario, setFormulario] = useState(null);
  const [erroFormulario, setErroFormulario] = useState('');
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
          search: busca.trim(),
          ativo,
        }));
        if (!active) return;
        const total = data.pagination?.totalPages || 0;
        const ultimaPagina = Math.max(1, total);
        if (pagina > ultimaPagina) {
          setPagina(ultimaPagina);
          return;
        }
        setSecretarias(Array.isArray(data.secretarias) ? data.secretarias : []);
        setTotalPaginas(total);
      } catch (error) {
        if (active) setErro(error.message);
      } finally {
        if (active) setCarregando(false);
      }
    }
    void carregar();
    return () => { active = false; };
  }, [ativo, atualizacao, busca, pagina, request]);

  function abrirFormulario(secretaria = null) {
    setErroFormulario('');
    setFormulario({
      id: secretaria?.id || null,
      valores: {
        nome: secretaria?.nome || '',
        descricao: secretaria?.descricao || '',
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
      setErroFormulario('Informe o nome da secretaria.');
      return;
    }

    setOperacao('salvar');
    setErro('');
    setErroFormulario('');
    setSucesso('');
    try {
      if (formulario.id) {
        await request(atualizarSecretaria(formulario.id, payload));
      } else {
        await request(criarSecretaria(payload));
      }
      setFormulario(null);
      setSucesso(formulario.id ? 'Secretaria atualizada.' : 'Secretaria cadastrada.');
      recarregar();
    } catch (error) {
      setErroFormulario(error.message);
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

  return (
    <DomainPage
      actions={administrador && <button className="domain-button" onClick={() => abrirFormulario()} type="button">+ Nova secretaria</button>}
      description="Organize as secretarias responsáveis pelos desafios institucionais."
      eyebrow="GESTÃO INSTITUCIONAL"
      title="Secretarias"
    >
      <DomainNotice>{erro}</DomainNotice>
      <DomainNotice kind="success">{sucesso}</DomainNotice>
      <section className="domain-panel">
        <div className="domain-filters">
          <input
            aria-label="Buscar secretarias"
            maxLength={150}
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
                  </div>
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
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : <DomainEmpty>{administrador ? 'Cadastre a primeira secretaria para iniciar a gestão.' : 'Nenhuma secretaria está no escopo dos seus desafios.'}</DomainEmpty>
        )}
        <DomainPagination page={pagina} totalPages={totalPaginas} onChange={setPagina} />
      </section>

      {formulario && (
        <DomainDialog
          onClose={fecharFormulario}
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
            <DomainNotice>{erroFormulario}</DomainNotice>
            <div className="domain-actions">
              <button className="secondary" onClick={fecharFormulario} type="button">Cancelar</button>
              <button disabled={operacao === 'salvar'} type="submit">{operacao === 'salvar' ? 'Salvando...' : 'Salvar'}</button>
            </div>
          </form>
        </DomainDialog>
      )}
    </DomainPage>
  );
}

export default Secretarias;
