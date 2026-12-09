import { createContext, useContext } from 'react';

export const WorkspaceContext = createContext(null);

export function useWorkspace() {
  const contexto = useContext(WorkspaceContext);
  if (!contexto) {
    throw new Error('useWorkspace deve ser usado dentro de WorkspaceProvider');
  }
  return contexto;
}
