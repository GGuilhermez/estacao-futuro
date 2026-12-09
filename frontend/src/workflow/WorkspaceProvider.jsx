import { useMemo, useRef, useState } from 'react';
import { WorkspaceContext } from './workspaceContext';

const modulos = [
  'desafios',
  'propostas',
  'avaliacoes',
  'projetos',
  'equipes',
  'etapas',
  'entregas',
  'pessoas',
];

function criarEstadoInicial() {
  return Object.fromEntries(modulos.map((modulo) => [modulo, []]));
}

export function WorkspaceProvider({ children }) {
  const [registros, setRegistros] = useState(criarEstadoInicial);
  const sequencia = useRef(0);

  function criarRegistro(modulo, valores) {
    const agora = new Date().toISOString();
    const registro = {
      id: `${modulo}-${Date.now()}-${sequencia.current++}`,
      criadoEm: agora,
      atualizadoEm: agora,
      ...valores,
    };

    setRegistros((atuais) => ({
      ...atuais,
      [modulo]: [...atuais[modulo], registro],
    }));

    return registro;
  }

  function atualizarRegistro(modulo, id, valores) {
    setRegistros((atuais) => ({
      ...atuais,
      [modulo]: atuais[modulo].map((registro) =>
        registro.id === id
          ? { ...registro, ...valores, atualizadoEm: new Date().toISOString() }
          : registro,
      ),
    }));
  }

  const valor = useMemo(
    () => ({ registros, criarRegistro, atualizarRegistro }),
    [registros],
  );

  return <WorkspaceContext.Provider value={valor}>{children}</WorkspaceContext.Provider>;
}
