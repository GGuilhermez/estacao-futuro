import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthContext } from './authContextDefinition';
import { mapearUsuarioAutenticado } from './perfis';
import {
  atualizarSenha as atualizarSenhaAuth,
  entrar as entrarAuth,
  obterSessao,
  solicitarRecuperacaoSenha as solicitarRecuperacaoSenhaAuth,
  sair as sairAuth,
} from '../services/authService';
import { getSupabaseClient } from './supabaseClient';

export function AuthProvider({ children }) {
  const [perfil, setPerfil] = useState(null);
  const perfilRef = useRef(null);
  const [carregando, setCarregando] = useState(true);
  const [erroAuth, setErroAuth] = useState('');
  const [recuperacaoSenha, setRecuperacaoSenha] = useState(false);

  const atualizarPerfil = useCallback((proximoPerfil) => {
    perfilRef.current = proximoPerfil;
    setPerfil(proximoPerfil);
  }, []);

  useEffect(() => {
    let active = true;
    let requestVersion = 0;
    let subscription;

    async function sincronizarPerfil(session) {
      const currentVersion = ++requestVersion;
      if (!session) {
        if (active) {
          atualizarPerfil(null);
          setCarregando(false);
        }
        return;
      }

      if (active && !perfilRef.current) setCarregando(true);
      const result = await obterSessao();
      if (!active || currentVersion !== requestVersion) return;

      if (result.error) {
        atualizarPerfil(null);
        setErroAuth(result.error.message);
        if ([401, 403].includes(result.status)) {
          try {
            const { error } = await getSupabaseClient().auth.signOut({ scope: 'local' });
            if (error && active) {
              setErroAuth('Não foi possível encerrar a sessão inválida.');
            }
          } catch {
            if (active) {
              setErroAuth('Não foi possível encerrar a sessão inválida.');
            }
          }
        }
      } else {
        const authenticatedProfile = mapearUsuarioAutenticado(result.data?.user);
        if (!authenticatedProfile) {
          atualizarPerfil(null);
          setErroAuth('O cadastro retornado pela API não possui um perfil válido.');
          try {
            await getSupabaseClient().auth.signOut({ scope: 'local' });
          } catch {
            if (active) setErroAuth('Não foi possível encerrar a sessão inválida.');
          }
        } else {
          atualizarPerfil(authenticatedProfile);
          setErroAuth('');
        }
      }

      if (active) setCarregando(false);
    }

    try {
      const supabase = getSupabaseClient();
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') setRecuperacaoSenha(true);
        if (event === 'SIGNED_OUT') setRecuperacaoSenha(false);
        window.setTimeout(() => {
          void sincronizarPerfil(session);
        }, 0);
      });
      subscription = data.subscription;

      supabase.auth.getSession().then(({ data: sessionData, error }) => {
        if (!active) return;
        if (error) {
          atualizarPerfil(null);
          setErroAuth('Não foi possível recuperar a sessão.');
          setCarregando(false);
          return;
        }
        void sincronizarPerfil(sessionData.session);
      }).catch(() => {
        if (!active) return;
        atualizarPerfil(null);
        setErroAuth('Não foi possível recuperar a sessão.');
        setCarregando(false);
      });
    } catch {
      window.setTimeout(() => {
        if (!active) return;
        atualizarPerfil(null);
        setErroAuth('Não foi possível inicializar a autenticação. Verifique a configuração e tente novamente.');
        setCarregando(false);
      }, 0);
    }

    return () => {
      active = false;
      requestVersion += 1;
      subscription?.unsubscribe();
    };
  }, [atualizarPerfil]);

  const entrar = useCallback(async (credentials) => {
    setErroAuth('');
    const result = await entrarAuth(credentials);
    if (result.error) {
      setErroAuth(result.error.message);
      return result;
    }

    const authenticatedProfile = mapearUsuarioAutenticado(result.data?.user);
    if (!authenticatedProfile) {
      const error = {
        code: 'USER_PROFILE_INVALID',
        message: 'O cadastro retornado pela API não possui um perfil válido.',
      };
      setErroAuth(error.message);
      return { data: null, error, status: 403 };
    }

    atualizarPerfil(authenticatedProfile);
    setErroAuth('');
    return result;
  }, [atualizarPerfil]);

  const sair = useCallback(async () => {
    const result = await sairAuth();
    atualizarPerfil(null);
    setRecuperacaoSenha(false);
    setErroAuth(result.error?.message || '');
    return result;
  }, [atualizarPerfil]);

  const solicitarRecuperacaoSenha = useCallback(async (email) => {
    const result = await solicitarRecuperacaoSenhaAuth(email);
    if (result.error) setErroAuth(result.error.message);
    return result;
  }, []);

  const atualizarSenha = useCallback(async (password) => {
    const result = await atualizarSenhaAuth(password);
    if (result.error) {
      setErroAuth(result.error.message);
      return result;
    }

    const sessionResult = await obterSessao();
    if (sessionResult.error) {
      setErroAuth(sessionResult.error.message);
      return sessionResult;
    }

    const authenticatedProfile = mapearUsuarioAutenticado(sessionResult.data?.user);
    if (!authenticatedProfile) {
      const error = {
        code: 'USER_PROFILE_INVALID',
        message: 'O cadastro retornado pela API não possui um perfil válido.',
      };
      setErroAuth(error.message);
      return { data: null, error, status: 403 };
    }

    atualizarPerfil(authenticatedProfile);
    setRecuperacaoSenha(false);
    setErroAuth('');
    return { data: { user: authenticatedProfile }, error: null, status: 200 };
  }, [atualizarPerfil]);

  const limparErro = useCallback(() => setErroAuth(''), []);

  const valor = useMemo(() => ({
    perfil,
    carregando,
    erroAuth,
    recuperacaoSenha,
    estaAutenticado: Boolean(perfil),
    entrar,
    sair,
    solicitarRecuperacaoSenha,
    atualizarSenha,
    limparErro,
  }), [
    perfil,
    carregando,
    erroAuth,
    recuperacaoSenha,
    entrar,
    sair,
    solicitarRecuperacaoSenha,
    atualizarSenha,
    limparErro,
  ]);

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}
