import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth';

export function useDomainApi() {
  const navigate = useNavigate();
  const { sair } = useAuth();

  return useCallback(async (request) => {
    let result;
    try {
      result = await request;
    } catch {
      throw new Error('Não foi possível acessar a API. Tente novamente.');
    }

    if (result.status === 401) {
      await sair();
      navigate('/login', { replace: true });
      throw new Error('Sua sessão expirou. Entre novamente.');
    }
    if (result.error) throw new Error(result.error.message);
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
