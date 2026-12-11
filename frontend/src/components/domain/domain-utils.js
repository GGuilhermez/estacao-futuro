import { useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth';

const CODIGOS_SESSAO_INVALIDA = new Set([
  'USER_INACTIVE',
  'USER_PROFILE_NOT_FOUND',
  'USER_PROFILE_INVALID',
]);

export function useDomainApi() {
  const navigate = useNavigate();
  const { sair } = useAuth();
  const desconectandoRef = useRef(false);

  return useCallback(async (request) => {
    let result;
    try {
      result = await request;
    } catch {
      throw new Error('Não foi possível acessar a API. Tente novamente.');
    }

    const sessaoInvalida = result.status === 401 ||
      (result.status === 403 && CODIGOS_SESSAO_INVALIDA.has(result.error?.code));
    if (sessaoInvalida) {
      const avisoSessao = result.status === 401
        ? 'Sua sessão expirou. Entre novamente.'
        : result.error?.message || 'Sua sessão não está mais ativa. Entre novamente.';
      if (!desconectandoRef.current) {
        desconectandoRef.current = true;
        try {
          await sair();
        } finally {
          desconectandoRef.current = false;
        }
        navigate('/login', { replace: true, state: { avisoSessao } });
      }
      throw new Error(avisoSessao);
    }
    if (result.error) {
      const error = new Error(result.error.message);
      error.code = result.error.code;
      error.status = result.status;
      throw error;
    }
    if (!result.data || typeof result.data !== 'object') {
      throw new Error('A API retornou uma resposta inválida.');
    }
    return result.data;
  }, [navigate, sair]);
}

export function formatDomainDate(value) {
  if (!value) return 'Não informado';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString('pt-BR');
}
