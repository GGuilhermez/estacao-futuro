function Marca({ className = '', compacta = false }) {
  return (
    <span className={`marca-estacao ${className}`}>
      <img
        alt=""
        aria-hidden="true"
        className="marca-estacao-imagem"
        src="/img/logosite.jpg"
      />
      {!compacta && (
        <span className="marca-estacao-texto">
          <strong>Estação Futuro</strong>
          <small>Desafios públicos, soluções acadêmicas</small>
        </span>
      )}
    </span>
  );
}

export default Marca;
