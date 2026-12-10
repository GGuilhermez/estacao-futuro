import './domain-ui.css';

export function DomainPage({ eyebrow, title, description, actions, children }) {
  return (
    <div className="domain-page">
      <header className="domain-page-header">
        <div>
          <span className="modulo-etiqueta">{eyebrow}</span>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        {actions && <div className="domain-page-actions">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

export function DomainNotice({ kind = 'error', children }) {
  if (!children) return null;
  return <p className={`domain-notice domain-notice-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</p>;
}

export function DomainEmpty({ children }) {
  return (
    <div className="domain-empty">
      <span aria-hidden="true">▤</span>
      <strong>Nenhum registro encontrado</strong>
      <p>{children}</p>
    </div>
  );
}

export function DomainDialog({ title, onClose, children }) {
  return (
    <div className="domain-dialog-backdrop" onMouseDown={onClose} role="presentation">
      <section
        aria-labelledby="domain-dialog-title"
        aria-modal="true"
        className="domain-dialog"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
      >
        <button aria-label="Fechar" className="domain-dialog-close" onClick={onClose} type="button">×</button>
        <h3 id="domain-dialog-title">{title}</h3>
        {children}
      </section>
    </div>
  );
}

export function DomainPagination({ page, totalPages, onChange }) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Paginação" className="domain-pagination">
      <button disabled={page <= 1} onClick={() => onChange(page - 1)} type="button">Anterior</button>
      <span>Página {page} de {totalPages}</span>
      <button disabled={page >= totalPages} onClick={() => onChange(page + 1)} type="button">Próxima</button>
    </nav>
  );
}

export function DomainStatus({ value }) {
  const positive = ['ABERTO', 'APROVADA', 'ATIVO'].includes(value);
  const warning = ['CANCELADO', 'ENCERRADO', 'REPROVADA', 'INATIVO'].includes(value);
  return <span className={`domain-status ${positive ? 'is-positive' : warning ? 'is-warning' : 'is-pending'}`}>{value || 'Sem situação'}</span>;
}

