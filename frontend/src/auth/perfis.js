export const PERFIS_POR_CODIGO = Object.freeze({
  ADMINISTRADOR: Object.freeze({
    id: 'administrador',
    nome: 'Administrador institucional',
    sigla: 'AI',
  }),
  GESTOR: Object.freeze({
    id: 'representante',
    nome: 'Representante público',
    sigla: 'RP',
  }),
  PROFESSOR: Object.freeze({
    id: 'professor',
    nome: 'Professor',
    sigla: 'PR',
  }),
  ESTUDANTE: Object.freeze({
    id: 'estudante',
    nome: 'Estudante',
    sigla: 'ES',
  }),
});

export const MODULOS_POR_PERFIL = Object.freeze({
  administrador: [
    'secretarias', 'desafios', 'propostas', 'avaliacoes', 'projetos', 'equipes',
    'etapas', 'entregas', 'pessoas', 'consultas',
  ],
  representante: ['secretarias', 'desafios', 'propostas', 'avaliacoes', 'projetos', 'consultas'],
  professor: ['desafios', 'propostas', 'avaliacoes', 'equipes', 'projetos', 'etapas', 'entregas', 'consultas'],
  estudante: ['desafios', 'propostas', 'avaliacoes', 'equipes', 'projetos', 'etapas', 'entregas'],
});

export function mapearUsuarioAutenticado(usuario) {
  const perfil = PERFIS_POR_CODIGO[usuario?.perfil];
  if (!usuario || !perfil ||
      typeof usuario.id !== 'string' || typeof usuario.nome !== 'string') {
    return null;
  }

  return {
    id: perfil.id,
    nome: usuario.nome,
    nomePerfil: perfil.nome,
    perfilCodigo: usuario.perfil,
    sigla: perfil.sigla,
    usuarioId: usuario.id,
  };
}
