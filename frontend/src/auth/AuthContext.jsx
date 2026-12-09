import { useMemo, useState } from 'react';
import { AuthContext } from './authContextDefinition';
import { perfisDemonstrativos } from './perfis';
const CHAVE_SESSAO_DEMO = 'estacao-futuro-perfil-demo';

function lerPerfil() {
  try {
    const perfil = JSON.parse(sessionStorage.getItem(CHAVE_SESSAO_DEMO));
    return perfisDemonstrativos.find((item) => item.id === perfil?.id) || null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [perfil, setPerfil] = useState(lerPerfil);

  function entrarDemonstracao(perfilSelecionado) {
    const perfilPermitido = perfisDemonstrativos.find((item) => item.id === perfilSelecionado.id);
    if (!perfilPermitido) return;
    sessionStorage.setItem(CHAVE_SESSAO_DEMO, JSON.stringify(perfilPermitido));
    setPerfil(perfilPermitido);
  }

  function sair() {
    sessionStorage.removeItem(CHAVE_SESSAO_DEMO);
    setPerfil(null);
  }

  const valor = useMemo(() => ({
    perfil,
    estaAutenticado: Boolean(perfil),
    entrarDemonstracao,
    sair,
  }), [perfil]);

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

